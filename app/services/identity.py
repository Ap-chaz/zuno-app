# app/services/identity.py
#
# Automatic ID and selfie checks, done by Didit (https://docs.didit.me).
#
#   a clear pass            -> verified, nobody has to look
#   anything unclear        -> the admin's queue, with the photos and what was wrong
#   the first failed check  -> the person may try again
#   the second failed check -> the admin's queue. A computer never has the last word on turning
#                              somebody away.
#
# Nothing the browser or the webhook says is believed. Both only mean "go and look": the result is
# always read from Didit with our own key.
#
#   DIDIT_API_KEY, DIDIT_WORKFLOW_ID   needed to turn it on
#   DIDIT_WEBHOOK_SECRET               proves a message really came from Didit
#   DIDIT_MODE                         test (default) or live
#
# In Didit's test mode the person checking picks the answer themselves. So test mode only works when
# the website runs on this computer: on the real site anyone could approve themselves.

import hashlib
import hmac
import json
import os
import re
import time
from datetime import date, datetime, timedelta
from urllib.parse import urlsplit

import requests

from app import mysql

API = 'https://verification.didit.me/v3'
LOCAL_HOSTS = ('localhost', '127.0.0.1')
FAILS_BEFORE_ADMIN = 2
STARTS_PER_DAY = 5
SESSION_DAYS = 7

# What to tell the person, by Didit's own name for the problem
ADVICE = (
    ('EXPIRED', 'Your ID has expired. Use one that is still valid.'),
    ('MINIMUM_AGE', 'You must be 18 or older to use ZUNO.'),
    ('PRINTED_COPY', 'Use your real ID card, not a copy or a photo of it.'),
    ('SCREEN_CAPTURE', 'Use your real ID card, not a copy or a photo of it.'),
    ('RECOGNIZE_DOCUMENT', 'We could not read your ID. Use good light and hold it still.'),
    ('FACE_MATCH', 'Your selfie did not match the photo on your ID. Use good light and face the camera.'),
    ('LIVENESS', 'We could not check your selfie. Use good light and face the camera.'),
)
DEFAULT_ADVICE = 'We could not check your ID. Use good light, and make sure the whole card is in the picture.'


class ProviderDown(Exception):
    """Didit could not be reached, refused us, or has run out of credit."""


def mode():
    return 'live' if (os.getenv('DIDIT_MODE') or '').strip().lower() == 'live' else 'test'


def enabled():
    if not os.getenv('DIDIT_API_KEY') or not os.getenv('DIDIT_WORKFLOW_ID'):
        return False
    return mode() == 'live' or urlsplit(os.getenv('FRONTEND_URL', '')).hostname in LOCAL_HOSTS


def _call(method, path, **kwargs):
    try:
        r = requests.request(method, API + path, headers={'x-api-key': os.environ['DIDIT_API_KEY']},
                             timeout=10, allow_redirects=False, **kwargs)
        body = r.json()
    except (requests.RequestException, ValueError) as e:
        raise ProviderDown(type(e).__name__) from e
    if r.status_code not in (200, 201) or not isinstance(body, dict):
        # The answer can carry personal details, so only the number goes in the log
        print(f"[IDENTITY] Didit answered {r.status_code}")
        raise ProviderDown(str(r.status_code))
    return body


# ── Starting ──────────────────────────────────────────────────

def start(user):
    """The address to send this person to, or None when they should send photos instead."""
    now = datetime.now()
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user['id'],))     # one at a time
    cursor.execute("""
        SELECT COALESCE(SUM(state = 'DECLINED'), 0) AS failed,
               COALESCE(SUM(created_at > %s), 0) AS today
        FROM identity_sessions WHERE user_id = %s
    """, (now - timedelta(days=1), user['id']))
    seen = cursor.fetchone()
    if seen['failed'] >= FAILS_BEFORE_ADMIN or seen['today'] >= STARTS_PER_DAY:
        mysql.connection.commit()
        cursor.close()
        return None
    try:
        # Asking again while a check is unfinished gives the same check back
        body = _call('POST', '/session/', json={
            'workflow_id': os.environ['DIDIT_WORKFLOW_ID'],
            'vendor_data': f"zuno-{user['id']}",
            'callback': os.getenv('FRONTEND_URL', '').rstrip('/') + '/auth/kyc',
        })
        session_id, url = str(body.get('session_id') or ''), str(body.get('url') or '')
        parts = urlsplit(url)
        host = parts.hostname or ''
        if not session_id or parts.scheme != 'https' or not (host == 'didit.me' or host.endswith('.didit.me')):
            raise ProviderDown('unexpected answer')
    except ProviderDown:
        mysql.connection.rollback()
        cursor.close()
        raise
    cursor.execute("""
        INSERT INTO identity_sessions (user_id, session_id, url, created_at) VALUES (%s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE url = VALUES(url)
    """, (user['id'], session_id, url, now))
    mysql.connection.commit()
    cursor.close()
    return url


