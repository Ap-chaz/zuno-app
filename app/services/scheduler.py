# app/services/scheduler.py
#
# Background jobs for Zuno.
#
# JOBS
#   auto_complete_expired_inspections  every 10 min  inspection window over -> release to seller
#   open_unconfirmed_deliveries        every hour    shipped, buyer never confirmed -> warn, start inspection
#   expire_old_contracts               every hour    seller never answered   -> EXPIRED
#   process_pending_payouts            every 2 min   send queued M-Pesa B2C payouts / refunds
#   recover_missed_payments            every 5 min   buyer paid but the webhook never arrived -> fund
#   flag_stuck_payouts                 every 15 min  payouts with no result   -> NEEDS_REVIEW
#   finish_identity_checks              every 15 min  ID check finished but its message never arrived
#   lift_expired_suspensions           every hour    suspended_until passed   -> account active again
#
# WHERE THEY RUN
# Run jobs in exactly ONE process. With `gunicorn --workers 2` every worker used to start
# its own scheduler, so every job ran twice. Now:
#   - the web service does NOT start jobs (RUN_SCHEDULER unset/false)
#   - a separate worker service runs `python worker.py`
# As a second safety net every job takes a MySQL named lock (GET_LOCK), so even
# if two schedulers ever run, only one executes a given job at a time.

import os
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.schedulers.blocking import BlockingScheduler

MAX_PAYOUT_ATTEMPTS = 3

# IntaSend's balance is too low because buyers' payments have not cleared yet: keep trying this
# often, for this long, before a person has to look at it.
BALANCE_RETRY_MINUTES = 15
BALANCE_WAIT_HOURS = 48
BALANCE_WAIT_REASON = 'Waiting for IntaSend balance to clear'

# Shipped, but the buyer never tapped "received": after this many days we start the
# inspection window for them. 0 turns this off.
AUTO_INSPECT_AFTER_SHIP_DAYS = int(os.getenv('AUTO_INSPECT_AFTER_SHIP_DAYS', 7))
# Longer than the normal window, because the buyer has not told us they have the item.
UNCONFIRMED_WINDOW_HOURS = int(os.getenv('UNCONFIRMED_WINDOW_HOURS', 48))


@contextmanager
def job_lock(name):
    """Yields True if this process got the named lock, False if another holds it."""
    from app import mysql
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT GET_LOCK(%s, 0) AS got", (f"zuno_job_{name}",))
    got = cursor.fetchone()['got'] == 1
    try:
        yield got
    finally:
        if got:
            cursor.execute("SELECT RELEASE_LOCK(%s)", (f"zuno_job_{name}",))
        cursor.close()


# ── 1. Auto-release after the inspection window ───────────────

def auto_complete_expired_inspections(app):
    """
    Buyer received the item, had INSPECTION_WINDOW_HOURS to approve or dispute,
    and did neither -> release to the seller. Goes through the same escrow
    service as a manual approval, so it cannot double-pay.
    """
    with app.app_context():
        from app import mysql
        from app.services.escrow import settle_transaction, RELEASE
        from app.services.payouts import tell_seller_payout_queued
        from app.services.sms import send_sms

        with job_lock('auto_complete') as got:
            if not got:
                return
            cursor = mysql.connection.cursor()
            cursor.execute("""
                SELECT t.id, t.buyer_phone, t.item_name, t.seller_receives,
                       u.phone_number AS seller_phone
                FROM transactions t
                JOIN users u ON u.id = t.seller_id
                WHERE t.status = 'INSPECTION' AND t.inspection_ends_at <= %s AND t.is_test = 0
                LIMIT 100
            """, (datetime.now(),))
            expired = cursor.fetchall()
            mysql.connection.commit()
            cursor.close()

            for txn in expired:
                result = settle_transaction(
                    txn['id'], RELEASE, ('INSPECTION',), triggered_by='SYSTEM:AUTO_COMPLETE')
                if not result.ok:
                    print(f"[SCHEDULER] skip {txn['id']}: {result.message}")
                    continue
                send_sms(txn['buyer_phone'],
                         f"Zuno: Your inspection window for '{txn['item_name']}' has ended. "
                         f"Funds were released to the seller. Transaction ID: {txn['id']}")
                tell_seller_payout_queued(txn['seller_phone'], txn['item_name'], txn['seller_receives'],
                                          txn['id'], confirmed=False)
                print(f"[SCHEDULER] Auto-completed {txn['id']}")


