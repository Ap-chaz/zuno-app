# app/routes/two_factor.py
#
# The second lock on the admin panel. The right password gives an admin a ticket, not a sign-in.
# Only a code from their authenticator app (or a backup code) turns the ticket into a sign-in.
#
# POST /api/auth/2fa/setup         first time: a new secret to scan
# POST /api/auth/2fa/enable        first time: prove the app works, get backup codes, sign in
# POST /api/auth/2fa/login         every other time
# GET  /api/auth/2fa               is it on, and how many backup codes are left
# POST /api/auth/2fa/backup-codes  replace the backup codes
# POST /api/auth/2fa/remove        move to a new phone: the next sign-in sets it up again

import json
from datetime import datetime, timedelta
from urllib.parse import quote

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from itsdangerous import BadData, URLSafeTimedSerializer

from app import mysql
from app.services import totp
from app.utils.auth import issue_token, password_mark
from app.utils.errors import err
from app.utils.helpers import log_security_event
from app.utils.security import check_rate_limit, client_ip

two_factor_bp = Blueprint('two_factor', __name__)

TICKET_SECONDS = 600
MAX_FAILS = 8


def _tickets(kind):
    return URLSafeTimedSerializer(current_app.config['SECRET_KEY'], salt=f"admin-2fa-{kind}")


def code_needed(user):
    """The password was right. Ask an admin for the second step instead of signing them in."""
    mode = 'login' if user['totp_secret'] else 'setup'
    message = ('Enter the code from your authenticator app.' if mode == 'login'
               else 'Set up your authenticator app to continue.')
    return jsonify({'error': message, 'message': message, 'code': 'TWO_FACTOR_REQUIRED', 'status': 403,
                    'two_factor': mode,
                    'ticket': _tickets('ticket').dumps([user['id'], password_mark(user['password_hash'])])}), 403


def _expired():
    return err('That took too long. Sign in again.', 401, 'TICKET_EXPIRED')


def _from_ticket(data):
    """(admin row, None) or (None, error). A ticket stops working if the password changes."""
    try:
        user_id, mark = _tickets('ticket').loads(str(data.get('ticket') or ''), max_age=TICKET_SECONDS)
    except (BadData, ValueError):
        return None, _expired()
    user = _admin(user_id)
    if not user or password_mark(user['password_hash']) != mark:
        return None, _expired()
    if _locked(user):
        return None, _too_many()
    return user, None


def _admin(user_id):
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM users WHERE id = %s AND role = 'admin' AND is_active = TRUE", (user_id,))
    user = cursor.fetchone()
    cursor.close()
    return user


def _locked(user):
    return bool(user['locked_until']) and user['locked_until'] > datetime.now()


def _too_many():
    return err('Too many wrong codes. Try again in 15 minutes.', 429, 'ACCOUNT_LOCKED')


def _wrong_code(user):
    """Counted in the database, so the limit holds across servers and restarts."""
    cursor = mysql.connection.cursor()
    cursor.execute("""
        UPDATE users SET
               locked_until = IF(failed_logins + 1 >= %s, %s, locked_until),
               failed_logins = IF(failed_logins + 1 >= %s, 0, failed_logins + 1)
        WHERE id = %s
    """, (MAX_FAILS, datetime.now() + timedelta(minutes=15), MAX_FAILS, user['id']))
    mysql.connection.commit()
    cursor.close()
    log_security_event(event_type='ADMIN_WRONG_CODE', details=f"admin {user['id']}", ip_address=client_ip())
    return err("That code isn't right. Check the newest code in your app.", 400, 'CODE_INVALID')


def _spend(user, code):
    """
    True once for each good code. Someone who watched the code being typed cannot use it again,
    and two requests sent together cannot both win.
    """
    code = ''.join(str(code or '').split())
    cursor = mysql.connection.cursor()
    try:
        if len(code) == 6 and code.isascii() and code.isdigit():
            step = totp.matching_step(totp.unseal(user['totp_secret'], user['id']), code)
            if step is None:
                return False
            cursor.execute("UPDATE users SET totp_last_step = %s WHERE id = %s AND totp_secret = %s "
                           "AND (totp_last_step IS NULL OR totp_last_step < %s)",
                           (step, user['id'], user['totp_secret'], step))
            good = cursor.rowcount == 1
        else:
            cursor.execute("SELECT totp_backup_codes FROM users WHERE id = %s FOR UPDATE", (user['id'],))
            left = json.loads(cursor.fetchone()['totp_backup_codes'] or '[]')
            used = totp.backup_hash(code, user['id'])
            good = used in left
            if good:
                left.remove(used)
                cursor.execute("UPDATE users SET totp_backup_codes = %s WHERE id = %s",
                               (json.dumps(left), user['id']))
        mysql.connection.commit()
        return good
    finally:
        cursor.close()


def _signed_in(user, **more):
    from app.routes.auth import _user_payload
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = %s", (user['id'],))
    mysql.connection.commit()
    cursor.close()
    fresh = _admin(user['id'])
    return jsonify({'message': 'Login successful', 'token': issue_token(fresh),
                    'user': _user_payload(fresh), **more}), 200


def _tell(user, title, text):
    """An admin who did not do this themselves needs to hear about it."""
    from app.services.notify import notify_user
    log_security_event(event_type='ADMIN_TWO_FACTOR', details=f"admin {user['id']}: {title}", ip_address=client_ip())
    notify_user(user['id'], title, text, 'security')
    if user['email']:
        from app.services.email import send_security_email
        send_security_email(user['email'], user['full_name'], title, text)


