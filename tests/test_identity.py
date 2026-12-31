"""Automatic ID and selfie checks. Didit itself is played by the `didit` fixture."""
import hashlib
import hmac
import json
import time

import pytest

from app.services import identity


@pytest.fixture
def didit(monkeypatch):
    class Didit:
        results, started, down = {}, [], False

        def set(self, sid, status, **more):
            good = 'Approved'
            self.results[sid] = {
                'session_id': sid, 'status': status, 'environment': 'sandbox',
                'id_verifications': [{'status': good, 'full_name': 'ANN  WANJIRU', 'personal_number': '1234 5678',
                                      'document_number': '900111222', 'date_of_birth': '1990-05-01',
                                      'expiration_date': None, 'warnings': [],
                                      'front_image': 'https://media.didit.me/f.jpg', 'back_image': 'javascript:alert(1)'}],
                'liveness_checks': [{'status': good, 'reference_image': 'https://media.didit.me/s.jpg'}],
                'face_matches': [{'status': good}], **more}
            return self.results[sid]
    d = Didit()
    d.results, d.started = {}, []

    def call(method, path, **kw):
        if d.down:
            raise identity.ProviderDown('500')
        if method == 'POST':
            d.started.append(kw['json'])
            sid = f"s-{len(d.started)}"
            d.set(sid, 'In Progress')
            return {'session_id': sid, 'url': f'https://verify.didit.me/session/{sid}'}
        return d.results[path.split('/')[2]]
    monkeypatch.setattr(identity, '_call', call)
    for k, v in (('DIDIT_API_KEY', 'k'), ('DIDIT_WORKFLOW_ID', 'w'), ('DIDIT_WEBHOOK_SECRET', 'hook-secret'), ('DIDIT_MODE', 'test')):
        monkeypatch.setenv(k, v)
    return d


def begin(client, u, **body):
    from app.utils import security
    security._request_log.clear()
    return client.post('/api/auth/kyc/start', headers=u['h'], json={'consent': True, **body})