# ── 1b. Buyer never confirmed delivery ────────────────────────

def open_unconfirmed_deliveries(app):
    """
    Seller shipped, buyer never confirmed receipt -> without this the seller's money
    stays in escrow until somebody opens a dispute.

    This job NEVER releases money. It moves IN_TRANSIT -> INSPECTION and warns the
    buyer, who then has UNCONFIRMED_WINDOW_HOURS to approve or raise a dispute. If
    they stay silent, auto_complete_expired_inspections releases as usual.
    delivered_at stays NULL: nobody confirmed the delivery.
    """
    if AUTO_INSPECT_AFTER_SHIP_DAYS <= 0:
        return
    with app.app_context():
        from app import mysql
        from app.services.notify import notify_phone
        from app.services.sms import send_sms
        from app.services.webhooks import email_guest
        from app.utils.helpers import log_transaction_action

        with job_lock('unconfirmed_deliveries') as got:
            if not got:
                return
            now = datetime.now()
            cutoff = now - timedelta(days=AUTO_INSPECT_AFTER_SHIP_DAYS)
            ends = now + timedelta(hours=UNCONFIRMED_WINDOW_HOURS)
            cursor = mysql.connection.cursor()
            cursor.execute("""
                SELECT t.id, t.buyer_phone, t.item_name, u.phone_number AS seller_phone,
                       t.guest_buyer_email, t.guest_buyer_name, t.is_test
                FROM transactions t
                JOIN users u ON u.id = t.seller_id
                WHERE t.status = 'IN_TRANSIT' AND t.shipped_at <= %s AND t.is_test = 0
                ORDER BY t.shipped_at LIMIT 100
            """, (cutoff,))
            overdue = cursor.fetchall()
            mysql.connection.commit()

            for txn in overdue:
                # Guarded by status: a dispute or confirmation a moment ago wins.
                cursor.execute("""
                    UPDATE transactions SET status = 'INSPECTION',
                           inspection_starts_at = %s, inspection_ends_at = %s
                    WHERE id = %s AND status = 'IN_TRANSIT'
                """, (now, ends, txn['id']))
                changed = cursor.rowcount == 1
                mysql.connection.commit()
                if not changed:
                    continue

                deadline = ends.strftime('%d %b %Y %H:%M')
                log_transaction_action(
                    txn['id'], action='STATUS_CHANGED', performed_by='SYSTEM:UNCONFIRMED_DELIVERY',
                    old_value='IN_TRANSIT', new_value='INSPECTION',
                    details=f"No confirmation {AUTO_INSPECT_AFTER_SHIP_DAYS} days after shipping. "
                            f"Window ends at {ends}")
                send_sms(txn['buyer_phone'],
                         f"Zuno: Did you get '{txn['item_name']}'? If it has not arrived or "
                         f"something is wrong, raise a dispute before {deadline}. "
                         f"After that the seller is paid. Transaction ID: {txn['id']}")
                email_guest(txn, 'Has your order arrived?',
                            f"If '{txn['item_name']}' has not arrived or something is wrong, open your private "
                            f"link and report it before {deadline}. After that the seller is paid.")
                notify_phone(txn['buyer_phone'], 'Has your item arrived?',
                             f"If '{txn['item_name']}' has not arrived or something is wrong, raise a "
                             f"dispute before {deadline}. After that the seller is paid.",
                             'transaction', txn['id'])
                send_sms(txn['seller_phone'],
                         f"Zuno: The buyer has not confirmed receiving '{txn['item_name']}'. "
                         f"We have asked them to check. If they report no problem by {deadline}, "
                         f"you will be paid. Transaction ID: {txn['id']}")
                print(f"[SCHEDULER] Inspection opened for unconfirmed delivery {txn['id']}")
            cursor.close()


