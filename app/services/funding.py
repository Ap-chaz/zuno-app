# app/services/funding.py
#
# THE ONLY PLACE THAT TURNS A PENDING DEAL INTO A FUNDED ONE.
#
# Every way we can learn about a payment ends up in fund_transaction():
#   - IntaSend / Paystack / Safaricom webhooks
#   - the status check while the buyer waits on the pay page
#   - the worker, which looks for payments whose webhook never arrived
#
# Rules:
#   1. The amount must cover buyer_pays. A smaller or unknown amount never funds a deal.
#   2. Only a PENDING deal can be funded, once, with a reference nobody used before.
#   3. A webhook is only a hint. We always ask the gateway itself what happened.

import json
import time
from datetime import datetime

from app import mysql
from app.services.intasend import is_intasend_configured, verify_payment as intasend_verify
from app.services.notify import notify_admins, notify_phone
from app.services.paystack import is_paystack_configured, verify_payment as paystack_verify
from app.services.sms import send_deal_funded_notification
from app.services.webhooks import emit
from app.utils.helpers import SUPPORT_EMAIL, log_security_event, log_transaction_action

INIT_KINDS = ('STK_REQUEST', 'INTASEND_INIT', 'PAYSTACK_INIT')
CHECK_EVERY_SECONDS = 3
_last_check = {}    # transaction id -> time we last asked the gateway


def store_event(kind, reference, payload):
    """Keep the raw payload so any question about a payment can be answered later."""
    try:
        cursor = mysql.connection.cursor()
        cursor.execute(
            "INSERT INTO mpesa_events (kind, reference, payload) VALUES (%s,%s,%s)",
            (kind, str(reference)[:100] if reference is not None else None,
             json.dumps(payload if payload is not None else {})))
        mysql.connection.commit()
        cursor.close()
    except Exception as e:
        print(f"[PAYMENT EVENT] could not store {kind}: {e}")


def _event_exists(kind, references):
    refs = [str(r)[:100] for r in references if r]
    if not refs:
        return False
    cursor = mysql.connection.cursor()
    marks = ','.join(['%s'] * len(refs))
    cursor.execute(f"SELECT 1 FROM mpesa_events WHERE kind = %s AND reference IN ({marks}) LIMIT 1",
                   (kind, *refs))
    found = cursor.fetchone() is not None
    cursor.close()
    return found


def _needs_refund(txn, refs, event_type, amount, why):
    """Money arrived that must not fund this deal. Record it once and tell the admins."""
    if _event_exists(event_type, refs):
        return
    store_event(event_type, refs[0], {'transaction_id': txn['id'], 'amount': str(amount), 'why': why})
    log_security_event(event_type, f"Txn {txn['id']} ref {refs[0]}: {why} NEEDS MANUAL REFUND.")
    log_transaction_action(txn['id'], action=event_type, performed_by='PAYMENTS',
                           details=f"Ref {refs[0]}: {why}")
    notify_admins('Payment needs a refund', f"Deal {txn['id']}, reference {refs[0]}: {why}", txn['id'])


def fund_transaction(txn, reference, amount_paid, also_known_as=(), source='MPESA_CALLBACK'):
    """
    Atomic, replay-safe PENDING -> FUNDED. Returns True only if THIS call funded the deal.

    reference     : the M-Pesa receipt (or the gateway's own id when there is no receipt yet)
    also_known_as : other ids of the same payment, e.g. the IntaSend invoice id. They stop one
                    payment that is reported twice under two names from looking like two payments.
    """
    reference = str(reference or '').strip()[:50]
    if not reference:
        return False
    refs = [reference] + [str(a)[:50] for a in also_known_as if a and str(a)[:50] != reference]

    expected = int(txn['buyer_pays'])
    try:
        paid = round(float(amount_paid), 2)
    except (TypeError, ValueError):
        paid = 0.0
    if not paid >= expected:        # also refuses "not a number"
        _needs_refund(txn, refs, 'PAYMENT_AMOUNT_MISMATCH', paid,
                      f"received Ksh {paid:,.2f} but the price is Ksh {expected:,}.")
        store_event('STK_FAILED', txn['id'], {
            'code': 'AMOUNT', 'checkout_id': also_known_as[0] if also_known_as else reference,
            'reason': f"The amount received was not the full price. Email {SUPPORT_EMAIL} for help"})
        return False

    conn = mysql.connection
    cursor = conn.cursor()
    try:
        cursor.execute("""
            UPDATE transactions SET status = 'FUNDED', payment_reference = %s,
                   amount_paid = %s, funded_at = %s
            WHERE id = %s AND status = 'PENDING'
        """, (reference, paid, datetime.now(), txn['id']))
        funded_now = cursor.rowcount == 1
        conn.commit()
    except Exception as e:
        # UNIQUE(payment_reference): this receipt already paid for another deal
        conn.rollback()
        cursor.close()
        log_security_event('MPESA_DUPLICATE_RECEIPT', f"{reference} on {txn['id']}: {e}")
        return False

    if not funded_now:
        cursor.execute("SELECT status, payment_reference FROM transactions WHERE id = %s", (txn['id'],))
        now = cursor.fetchone() or {}
        current = str(now.get('payment_reference') or '')
        placeholder = current.startswith('QRY-') or current in refs[1:]
        if placeholder and not reference.startswith('QRY-'):
            # Same payment, and now we know its real M-Pesa receipt
            try:
                cursor.execute("UPDATE transactions SET payment_reference = %s WHERE id = %s",
                               (reference, txn['id']))
                conn.commit()
            except Exception:
                conn.rollback()
        cursor.close()
        if placeholder or current == reference or _event_exists('PAYMENT_USED', refs):
            return False    # a replay of the payment that funded this deal
        _needs_refund(txn, refs, 'PAYMENT_ON_CLOSED_DEAL', paid,
                      f"Ksh {paid:,.2f} arrived while the deal was {now.get('status')}.")
        return False

    cursor.execute("SELECT phone_number FROM users WHERE id = %s", (txn['seller_id'],))
    seller = cursor.fetchone()
    cursor.close()

    cursor = conn.cursor()
    cursor.execute("UPDATE checkout_sessions SET status = 'PAID' WHERE transaction_id = %s", (txn['id'],))
    conn.commit()
    cursor.close()
    for ref in refs:
        store_event('PAYMENT_USED', ref, {'transaction_id': txn['id']})
    log_transaction_action(
        txn['id'], action='PAYMENT_RECEIVED', performed_by=source,
        old_value='PENDING', new_value='FUNDED',
        details=f"M-Pesa Ref: {reference}, Amount: Ksh {paid:,.2f}")
    if paid > expected:
        log_security_event('PAYMENT_OVERPAID',
                           f"Txn {txn['id']} ref {reference}: paid {paid}, expected {expected}.")

    emit('escrow.funded', txn['id'])

    if seller and not txn.get('is_test'):
        send_deal_funded_notification(
            seller['phone_number'], txn['item_name'], txn['seller_receives'], txn['id'])
        notify_phone(seller['phone_number'], 'Payment received in escrow',
                     f"Ksh {expected:,} is held for '{txn['item_name']}'. You can ship it now.",
                     'transaction', txn['id'])
    return True


