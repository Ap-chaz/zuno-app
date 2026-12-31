# app/services/payouts.py
#
# What happens when we learn the result of ONE payout (seller release or buyer refund).
# Used by the worker, the IntaSend webhook, the admin panel and Safaricom's callback, so the
# person is always told and the audit log is always written, whichever way the news arrives.

from datetime import datetime

from app import mysql
from app.services.notify import notify_admins, notify_phone
from app.services.sms import send_funds_released_notification, send_refund_notification
from app.utils.helpers import log_security_event, log_transaction_action

SELLER_TYPES = ('SELLER_RELEASE', 'SPLIT_SELLER')


def complete_payout(payout, receipt, source, statuses=('PENDING', 'PROCESSING', 'NEEDS_REVIEW', 'FAILED')):
    """Mark as paid. Returns True only for the call that made the change."""
    receipt = str(receipt or '')[:50]
    marks = ','.join(['%s'] * len(statuses))
    cursor = mysql.connection.cursor()
    # conversation_id must still be the one we checked: a retry that started meanwhile is a new payout
    cursor.execute(f"""
        UPDATE payouts SET status = 'COMPLETED', mpesa_reference = %s, completed_at = %s,
               failure_reason = NULL
        WHERE id = %s AND status IN ({marks}) AND conversation_id <=> %s
    """, (receipt, datetime.now(), payout['id'], *statuses, payout.get('conversation_id')))
    changed = cursor.rowcount == 1
    mysql.connection.commit()
    cursor.close()
    if not changed:
        return False

    log_transaction_action(
        payout['transaction_id'], action='PAYOUT_COMPLETED', performed_by=source,
        details=f"{payout['payout_type']} Ksh {int(payout['amount']):,} ref {receipt}")
    related = f"payout:{payout['transaction_id']}"
    if payout['payout_type'] in SELLER_TYPES:
        send_funds_released_notification(payout['mpesa_number'], payout['amount'], receipt)
        notify_phone(payout['mpesa_number'], 'Money sent to your M-Pesa',
                     f"Ksh {int(payout['amount']):,} was paid out. Ref {receipt}.", 'transaction', related)
    else:
        send_refund_notification(payout['mpesa_number'], payout['amount'], 'your order')
        notify_phone(payout['mpesa_number'], 'Refund sent',
                     f"Ksh {int(payout['amount']):,} was refunded to your M-Pesa. Ref {receipt}.",
                     'transaction', related)
    return True


def fail_payout(payout, reason, source):
    """Mark as failed. An admin decides whether to try again; nothing is resent by itself."""
    reason = str(reason or 'Unknown error')[:500]
    cursor = mysql.connection.cursor()
    cursor.execute("""
        UPDATE payouts SET status = 'FAILED', failure_reason = %s
        WHERE id = %s AND status IN ('PROCESSING', 'NEEDS_REVIEW') AND conversation_id <=> %s
    """, (reason, payout['id'], payout.get('conversation_id')))
    changed = cursor.rowcount == 1
    mysql.connection.commit()
    cursor.close()
    if changed:
        payout_problem(payout, 'PAYOUT_FAILED', reason, source)
    return changed


def payout_problem(payout, event, reason, source):
    log_transaction_action(payout['transaction_id'], action=event, performed_by=source,
                           details=f"{payout['payout_type']}: {reason}")
    log_security_event(event, f"Payout {payout['id']} ({payout['transaction_id']}): {reason}")
    notify_admins('A payout needs your attention',
                  f"Ksh {int(payout['amount']):,} for deal {payout['transaction_id']}: {reason}",
                  payout['transaction_id'])


def refresh_from_intasend(payout, source):
    """
    Ask IntaSend what happened to a payout it accepted, and record it.
    Returns 'COMPLETED', 'FAILED', 'PENDING' or None when IntaSend did not answer.
    """
    from app.services.intasend import check_payout_status
    st = check_payout_status(payout.get('conversation_id'))
    if not st:
        return None
    if st['state'] == 'COMPLETED':
        complete_payout(payout, st['receipt'], source)
    elif st['state'] == 'FAILED':
        fail_payout(payout, st['reason'], source)
    return st['state']
