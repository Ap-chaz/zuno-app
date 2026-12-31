# app/routes/merchant.py
#
# ZUNO checkout on a seller's own website.
#
# A) The seller, signed in, manages keys:            /api/seller/developers/keys
# B) The store (its page or its server) with a key:  POST /api/v1/checkout/sessions
#                                                    POST /api/v1/deals/<id>/ship
# C) The shopper, on our checkout page:              /api/v1/checkout/sessions/<id>[/pay|/status]
# D) The shopper, later, with their emailed link:    /api/v1/deals/<id>[/confirm|/approve|/dispute]
#
# Two kinds of key:
#   public (zuno_pk_...)  sits in the page, so anyone can read it. It can only open a checkout.
#   secret (zuno_sk_...)  stays on the store's server. We keep only its SHA-256.
# Test keys never touch money: payments are pretended and nothing is ever paid out.

import hashlib
import os
import secrets
from datetime import datetime, timedelta
from urllib.parse import urlsplit

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required

from app import mysql
from app.routes.disputes import DISPUTE_CATEGORIES, open_dispute
from app.routes.payments import last_payment_failure, refresh_payment, send_payment_prompt
from app.routes.transactions import release_deal, ship_deal, start_inspection
from app.services.funding import fund_transaction
from app.services.webhooks import check_public_url, guest_link, guest_signature_ok
from app.utils.auth import current_user
from app.utils.errors import err
from app.utils.helpers import (
    calculate_fees, generate_transaction_id, log_transaction_action, tier_limit)
from app.utils.security import check_rate_limit, client_ip, is_rate_limited
from app.utils.validators import normalize_phone, same_phone, valid_email, validate_amount

developers_bp = Blueprint('developers', __name__)
checkout_bp = Blueprint('checkout', __name__)

SESSION_HOURS = 24
MAX_KEYS = 10
# With a test key this number behaves like a buyer who cancels, so stores can try that too
TEST_DECLINE_PHONE = '+254700000001'


# ══════════════════════════════════════════════════════════════
# A) KEYS
# ══════════════════════════════════════════════════════════════

def _hash(secret_key):
    return hashlib.sha256(secret_key.encode()).hexdigest()


def _seller():
    user = current_user()
    if not user:
        return None, err('Account not found or suspended', 401, 'UNAUTHENTICATED')
    if user['role'] != 'seller':
        return None, err('Only sellers can use the developer tools.', 403, 'FORBIDDEN')
    return user, None


def _clean_origins(value):
    """["https://shop.co.ke"] -> stored text. Raises ValueError."""
    if value in (None, '', []):
        return None
    if not isinstance(value, list) or len(value) > 20:
        raise ValueError('List up to 20 website addresses.')
    out = []
    for item in value:
        parts = urlsplit(str(item or '').strip().rstrip('/'))
        local = parts.hostname in ('localhost', '127.0.0.1')
        if parts.scheme not in (('http', 'https') if local else ('https',)) or not parts.hostname \
                or parts.path or parts.query or parts.username or ',' in parts.netloc:
            raise ValueError('Write each website like https://myshop.co.ke, with nothing after it.')
        out.append(f"{parts.scheme}://{parts.netloc.lower()}")
    return ','.join(dict.fromkeys(out))


def _key_out(k):
    return {
        'id': k['id'], 'label': k['label'], 'mode': k['mode'], 'public_key': k['public_key'],
        'secret_key_prefix': k['secret_key_prefix'], 'webhook_url': k['webhook_url'],
        'webhook_secret_prefix': k['webhook_secret'][:10],
        'allowed_origins': [o for o in (k['allowed_origins'] or '').split(',') if o],
        'is_active': bool(k['is_active']), 'created_at': k['created_at'].isoformat(),
    }