# ── Signing in ────────────────────────────────────────────────

@two_factor_bp.route('/setup', methods=['POST'])
def setup():
    """Nothing is saved yet: the secret travels back, sealed, with the first code."""
    limited = check_rate_limit(10, 1, scope='2fa_setup')
    if limited:
        return limited
    user, problem = _from_ticket(request.get_json(silent=True) or {})
    if problem:
        return problem
    if user['totp_secret']:
        return err('Your authenticator app is already set up.', 409, 'ALREADY_SET_UP')
    secret = totp.new_secret()
    label = quote(f"ZUNO Admin:{user['email'] or user['phone_number']}")
    return jsonify({
        'secret': secret,
        'address': f"otpauth://totp/{label}?secret={secret}&issuer=ZUNO%20Admin",
        'setup': _tickets('setup').dumps([user['id'], totp.seal(secret, user['id'])]),
    }), 200


@two_factor_bp.route('/enable', methods=['POST'])
def enable():
    limited = check_rate_limit(10, 1, scope='2fa_code')
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    user, problem = _from_ticket(data)
    if problem:
        return problem
    try:
        owner, sealed = _tickets('setup').loads(str(data.get('setup') or ''), max_age=TICKET_SECONDS)
    except (BadData, ValueError):
        return _expired()
    if owner != user['id']:
        return _expired()
    step = totp.matching_step(totp.unseal(sealed, user['id']), ''.join(str(data.get('code') or '').split()))
    if step is None:
        return _wrong_code(user)
    codes = totp.new_backup_codes()
    cursor = mysql.connection.cursor()
    cursor.execute("""
        UPDATE users SET totp_secret = %s, totp_last_step = %s, totp_backup_codes = %s, totp_enabled_at = %s
        WHERE id = %s AND totp_secret IS NULL
    """, (sealed, step, json.dumps([totp.backup_hash(c, user['id']) for c in codes]), datetime.now(), user['id']))
    saved = cursor.rowcount == 1
    mysql.connection.commit()
    cursor.close()
    if not saved:
        return err('Your authenticator app is already set up.', 409, 'ALREADY_SET_UP')
    _tell(user, 'Authenticator app set up',
          'An authenticator app was set up for your ZUNO admin account. If this was not you, '
          'change your password now.')
    return _signed_in(user, backup_codes=codes)


@two_factor_bp.route('/login', methods=['POST'])
def finish_login():
    limited = check_rate_limit(10, 1, scope='2fa_code')
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    user, problem = _from_ticket(data)
    if problem:
        return problem
    if not user['totp_secret']:
        return err('Set up your authenticator app first.', 409, 'NOT_SET_UP')
    if not _spend(user, data.get('code')):
        return _wrong_code(user)
    return _signed_in(user)


# ── Looking after it, once signed in ──────────────────────────

def _me_with_code():
    """Changing the lock needs a fresh code, so an unlocked computer is not enough."""
    limited = check_rate_limit(10, 1, scope='2fa_code')
    if limited:
        return None, limited
    user = _admin(get_jwt_identity())
    if not user or not user['totp_secret']:
        return None, err('Admin access required.', 403, 'FORBIDDEN')
    if _locked(user):
        return None, _too_many()
    if not _spend(user, (request.get_json(silent=True) or {}).get('code')):
        return None, _wrong_code(user)
    return user, None


@two_factor_bp.route('', methods=['GET'])
@jwt_required()
def state():
    user = _admin(get_jwt_identity())
    if not user:
        return err('Admin access required.', 403, 'FORBIDDEN')
    return jsonify({'enabled': bool(user['totp_secret']),
                    'enabled_at': str(user['totp_enabled_at'] or ''),
                    'backup_codes_left': len(json.loads(user['totp_backup_codes'] or '[]'))}), 200


@two_factor_bp.route('/backup-codes', methods=['POST'])
@jwt_required()
def replace_backup_codes():
    user, problem = _me_with_code()
    if problem:
        return problem
    codes = totp.new_backup_codes()
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE users SET totp_backup_codes = %s WHERE id = %s",
                   (json.dumps([totp.backup_hash(c, user['id']) for c in codes]), user['id']))
    mysql.connection.commit()
    cursor.close()
    _tell(user, 'New backup codes', 'New backup codes were made for your ZUNO admin account. The old ones '
                                    'no longer work. If this was not you, change your password now.')
    return jsonify({'backup_codes': codes}), 200


@two_factor_bp.route('/remove', methods=['POST'])
@jwt_required()
def remove():
    """Every admin session ends here, because sessions are tied to the authenticator."""
    user, problem = _me_with_code()
    if problem:
        return problem
    clear_two_factor(user['id'])
    _tell(user, 'Authenticator app removed', 'The authenticator app was removed from your ZUNO admin account. '
                                             'You will set up a new one the next time you sign in. If this was '
                                             'not you, change your password now.')
    return jsonify({'message': 'Removed. Sign in again to set up your new phone.'}), 200


def clear_two_factor(user_id):
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE users SET totp_secret = NULL, totp_last_step = NULL, totp_backup_codes = NULL, "
                   "totp_enabled_at = NULL WHERE id = %s", (user_id,))
    mysql.connection.commit()
    cursor.close()