# ── 2. Expire unanswered contracts ────────────────────────────

def expire_old_contracts(app):
    with app.app_context():
        from app import mysql
        from app.services.sms import send_sms

        with job_lock('expire_contracts') as got:
            if not got:
                return
            cursor = mysql.connection.cursor()
            cursor.execute("""
                SELECT id, buyer_phone, item_name FROM deal_contracts
                WHERE status = 'SELLER_REVIEWING' AND expires_at <= %s
            """, (datetime.now(),))
            expired = cursor.fetchall()

            for contract in expired:
                cursor.execute("""
                    UPDATE deal_contracts SET status = 'EXPIRED'
                    WHERE id = %s AND status = 'SELLER_REVIEWING'
                """, (contract['id'],))
                changed = cursor.rowcount == 1
                mysql.connection.commit()
                if changed:
                    send_sms(contract['buyer_phone'],
                             f"Zuno: Your deal request for '{contract['item_name']}' expired "
                             f"because the seller did not respond in time. "
                             f"Contract ID: {contract['id']}")
            cursor.close()


# ── 3. Send queued payouts ────────────────────────────────────

def _wait_for_balance(cursor, payout, message):
    """
    IntaSend refused the payout because our balance is too low, so nothing was sent. It stays
    PENDING and does not use up an attempt. After BALANCE_WAIT_HOURS an admin takes over.
    """
    from app.services.notify import notify_admins
    from app.services.payouts import payout_problem
    now = datetime.now()
    since = payout['balance_wait_since'] or now
    if now - since >= timedelta(hours=BALANCE_WAIT_HOURS):
        reason = (f"IntaSend balance was still too low after {BALANCE_WAIT_HOURS} hours. "
                  f"Check the IntaSend wallet, then try again. ({message})")[:500]
        cursor.execute(
            "UPDATE payouts SET status = 'FAILED', failure_reason = %s, balance_wait_since = NULL "
            "WHERE id = %s AND status = 'PROCESSING'", (reason, payout['id']))
        payout_problem(payout, 'PAYOUT_FAILED', reason, 'WORKER')
        print(f"[PAYOUT FAILED] #{payout['id']}: {reason}")
        return
    cursor.execute("""
        UPDATE payouts SET status = 'PENDING', failure_reason = %s, attempts = attempts - 1,
               balance_wait_since = %s, next_retry_at = %s
        WHERE id = %s AND status = 'PROCESSING'
    """, (BALANCE_WAIT_REASON, since, now + timedelta(minutes=BALANCE_RETRY_MINUTES), payout['id']))
    if not payout['balance_wait_since']:    # say it once, not every 15 minutes
        notify_admins('A payout is waiting for the IntaSend balance',
                      f"Ksh {int(payout['amount']):,} for deal {payout['transaction_id']}. ZUNO tries again "
                      f"every {BALANCE_RETRY_MINUTES} minutes for up to {BALANCE_WAIT_HOURS} hours.",
                      payout['transaction_id'])
    print(f"[PAYOUT] #{payout['id']} waiting for IntaSend balance: {message}")


