# app/services/webhooks.py
#
# Telling the outside world about a store order:
#   1. the store's server, with a signed message (webhook)
#   2. the shopper, who has no ZUNO account, with an email that carries their own private link
#
# emit() only writes the message down. The worker sends it, tries again when the store's server
# is down, and keeps the result so the seller can see it. A store being offline can never slow
# down or break a payment.

import hashlib
import hmac
import ipaddress
import json
import os
import secrets
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from urllib.parse import urlsplit

import certifi
import urllib3

from app import mysql
from app.utils.security import _signing_secret

EVENTS = {
    'escrow.funded': ('Your payment is safe', "We are holding your money for '{item}'. {seller} can now send it. "
                      "Use your private link to follow the order, confirm delivery or report a problem."),
    'escrow.shipped': ('Your order is on its way', "{seller} has sent '{item}'. When it arrives, open your private "
                       "link to check it and release the money, or to report a problem."),
    'escrow.completed': ('Your order is complete', "The money for '{item}' is going to {seller}. Thank you for paying safely."),
    'escrow.disputed': ('We are looking into your order', "The money for '{item}' is frozen while we look into the "
                        "problem. Reply to this email with photos or anything else that helps."),
    'escrow.refunded': ('Your refund is on its way', "The money for '{item}' is going back to your M-Pesa number."),
}
RETRY_MINUTES = (1, 5, 30, 120, 720)    # then we give up


# ── The shopper's private link ────────────────────────────────

def guest_signature(transaction_id):
    """
    Whoever holds this can release the money, so it is only ever emailed to the shopper. It is
    never put in an API answer or a webhook: the store must not be able to approve its own order.
    """
    return hmac.new(_signing_secret().encode(), f"guest-deal:{transaction_id}".encode(),
                    hashlib.sha256).hexdigest()[:40]


def guest_signature_ok(transaction_id, provided):
    return bool(provided) and hmac.compare_digest(guest_signature(transaction_id), str(provided))


def guest_link(transaction_id):
    base = os.getenv('FRONTEND_URL', 'http://localhost:3000').rstrip('/')
    return f"{base}/deal/{transaction_id}?sig={guest_signature(transaction_id)}"


def is_guest(txn):
    return bool(txn.get('guest_buyer_email'))


def email_guest(txn, title, body):
    """Email the shopper. Test orders send nothing: a test key must not be a way to email strangers."""
    if not is_guest(txn) or txn.get('is_test'):
        return
    from app.services.email import send_guest_email
    send_guest_email(txn['guest_buyer_email'], txn.get('guest_buyer_name'), title, body,
                     guest_link(txn['id']))


# ── Writing messages down ─────────────────────────────────────