@developers_bp.route('/keys', methods=['GET'])
@jwt_required()
def list_keys():
    user, problem = _seller()
    if problem:
        return problem
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM merchant_api_keys WHERE seller_id = %s ORDER BY is_active DESC, id DESC",
                   (user['id'],))
    keys = cursor.fetchall()
    cursor.execute("""
        SELECT d.id, d.event, d.transaction_id, d.status, d.attempts, d.response_code, d.last_error,
               d.created_at, k.mode
        FROM webhook_deliveries d JOIN merchant_api_keys k ON k.id = d.merchant_key_id
        WHERE k.seller_id = %s ORDER BY d.id DESC LIMIT 25
    """, (user['id'],))
    logs = cursor.fetchall()
    cursor.close()
    for row in logs:
        row['created_at'] = row['created_at'].isoformat()
    return jsonify({'keys': [_key_out(k) for k in keys], 'webhook_logs': logs,
                    'can_go_live': user['verification_status'] == 'VERIFIED'}), 200


@developers_bp.route('/keys', methods=['POST'])
@jwt_required()
def create_key():
    """Body: { "mode": "test"|"live", "label": "My shop", "webhook_url"?, "allowed_origins"? }"""
    rate_limit_error = check_rate_limit(10, 10, scope='create_api_key')
    if rate_limit_error:
        return rate_limit_error
    user, problem = _seller()
    if problem:
        return problem
    data = request.get_json(silent=True) or {}
    mode = data.get('mode')
    if mode not in ('test', 'live'):
        return err('mode must be test or live', 400, 'VALIDATION_ERROR')
    if mode == 'live' and user['verification_status'] != 'VERIFIED':
        return err('Verify your identity before you take real payments.', 403, 'KYC_REQUIRED')
    try:
        webhook = check_public_url(data['webhook_url']) if data.get('webhook_url') else None
        origins = _clean_origins(data.get('allowed_origins'))
    except ValueError as e:
        return err(str(e), 400, 'VALIDATION_ERROR')

    public_key = f"zuno_pk_{mode}_{secrets.token_urlsafe(24)}"
    secret_key = f"zuno_sk_{mode}_{secrets.token_urlsafe(32)}"
    webhook_secret = f"whsec_{secrets.token_urlsafe(32)}"
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT COUNT(*) AS n FROM merchant_api_keys WHERE seller_id = %s AND is_active = 1",
                   (user['id'],))
    if cursor.fetchone()['n'] >= MAX_KEYS:
        cursor.close()
        return err(f"You can have {MAX_KEYS} working keys. Turn one off first.", 400, 'TOO_MANY_KEYS')
    cursor.execute("""
        INSERT INTO merchant_api_keys (seller_id, label, mode, public_key, secret_key_hash,
            secret_key_prefix, webhook_url, webhook_secret, allowed_origins)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
    """, (user['id'], str(data.get('label') or '').strip()[:80] or 'My website', mode, public_key,
          _hash(secret_key), secret_key[:18], webhook, webhook_secret, origins))
    key_id = cursor.lastrowid
    mysql.connection.commit()
    cursor.execute("SELECT * FROM merchant_api_keys WHERE id = %s", (key_id,))
    row = cursor.fetchone()
    cursor.close()
    # The only time the secrets are ever shown
    return jsonify({'key': _key_out(row), 'secret_key': secret_key, 'webhook_secret': webhook_secret}), 201


@developers_bp.route('/keys/<int:key_id>', methods=['PATCH'])
@jwt_required()
def update_key(key_id):
    """Body: any of { "label", "webhook_url", "allowed_origins", "rotate_webhook_secret": true }"""
    user, problem = _seller()
    if problem:
        return problem
    data = request.get_json(silent=True) or {}
    updates, shown = {}, {}
    try:
        if 'label' in data:
            updates['label'] = str(data['label'] or '').strip()[:80] or 'My website'
        if 'webhook_url' in data:
            updates['webhook_url'] = check_public_url(data['webhook_url']) if data['webhook_url'] else None
        if 'allowed_origins' in data:
            updates['allowed_origins'] = _clean_origins(data['allowed_origins'])
    except ValueError as e:
        return err(str(e), 400, 'VALIDATION_ERROR')
    if data.get('rotate_webhook_secret') is True:
        shown['webhook_secret'] = updates['webhook_secret'] = f"whsec_{secrets.token_urlsafe(32)}"
    if not updates:
        return err('Nothing to change.', 400, 'VALIDATION_ERROR')
    cursor = mysql.connection.cursor()
    # Column names come from the fixed list above, never from the request
    cursor.execute(f"UPDATE merchant_api_keys SET {', '.join(f'{c} = %s' for c in updates)} "
                   "WHERE id = %s AND seller_id = %s AND is_active = 1",
                   (*updates.values(), key_id, user['id']))
    mysql.connection.commit()
    cursor.execute("SELECT * FROM merchant_api_keys WHERE id = %s AND seller_id = %s AND is_active = 1",
                   (key_id, user['id']))
    row = cursor.fetchone()
    cursor.close()
    if not row:
        return err('Key not found', 404, 'NOT_FOUND')
    return jsonify({'key': _key_out(row), **shown}), 200


