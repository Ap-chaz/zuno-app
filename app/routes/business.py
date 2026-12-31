# app/routes/business.py
#
# Verified businesses: applying, being checked by an admin, and the business dashboard.
#
# GET  /api/business                              where the application stands
# POST /api/business/apply                        certificate, registration number, KRA PIN (multipart)
# PUT  /api/business/profile                      what buyers read about the business
# GET  /api/business/overview?days=30             figures for the dashboard
# GET  /api/business/statement?month=2026-12      one month of sales
# GET  /api/admin/businesses                      applications waiting
# POST /api/admin/businesses/<seller_id>/review   approve or turn down

import re
from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from app import mysql
from app.services import business
from app.services.notify import notify_admins, notify_user
from app.utils.auth import current_user
from app.utils.errors import err
from app.utils.helpers import tier_limit
from app.routes.admin import require_admin
from app.utils.security import check_rate_limit

business_bp = Blueprint('business', __name__)
business_admin_bp = Blueprint('business_admin', __name__)


def _seller():
    """The signed-in seller, or an answer saying why not."""
    user = current_user()
    if not user:
        return None, err('User not found', 404, 'NOT_FOUND')
    if user['role'] != 'seller':
        return None, err('Only sellers can do this.', 403, 'SELLERS_ONLY')
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT business_name, bio FROM users WHERE id = %s", (user['id'],))
    user = {**user, **cursor.fetchone()}
    cursor.close()
    return user, None


def _verified_business():
    user, problem = _seller()
    if not problem and not business.is_business(user):
        problem = err('This is for verified businesses.', 403, 'BUSINESS_ONLY')
    return user, problem


def _profile(cursor, seller_id, lock=False):
    cursor.execute("SELECT * FROM business_profiles WHERE seller_id = %s" + (' FOR UPDATE' if lock else ''),
                   (seller_id,))
    return cursor.fetchone()


def _text(value, limit):
    return re.sub(r'\s+', ' ', str(value or '')).strip()[:limit]


@business_bp.route('', methods=['GET'])
@jwt_required()
def status():
    user, problem = _seller()
    if problem:
        return problem
    cursor = mysql.connection.cursor()
    p = _profile(cursor, user['id'])
    cursor.close()
    # The level decides, not the application: an admin can also raise a seller by hand
    state = 'APPROVED' if business.is_business(user) else (p['status'] if p else 'NONE')
    if state == 'APPROVED' and not business.is_business(user):
        state = 'NONE'      # lost with their ID check, so they can apply again
    return jsonify({
        'status': state,
        'can_apply': user['verification_status'] == 'VERIFIED',
        'reason': p['reason'] if p and state in ('REJECTED', 'REMOVED') else None,
        'listed': business.is_business(user) and bool(user['is_verified']),
        'categories': business.CATEGORIES,
        'business': {
            'name': (user['business_name'] if state == 'APPROVED' else p and p['business_name']) or '',
            'registration_number': p['registration_number'] if p else '',
            'kra_pin': p['kra_pin'] if p else '',
            'category': p['category'] if p else '',
            'location': p['location'] if p else '',
            'about': user['bio'] or '',
            'social': {n: (p[n] if p else None) or '' for n in business.NETWORK_NAMES},
        },
    }), 200