def hook(client, sid, secret='hook-secret', at=None, header='X-Signature-V2', **more):
    body = {'session_id': sid, 'status': 'Approved', 'webhook_type': 'status.updated', 'score': 95.0, 'name': 'José', **more}
    raw = json.dumps(body).encode()
    tidy = json.dumps({**body, 'score': 95}, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()
    sig = hmac.new(secret.encode(), tidy if header == 'X-Signature-V2' else raw, hashlib.sha256).hexdigest()
    return client.post('/api/auth/kyc/webhook', data=raw, content_type='application/json',
                       headers={header: sig, 'X-Timestamp': str(int(at or time.time()))})


def person(db, u):
    return db.one("SELECT * FROM users WHERE id = %s", (u['id'],))


def queue(client, a):
    return client.get('/api/admin/kyc/pending', headers=a['h']).get_json()['pending_kyc']


def test_clear_pass_is_approved_without_an_admin(client, H, db, didit):
    u, a = H.make_user('seller'), H.make_admin()
    r = begin(client, u)
    assert r.status_code == 200 and r.get_json()['url'].startswith('https://verify.didit.me/')
    assert u['phone'] not in str(didit.started) and didit.started[0]['callback'] == 'http://localhost:3000/auth/kyc'
    assert person(db, u)['verification_status'] == 'UNVERIFIED'
    didit.set('s-1', 'Approved')
    assert hook(client, 's-1').status_code == 200
    p = person(db, u)
    assert p['verification_status'] == 'VERIFIED' and p['is_verified'] and p['seller_tier'] == 1
    assert p['full_name'] == 'ANN WANJIRU' and p['national_id'] == '12345678'
    assert queue(client, a) == []
    # The same message again changes nothing
    assert hook(client, 's-1').status_code == 200
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id = %s AND title = 'Identity verified'", (u['id'],))['n'] == 1


@pytest.mark.parametrize('what', ['no_face', 'no_live', 'no_doc', 'face_failed', 'young', 'expired', 'no_name', 'no_number', 'warning'])
def test_approved_is_not_enough_when_something_is_off(client, H, db, didit, what):
    u, a = H.make_user('buyer'), H.make_admin()
    begin(client, u)
    d = didit.set('s-1', 'Approved')
    doc = d['id_verifications'][0]
    if what == 'no_face': d['face_matches'] = []
    if what == 'no_live': d['liveness_checks'] = None
    if what == 'no_doc': d['id_verifications'] = []
    if what == 'face_failed': d['face_matches'][0]['status'] = 'Declined'
    if what == 'young': doc['date_of_birth'] = f"{time.localtime().tm_year - 10}-01-01"
    if what == 'expired': doc['expiration_date'] = '2020-01-01'
    if what == 'no_name': doc['full_name'] = None
    if what == 'no_number': doc.update(personal_number=None, document_number='')
    if what == 'warning': doc['warnings'] = [{'risk': 'NAME_MISMATCH', 'log_type': 'warning', 'short_description': 'Odd'}]
    hook(client, 's-1')
    assert person(db, u)['verification_status'] == 'PENDING'
    q = queue(client, a)
    assert len(q) == 1 and q[0]['automatic'] is True and q[0]['check_notes']


def test_first_fail_may_retry_second_goes_to_the_admin(client, H, db, didit):
    u, a = H.make_user('buyer'), H.make_admin()
    begin(client, u)
    didit.set('s-1', 'Declined')['id_verifications'][0].update(
        status='Declined', warnings=[{'risk': 'PRINTED_COPY_DETECTED', 'log_type': 'error', 'short_description': 'Printed copy'}])
    hook(client, 's-1')
    s = client.get('/api/auth/kyc/status', headers=u['h']).get_json()
    assert s['kyc_status'] == 'UNVERIFIED' and s['check']['state'] == 'DECLINED' and 'real ID card' in s['check']['reason']
    assert queue(client, a) == []
    assert begin(client, u).status_code == 200
    didit.set('s-2', 'Declined')['face_matches'][0]['status'] = 'Declined'
    hook(client, 's-2')
    q = queue(client, a)
    assert len(q) == 1 and person(db, u)['verification_status'] == 'PENDING'
    assert begin(client, u).status_code == 409
    # The photos are looked up when the admin opens them, and only real web addresses get through
    p = client.get(f"/api/admin/kyc/{q[0]['id']}/photos", headers=a['h']).get_json()
    assert p == {'id_front_url': 'https://media.didit.me/f.jpg', 'id_back_url': None, 'selfie_url': 'https://media.didit.me/s.jpg'}
    assert client.get(f"/api/admin/kyc/{q[0]['id']}/photos", headers=u['h']).status_code == 403
    r = client.post(f"/api/admin/kyc/{q[0]['id']}/review", headers=a['h'], json={'decision': 'APPROVED', 'review_notes': 'Looked at the photos'})
    assert r.status_code == 200, r.get_json()
    assert person(db, u)['verification_status'] == 'VERIFIED'


def test_after_the_admin_turns_them_down_they_send_photos(client, H, db, didit):
    u, a = H.make_user('buyer'), H.make_admin()
    for n in (1, 2):
        begin(client, u)
        didit.set(f's-{n}', 'Declined')
        hook(client, f's-{n}')
    sub = queue(client, a)[0]['id']
    client.post(f'/api/admin/kyc/{sub}/review', headers=a['h'], json={
        'decision': 'REJECTED', 'review_notes': 'Not clear at all', 'rejection_reason': 'Photo is not clear'})
    r = begin(client, u)
    assert r.status_code == 409 and r.get_json()['code'] == 'SEND_PHOTOS'


def test_one_id_one_account(client, H, db, didit):
    first, second = H.make_user('seller'), H.make_user('seller')
    db.x("UPDATE users SET verification_status='VERIFIED', national_id='900111222' WHERE id=%s", (first['id'],))
    begin(client, second)
    didit.set('s-1', 'Approved')      # its card number is the one the first account used
    hook(client, 's-1')
    assert person(db, second)['verification_status'] == 'PENDING'


def test_forged_messages_are_refused(client, H, db, didit):
    u = H.make_user('seller')
    begin(client, u)
    didit.set('s-1', 'Approved')
    assert hook(client, 's-1', secret='guess').status_code == 401
    assert hook(client, 's-1', at=time.time() - 900).status_code == 401
    assert client.post('/api/auth/kyc/webhook', json={'session_id': 's-1', 'status': 'Approved'}).status_code == 401
    assert client.post('/api/auth/kyc/webhook', data=b'\xff[', headers={'X-Timestamp': 'x'}).status_code == 401
    assert person(db, u)['verification_status'] == 'UNVERIFIED'
    assert hook(client, 's-1', header='X-Signature').status_code == 200
    assert person(db, u)['verification_status'] == 'VERIFIED'


def test_a_genuine_message_is_still_checked_with_didit(client, H, db, didit):
    """The message says Approved. Didit, asked directly, says the check is not finished."""
    u = H.make_user('seller')
    begin(client, u)
    assert hook(client, 's-1').status_code == 200
    assert person(db, u)['verification_status'] == 'UNVERIFIED'
    didit.down = True
    assert hook(client, 's-1').status_code == 503
    assert hook(client, 'unknown').status_code == 200


def test_test_results_never_count_on_the_real_site(client, H, db, didit, monkeypatch):
    u = H.make_user('seller')
    begin(client, u)
    didit.set('s-1', 'Approved')
    monkeypatch.setenv('DIDIT_MODE', 'live')
    monkeypatch.setenv('FRONTEND_URL', 'https://escrowzuno.co.ke')
    assert identity.enabled()
    hook(client, 's-1')
    client.get('/api/auth/kyc/status', headers=u['h'])
    assert person(db, u)['verification_status'] == 'UNVERIFIED'
    for m in ('test', '', 'LIVEISH'):
        monkeypatch.setenv('DIDIT_MODE', m)
        assert not identity.enabled()
        assert begin(client, u).get_json()['code'] == 'SEND_PHOTOS'


def test_lost_message_is_picked_up_by_the_page_and_the_worker(client, H, db, didit):
    u, v = H.make_user('seller'), H.make_user('buyer')
    begin(client, u); begin(client, v)
    didit.set('s-1', 'Approved')
    didit.set('s-2', 'Approved')['id_verifications'][0].update(personal_number='555', document_number='777')
    s = client.get('/api/auth/kyc/status', headers=u['h']).get_json()
    assert s['is_verified'] and s['check']['state'] == 'APPROVED' and s['automatic'] is True
    db.x("UPDATE identity_sessions SET created_at = NOW() - INTERVAL 1 HOUR")
    with client.application.app_context():
        identity.check_open_sessions()
    assert person(db, v)['verification_status'] == 'VERIFIED'


def test_falls_back_to_photos(client, H, db, didit, monkeypatch):
    u = H.make_user('seller')
    assert client.post('/api/auth/kyc/start', headers=u['h'], json={}).status_code == 400
    assert client.post('/api/auth/kyc/start', json={'consent': True}).status_code == 401
    didit.down = True
    assert begin(client, u).get_json()['code'] == 'SEND_PHOTOS'
    didit.down = False
    monkeypatch.setenv('DIDIT_API_KEY', '')
    assert begin(client, u).get_json()['code'] == 'SEND_PHOTOS'
    assert client.get('/api/auth/kyc/status', headers=u['h']).get_json()['automatic'] is False


def test_only_sends_people_to_didit(client, H, didit, monkeypatch):
    u = H.make_user('seller')
    for bad in ('https://evil.com/', 'https://didit.me.evil.com/', 'http://verify.didit.me/', 'https://notdidit.me/', ''):
        monkeypatch.setattr(identity, '_call', lambda *a, bad=bad, **k: {'session_id': 'x', 'url': bad})
        assert begin(client, u).get_json()['code'] == 'SEND_PHOTOS', bad


def test_photos_with_an_admin_are_not_swapped(client, H, db, didit):
    """Photos sent by hand while an automatic check is still open must stay as the admin sees them."""
    u = H.make_user('seller')
    begin(client, u)
    db.x("INSERT INTO kyc_submissions (seller_id, full_name, national_id_number, id_front_url, selfie_url, submitted_at) "
         "VALUES (%s, 'By Hand', '999', 'https://a/f', 'https://a/s', NOW())", (u['id'],))
    db.x("UPDATE users SET verification_status = 'PENDING' WHERE id = %s", (u['id'],))
    didit.set('s-1', 'Approved')
    hook(client, 's-1')
    assert db.one("SELECT full_name FROM kyc_submissions")['full_name'] == 'By Hand'
    assert person(db, u)['verification_status'] == 'PENDING'


def test_starts_are_limited(client, H, db, didit):
    u = H.make_user('seller')
    codes = [begin(client, u).status_code for _ in range(6)]
    assert codes == [200] * 5 + [409]