@developers_bp.route('/keys/<int:key_id>', methods=['DELETE'])
@jwt_required()
def revoke_key(key_id):
    """The key stops working at once. Orders already made keep going, and keep sending updates."""
    user, problem = _seller()
    if problem:
        return problem
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE merchant_api_keys SET is_active = 0 "
                   "WHERE id = %s AND seller_id = %s AND is_active = 1", (key_id, user['id']))
    changed = cursor.rowcount == 1
    mysql.connection.commit()
    cursor.close()
    if not changed:
        return err('Key not found', 404, 'NOT_FOUND')
    return jsonify({'ok': True}), 200


# ══════════════════════════════════════════════════════════════
# B) THE STORE
# ══════════════════════════════════════════════════════════════

def _store(secret_only=False):
    """Who is calling, from "Authorization: Bearer zuno_...". Returns (key row, error response)."""
    header = request.headers.get('Authorization', '')
    token = header[7:].strip() if header.startswith('Bearer ') else ''
    is_secret = token.startswith('zuno_sk_')
    bad = (None, err('This ZUNO key is wrong or was turned off.', 401, 'INVALID_KEY'))
    if not is_secret and not token.startswith('zuno_pk_'):
        return bad
    if is_rate_limited(f"key:{client_ip()}", 240, 1):
        return None, err('Too many requests. Please slow down.', 429, 'RATE_LIMITED')
    column, value = ('secret_key_hash', _hash(token)) if is_secret else ('public_key', token)
    cursor = mysql.connection.cursor()
    cursor.execute(f"""
        SELECT k.*, u.is_active AS seller_active, u.role, u.verification_status, u.seller_tier,
               u.phone_number AS seller_phone, u.email AS seller_email
        FROM merchant_api_keys k JOIN users u ON u.id = k.seller_id
        WHERE k.{column} = BINARY %s
    """, (value,))
    key = cursor.fetchone()
    cursor.close()
    if not key or not key['is_active'] or not key['seller_active'] or key['role'] != 'seller':
        return bad
    if secret_only and not is_secret:
        return None, err('Use your secret key here, from your server.', 403, 'SECRET_KEY_REQUIRED')
    origin = request.headers.get('Origin')
    if is_secret and origin:
        return None, err('Never put a secret key in a web page. Use the public key there.',
                         403, 'SECRET_KEY_IN_BROWSER')
    allowed = [o for o in (key['allowed_origins'] or '').split(',') if o]
    if not is_secret and allowed and (origin or '').lower() not in allowed:
        return None, err('This key cannot be used on this website.', 403, 'ORIGIN_NOT_ALLOWED')
    if key['mode'] == 'live' and key['verification_status'] != 'VERIFIED':
        return None, err('This seller cannot take payments yet.', 403, 'SELLER_NOT_VERIFIED')
    return key, None


def _return_url(value, mode):
    value = str(value or '').strip()
    if not value:
        return None
    parts = urlsplit(value)
    local = mode == 'test' and parts.scheme == 'http' and parts.hostname in ('localhost', '127.0.0.1')
    if not (parts.scheme == 'https' or local) or not parts.hostname or len(value) > 500 \
            or any(c.isspace() or c in '<>"\'\\' for c in value):
        raise ValueError('redirect_url must start with https://')
    return value


