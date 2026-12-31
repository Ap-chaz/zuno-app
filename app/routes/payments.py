# app/routes/payments.py
#
# Payment endpoints for Zuno.
#
# ENDPOINTS:
# POST /api/payments/initiate                       -> buyer (JWT) triggers STK Push
# POST /api/payments/hook/stk/<secret>        -> Safaricom: STK result
# POST /api/payments/hook/b2c/result/<secret>      -> Safaricom: payout result
# POST /api/payments/hook/b2c/timeout/<secret>     -> Safaricom: payout queue timeout
# GET  /api/payments/status/<txn_id>                -> buyer/seller (JWT) polls status
#
# THE SAFARICOM CALLBACKS ARE THE MOST SENSITIVE ENDPOINTS ON THE PLATFORM.
# They are unauthenticated by nature (Safaricom has no login), so we protect them with:
#   1. a long random secret in the URL path (MPESA_CALLBACK_SECRET) - requests
#      without it get a plain 404,
#   2. state checks (only a PENDING transaction can become FUNDED),
#   3. amount checks (what Safaricom says was paid must equal buyer_pays),
#   4. database uniqueness (payment_reference is UNIQUE, so replays do nothing),
#   5. a raw copy of every callback in mpesa_events for reconciliation.

import hmac
import json
import os

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from app import mysql
from app.utils.auth import current_user, party_role
from app.utils.errors import err
from app.utils.helpers import log_transaction_action, log_security_event
from app.utils.security import check_rate_limit
from app.utils.validators import validate_required_fields, normalize_phone, same_phone
from app.services.mpesa import initiate_stk_push, query_stk_status
import time
from app.services import funding
from app.services.funding import INIT_KINDS, check_gateway, fund_transaction, store_event as _store_event
from app.services.payouts import complete_payout, fail_payout, refresh_from_intasend
from app.services.paystack import (
    is_paystack_configured,
    initialize_payment as paystack_init,
    charge_mpesa as paystack_charge_mpesa,
    verify_webhook_signature as paystack_verify_sig
)
from app.services.intasend import (
    is_intasend_configured,
    initiate_stk_push as intasend_stk_push,
    verify_payment as intasend_verify,
    verify_webhook_challenge as intasend_verify_challenge
)

payments_bp = Blueprint('payments', __name__)

ACK = {'ResultCode': 0, 'ResultDesc': 'Accepted'}
MAX_PAYOUT_ATTEMPTS = 3


def _secret_ok(provided):
    expected = os.getenv('MPESA_CALLBACK_SECRET', '')
    return len(expected) >= 16 and hmac.compare_digest(expected, str(provided))


# ══════════════════════════════════════════════════════════════
# ENDPOINT 1 - INITIATE PAYMENT (STK Push)
# ══════════════════════════════════════════════════════════════

@payments_bp.route('/initiate', methods=['POST'])
@jwt_required()
def initiate_payment():
    """
    POST /api/payments/initiate        (Authorization: Bearer <buyer token>)

    Body: { "transaction_id": "ZNO-...", "mpesa_phone": "0712345678" (optional) }

    Only the BUYER of this transaction can start the payment. The amount is
    always read from the database - never from the request.
    `mpesa_phone` lets the buyer pay from a different M-Pesa line; it defaults
    to their account phone.
    """
    rate_limit_error = check_rate_limit(5, 1, scope='payments_initiate')
    if rate_limit_error:
        return rate_limit_error

    user = current_user()
    if not user:
        return err('Account not found or suspended', 401, 'UNAUTHENTICATED')
    if not user.get('is_verified') and user.get('verification_status') != 'VERIFIED':
        status = user.get('verification_status', 'UNVERIFIED')
        if status in ('PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'RESUBMITTED'):
            return err('Your identity verification (KYC) is currently under review. Payments will be enabled as soon as your account is approved.', 403, 'KYC_PENDING')
        elif status == 'REJECTED':
            return err('Your identity verification was rejected. Please review the reason in the Verification Center and resubmit your documents.', 403, 'KYC_REJECTED')
        else:
            return err('Identity verification (KYC) required before making payments. Please submit your identity documents to get verified.', 403, 'KYC_REQUIRED')

    data = request.get_json(silent=True) or {}
    valid, error = validate_required_fields(data, ['transaction_id'])
    if not valid:
        return err(error, 400, 'VALIDATION_ERROR')

    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (data['transaction_id'],))
    txn = cursor.fetchone()
    cursor.close()

    if not txn:
        return err('Transaction not found', 404, 'NOT_FOUND')

    if party_role(txn, user) != 'buyer':
        return err('Only the buyer of this transaction can pay for it', 403, 'FORBIDDEN')

    if txn['status'] != 'PENDING':
        return err(f"This transaction cannot be paid. Status is '{txn['status']}'",
                   400, 'BAD_STATE')

    pay_phone = normalize_phone(data.get('mpesa_phone') or user['phone_number'])
    if not pay_phone:
        return err('Enter a valid Kenyan M-Pesa number', 400, 'VALIDATION_ERROR')
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT phone_number FROM users WHERE id = %s", (txn['seller_id'],))
    seller = cursor.fetchone()
    cursor.close()
    if seller and same_phone(pay_phone, seller['phone_number']):
        return err("This is the seller's number. Pay from the buyer's own M-Pesa line.", 400, 'SELF_DEAL')

    return send_payment_prompt(txn, pay_phone, user.get('email'), str(user['id']))