@business_bp.route('/apply', methods=['POST'])
@jwt_required()
def apply():
    limited = check_rate_limit(10, 10, scope='business_apply')
    if limited:
        return limited
    user, problem = _seller()
    if problem:
        return problem
    if user['verification_status'] != 'VERIFIED':
        return err('Verify your own ID first.', 403, 'KYC_REQUIRED')
    if business.is_business(user):
        return err('Your business is already verified.', 409, 'ALREADY_VERIFIED')

    form = request.form
    name = _text(form.get('business_name'), 190)
    number = _text(form.get('registration_number'), 40).upper()
    pin = re.sub(r'\s+', '', form.get('kra_pin') or '').upper()
    category = form.get('category') or ''
    location = _text(form.get('location'), 120)
    if len(name) < 2:
        return err('Enter the business name as it is on the certificate.', 400, 'VALIDATION_ERROR')
    if not business.REGISTRATION.match(number):
        return err('Enter the registration number as it is on the certificate.', 400, 'VALIDATION_ERROR')
    if not business.KRA_PIN.match(pin):
        return err('A KRA PIN looks like P051234567X.', 400, 'VALIDATION_ERROR')
    if category not in business.CATEGORIES:
        return err('Choose what you sell.', 400, 'VALIDATION_ERROR')
    if len(location) < 3:
        return err('Enter where the business is.', 400, 'VALIDATION_ERROR')

    from app.services.upload import PHOTO_TYPES, file_type, upload_id_document
    paper = request.files.get('certificate')
    if not paper or not paper.filename:
        return err('Add a photo or PDF of the registration certificate.', 400, 'VALIDATION_ERROR')
    if file_type(paper) not in PHOTO_TYPES | {'application/pdf'}:
        return err('The certificate must be a photo or a PDF.', 400, 'INVALID_FILE_TYPE')

    cursor = mysql.connection.cursor()
    old = _profile(cursor, user['id'])
    taken = _number_in_use(cursor, number, user['id'])
    cursor.close()
    if old and old['status'] == 'SUBMITTED':
        return err('We are already checking your business.', 409, 'ALREADY_SENT')
    if taken:
        return err('This registration number is already used by another business on ZUNO.',
                   409, 'NUMBER_IN_USE')

    saved = upload_id_document(paper, user['id'], 'business_certificate')
    if not saved['success']:
        return err('We could not upload your certificate. Please try again.', 502, 'UPLOAD_FAILED')

    cursor = mysql.connection.cursor()
    cursor.execute("""
        INSERT INTO business_profiles (seller_id, business_name, registration_number, kra_pin, category,
                                       location, certificate_url, status, submitted_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, 'SUBMITTED', %s)
        ON DUPLICATE KEY UPDATE
            business_name = VALUES(business_name), registration_number = VALUES(registration_number),
            kra_pin = VALUES(kra_pin), category = VALUES(category), location = VALUES(location),
            certificate_url = VALUES(certificate_url), submitted_at = VALUES(submitted_at),
            reason = NULL, reviewed_at = NULL, reviewed_by = NULL, status = VALUES(status)
    """, (user['id'], name, number, pin, category, location, saved['url'], datetime.now()))
    mysql.connection.commit()
    cursor.close()
    notify_admins('New business to check', f"{name} sent its registration documents.")
    return jsonify({'status': 'SUBMITTED'}), 201


def _number_in_use(cursor, number, seller_id):
    """The same certificate must not make two businesses, however the number is typed."""
    cursor.execute("""
        SELECT b.seller_id FROM business_profiles b JOIN users u ON u.id = b.seller_id
        WHERE b.seller_id <> %s AND u.seller_tier >= 2
          AND REGEXP_REPLACE(b.registration_number, '[^A-Z0-9]', '') = %s LIMIT 1
    """, (seller_id, re.sub(r'[^A-Z0-9]', '', number)))
    return cursor.fetchone() is not None


@business_bp.route('/profile', methods=['PUT'])
@jwt_required()
def update_profile():
    """The name and numbers were checked against papers, so those stay as they are."""
    user, problem = _verified_business()
    if problem:
        return problem
    data = request.get_json(silent=True) or {}
    category = data.get('category')
    location = _text(data.get('location'), 120)
    about = str(data.get('about') or '').strip()[:600]
    if category not in business.CATEGORIES:
        return err('Choose what you sell.', 400, 'VALIDATION_ERROR')
    if len(location) < 3:
        return err('Enter where the business is.', 400, 'VALIDATION_ERROR')
    typed = data.get('social')
    try:
        social = [business.social_handle(n, (typed if isinstance(typed, dict) else {}).get(n)) or None
                  for n in business.NETWORK_NAMES]
    except ValueError as e:
        return err(str(e), 400, 'VALIDATION_ERROR')
    cursor = mysql.connection.cursor()
    # A business raised by hand has no application yet, so its row may not exist
    cursor.execute("""
        INSERT INTO business_profiles (seller_id, business_name, category, location, status,
                                       instagram, facebook, tiktok, whatsapp)
        VALUES (%s, %s, %s, %s, 'APPROVED', %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE category = VALUES(category), location = VALUES(location),
            instagram = VALUES(instagram), facebook = VALUES(facebook), tiktok = VALUES(tiktok),
            whatsapp = VALUES(whatsapp)
    """, (user['id'], user['business_name'] or user['full_name'], category, location, *social))
    cursor.execute("UPDATE users SET bio = %s WHERE id = %s", (about or None, user['id']))
    mysql.connection.commit()
    cursor.close()
    return jsonify({'message': 'Saved.'}), 200