@checkout_bp.route('/checkout/sessions', methods=['POST'])
def create_session():
    """
    Authorization: Bearer zuno_pk_... or zuno_sk_...
    Body: { "amount": 2500, "item_name": "Leather bag", "item_description"?, "api_ref"?,
            "redirect_url"?, "buyer_name"?, "buyer_phone"?, "buyer_email"? }
    """
    key, problem = _store()
    if problem:
        return problem
    if is_rate_limited(f"sessions:{key['id']}:{client_ip()}", 60, 1):
        return err('Too many requests. Please slow down.', 429, 'RATE_LIMITED')
    data = request.get_json(silent=True) or {}
    if str(data.get('currency') or 'KES').upper() != 'KES':
        return err('Only KES is supported.', 400, 'VALIDATION_ERROR')
    valid, error = validate_amount(data.get('amount'))
    if not valid:
        return err(error, 400, 'VALIDATION_ERROR')
    if float(data['amount']) != int(float(data['amount'])):
        return err('amount must be whole shillings.', 400, 'VALIDATION_ERROR')
    amount = int(float(data['amount']))
    item = str(data.get('item_name') or '').strip()[:200]
    if not item:
        return err('item_name is required', 400, 'VALIDATION_ERROR')
    if key['mode'] == 'live' and amount > tier_limit(key['seller_tier']):
        return err(f"This seller can take up to Ksh {tier_limit(key['seller_tier']):,} an order.",
                   400, 'TIER_LIMIT')
    try:
        redirect_url = _return_url(data.get('redirect_url'), key['mode'])
    except ValueError as e:
        return err(str(e), 400, 'VALIDATION_ERROR')
    email = str(data.get('buyer_email') or '').strip().lower()

    session_id = f"cs_{secrets.token_urlsafe(24)}"
    expires = datetime.now() + timedelta(hours=SESSION_HOURS)
    cursor = mysql.connection.cursor()
    cursor.execute("""
        INSERT INTO checkout_sessions (id, seller_id, merchant_key_id, mode, amount, item_name,
            item_description, api_ref, redirect_url, buyer_name, buyer_phone, buyer_email, expires_at)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
    """, (session_id, key['seller_id'], key['id'], key['mode'], amount, item,
          str(data.get('item_description') or '').strip()[:2000] or None,
          str(data.get('api_ref') or '').strip()[:100] or None, redirect_url,
          str(data.get('buyer_name') or '').strip()[:150] or None,
          normalize_phone(str(data.get('buyer_phone') or '')) or None,
          email if valid_email(email) else None, expires))
    mysql.connection.commit()
    cursor.close()
    base = os.getenv('FRONTEND_URL', 'http://localhost:3000').rstrip('/')
    return jsonify({'session_id': session_id, 'checkout_url': f"{base}/checkout/{session_id}",
                    'mode': key['mode'], 'expires_at': expires.isoformat()}), 201


@checkout_bp.route('/deals/<transaction_id>/ship', methods=['POST'])
def ship_from_store(transaction_id):
    """Authorization: Bearer zuno_sk_...   Body: { "tracking_number", "courier_name"?, "shipping_notes"? }"""
    key, problem = _store(secret_only=True)
    if problem:
        return problem
    cursor = mysql.connection.cursor()
    # Only orders that came through this seller's own checkout, and never across test and live
    cursor.execute("SELECT * FROM transactions WHERE id = %s AND seller_id = %s AND is_test = %s "
                   "AND merchant_key_id IS NOT NULL",
                   (transaction_id, key['seller_id'], key['mode'] == 'test'))
    txn = cursor.fetchone()
    mysql.connection.commit()
    cursor.close()
    if not txn:
        return err('Order not found', 404, 'NOT_FOUND')
    return ship_deal(txn, f"API_KEY:{key['id']}")


# ══════════════════════════════════════════════════════════════
# C) THE SHOPPER, PAYING
# ══════════════════════════════════════════════════════════════

_SESSION_SQL = """
    SELECT s.*, u.full_name, u.business_name, u.verification_status, u.is_active AS seller_active,
           u.seller_tier, u.phone_number AS seller_phone, u.email AS seller_email
    FROM checkout_sessions s JOIN users u ON u.id = s.seller_id WHERE s.id = BINARY %s
"""