def process_pending_payouts(app):
    """
    Claims each PENDING payout atomically (PENDING -> PROCESSING), saves a fresh
    OriginatorConversationID and sends it to the phone stored ON THE PAYOUT ROW
    (seller for releases, buyer for refunds).
    """
    with app.app_context():
        from app import mysql
        from app.services.mpesa import send_b2c_payment as mpesa_b2c
        from app.services.intasend import is_intasend_configured, send_b2c_payment as intasend_b2c
        from app.services.payouts import payout_problem, refresh_from_intasend

        with job_lock('payouts') as got:
            if not got:
                return
            cursor = mysql.connection.cursor()
            if is_intasend_configured():
                # NEEDS_REVIEW is included: IntaSend sometimes answers hours later, and until it
                # does an admin might send the same money again.
                cursor.execute("""
                    SELECT * FROM payouts
                    WHERE status IN ('PROCESSING', 'NEEDS_REVIEW') AND conversation_id IS NOT NULL
                      AND processing_started_at > %s
                    ORDER BY status = 'NEEDS_REVIEW', id LIMIT 30
                """, (datetime.now() - timedelta(days=14),))
                for payout in cursor.fetchall():
                    state = refresh_from_intasend(payout, 'WORKER')
                    if state in ('COMPLETED', 'FAILED'):
                        print(f"[PAYOUT] #{payout['id']} confirmed {state}")
                mysql.connection.commit()

            # Recover payouts that crashed before contacting any gateway. The originator id is saved
            # right before we contact one, so a row that has it MAY have been paid: never resend it.
            # flag_stuck_payouts hands those to an admin.
            cursor.execute("""
                UPDATE payouts SET status = 'PENDING'
                WHERE status = 'PROCESSING' AND conversation_id IS NULL
                  AND originator_conversation_id IS NULL AND processing_started_at < %s
            """, (datetime.now() - timedelta(minutes=1),))
            mysql.connection.commit()

            cursor.execute(
                "SELECT id FROM payouts WHERE status = 'PENDING' "
                "AND (next_retry_at IS NULL OR next_retry_at <= %s) ORDER BY id LIMIT 20",
                (datetime.now(),))
            ids = [r['id'] for r in cursor.fetchall()]
            mysql.connection.commit()

            for payout_id in ids:
                originator_id = str(uuid.uuid4())
                cursor.execute("""
                    UPDATE payouts SET
                        status = 'PROCESSING',
                        attempts = attempts + 1,
                        processing_started_at = %s,
                        originator_conversation_id = NULL,
                        conversation_id = NULL,
                        next_retry_at = NULL
                    WHERE id = %s AND status = 'PENDING'
                """, (datetime.now(), payout_id))
                claimed = cursor.rowcount == 1
                mysql.connection.commit()
                if not claimed:
                    continue

                cursor.execute("SELECT * FROM payouts WHERE id = %s", (payout_id,))
                payout = cursor.fetchone()
                cursor.execute("""
                    SELECT t.item_name,
                           COALESCE(NULLIF(t.buyer_name, ''), b.full_name) AS buyer_name,
                           s.full_name AS seller_name
                    FROM transactions t
                    LEFT JOIN users b ON b.id = t.buyer_user_id
                    LEFT JOIN users s ON s.id = t.seller_id
                    WHERE t.id = %s
                """, (payout['transaction_id'],))
                txn_info = cursor.fetchone() or {}
                mysql.connection.commit()

                buyer_name = (txn_info.get('buyer_name') or 'Buyer').strip()
                seller_name = (txn_info.get('seller_name') or 'Zuno Seller').strip()
                if payout['payout_type'] == 'BUYER_REFUND':
                    remarks = f"Zuno Refund {payout['transaction_id']}"[:28]
                    recipient_name = buyer_name
                else:
                    remarks = f"Zuno: {buyer_name}"[:28]
                    recipient_name = seller_name

                # From here on the money may leave, so this must be saved first (see the recovery above)
                cursor.execute("UPDATE payouts SET originator_conversation_id = %s "
                               "WHERE id = %s AND status = 'PROCESSING'", (originator_id, payout_id))
                safe_to_send = cursor.rowcount == 1
                mysql.connection.commit()
                if not safe_to_send:
                    continue

                if is_intasend_configured():
                    result = intasend_b2c(
                        phone_number=payout['mpesa_number'],
                        amount_kes=payout['amount'],
                        transaction_id=payout['transaction_id'],
                        remarks=remarks,
                        idempotency_key=originator_id,
                        recipient_name=recipient_name)
                else:
                    result = mpesa_b2c(
                        phone_number=payout['mpesa_number'],
                        amount=payout['amount'],
                        transaction_id=payout['transaction_id'],
                        remarks=remarks,
                        originator_conversation_id=originator_id)

                if result['success']:
                    cursor.execute("""
                        UPDATE payouts SET conversation_id = %s,
                               originator_conversation_id = COALESCE(%s, originator_conversation_id)
                        WHERE id = %s
                    """, (result.get('conversation_id'),
                          result.get('originator_conversation_id'), payout_id))
                    print(f"[PAYOUT] #{payout_id} accepted by M-Pesa "
                          f"({payout['payout_type']} Ksh {int(payout['amount']):,})")
                elif result.get('insufficient_balance'):
                    _wait_for_balance(cursor, payout, result['message'])
                elif result.get('retryable') and payout['attempts'] < MAX_PAYOUT_ATTEMPTS:
                    cursor.execute(
                        "UPDATE payouts SET status = 'PENDING', failure_reason = %s WHERE id = %s",
                        (result['message'][:500], payout_id))
                    print(f"[PAYOUT] #{payout_id} will retry: {result['message']}")
                elif result.get('uncertain') or result.get('retryable'):
                    # We cannot be sure it was NOT sent: never auto-retry, a human checks M-Pesa.
                    cursor.execute(
                        "UPDATE payouts SET status = 'NEEDS_REVIEW', failure_reason = %s WHERE id = %s",
                        (result['message'][:500], payout_id))
                    payout_problem(payout, 'PAYOUT_NEEDS_REVIEW', result['message'], 'WORKER')
                    print(f"[PAYOUT] #{payout_id} NEEDS REVIEW: {result['message']}")
                else:
                    cursor.execute(
                        "UPDATE payouts SET status = 'FAILED', failure_reason = %s WHERE id = %s",
                        (result['message'][:500], payout_id))
                    payout_problem(payout, 'PAYOUT_FAILED', result['message'], 'WORKER')
                    print(f"[PAYOUT FAILED] #{payout_id}: {result['message']}")
                mysql.connection.commit()
            cursor.close()