@business_bp.route('/overview', methods=['GET'])
@jwt_required()
def overview():
    user, problem = _verified_business()
    if problem:
        return problem
    days = request.args.get('days', '30')
    if days not in ('7', '30', '90', '365'):
        return err('Choose 7, 30, 90 or 365 days.', 400, 'VALIDATION_ERROR')
    return jsonify(business.overview(user['id'], int(days))), 200


@business_bp.route('/statement', methods=['GET'])
@jwt_required()
def statement():
    user, problem = _verified_business()
    if problem:
        return problem
    m = re.match(r'^(20\d\d)-(0[1-9]|1[0-2])$', request.args.get('month') or '')
    if not m:
        return err('Choose a month.', 400, 'VALIDATION_ERROR')
    return jsonify(business.statement(user['id'], int(m[1]), int(m[2]))), 200


# ── Admin ────────────────────────────────────────────────────
@business_admin_bp.route('', methods=['GET'])
@jwt_required()
@require_admin
def waiting():
    cursor = mysql.connection.cursor()
    cursor.execute("""
        SELECT b.seller_id, b.business_name, b.registration_number, b.kra_pin, b.category, b.location,
               b.certificate_url, b.submitted_at, u.full_name, u.phone_number, u.email, u.created_at,
               COALESCE(r.completed_transactions, 0) AS deals
        FROM business_profiles b JOIN users u ON u.id = b.seller_id
        LEFT JOIN seller_reputation r ON r.seller_id = u.id
        WHERE b.status = 'SUBMITTED' ORDER BY b.submitted_at
    """)
    rows = cursor.fetchall()
    cursor.close()
    for r in rows:
        r['submitted_at'] = str(r['submitted_at'])
        r['created_at'] = str(r['created_at'])
    return jsonify({'businesses': rows, 'total': len(rows)}), 200


@business_admin_bp.route('/<int:seller_id>/review', methods=['POST'])
@jwt_required()
@require_admin
def review(seller_id):
    """Body: {"decision": "APPROVED"} or {"decision": "REJECTED", "reason": "..."}"""
    data = request.get_json(silent=True) or {}
    decision = data.get('decision')
    reason = _text(data.get('reason'), 400)
    if decision not in ('APPROVED', 'REJECTED'):
        return err('Decision must be APPROVED or REJECTED', 400, 'VALIDATION_ERROR')
    if decision == 'REJECTED' and len(reason) < 10:
        return err('Tell the seller what to fix, in at least 10 characters.', 400, 'VALIDATION_ERROR')

    cursor = mysql.connection.cursor()
    p = _profile(cursor, seller_id, lock=True)
    cursor.execute("SELECT role, verification_status FROM users WHERE id = %s FOR UPDATE", (seller_id,))
    user = cursor.fetchone()
    problem = None
    if not p or not user:
        problem = err('Application not found', 404, 'NOT_FOUND')
    elif p['status'] != 'SUBMITTED':
        problem = err('This application was already decided.', 409, 'BAD_STATE')
    elif decision == 'APPROVED' and (user['role'] != 'seller' or user['verification_status'] != 'VERIFIED'):
        problem = err('The owner must be a seller with an approved ID.', 400, 'NOT_VERIFIED')
    elif decision == 'APPROVED' and _number_in_use(cursor, p['registration_number'], seller_id):
        problem = err('This registration number is already used by another business.', 409, 'NUMBER_IN_USE')
    if problem:
        mysql.connection.rollback()
        cursor.close()
        return problem

    cursor.execute("UPDATE business_profiles SET status = %s, reason = %s, reviewed_at = %s, reviewed_by = %s "
                   "WHERE seller_id = %s",
                   (decision, reason or None, datetime.now(), get_jwt_identity(), seller_id))
    if decision == 'APPROVED':
        cursor.execute("UPDATE users SET seller_tier = 2, is_verified = TRUE, business_name = %s WHERE id = %s",
                       (p['business_name'], seller_id))
    mysql.connection.commit()
    cursor.close()

    if decision == 'APPROVED':
        notify_user(seller_id, 'Your business is verified',
                    f"{p['business_name']} now has the business dashboard and shows on Verified Sellers. "
                    f"You can take deals up to Ksh {tier_limit(2):,}.", 'kyc')
    else:
        notify_user(seller_id, "We couldn't verify your business", f"Reason: {reason} You can send it again.", 'kyc')
    return jsonify({'seller_id': seller_id, 'decision': decision}), 200