def send_payment_prompt(txn, pay_phone, buyer_email, actor):
    """
    Ask the buyer's phone for their M-Pesa PIN. Used by the pay page and by store checkouts.
    The caller has already checked that this person may pay for this deal.
    """
    if is_intasend_configured() or is_paystack_configured():
        # An earlier request for this deal may have been paid already: never ask for money twice.
        txn = check_gateway(txn, force=True)
        if txn['status'] != 'PENDING':
            return err('This deal has already been paid.', 400, 'BAD_STATE')

    # A second tap while the first request is still in flight (or just finished) must not send
    # a second PIN prompt to the buyer's phone.
    now = time.time()
    if now - _last_push.get(txn['id'], 0) < PUSH_COOLDOWN_SECONDS:
        return err('A payment request was just sent. Check your phone and enter your M-Pesa PIN.',
                   429, 'ALREADY_SENT')
    cursor = mysql.connection.cursor()
    # The lock covers a second tap that lands on another web process. It is freed at the end of
    # the request, when the database connection closes.
    cursor.execute("SELECT GET_LOCK(%s, 0) AS got", (f"zuno_pay_{txn['id']}",))
    if cursor.fetchone()['got'] != 1:
        cursor.close()
        return err('A payment request was just sent. Check your phone and enter your M-Pesa PIN.',
                   429, 'ALREADY_SENT')
    cursor.execute(
        f"SELECT COUNT(*) AS n FROM mpesa_events WHERE kind IN {INIT_KINDS} "
        "AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.transaction_id')) = %s "
        "AND created_at > NOW() - INTERVAL %s SECOND", (txn['id'], PUSH_COOLDOWN_SECONDS))
    recent = cursor.fetchone()['n']
    cursor.close()
    if recent:
        return err('A payment request was just sent. Check your phone and enter your M-Pesa PIN.',
                   429, 'ALREADY_SENT')
    _last_push[txn['id']] = now

    # ── INTASEND GATEWAY (Primary when configured) ────────────
    if is_intasend_configured():
        stk_res = intasend_stk_push(pay_phone, txn['buyer_pays'], txn['id'])
        if not stk_res['success']:
            _last_push.pop(txn['id'], None)
            return err(stk_res.get('error', 'IntaSend payment initiation failed'), 502, 'INTASEND_ERROR')

        invoice_id = stk_res['invoice_id']
        cursor = mysql.connection.cursor()
        cursor.execute("UPDATE transactions SET mpesa_checkout_id = %s WHERE id = %s",
                       (invoice_id, txn['id']))
        cursor.execute(
            "INSERT INTO mpesa_events (kind, reference, payload) VALUES ('INTASEND_INIT', %s, %s)",
            (invoice_id, json.dumps({
                'transaction_id': txn['id'],
                'amount': int(txn['buyer_pays']),
                'phone': pay_phone,
                'invoice_id': invoice_id,
                'state': stk_res.get('state')
            }))
        )
        mysql.connection.commit()
        cursor.close()

        log_transaction_action(
            txn['id'], action='INTASEND_INITIATED', performed_by=actor,
            details=f"Invoice: {invoice_id}")

        return jsonify({
            'message': 'Payment initiated via IntaSend.',
            'transaction_id': txn['id'],
            'amount': int(txn['buyer_pays']),
            'reference': invoice_id,
            'gateway': 'intasend',
            'instruction': 'Check your phone and enter your M-Pesa PIN.'
        }), 200

    # ── PAYSTACK GATEWAY (When configured) ────────────────────
    if is_paystack_configured():
        buyer_email = buyer_email or f"buyer_{txn['id'].lower()}@escrowzuno.co.ke"
        init_res = paystack_init(buyer_email, txn['buyer_pays'], txn['id'])
        if not init_res['success']:
            _last_push.pop(txn['id'], None)
            return err(init_res.get('error', 'Paystack payment initialization failed'), 502, 'PAYSTACK_ERROR')

        reference = init_res['reference']
        auth_url = init_res['authorization_url']

        # Attempt direct M-Pesa STK push via Paystack Charge
        charge_res = paystack_charge_mpesa(buyer_email, txn['buyer_pays'], pay_phone, txn['id'])

        cursor = mysql.connection.cursor()
        cursor.execute("UPDATE transactions SET mpesa_checkout_id = %s WHERE id = %s",
                       (reference, txn['id']))
        cursor.execute(
            "INSERT INTO mpesa_events (kind, reference, payload) VALUES ('PAYSTACK_INIT', %s, %s)",
            (reference, json.dumps({
                'transaction_id': txn['id'],
                'amount': int(txn['buyer_pays']),
                'phone': pay_phone,
                'email': buyer_email,
                'reference': reference,
                'charge_status': charge_res.get('status')
            }))
        )
        mysql.connection.commit()
        cursor.close()

        log_transaction_action(
            txn['id'], action='PAYSTACK_INITIATED', performed_by=actor,
            details=f"Ref: {reference}")

        instruction = 'Check your phone and enter your M-Pesa PIN, or use the checkout link to complete payment.'
        return jsonify({
            'message': 'Payment initiated via Paystack.',
            'transaction_id': txn['id'],
            'amount': int(txn['buyer_pays']),
            'reference': reference,
            'authorization_url': auth_url,
            'gateway': 'paystack',
            'instruction': instruction
        }), 200

    # ── SAFARICOM DARAJA STK PUSH (Default / Fallback) ────────
    result = initiate_stk_push(
        phone_number=pay_phone,
        amount=txn['buyer_pays'],
        transaction_id=txn['id'],
        description="Zuno escrow payment"
    )

    if not result['success']:
        _last_push.pop(txn['id'], None)      # nothing was sent, so let them try again straight away
        return err(result['message'], 502, 'MPESA_ERROR')

    checkout_id = result['checkout_request_id']
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE transactions SET mpesa_checkout_id = %s WHERE id = %s",
                   (checkout_id, txn['id']))
    # Remember EVERY checkout id for this transaction, so a late callback from an
    # earlier push (buyer tapped Pay twice) can still be matched and not lost.
    cursor.execute(
        "INSERT INTO mpesa_events (kind, reference, payload) VALUES ('STK_REQUEST', %s, %s)",
        (checkout_id, json.dumps({'transaction_id': txn['id'],
                                  'amount': int(txn['buyer_pays']),
                                  'phone': pay_phone})))
    mysql.connection.commit()
    cursor.close()

    log_transaction_action(
        txn['id'], action='STK_PUSH_SENT', performed_by=actor,
        details=f"Checkout ID: {checkout_id}")

    return jsonify({
        'message': result['message'],
        'transaction_id': txn['id'],
        'amount': int(txn['buyer_pays']),
        'instruction': 'Check your phone and enter your M-Pesa PIN to complete payment.'
    }), 200


