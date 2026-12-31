"""The authenticator app on the admin panel."""
import base64
import time

import pytest

from app.services import totp


def login(client, u, password=None):
    return client.post('/api/auth/login', json={'identifier': u['phone'], 'password': password or u['password']})


def code(u, ahead=0):
    return totp.code_at(u['secret'], int(time.time() // 30) + ahead)


def wrong(u):
    good = {code(u, n) for n in (-2, -1, 0, 1, 2)}
    return next(c for c in ('000000', '111111', '222222', '333333', '444444', '555555') if c not in good)


def finish(client, ticket, c):
    return client.post('/api/auth/2fa/login', json={'ticket': ticket, 'code': c})


def calm():
    from app.utils import security
    security._request_log.clear()


@pytest.fixture
def fresh(client, H, db):
    """An admin who has never set up an app."""
    a = H.make_admin()
    db.x("UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL WHERE id = %s", (a['id'],))
    return a


def test_codes_match_the_published_standard():
    secret = base64.b32encode(b'12345678901234567890').decode()
    for at, expected in ((59, '287082'), (1111111109, '081804'), (1234567890, '005924'), (2000000000, '279037')):
        assert totp.code_at(secret, at // 30) == expected
        assert totp.matching_step(secret, expected, at) == at // 30
        assert totp.matching_step(secret, expected, at + 90) is None


def test_sealed_secret_opens_only_for_its_owner():
    s = totp.new_secret()
    sealed = totp.seal(s, 7)
    assert s not in sealed and totp.unseal(sealed, 7) == s and totp.seal(s, 7) != sealed
    with_error = False
    try:
        totp.unseal(sealed, 8)
    except ValueError:
        with_error = True
    assert with_error


def test_password_alone_does_not_sign_an_admin_in(client, H, db):
    a = H.make_admin()
    r = login(client, a)
    body = r.get_json()
    assert r.status_code == 403 and body['code'] == 'TWO_FACTOR_REQUIRED' and body['two_factor'] == 'login'
    assert 'token' not in body and 'user' not in body
    # The ticket is not a sign-in
    assert client.get('/api/admin/metrics', headers={'Authorization': f"Bearer {body['ticket']}"}).status_code in (401, 422)
    assert finish(client, body['ticket'], wrong(a)).status_code == 400
    done = finish(client, body['ticket'], code(a))
    assert done.status_code == 200, done.get_json()
    assert client.get('/api/admin/metrics', headers={'Authorization': f"Bearer {done.get_json()['token']}"}).status_code == 200


def test_emailed_code_does_not_skip_the_app(client, H):
    a = H.make_admin()
    from app.utils import security
    client.post('/api/auth/forgot-password', json={'phone_number': a['phone']})
    # A minute has not passed since sign-up, so the code from then may be spent: ask the table directly
    from app import mysql
    from app.routes.auth import _hash_otp
    with client.application.app_context():
        c = mysql.connection.cursor()
        c.execute("UPDATE otp_verifications SET otp_code = %s, verified_at = NULL, attempts = 0, "
                  "expires_at = NOW() + INTERVAL 1 DAY WHERE phone_number = %s", (_hash_otp(a['phone'], '123456'), a['phone']))
        mysql.connection.commit()
    r = client.post('/api/auth/verify-otp', json={'phone_number': a['phone'], 'otp_code': '123456'})
    assert r.status_code == 403 and r.get_json()['code'] == 'TWO_FACTOR_REQUIRED' and 'token' not in r.get_json()


def test_first_time_setup(client, H, db, fresh, monkeypatch):
    from app.services import email
    mails = []
    monkeypatch.setattr(email, 'send_security_email', lambda *a: mails.append(a))
    t = login(client, fresh).get_json()
    assert t['two_factor'] == 'setup'
    s = client.post('/api/auth/2fa/setup', json={'ticket': t['ticket']}).get_json()
    assert s['address'].startswith('otpauth://totp/ZUNO%20Admin%3A') and s['secret'] in s['address']
    u = {**fresh, 'secret': s['secret']}
    send = lambda c, **k: client.post('/api/auth/2fa/enable', json={'ticket': t['ticket'], 'setup': s['setup'], 'code': c, **k})
    assert send(wrong(u)).status_code == 400
    assert db.one("SELECT totp_secret FROM users WHERE id=%s", (fresh['id'],))['totp_secret'] is None
    done = send(code(u))
    body = done.get_json()
    assert done.status_code == 200 and len(set(body['backup_codes'])) == 8
    row = db.one("SELECT * FROM users WHERE id=%s", (fresh['id'],))
    assert s['secret'] not in str(row) and not any(c in str(row) for c in body['backup_codes'])
    assert len(mails) == 1
    # It cannot be set up a second time over the first, by any route
    assert send(code(u, 1)).status_code == 409
    assert client.post('/api/auth/2fa/setup', json={'ticket': t['ticket']}).status_code == 409
    assert client.get('/api/admin/metrics', headers={'Authorization': f"Bearer {body['token']}"}).status_code == 200


def test_setup_cannot_be_borrowed_from_another_admin(client, H, db, fresh):
    other = H.make_admin()
    db.x("UPDATE users SET totp_secret = NULL WHERE id = %s", (other['id'],))
    t1, t2 = login(client, fresh).get_json()['ticket'], login(client, other).get_json()['ticket']
    s = client.post('/api/auth/2fa/setup', json={'ticket': t1}).get_json()
    r = client.post('/api/auth/2fa/enable', json={'ticket': t2, 'setup': s['setup'], 'code': code({'secret': s['secret']})})
    assert r.status_code == 401
    # A ticket is not a setup, and a setup is not a ticket
    assert client.post('/api/auth/2fa/setup', json={'ticket': s['setup']}).status_code == 401


def test_a_code_works_once(client, H):
    a = H.make_admin()
    ticket = login(client, a).get_json()['ticket']
    c = code(a)
    assert finish(client, ticket, c).status_code == 200
    assert finish(client, ticket, c).status_code == 400
    # an older code does not work after a newer one either
    assert finish(client, ticket, code(a, -1)).status_code == 400


def test_backup_code_works_once_and_in_any_style(client, H, db):
    a = H.make_admin()
    r = client.post('/api/auth/2fa/backup-codes', headers=a['h'], json={'code': code(a)})
    codes = r.get_json()['backup_codes']
    ticket = login(client, a).get_json()['ticket']
    assert finish(client, ticket, codes[0].lower().replace('-', ' ')).status_code == 200
    assert finish(client, ticket, codes[0]).status_code == 400
    assert client.get('/api/auth/2fa', headers=a['h']).get_json()['backup_codes_left'] == 7
    for bad in ('', None, '-----', [], {}):
        assert finish(client, ticket, bad).status_code in (400, 429), bad


def test_guessing_locks_the_account_even_with_the_password(client, H, db):
    a = H.make_admin()
    bad, seen = wrong(a), []
    for _ in range(8):
        calm()
        t = login(client, a)        # the right password in between must not clear the count
        seen.append(finish(client, t.get_json()['ticket'], bad).status_code)
    assert seen == [400] * 8
    calm()
    ticket = t.get_json()['ticket']
    assert finish(client, ticket, code(a)).status_code == 429
    assert login(client, a).status_code == 429


def test_tickets_die_with_the_password_and_with_time(client, H, db, monkeypatch):
    a = H.make_admin()
    ticket = login(client, a).get_json()['ticket']
    from app.routes import two_factor
    monkeypatch.setattr(two_factor, 'TICKET_SECONDS', -1)
    assert finish(client, ticket, code(a)).status_code == 401
    monkeypatch.setattr(two_factor, 'TICKET_SECONDS', 600)
    db.x("UPDATE users SET password_hash = REVERSE(password_hash) WHERE id = %s", (a['id'],))
    assert finish(client, ticket, code(a)).status_code == 401
    for bad in ('', None, 'x', [], 5):
        assert finish(client, bad, code(a)).status_code == 401


def test_old_admin_sessions_stop_working(client, H, db):
    """A session from before the lock, or from before someone became an admin, is not enough."""
    u = H.make_user('buyer')
    assert client.get('/api/auth/profile', headers=u['h']).status_code == 200
    db.x("UPDATE users SET role = 'admin' WHERE id = %s", (u['id'],))
    for path in ('/api/admin/metrics', '/api/auth/profile', '/api/notifications'):
        assert client.get(path, headers=u['h']).status_code == 401, path


def test_moving_to_a_new_phone_ends_every_session(client, H, db):
    a = H.make_admin()
    assert client.post('/api/auth/2fa/remove', headers=a['h'], json={'code': wrong(a)}).status_code == 400
    assert client.post('/api/auth/2fa/remove', headers=a['h'], json={'code': code(a)}).status_code == 200
    assert client.get('/api/admin/metrics', headers=a['h']).status_code == 401
    assert login(client, a).get_json()['two_factor'] == 'setup'


def test_buyers_and_sellers_are_not_asked(client, H):
    for role in ('buyer', 'seller'):
        u = H.make_user(role)
        r = login(client, u)
        assert r.status_code == 200 and r.get_json()['token']
        assert client.get('/api/auth/2fa', headers=u['h']).status_code == 403
        assert client.post('/api/auth/2fa/remove', headers=u['h'], json={'code': '123456'}).status_code == 403
