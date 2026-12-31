# app/routes/identity.py
#
# Automatic ID and selfie checks (app/services/identity.py does the work).
#
# POST /api/auth/kyc/start     the address of the check, for the signed-in person
# POST /api/auth/kyc/webhook   Didit telling us a result is ready

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required

from app import mysql
from app.services import identity
from app.utils.auth import current_user
from app.utils.errors import err
from app.utils.security import check_rate_limit

identity_bp = Blueprint('identity', __name__)


def _send_photos():
    return err('Please send photos of your ID instead. Our team will check them.', 409, 'SEND_PHOTOS')


@identity_bp.route('/start', methods=['POST'])
@jwt_required()
def start():
    limited = check_rate_limit(40, 10, scope='kyc_start')     # many phones share one address
    if limited:
        return limited
    user = current_user()
    if not user:
        return err('User not found', 404, 'NOT_FOUND')
    if (request.get_json(silent=True) or {}).get('consent') is not True:
        return err('Agree to the ID check to continue.', 400, 'CONSENT_NEEDED')
    if user['verification_status'] == 'VERIFIED':
        return err('Your account is already verified.', 409, 'ALREADY_VERIFIED')
    if user['verification_status'] == 'PENDING':
        return err('Your documents are already being reviewed.', 409, 'KYC_PENDING')
    if not identity.enabled():
        return _send_photos()
    try:
        url = identity.start(user)
    except identity.ProviderDown:
        return _send_photos()
    return jsonify({'url': url}) if url else _send_photos()


@identity_bp.route('/webhook', methods=['POST'])
def webhook():
    limited = check_rate_limit(300, 1, scope='kyc_webhook')
    if limited:
        return limited
    message = identity.genuine(request.get_data(), request.headers)
    if message is None:
        return err('Unknown sender', 401, 'BAD_SIGNATURE')
    session_id = str(message.get('session_id') or '')
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT state FROM identity_sessions WHERE session_id = %s", (session_id,))
    row = cursor.fetchone()
    cursor.close()
    if row and row['state'] == 'OPEN' and identity.enabled():
        try:
            identity.refresh(session_id)
        except identity.ProviderDown:
            return err('Try again shortly', 503, 'TRY_AGAIN')     # Didit sends it again
    return jsonify({'ok': True}), 200