def _slow_down():
    # Counted per order, not per internet address: many phones in Kenya share one address, and
    # one busy shop must not block the next shopper.
    return err('Too many tries. Wait a minute and try again.', 429, 'RATE_LIMITED')


def _session(session_id, lock=False):
    cursor = mysql.connection.cursor()
    cursor.execute(_SESSION_SQL + (' FOR UPDATE' if lock else ''), (session_id,))
    s = cursor.fetchone()
    if s and s['status'] == 'OPEN' and s['expires_at'] < datetime.now():
        cursor.execute("UPDATE checkout_sessions SET status = 'EXPIRED' WHERE id = %s AND status = 'OPEN'",
                       (session_id,))
        s['status'] = 'EXPIRED'
    if not lock:
        mysql.connection.commit()
    cursor.close()
    return s


def _deal(transaction_id):
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM transactions WHERE id = %s", (transaction_id,))
    txn = cursor.fetchone()
    mysql.connection.commit()
    cursor.close()
    return txn


def _pay_state(s, txn):
    """What the checkout page and the store may know. The shopper's private link is never in it."""
    paid = bool(txn and txn['funded_at'])
    out = {
        'session_id': s['id'], 'mode': s['mode'],
        'status': 'PAID' if paid else s['status'],
        'transaction_id': s['transaction_id'], 'api_ref': s['api_ref'],
        'deal_status': txn['status'] if txn else None,
        'last_failure': None if paid or not txn else last_payment_failure(txn['id']),
    }
    if paid and s['mode'] == 'test':
        # Nothing is emailed in test mode, so the developer gets the link here instead
        out['test_deal_url'] = guest_link(txn['id'])
    return out


@checkout_bp.route('/checkout/sessions/<session_id>', methods=['GET'])
def get_session(session_id):
    s = _session(session_id)
    if not s:
        return err('This checkout does not exist.', 404, 'NOT_FOUND')
    if is_rate_limited(f"view:{session_id}", 40, 1):
        return _slow_down()
    txn = _deal(s['transaction_id']) if s['transaction_id'] else None
    fees = calculate_fees(s['amount'])
    if txn:     # the price the shopper was shown when they started to pay
        fees = {k: int(txn[c]) for k, c in (
            ('amount', 'amount'), ('total_fee', 'platform_fee'), ('buyer_fee_share', 'buyer_fee_share'),
            ('seller_fee_share', 'seller_fee_share'), ('buyer_pays', 'buyer_pays'),
            ('seller_receives', 'seller_receives'))}
    out = {
        **_pay_state(s, txn),
        'seller': {'name': s['business_name'] or s['full_name'],
                   'verified': s['verification_status'] == 'VERIFIED'},
        'item_name': s['item_name'], 'item_description': s['item_description'],
        'currency': s['currency'], 'redirect_url': s['redirect_url'],
        'expires_at': s['expires_at'].isoformat(),
        'fee_breakdown': {'item_price': fees['amount'], 'buyer_fee_share': fees['buyer_fee_share'],
                          'buyer_pays': fees['buyer_pays']},
    }
    if out['status'] == 'OPEN':
        out['buyer'] = {'name': s['buyer_name'], 'phone': s['buyer_phone'], 'email': s['buyer_email']}
    return jsonify(out), 200