# ── Reading the result ────────────────────────────────────────

def _parsed_date(value):
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _plain(number):
    return re.sub(r'[^A-Z0-9]', '', str(number or '').upper())


def read(decision):
    """What the check found, and every reason not to accept it."""
    def rows(name):
        return [r for r in decision.get(name) or [] if isinstance(r, dict)]

    problems, risks = [], []
    # A check that never ran must not count as passed, however the workflow was set up
    for name, label in (('id_verifications', 'ID document'), ('liveness_checks', 'Live selfie'),
                        ('face_matches', 'Selfie and ID photo')):
        found = rows(name)
        if not found:
            problems.append(f"{label}: not checked")
        elif any(r.get('status') != 'Approved' for r in found):
            problems.append(f"{label}: {next(r.get('status') for r in found if r.get('status') != 'Approved')}")
        for r in found:
            for w in r.get('warnings') or []:
                if isinstance(w, dict) and w.get('log_type') != 'information':
                    risks.append(str(w.get('risk') or ''))
                    problems.append(str(w.get('short_description') or w.get('risk') or '')[:150])

    doc = (rows('id_verifications') or [{}])[0]
    name = ' '.join(str(doc.get('full_name') or
                        f"{doc.get('first_name') or ''} {doc.get('last_name') or ''}").split())[:150]
    # A Kenyan ID carries two numbers: the person's own, and the serial number of the card
    numbers = [n for n in (_plain(doc.get('personal_number')), _plain(doc.get('document_number'))) if n]
    born, ends = _parsed_date(doc.get('date_of_birth')), _parsed_date(doc.get('expiration_date'))
    today = date.today()
    if not name:
        problems.append('The name could not be read')
    if not numbers:
        problems.append('The ID number could not be read')
    if not born:
        problems.append('The date of birth could not be read')
    elif (today.year - born.year - ((today.month, today.day) < (born.month, born.day))) < 18:
        problems.append('Under 18')
        risks.append('MINIMUM_AGE')
    if ends and ends < today:
        problems.append('The ID has expired')
        risks.append('DOCUMENT_EXPIRED')
    return {'name': name, 'numbers': numbers, 'born': born, 'risks': risks,
            'problems': list(dict.fromkeys(p for p in problems if p))}


def advice(risks):
    return next((text for word, text in ADVICE if any(word in r for r in risks)), DEFAULT_ADVICE)