def _find_txn_for_checkout(cursor, checkout_id):
    """Match a callback to its transaction via every checkout id we ever issued."""
    cursor.execute(
        "SELECT payload FROM mpesa_events WHERE kind = 'STK_REQUEST' AND reference = %s "
        "ORDER BY id DESC LIMIT 1", (checkout_id,))
    event = cursor.fetchone()
    txn_id = None
    if event:
        try:
            txn_id = json.loads(event['payload']).get('transaction_id')
        except (ValueError, TypeError, AttributeError):
            txn_id = None
    if txn_id:
        cursor.execute("SELECT * FROM transactions WHERE id = %s", (txn_id,))
        txn = cursor.fetchone()
        if txn:
            return txn
    cursor.execute("SELECT * FROM transactions WHERE mpesa_checkout_id = %s", (checkout_id,))
    return cursor.fetchone()


# ══════════════════════════════════════════════════════════════
# ENDPOINT 2 - M-PESA STK CALLBACK (Safaricom calls this)
# ══════════════════════════════════════════════════════════════

PUSH_COOLDOWN_SECONDS = 20
_last_push = {}    # transaction id -> time we last asked Safaricom to prompt the buyer
_last_query = {}   # transaction id -> time of last direct ask to Safaricom


def _reconcile_pending(txn):
    """
    The buyer is waiting and the callback has not arrived: ask Safaricom directly.
    Throttled to once per 10s per transaction. Only a definite PAID funds the deal.
    Returns the fresh transaction row if its state changed, else None.
    """
    checkout_id = txn.get('mpesa_checkout_id')
    if txn['status'] != 'PENDING' or not checkout_id:
        return None
    now = time.time()
    if now - _last_query.get(txn['id'], 0) < 10:
        return None
    _last_query[txn['id']] = now

    outcome = query_stk_status(checkout_id)
    if outcome['state'] == 'PAID':
        # We asked for exactly buyer_pays, so that is what Safaricom charged.
        ref = f"QRY-{checkout_id[-20:]}"
        fund_transaction(txn, ref, int(txn['buyer_pays']), source='STATUS_CHECK')
    elif outcome['state'] == 'FAILED':
        _store_event('STK_FAILED', txn['id'],
                     {'code': 'QUERY', 'reason': outcome['reason'][:200], 'checkout_id': checkout_id})
    else:
        return None
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (txn['id'],))
    fresh = cursor.fetchone()
    cursor.close()
    return fresh