# ── 3b. Payments whose webhook never arrived ──────────────────

def recover_missed_payments(app):
    """
    A buyer can pay, close the page, and the gateway's webhook can get lost. Without this the
    money sits with the gateway and the deal stays unpaid. Cancelled deals are checked too, so a
    payment that landed after the cancellation is reported for a refund instead of vanishing.
    """
    with app.app_context():
        from app import mysql
        from app.services.funding import check_gateway
        from app.services.intasend import is_intasend_configured
        from app.services.paystack import is_paystack_configured
        if not (is_intasend_configured() or is_paystack_configured()):
            return
        with job_lock('missed_payments') as got:
            if not got:
                return
            now = datetime.now()
            cursor = mysql.connection.cursor()
            cursor.execute("""
                SELECT t.* FROM transactions t
                JOIN (SELECT JSON_UNQUOTE(JSON_EXTRACT(payload, '$.transaction_id')) AS txn_id,
                             MAX(id) AS last_id
                      FROM mpesa_events
                      WHERE kind IN ('INTASEND_INIT', 'PAYSTACK_INIT') AND created_at > NOW() - INTERVAL 24 HOUR
                      GROUP BY txn_id) e ON e.txn_id = t.id
                WHERE t.status = 'PENDING' OR (t.status = 'CANCELLED' AND t.cancelled_at > %s)
                ORDER BY e.last_id DESC LIMIT 40
            """, (now - timedelta(hours=2),))
            waiting = cursor.fetchall()
            mysql.connection.commit()
            cursor.close()
            for txn in waiting:
                fresh = check_gateway(txn, force=True, source='WORKER')
                if fresh['status'] == 'FUNDED' and txn['status'] == 'PENDING':
                    print(f"[SCHEDULER] Recovered a missed payment for {txn['id']}")


# ── 4. Payouts that never got a result ────────────────────────