def refresh(session_id):
    """
    Ask Didit how one check is going and act on it once. The webhook, the person's own page and the
    worker can all call this at the same moment: the row lock lets one of them do the work.
    """
    decision = _call('GET', f"/session/{session_id}/decision/")
    status = decision.get('status')
    # Test results must never count on the real site, nor real ones in test mode
    if decision.get('environment') != ('live' if mode() == 'live' else 'sandbox') \
            or str(decision.get('session_id')) != session_id:
        print('[IDENTITY] A result from the wrong Didit application was ignored')
        return None
    now = datetime.now()
    cursor = mysql.connection.cursor()
    cursor.execute("SELECT * FROM identity_sessions WHERE session_id = %s FOR UPDATE", (session_id,))
    row = cursor.fetchone()
    if not row or row['state'] != 'OPEN':
        # Finished. Later changes are made in our own admin panel, not in Didit's.
        mysql.connection.commit()
        cursor.close()
        return row and row['state']

    cursor.execute("SELECT * FROM users WHERE id = %s FOR UPDATE", (row['user_id'],))
    user = cursor.fetchone()
    state, reason, tell = 'OPEN', None, None
    # Already verified, or photos sent by hand are with an admin: those must not change under them
    if status in ('Expired', 'Abandoned', 'Kyc Expired') or user['verification_status'] in ('VERIFIED', 'PENDING'):
        state = 'CLOSED'
    elif status in ('Approved', 'In Review', 'Declined'):
        found = read(decision)
        if found['numbers']:
            cursor.execute("""
                SELECT id FROM users WHERE id <> %s AND verification_status = 'VERIFIED'
                  AND REPLACE(UPPER(national_id), ' ', '') IN %s LIMIT 1
            """, (user['id'], tuple(found['numbers'])))
            if cursor.fetchone():
                found['problems'].append('This ID number is already verified on another account')
        if not user['is_active']:
            found['problems'].append('This account is suspended')
        cursor.execute("SELECT COUNT(*) AS n FROM identity_sessions WHERE user_id = %s AND state = 'DECLINED'",
                       (user['id'],))
        failed_before = cursor.fetchone()['n']
        if status == 'Declined' and failed_before + 1 < FAILS_BEFORE_ADMIN:
            state, reason = 'DECLINED', advice(found['risks'])
            tell = ('Your ID check did not go through', f"{reason} You can try again.")
        else:
            passed = status == 'Approved' and not found['problems']
            state = 'APPROVED' if passed else 'DECLINED' if status == 'Declined' else 'REVIEW'
            submission_id = _save(cursor, user, found, session_id, now)
            if passed:
                approve(cursor, submission_id, user, found['name'], None, 'Passed the automatic ID and selfie check.')
                tell = ('Identity verified', 'Your ID check passed. You can now buy and sell on ZUNO.')
            else:
                tell = ('We are checking your ID', 'Our team is looking at your ID. This usually takes under 24 hours.')
    cursor.execute("UPDATE identity_sessions SET state = %s, reason = %s, checked_at = %s, finished_at = %s "
                   "WHERE id = %s", (state, reason, now, None if state == 'OPEN' else now, row['id']))
    mysql.connection.commit()
    cursor.close()

    if tell:
        from app.services.notify import notify_admins, notify_user
        notify_user(user['id'], *tell, 'kyc')
        if state != 'APPROVED' and reason is None:
            notify_admins('New identity check', f"{user['full_name']} needs you to look at their ID.")
    return state


def _save(cursor, user, found, session_id, now):
    """Put the result where the admin reviews identity checks. Returns the submission's id."""
    number = found['numbers'][0] if found['numbers'] else ''
    cursor.execute("""
        INSERT INTO kyc_submissions (seller_id, full_name, national_id_number, date_of_birth, business_name,
            status, submitted_at, provider_session_id, check_notes)
        VALUES (%s, %s, %s, %s, %s, 'SUBMITTED', %s, %s, %s)
        ON DUPLICATE KEY UPDATE
            full_name = VALUES(full_name), national_id_number = VALUES(national_id_number),
            date_of_birth = VALUES(date_of_birth), id_front_url = NULL, id_back_url = NULL, selfie_url = NULL,
            status = 'RESUBMITTED', submitted_at = VALUES(submitted_at), reviewed_at = NULL, reviewed_by = NULL,
            review_notes = NULL, rejection_reason = NULL,
            provider_session_id = VALUES(provider_session_id), check_notes = VALUES(check_notes)
    """, (user['id'], found['name'] or user['full_name'], number, found['born'], user['business_name'],
          now, session_id, json.dumps(found['problems'])))
    cursor.execute("UPDATE users SET verification_status = 'PENDING', national_id = %s WHERE id = %s",
                   (number or None, user['id']))
    cursor.execute("SELECT id FROM kyc_submissions WHERE seller_id = %s", (user['id'],))
    return cursor.fetchone()['id']