@payments_bp.route('/hook/stk/<secret>', methods=['POST'])
def mpesa_callback(secret):
    """Safaricom reports the result of an STK Push. Always answers 200 once authenticated."""
    if not _secret_ok(secret):
        return jsonify({'error': 'Not found'}), 404

    data = request.get_json(silent=True)
    if not data:
        return jsonify(ACK), 200

    try:
        stk = data['Body']['stkCallback']
        result_code = int(stk['ResultCode'])
        checkout_id = stk['CheckoutRequestID']
    except (KeyError, TypeError, ValueError):
        _store_event('STK_CALLBACK_INVALID', None, data)
        return jsonify(ACK), 200

    _store_event('STK_CALLBACK', checkout_id, data)

    cursor = mysql.connection.cursor()
    txn = _find_txn_for_checkout(cursor, checkout_id)
    if not txn:
        cursor.close()
        log_security_event('MPESA_UNMATCHED_CALLBACK',
                           f"No transaction for checkout {checkout_id}")
        return jsonify(ACK), 200

    # ── Payment FAILED / CANCELLED by the buyer ───────────────
    if result_code != 0:
        cursor.close()
        _store_event('STK_FAILED', txn['id'],
                     {'code': result_code, 'reason': str(stk.get('ResultDesc', ''))[:200],
                      'checkout_id': checkout_id})
        log_transaction_action(
            txn['id'], action='PAYMENT_FAILED', performed_by='MPESA_CALLBACK',
            details=f"ResultCode: {result_code}, Reason: {stk.get('ResultDesc', '')}")
        return jsonify(ACK), 200

    # ── Payment SUCCEEDED: read what Safaricom says was paid ──
    items = (stk.get('CallbackMetadata') or {}).get('Item', [])
    metadata = {i.get('Name'): i.get('Value') for i in items}
    mpesa_ref = str(metadata.get('MpesaReceiptNumber', '')).strip()
    try:
        amount_paid = int(round(float(metadata.get('Amount', 0))))
    except (TypeError, ValueError):
        amount_paid = 0

    if not mpesa_ref:
        cursor.close()
        log_security_event('MPESA_CALLBACK_NO_RECEIPT', f"Checkout {checkout_id}")
        return jsonify(ACK), 200

    expected = int(txn['buyer_pays'])

    # Wrong amount: do NOT fund. Leave for manual reconciliation (money was taken).
    if amount_paid != expected:
        cursor.close()
        log_security_event(
            'MPESA_AMOUNT_MISMATCH',
            f"Txn {txn['id']} ref {mpesa_ref}: paid {amount_paid}, expected {expected}. "
            f"NEEDS MANUAL RECONCILIATION / REFUND.")
        log_transaction_action(
            txn['id'], action='PAYMENT_AMOUNT_MISMATCH', performed_by='MPESA_CALLBACK',
            details=f"Ref {mpesa_ref}: paid {amount_paid}, expected {expected}")
        return jsonify(ACK), 200

    cursor.close()
    fund_transaction(txn, mpesa_ref, amount_paid)
    return jsonify(ACK), 200