def flag_stuck_payouts(app):
    """
    PROCESSING for too long means we crashed mid-send or Safaricom never called back.
    We do NOT auto-resend (that could pay twice). A human checks the M-Pesa
    statement, then retries from the admin panel.
    """
    with app.app_context():
        from app import mysql
        with job_lock('stuck_payouts') as got:
            if not got:
                return
            cursor = mysql.connection.cursor()
            cursor.execute("""
                UPDATE payouts SET status = 'NEEDS_REVIEW',
                       failure_reason = 'No result from M-Pesa - check statement before retrying'
                WHERE status = 'PROCESSING'
                  AND ( (conversation_id IS NULL AND processing_started_at < %s)
                     OR (processing_started_at < %s) )
            """, (datetime.now() - timedelta(minutes=15), datetime.now() - timedelta(hours=6)))
            n = cursor.rowcount
            mysql.connection.commit()
            cursor.close()
            if n:
                from app.services.notify import notify_admins
                notify_admins('Payouts need your attention',
                              f"{n} payout(s) have had no answer from M-Pesa. Check the statement before retrying.")
                print(f"[SCHEDULER] {n} payout(s) moved to NEEDS_REVIEW")


# ── 5. Lift finished suspensions ──────────────────────────────

def lift_expired_suspensions(app):
    with app.app_context():
        from app import mysql
        with job_lock('suspensions') as got:
            if not got:
                return
            cursor = mysql.connection.cursor()
            cursor.execute("""
                UPDATE users SET is_active = TRUE, suspension_reason = NULL, suspended_until = NULL
                WHERE is_active = FALSE AND suspended_until IS NOT NULL AND suspended_until <= %s
            """, (datetime.now(),))
            mysql.connection.commit()
            cursor.close()


# ── 6. Tell stores' servers what happened to their orders ─────

def send_webhooks(app):
    with app.app_context():
        with job_lock('webhooks') as got:
            if got:
                from app.services.webhooks import deliver_due
                deliver_due()


# ── 7. Finish ID checks whose result never reached us ─────────

def finish_identity_checks(app):
    with app.app_context():
        with job_lock('identity') as got:
            if got:
                from app.services.identity import check_open_sessions
                check_open_sessions()


# ── Wiring ────────────────────────────────────────────────────

def _add_jobs(scheduler, app):
    scheduler.add_job(auto_complete_expired_inspections, args=[app], trigger='interval',
                      minutes=10, id='auto_complete_inspections', replace_existing=True)
    scheduler.add_job(open_unconfirmed_deliveries, args=[app], trigger='interval',
                      hours=1, id='open_unconfirmed_deliveries', replace_existing=True)
    scheduler.add_job(expire_old_contracts, args=[app], trigger='interval',
                      hours=1, id='expire_contracts', replace_existing=True)
    scheduler.add_job(process_pending_payouts, args=[app], trigger='interval',
                      minutes=2, id='process_payouts', replace_existing=True)
    scheduler.add_job(recover_missed_payments, args=[app], trigger='interval',
                      minutes=5, id='recover_missed_payments', replace_existing=True)
    scheduler.add_job(send_webhooks, args=[app], trigger='interval',
                      seconds=20, id='send_webhooks', replace_existing=True)
    scheduler.add_job(finish_identity_checks, args=[app], trigger='interval',
                      minutes=15, id='finish_identity_checks', replace_existing=True)
    scheduler.add_job(flag_stuck_payouts, args=[app], trigger='interval',
                      minutes=15, id='flag_stuck_payouts', replace_existing=True)
    scheduler.add_job(lift_expired_suspensions, args=[app], trigger='interval',
                      hours=1, id='lift_suspensions', replace_existing=True)


def start_scheduler(app):
    """Single-process/dev mode: background scheduler inside the web process."""
    scheduler = BackgroundScheduler()
    _add_jobs(scheduler, app)
    scheduler.start()
    print("[SCHEDULER] Background jobs started (in-process)")
    return scheduler


def run_blocking(app):
    """Worker mode: `python worker.py` runs the jobs in their own process."""
    scheduler = BlockingScheduler()
    _add_jobs(scheduler, app)
    print("[SCHEDULER] Worker started")
    scheduler.start()
