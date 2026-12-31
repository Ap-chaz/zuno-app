# app/utils/auth.py
#
# Who is calling, and what are they allowed to do on THIS transaction/dispute?
#
# Rule: a phone number typed into a request body is NEVER proof of identity.
# Identity comes from the JWT; the relationship to the deal comes from the
# database (transactions.seller_id / transactions.buyer_user_id).

import hashlib
import hmac
import re

from flask_jwt_extended import create_access_token, get_jwt_identity
from app import mysql
from app.utils.validators import same_phone


def password_mark(password_hash):
    """Changes whenever the password changes. Put in every token so old tokens stop working."""
    return hashlib.sha256(str(password_hash).encode()).hexdigest()[:16]


def _authenticator_mark(user):
    """Ties an admin's token to their authenticator app: replacing or removing it ends every session."""
    return hashlib.sha256(str(user['totp_secret']).encode()).hexdigest()[:16]


def issue_token(user):
    claims = {'pv': password_mark(user['password_hash'])}
    if user['role'] == 'admin':
        if not user['totp_secret']:
            raise RuntimeError('An admin cannot be signed in without an authenticator app.')
        claims['mfa'] = _authenticator_mark(user)
    return create_access_token(identity=str(user['id']), additional_claims=claims)


def token_is_revoked(payload):
    """
    Checked on every signed-in request: a token dies as soon as the account is suspended or
    deleted, or its password is changed, instead of living on until it expires. An admin's token
    is only good if it came from their authenticator app, whichever page or endpoint it is used on.
    """
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT is_active, password_hash, role, totp_secret FROM users WHERE id = %s", (payload.get('sub'),))
    user = cursor.fetchone()
    cursor.close()
    if not user or not user['is_active']:
        return True
    if user['role'] == 'admin' and not (user['totp_secret'] and hmac.compare_digest(
            str(payload.get('mfa') or ''), _authenticator_mark(user))):
        return True
    mark = payload.get('pv')
    # Tokens issued before this check existed carry no mark; they run out within a day.
    return bool(mark) and not hmac.compare_digest(str(mark), password_mark(user['password_hash']))


def is_same_person(user_a, user_b):
    """
    Two accounts, one person? Phone numbers and emails are unique per account, so the ID number
    from the identity check is what gives a second account away.
    """
    if user_a['id'] == user_b['id'] or same_phone(user_a.get('phone_number'), user_b.get('phone_number')):
        return True
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT id, LOWER(email) AS email, national_id FROM users WHERE id IN (%s, %s)",
                   (user_a['id'], user_b['id']))
    rows = cursor.fetchall()
    cursor.close()
    if len(rows) != 2:
        return False
    a, b = rows
    if a['email'] and a['email'] == b['email']:
        return True
    ids = [re.sub(r'[^A-Z0-9]', '', str(r['national_id'] or '').upper()) for r in rows]
    return bool(ids[0]) and ids[0] == ids[1]


def current_user():
    """Full user row for the logged-in caller (active accounts only), or None."""
    user_id = get_jwt_identity()
    if not user_id:
        return None
    cursor = mysql.connection.cursor()
    cursor.execute("""
        SELECT id, full_name, phone_number, email, role, is_active,
               is_verified, phone_verified, seller_tier, verification_status
        FROM users WHERE id = %s
    """, (user_id,))
    user = cursor.fetchone()
    cursor.close()
    if not user or not user['is_active']:
        return None
    return user


def party_role(txn, user):
    """
    How is `user` related to this transaction row?
    Returns 'admin', 'seller', 'buyer', or None (a stranger).

    Buyer match: the transaction is bound to the buyer's user id. Older rows
    created before buyer accounts existed have buyer_user_id NULL; for those we
    accept a user whose PHONE-VERIFIED account number equals buyer_phone.
    """
    if not user:
        return None
    if user['role'] == 'admin':
        return 'admin'
    if txn['seller_id'] == user['id']:
        return 'seller'
    if txn.get('guest_buyer_email'):
        # A shopper without an account. Their number was typed, not proven, so an account with the
        # same number must not be able to release the money. Only the emailed link can.
        return None
    if txn.get('buyer_user_id') is not None:
        return 'buyer' if txn['buyer_user_id'] == user['id'] else None
    if user.get('phone_verified') and same_phone(txn['buyer_phone'], user['phone_number']):
        return 'buyer'
    return None