# ══════════════════════════════════════════════════════════════
# ENDPOINT 3 - B2C RESULT (payout result)
# ══════════════════════════════════════════════════════════════

def _find_payout(cursor, originator_id, conversation_id):
    cursor.execute("""
        SELECT * FROM payouts
        WHERE status = 'PROCESSING'
          AND ( (originator_conversation_id = %s AND %s <> '')
             OR (conversation_id = %s AND %s <> '') )
        LIMIT 1
    """, (originator_id or '', originator_id or '', conversation_id or '', conversation_id or ''))
    return cursor.fetchone()


@payments_bp.route('/hook/b2c/result/<secret>', methods=['POST'])
def b2c_result(secret):
    """Safaricom reports the final result of ONE payout. Only that payout is touched."""
    if not _secret_ok(secret):
        return jsonify({'error': 'Not found'}), 404

    data = request.get_json(silent=True)
    if not data:
        return jsonify(ACK), 200

    try:
        result = data['Result']
        result_code = int(result['ResultCode'])
        conversation_id = result.get('ConversationID', '')
        originator_id = result.get('OriginatorConversationID', '')
    except (KeyError, TypeError, ValueError):
        _store_event('B2C_RESULT_INVALID', None, data)
        return jsonify(ACK), 200

    _store_event('B2C_RESULT', originator_id or conversation_id, data)

    cursor = mysql.connection.cursor()
    payout = _find_payout(cursor, originator_id, conversation_id)

    if not payout:
        cursor.close()
        log_security_event('MPESA_UNMATCHED_B2C',
                           f"No PROCESSING payout for {originator_id}/{conversation_id}")
        return jsonify(ACK), 200

    if result_code == 0:
        params = {p.get('Key'): p.get('Value')
                  for p in (result.get('ResultParameters') or {}).get('ResultParameter', [])}
        receipt = str(params.get('TransactionReceipt', '') or result.get('TransactionID', ''))
        cursor.close()
        complete_payout(payout, receipt, 'MPESA_CALLBACK', statuses=('PROCESSING',))
    else:
        cursor.close()
        fail_payout(payout, result.get('ResultDesc', 'Unknown error'), 'MPESA_CALLBACK')

    return jsonify(ACK), 200


@payments_bp.route('/hook/b2c/timeout/<secret>', methods=['POST'])
def b2c_timeout(secret):
    """
    Safaricom could not process the payout request in time: it was NOT sent.
    Put it back in the queue a limited number of times, then hand it to a human.
    """
    if not _secret_ok(secret):
        return jsonify({'error': 'Not found'}), 404

    data = request.get_json(silent=True) or {}
    result = data.get('Result', data)
    originator_id = result.get('OriginatorConversationID', '')
    conversation_id = result.get('ConversationID', '')
    _store_event('B2C_TIMEOUT', originator_id or conversation_id, data)

    cursor = mysql.connection.cursor()
    payout = _find_payout(cursor, originator_id, conversation_id)
    if payout:
        new_status = 'PENDING' if payout['attempts'] < MAX_PAYOUT_ATTEMPTS else 'NEEDS_REVIEW'
        cursor.execute(
            "UPDATE payouts SET status = %s, failure_reason = 'Queue timeout' "
            "WHERE id = %s AND status = 'PROCESSING'", (new_status, payout['id']))
        mysql.connection.commit()
    cursor.close()
    return jsonify(ACK), 200