def emit(event, transaction_id):
    """Something happened to a deal. Does nothing unless it came from a store. Never raises."""
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("""
            SELECT t.*, k.webhook_url, k.mode, s.id AS session_id,
                   COALESCE(u.business_name, u.full_name) AS seller_name
            FROM transactions t
            JOIN merchant_api_keys k ON k.id = t.merchant_key_id
            JOIN users u ON u.id = t.seller_id
            LEFT JOIN checkout_sessions s ON s.transaction_id = t.id
            WHERE t.id = %s
        """, (transaction_id,))
        txn = cursor.fetchone()
        if not txn:
            mysql.connection.commit()
            cursor.close()
            return
        if txn['webhook_url']:
            event_id = f"evt_{secrets.token_hex(12)}"
            payload = json.dumps({
                'id': event_id,
                'type': event,
                'mode': txn['mode'],
                'created': int(time.time()),
                'data': {
                    'transaction_id': txn['id'],
                    'session_id': txn['session_id'],
                    'api_ref': txn['api_ref'],
                    'status': txn['status'],
                    'item_name': txn['item_name'],
                    'currency': 'KES',
                    'amount': int(txn['amount']),
                    'buyer_pays': int(txn['buyer_pays']),
                    'seller_receives': int(txn['seller_receives']),
                    'tracking_number': txn['tracking_number'],
                    'courier_name': txn['courier_name'],
                },
            })
            cursor.execute("""
                INSERT INTO webhook_deliveries (merchant_key_id, event_id, event, transaction_id,
                                                payload, next_attempt_at)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, (txn['merchant_key_id'], event_id, event, txn['id'], payload,
                  datetime.now().replace(microsecond=0)))   # MySQL rounds up, which would delay it
        mysql.connection.commit()
        cursor.close()
        title, body = EVENTS[event]
        email_guest(txn, title, body.format(item=txn['item_name'], seller=txn['seller_name']))
    except Exception as e:
        print(f"[WEBHOOK] could not record {event} for {transaction_id}: {e}")


# ── Sending ───────────────────────────────────────────────────

def sign_payload(secret, timestamp, body):
    """X-Zuno-Signature: t=<timestamp>,v1=<this>. The time is signed too, so old messages can be refused."""
    return hmac.new(secret.encode(), f"{timestamp}.{body}".encode(), hashlib.sha256).hexdigest()


def check_public_url(url):
    """Returns the cleaned address or raises ValueError. The network check happens again on every send."""
    url = str(url or '').strip()
    parts = urlsplit(url)
    try:
        port = parts.port
    except ValueError:
        port = -1
    if parts.scheme != 'https' or not parts.hostname or '.' not in parts.hostname \
            or parts.username or port not in (None, 443) or len(url) > 500 \
            or any(c.isspace() or c in '<>"\'\\' for c in url):
        raise ValueError('Enter a full web address that starts with https://')
    try:
        ipaddress.ip_address(parts.hostname)
    except ValueError:
        return url
    raise ValueError('Use a website name, not a number address.')


def _public_ip(host):
    """
    An address on the open internet, or ValueError. Without this a seller could point their webhook
    at our own private network and use our server to look inside it.
    """
    found = {a[4][0] for a in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    for ip in found:
        if not ipaddress.ip_address(ip).is_global:
            raise ValueError('That address is not on the public internet.')
    return sorted(found, key=lambda ip: ':' in ip)[0]


def post_json(url, body, headers):
    """POST and return the status code. Goes to the exact IP we checked, and follows no redirects."""
    parts = urlsplit(check_public_url(url))
    host = parts.hostname
    pool = urllib3.HTTPSConnectionPool(
        _public_ip(host), 443, server_hostname=host, assert_hostname=host,
        cert_reqs='CERT_REQUIRED', ca_certs=certifi.where(), retries=False,
        timeout=urllib3.Timeout(connect=5, read=8))
    try:
        path = (parts.path or '/') + (f"?{parts.query}" if parts.query else '')
        resp = pool.request('POST', path, body=body.encode(), headers={**headers, 'Host': host},
                            redirect=False, preload_content=False)
        resp.close()
        return resp.status
    finally:
        pool.close()


def _send(row):
    now = int(time.time())
    headers = {
        'Content-Type': 'application/json',
        'User-Agent': 'Zuno-Webhooks/1',
        'X-Zuno-Event': row['event'],
        'X-Zuno-Signature': f"t={now},v1={sign_payload(row['webhook_secret'], now, row['payload'])}",
    }
    try:
        code = post_json(row['webhook_url'], row['payload'], headers)
        return code, None if 200 <= code < 300 else f"Your server answered {code}"
    except ValueError as e:
        return None, str(e)[:250]
    except Exception as e:
        return None, f"Could not reach your server ({type(e).__name__})"


def deliver_due(limit=40):
    """Send everything that is due. Called by the worker, one run at a time. Returns how many got through."""
    cursor = mysql.connection.cursor()
    cursor.execute("""
        SELECT d.id, d.event, d.payload, d.attempts, k.webhook_url, k.webhook_secret
        FROM webhook_deliveries d JOIN merchant_api_keys k ON k.id = d.merchant_key_id
        WHERE d.status = 'PENDING' AND d.next_attempt_at <= %s ORDER BY d.id LIMIT %s
    """, (datetime.now(), limit))
    due = cursor.fetchall()
    mysql.connection.commit()
    if not due:
        cursor.close()
        return 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(_send, due))
    delivered = 0
    for row, (code, problem) in zip(due, results):
        attempts = row['attempts'] + 1
        if not problem:
            status, delivered = 'DELIVERED', delivered + 1
        else:
            status = 'FAILED' if attempts > len(RETRY_MINUTES) else 'PENDING'
        wait = RETRY_MINUTES[min(attempts, len(RETRY_MINUTES)) - 1]
        cursor.execute("""
            UPDATE webhook_deliveries SET status = %s, attempts = %s, response_code = %s,
                   last_error = %s, next_attempt_at = %s WHERE id = %s
        """, (status, attempts, code, problem, datetime.now() + timedelta(minutes=wait), row['id']))
    mysql.connection.commit()
    cursor.close()
    return delivered