@checkout_bp.route('/checkout/sessions/<session_id>/pay', methods=['POST'])
def pay_session(session_id):
    """Body: { "name", "phone", "email" }. The price always comes from our database."""
    data = request.get_json(silent=True) or {}
    name = ' '.join(str(data.get('name') or '').split())[:150]
    phone = normalize_phone(str(data.get('phone') or ''))
    email = str(data.get('email') or '').strip().lower()
    if len(name) < 2:
        return err('Enter your name.', 400, 'VALIDATION_ERROR')
    if not phone:
        return err('Enter a valid Kenyan M-Pesa number.', 400, 'VALIDATION_ERROR')
    if not valid_email(email):
        return err('Enter a valid email. We send your order link there.', 400, 'VALIDATION_ERROR')

    s = _session(session_id)
    if not s:
        return err('This checkout does not exist.', 404, 'NOT_FOUND')
    if is_rate_limited(f"pay:{session_id}", 6, 1):
        return _slow_down()
    test = s['mode'] == 'test'
    # They may have paid the last request a moment ago. Find out before changing anything.
    if s['transaction_id']:
        txn = refresh_payment(_deal(s['transaction_id']), force=True)
        if txn['funded_at']:
            return jsonify(_pay_state(s, txn)), 200
        if txn['status'] != 'PENDING':
            return err('This order was cancelled. Go back to the store and start again.', 409, 'CANCELLED')
    if s['status'] == 'EXPIRED':
        return err('This checkout has expired. Go back to the store and start again.', 410, 'EXPIRED')
    if not s['seller_active'] or (not test and (
            s['verification_status'] != 'VERIFIED' or int(s['amount']) > tier_limit(s['seller_tier']))):
        return err('This seller cannot take this payment right now.', 403, 'SELLER_UNAVAILABLE')
    if not test:
        if same_phone(phone, s['seller_phone']) or (s['seller_email'] and email == s['seller_email'].lower()):
            return err("These are the seller's own details. Use the buyer's.", 400, 'SELF_DEAL')
        # Nobody may use a checkout to keep ringing somebody else's phone
        if is_rate_limited(f"prompt:{phone}", 6, 15):
            return err('Too many payment requests to this number. Try again in 15 minutes.', 429, 'RATE_LIMITED')

    # The row lock makes two taps at once share one order
    s = _session(session_id, lock=True)
    cursor = mysql.connection.cursor()
    buyer = (name, phone, name, phone, email)
    if s['transaction_id']:
        transaction_id = s['transaction_id']
        cursor.execute("""
            UPDATE transactions SET buyer_name = %s, buyer_phone = %s, guest_buyer_name = %s,
                   guest_buyer_phone = %s, guest_buyer_email = %s
            WHERE id = %s AND status = 'PENDING'
        """, (*buyer, transaction_id))
    else:
        transaction_id = generate_transaction_id()
        fees = calculate_fees(s['amount'])
        cursor.execute("""
            INSERT INTO transactions (id, seller_id, buyer_name, buyer_phone, guest_buyer_name,
                guest_buyer_phone, guest_buyer_email, item_name, item_description, amount, platform_fee,
                buyer_fee_share, seller_fee_share, buyer_pays, seller_receives, delivery_method, status,
                api_ref, merchant_key_id, is_test)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'SELLER_ARRANGED','PENDING',%s,%s,%s)
        """, (transaction_id, s['seller_id'], *buyer, s['item_name'], s['item_description'],
              fees['amount'], fees['total_fee'], fees['buyer_fee_share'], fees['seller_fee_share'],
              fees['buyer_pays'], fees['seller_receives'], s['api_ref'], s['merchant_key_id'], test))
        s['transaction_id'] = transaction_id
    cursor.execute("UPDATE checkout_sessions SET transaction_id = %s, buyer_name = %s, buyer_phone = %s, "
                   "buyer_email = %s WHERE id = %s", (transaction_id, name, phone, email, session_id))
    mysql.connection.commit()
    cursor.close()
    log_transaction_action(transaction_id, action='CHECKOUT_PAY', performed_by='GUEST_BUYER',
                           ip_address=client_ip())

    txn = _deal(transaction_id)
    if test:
        if phone == TEST_DECLINE_PHONE:
            return err('Test: the buyer cancelled the payment.', 402, 'TEST_DECLINED')
        fund_transaction(txn, f"TEST-{secrets.token_hex(8).upper()}", int(txn['buyer_pays']), source='TEST_MODE')
        return jsonify(_pay_state(s, _deal(transaction_id))), 200

    answer, code = send_payment_prompt(txn, phone, email, 'GUEST_BUYER')
    if code != 200:
        return answer, code
    sent = answer.get_json()
    return jsonify({**_pay_state(s, txn), 'last_failure': None, 'instruction': sent.get('instruction'),
                    'authorization_url': sent.get('authorization_url')}), 200