# ── Asking the gateway ────────────────────────────────────────

def _currency_ok(currency):
    return str(currency or 'KES').upper() == 'KES'


def apply_intasend_invoice(txn, invoice_id, invoice, source):
    """
    `invoice` must come from IntaSend's own API, never from a webhook body.
    Returns 'PAID', 'FAILED' or 'WAITING'.
    """
    state = str((invoice or {}).get('state') or '').upper()
    if state == 'COMPLETE':
        api_ref = str(invoice.get('api_ref') or '').strip()
        if api_ref and api_ref != txn['id']:
            log_security_event('INTASEND_REF_MISMATCH',
                               f"Invoice {invoice_id} belongs to {api_ref}, not {txn['id']}")
            return 'WAITING'
        amount = invoice.get('value') if _currency_ok(invoice.get('currency')) else None
        fund_transaction(txn, invoice.get('mpesa_reference') or invoice.get('provider_ref') or invoice_id,
                         amount, also_known_as=(invoice_id,), source=source)
        return 'PAID'
    if state in ('FAILED', 'CANCELED', 'CANCELLED'):
        reason = str(invoice.get('failed_reason') or 'The payment was not completed')[:200]
        store_event('STK_FAILED', txn['id'],
                    {'code': 'INTASEND', 'reason': reason, 'checkout_id': invoice_id})
        return 'FAILED'
    return 'WAITING'


def apply_paystack_charge(txn, reference, charge, source):
    """`charge` must come from Paystack's API or a webhook whose signature we checked."""
    if (charge or {}).get('status') != 'success':
        return 'WAITING'
    claimed = (charge.get('metadata') or {}).get('transaction_id') \
        if isinstance(charge.get('metadata'), dict) else None
    if claimed and claimed != txn['id']:
        log_security_event('PAYSTACK_REF_MISMATCH',
                           f"Reference {reference} belongs to {claimed}, not {txn['id']}")
        return 'WAITING'
    try:
        amount = float(charge.get('amount')) / 100 if _currency_ok(charge.get('currency')) else None
    except (TypeError, ValueError):
        amount = None
    fund_transaction(txn, reference, amount, source=source)
    return 'PAID'


def _open_requests(txn_id, kind, limit):
    """Payment requests we sent for this deal, newest first, minus the ones known to have failed."""
    cursor = mysql.connection.cursor()
    cursor.execute(
        "SELECT reference FROM mpesa_events WHERE kind = %s "
        "AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.transaction_id')) = %s "
        "ORDER BY id DESC LIMIT %s", (kind, txn_id, limit))
    sent = [r['reference'] for r in cursor.fetchall()]
    cursor.execute(
        "SELECT JSON_UNQUOTE(JSON_EXTRACT(payload, '$.checkout_id')) AS ref FROM mpesa_events "
        "WHERE kind = 'STK_FAILED' AND reference = %s", (txn_id,))
    failed = {r['ref'] for r in cursor.fetchall()}
    cursor.close()
    return [r for r in sent if r and r not in failed]


def check_gateway(txn, force=False, source='STATUS_CHECK'):
    """
    Ask IntaSend / Paystack about the payment requests we sent for this deal, and fund it if one
    was paid. Every recent request is checked: a buyer who tapped Pay twice may have paid the first.
    Returns the fresh transaction row.
    """
    now = time.time()
    if not force and now - _last_check.get(txn['id'], 0) < CHECK_EVERY_SECONDS:
        return txn
    _last_check[txn['id']] = now
    if len(_last_check) > 5000:
        _last_check.clear()

    asked = False
    if is_intasend_configured():
        for invoice_id in _open_requests(txn['id'], 'INTASEND_INIT', 5):
            asked = True
            if apply_intasend_invoice(txn, invoice_id, intasend_verify(invoice_id), source) == 'PAID':
                break
    if is_paystack_configured():
        for ref in _open_requests(txn['id'], 'PAYSTACK_INIT', 5):
            asked = True
            if apply_paystack_charge(txn, ref, paystack_verify(ref), source) == 'PAID':
                break
    if not asked:
        return txn
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (txn['id'],))
    fresh = cursor.fetchone()
    cursor.close()
    return fresh or txn