# ══════════════════════════════════════════════════════════════
# ENDPOINT 4 - CHECK PAYMENT STATUS
# ══════════════════════════════════════════════════════════════

def refresh_payment(txn, force=False):
    """The deal as it is now, after asking the gateway when it is still unpaid."""
    if txn['status'] != 'PENDING' or txn.get('is_test'):
        return txn
    if is_intasend_configured() or is_paystack_configured():
        return check_gateway(txn, force=force)
    return _reconcile_pending(txn) or txn


def last_payment_failure(transaction_id):
    """Why the newest payment request failed, or None. Lets the buyer's screen stop waiting."""
    cursor = mysql.connection.cursor()
    cursor.execute(
        "SELECT payload FROM mpesa_events WHERE kind = 'STK_FAILED' AND reference = %s "
        "ORDER BY id DESC LIMIT 1", (transaction_id,))
    failed = cursor.fetchone()
    cursor.execute(
        f"SELECT reference FROM mpesa_events WHERE kind IN {INIT_KINDS} "
        "AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.transaction_id')) = %s "
        "ORDER BY id DESC LIMIT 1", (transaction_id,))
    pushed = cursor.fetchone()
    cursor.close()
    if failed and pushed:
        try:
            info = json.loads(failed['payload'])
        except (ValueError, TypeError):
            info = {}
        # Only the newest request counts: an old one failing must not stop the buyer's new attempt
        if info.get('checkout_id') == pushed['reference']:
            return info.get('reason') or 'Payment was not completed.'
    return None


@payments_bp.route('/status/<transaction_id>', methods=['GET'])
@jwt_required()
def check_payment_status(transaction_id):
    """Buyer or seller of the transaction (or an admin) polls this after the STK push."""
    user = current_user()
    if not user:
        return err('Account not found or suspended', 401, 'UNAUTHENTICATED')

    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (transaction_id,))
    txn = cursor.fetchone()

    if not txn or party_role(txn, user) is None:
        cursor.close()
        # Same answer for "does not exist" and "not yours": no probing of IDs
        return err('Transaction not found', 404, 'NOT_FOUND')

    cursor.close()

    txn = refresh_payment(txn)
    last_failure = last_payment_failure(txn['id'])

    paid_states = ('FUNDED', 'IN_TRANSIT', 'DELIVERED', 'INSPECTION',
                   'COMPLETED', 'DISPUTED', 'RESOLVED', 'REFUNDED')
    return jsonify({
        'transaction_id': txn['id'],
        'status': txn['status'],
        'payment_reference': txn['payment_reference'],
        'funded_at': str(txn['funded_at']) if txn.get('funded_at') else None,
        'is_paid': txn['status'] in paid_states and txn['funded_at'] is not None,
        'last_failure': last_failure
    }), 200


# ══════════════════════════════════════════════════════════════
# ENDPOINT 5 - PAYSTACK WEBHOOK
# ══════════════════════════════════════════════════════════════