def approve(cursor, submission_id, user, name, admin_id, notes):
    """The one place an account becomes verified. The caller commits. `user` needs id and role."""
    now = datetime.now()
    cursor.execute("""
        UPDATE kyc_submissions SET status = 'APPROVED', reviewed_by = %s, review_notes = %s,
               reviewed_at = %s, approved_at = %s WHERE id = %s
    """, (admin_id, notes, now, now, submission_id))
    # The account shows the name on the ID. A buyer stays a buyer: turning them into a seller
    # locked them out of the pages where they pay.
    cursor.execute("""
        UPDATE users SET verification_status = 'VERIFIED', is_verified = TRUE, full_name = %s,
               seller_tier = GREATEST(seller_tier, 1), verified_at = %s, verification_notes = %s
        WHERE id = %s
    """, (name, now, notes, user['id']))
    if user['role'] == 'seller':
        cursor.execute("INSERT IGNORE INTO seller_reputation (seller_id) VALUES (%s)", (user['id'],))


def photos(session_id):
    """
    The pictures for the admin. Didit keeps them and gives addresses that stop working after a
    while, so they are asked for each time and never stored here.
    """
    decision = _call('GET', f"/session/{session_id}/decision/")
    doc = next(iter(decision.get('id_verifications') or []), None) or {}
    face = next(iter(decision.get('face_matches') or []), None) or {}
    live = next(iter(decision.get('liveness_checks') or []), None) or {}

    def safe(url):
        return url if isinstance(url, str) and url.startswith('https://') else None
    return {'id_front_url': safe(doc.get('front_image')), 'id_back_url': safe(doc.get('back_image')),
            'selfie_url': safe(live.get('reference_image')) or safe(face.get('target_image'))}


# ── What the person's page shows ──────────────────────────────

def latest(user_id):
    """Their newest check. Looks at Didit when it is still open, in case the webhook got lost."""
    def newest():
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT * FROM identity_sessions WHERE user_id = %s ORDER BY id DESC LIMIT 1", (user_id,))
        row = cursor.fetchone()
        cursor.close()
        return row
    row = newest()
    if row and row['state'] == 'OPEN' and enabled():
        now = datetime.now()
        cursor = mysql.connection.cursor()
        cursor.execute("UPDATE identity_sessions SET checked_at = %s WHERE id = %s "
                       "AND (checked_at IS NULL OR checked_at < %s)", (now, row['id'], now - timedelta(seconds=3)))
        due = cursor.rowcount == 1
        mysql.connection.commit()
        cursor.close()
        if due:
            try:
                refresh(row['session_id'])
            except ProviderDown:
                pass
            row = newest()
    return row


def check_open_sessions():
    """Worker: finish checks whose webhook never arrived."""
    if not enabled():
        return
    now = datetime.now()
    cursor = mysql.connection.cursor()
    cursor.execute("UPDATE identity_sessions SET state = 'CLOSED', finished_at = %s "
                   "WHERE state = 'OPEN' AND created_at < %s", (now, now - timedelta(days=SESSION_DAYS + 1)))
    mysql.connection.commit()
    cursor.execute("SELECT session_id FROM identity_sessions WHERE state = 'OPEN' AND created_at < %s "
                   "ORDER BY checked_at LIMIT 20", (now - timedelta(minutes=15),))
    waiting = cursor.fetchall()
    cursor.close()
    for row in waiting:
        try:
            refresh(row['session_id'])
        except ProviderDown:
            return


# ── Is this message really from Didit? ────────────────────────

def _whole_numbers(value):
    if isinstance(value, dict):
        return {k: _whole_numbers(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_whole_numbers(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def genuine(raw, headers):
    """Checks the signature and that the message is fresh. Returns the message, or None."""
    secret = (os.getenv('DIDIT_WEBHOOK_SECRET') or '').encode()
    if not secret:
        return None
    try:
        if abs(time.time() - int(headers.get('X-Timestamp', ''))) > 300:
            return None
        body = json.loads(raw.decode('utf-8'))
        tidy = json.dumps(_whole_numbers(body), sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()
    except (ValueError, RecursionError):
        return None
    if not isinstance(body, dict):
        return None
    for header, signed in (('X-Signature-V2', tidy), ('X-Signature', raw)):
        expected = hmac.new(secret, signed, hashlib.sha256).hexdigest()
        if hmac.compare_digest(expected.encode(), headers.get(header, '').encode()):
            return body
    return None