@checkout_bp.route('/checkout/sessions/<session_id>/status', methods=['GET'])
def session_status(session_id):
    s = _session(session_id)
    if not s:
        return err('This checkout does not exist.', 404, 'NOT_FOUND')
    if is_rate_limited(f"status:{session_id}", 40, 1):
        return _slow_down()
    txn = refresh_payment(_deal(s['transaction_id'])) if s['transaction_id'] else None
    return jsonify(_pay_state(s, txn)), 200


# ══════════════════════════════════════════════════════════════
# D) THE SHOPPER, WITH THEIR EMAILED LINK
# ══════════════════════════════════════════════════════════════

def _guest_deal(transaction_id, sig):
    txn = _deal(transaction_id) if guest_signature_ok(transaction_id, sig) else None
    if not txn or not txn['guest_buyer_email'] or not txn['funded_at']:
        return None, err('This link does not work. Use the newest link in your email.', 404, 'NOT_FOUND')
    if is_rate_limited(f"guest:{transaction_id}", 40, 1):
        return None, _slow_down()
    return txn, None


def _body_sig():
    return (request.get_json(silent=True) or {}).get('sig')


@checkout_bp.route('/deals/<transaction_id>', methods=['GET'])
def guest_deal(transaction_id):
    txn, problem = _guest_deal(transaction_id, request.args.get('sig'))
    if problem:
        return problem
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT COALESCE(business_name, full_name) AS name, verification_status FROM users "
                   "WHERE id = %s", (txn['seller_id'],))
    seller = cursor.fetchone()
    cursor.execute("SELECT status, category, resolution, split_buyer_amount FROM disputes "
                   "WHERE transaction_id = %s", (transaction_id,))
    dispute = cursor.fetchone()
    mysql.connection.commit()
    cursor.close()
    out = {k: txn[k] for k in ('id', 'status', 'item_name', 'item_description', 'api_ref', 'tracking_number',
                               'courier_name', 'shipping_receipt_url', 'payment_reference')}
    out.update({k: txn[k].isoformat() if txn[k] else None for k in (
        'funded_at', 'shipped_at', 'delivered_at', 'inspection_ends_at', 'completed_at')})
    out.update({
        'is_test': bool(txn['is_test']), 'buyer_name': txn['guest_buyer_name'],
        'amount': int(txn['amount']), 'buyer_fee_share': int(txn['buyer_fee_share']),
        'buyer_pays': int(txn['buyer_pays']),
        'seller': {'name': seller['name'], 'verified': seller['verification_status'] == 'VERIFIED'},
        'dispute': dispute and {'status': dispute['status'], 'resolution': dispute['resolution'],
                                'buyer_gets': int(dispute['split_buyer_amount'] or 0)},
    })
    return jsonify({'deal': out}), 200


@checkout_bp.route('/deals/<transaction_id>/confirm', methods=['POST'])
def guest_confirm(transaction_id):
    txn, problem = _guest_deal(transaction_id, _body_sig())
    return problem or start_inspection(txn, 'GUEST_BUYER')


@checkout_bp.route('/deals/<transaction_id>/approve', methods=['POST'])
def guest_approve(transaction_id):
    txn, problem = _guest_deal(transaction_id, _body_sig())
    return problem or release_deal(txn, 'GUEST_BUYER')


@checkout_bp.route('/deals/<transaction_id>/dispute', methods=['POST'])
def guest_dispute(transaction_id):
    txn, problem = _guest_deal(transaction_id, _body_sig())
    if problem:
        return problem
    data = request.get_json(silent=True) or {}
    category = data.get('category')
    description = str(data.get('description') or '').strip()[:5000]
    if category not in DISPUTE_CATEGORIES:
        return err('Choose what went wrong.', 400, 'VALIDATION_ERROR')
    if len(description) < 30:
        return err('Tell us what went wrong in at least 30 characters.', 400, 'VALIDATION_ERROR')
    return open_dispute(txn, 'buyer', txn['buyer_phone'], None, category, description)