@payments_bp.route('/paystack/webhook', methods=['POST'])
def paystack_webhook():
    """
    Paystack webhook callback for confirming payments.
    Secured by HMAC SHA512 signature in 'x-paystack-signature'.
    """
    signature = request.headers.get('x-paystack-signature', '')
    if not paystack_verify_sig(request.data, signature):
        log_security_event('PAYSTACK_WEBHOOK_INVALID_SIG', 'Invalid Paystack webhook signature')
        return jsonify({'status': 'invalid signature'}), 400

    payload = request.get_json(silent=True)
    payload = payload if isinstance(payload, dict) else {}
    data = payload.get('data') if isinstance(payload.get('data'), dict) else {}
    reference = str(data.get('reference') or '')
    _store_event('PAYSTACK_WEBHOOK', reference or 'unknown', payload)

    if payload.get('event') == 'charge.success' and reference:
        metadata = data.get('metadata') if isinstance(data.get('metadata'), dict) else {}
        cursor = mysql.connection.cursor()
        txn = _find_txn(cursor, 'PAYSTACK_INIT', reference, metadata.get('transaction_id'))
        cursor.close()
        if txn:
            funding.apply_paystack_charge(txn, reference, {**data, 'status': 'success'}, 'PAYSTACK_WEBHOOK')
        else:
            log_security_event('PAYSTACK_TXN_NOT_FOUND', f"No txn found for ref {reference}")

    return jsonify({'status': 'success'}), 200


# ══════════════════════════════════════════════════════════════
# ENDPOINT 6 - INTASEND WEBHOOK
# ══════════════════════════════════════════════════════════════

@payments_bp.route('/intasend/webhook', methods=['POST'])
def intasend_webhook():
    """
    IntaSend tells us that something changed. Anyone can send a request here, so nothing in the
    body is believed: we take the id from it and ask IntaSend's own API what really happened.
    INTASEND_WEBHOOK_CHALLENGE, when set, is checked as well.
    """
    rate_limit_error = check_rate_limit(300, 1, scope='intasend_webhook')
    if rate_limit_error:
        return rate_limit_error
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({'status': 'ignored'}), 200
    valid_challenge, _ = intasend_verify_challenge(payload)
    if not valid_challenge:
        log_security_event('INTASEND_WEBHOOK_INVALID_CHALLENGE', 'Invalid IntaSend webhook challenge')
        return jsonify({'status': 'invalid challenge'}), 403

    invoice_id = str(payload.get('invoice_id') or '')[:100]
    tracking_id = str(payload.get('tracking_id') or payload.get('file_id') or '')[:100]
    topic = str(payload.get('topic') or '').lower()

    # ── A payout (Send Money) changed ─────────────────────────
    if tracking_id and ('send_money' in topic or 'reversal' in topic or not invoice_id):
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT * FROM payouts WHERE conversation_id = %s LIMIT 1", (tracking_id,))
        payout = cursor.fetchone()
        cursor.close()
        if payout:
            _store_event('INTASEND_WEBHOOK', tracking_id, payload)
            if payout['status'] != 'COMPLETED':
                refresh_from_intasend(payout, 'INTASEND_WEBHOOK')
        return jsonify({'status': 'success'}), 200

    if not invoice_id:
        return jsonify({'status': 'ignored'}), 200

    # ── A payment from a buyer changed ────────────────────────
    invoice = intasend_verify(invoice_id)
    if not invoice:
        # IntaSend may send it again; the worker also checks unpaid deals by itself.
        return jsonify({'status': 'unverified'}), 400
    _store_event('INTASEND_WEBHOOK', invoice_id, payload)

    cursor = mysql.connection.cursor()
    txn = _find_txn(cursor, 'INTASEND_INIT', invoice_id, invoice.get('api_ref'))
    cursor.close()
    if txn:
        funding.apply_intasend_invoice(txn, invoice_id, invoice, 'INTASEND_WEBHOOK')
    elif str(invoice.get('state') or '').upper() == 'COMPLETE':
        log_security_event('INTASEND_TXN_NOT_FOUND', f"No txn found for invoice {invoice_id}")

    return jsonify({'status': 'success'}), 200


def _find_txn(cursor, kind, reference, claimed_id):
    """The deal a payment belongs to: first by our own record of the request, then by its reference."""
    cursor.execute(
        "SELECT JSON_UNQUOTE(JSON_EXTRACT(payload, '$.transaction_id')) AS txn_id FROM mpesa_events "
        "WHERE kind = %s AND reference = %s ORDER BY id DESC LIMIT 1", (kind, reference))
    row = cursor.fetchone()
    txn_id = (row or {}).get('txn_id') or claimed_id
    if not txn_id:
        return None
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (str(txn_id),))
    return cursor.fetchone()
