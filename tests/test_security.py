"""Each test here is an attack or an accident that used to work."""
import io
import json
import os

import pytest
import requests

from app.services import funding, intasend, payouts, upload
from app.services.escrow import SPLIT, settle_transaction


@pytest.fixture
def gateway(monkeypatch):
    """A pretend IntaSend. `paid[invoice]` is what its API would answer."""
    paid = {}
    monkeypatch.setenv('INTASEND_SECRET_KEY', 'test-secret')
    monkeypatch.setattr(funding, 'is_intasend_configured', lambda: True)
    monkeypatch.setattr(funding, 'intasend_verify', lambda i: paid.get(i))
    from app.routes import payments
    monkeypatch.setattr(payments, 'intasend_verify', lambda i: paid.get(i))
    monkeypatch.setattr(payments, 'is_intasend_configured', lambda: True)
    funding._last_check.clear()
    return paid


def deal(H, db, invoice='INV1', amount=1000):
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    t = H.make_txn(s, b, status='PENDING', amount=amount)
    db.x("INSERT INTO mpesa_events (kind, reference, payload) VALUES ('INTASEND_INIT',%s,%s)",
         (invoice, json.dumps({'transaction_id': t})))
    return s, b, t


def status(db, t):
    return db.one("SELECT status FROM transactions WHERE id=%s", (t,))['status']


def hook(client, **body):
    return client.post('/api/payments/intasend/webhook', json=body)


# ── Paying for a deal ────────────────────────────────────────
def test_spoofed_webhook_does_not_fund(client, H, db, gateway):
    _, _, t = deal(H, db)
    hook(client, invoice_id='INV1', state='COMPLETE', value='1025', api_ref=t)
    assert status(db, t) == 'PENDING'
    gateway['INV1'] = {'state': 'PENDING', 'value': '1025', 'api_ref': t}
    hook(client, invoice_id='INV1', state='COMPLETE', value='1025', api_ref=t)
    assert status(db, t) == 'PENDING'


@pytest.mark.parametrize('value', ['1', '1024.99', None, 'nan', ''])
def test_partial_or_unknown_amount_does_not_fund(client, H, db, gateway, value):
    _, b, t = deal(H, db)
    a = H.make_admin()
    gateway['INV1'] = {'state': 'COMPLETE', 'value': value, 'api_ref': t, 'currency': 'KES'}
    hook(client, invoice_id='INV1', state='COMPLETE', value='1025', api_ref=t)
    r = client.get(f'/api/payments/status/{t}', headers=b['h']).get_json()
    assert status(db, t) == 'PENDING' and r['is_paid'] is False and r['last_failure']
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id=%s", (a['id'],))['n'] == 1


def test_other_currency_does_not_fund(client, H, db, gateway):
    _, _, t = deal(H, db)
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t, 'currency': 'UGX'}
    hook(client, invoice_id='INV1')
    assert status(db, t) == 'PENDING'


def test_payment_for_another_deal_does_not_fund(client, H, db, gateway):
    _, _, t = deal(H, db)
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': 'ZNO-SOMETHING-ELSE'}
    hook(client, invoice_id='INV1', api_ref=t)
    assert status(db, t) == 'PENDING'


def test_one_payment_reported_twice_under_two_names_raises_no_alarm(client, H, db, gateway):
    _, _, t = deal(H, db)
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025.00', 'api_ref': t}
    hook(client, invoice_id='INV1')
    assert status(db, t) == 'FUNDED'
    gateway['INV1']['mpesa_reference'] = 'SFK123'
    hook(client, invoice_id='INV1')
    hook(client, invoice_id='INV1')
    row = db.one("SELECT payment_reference, amount_paid FROM transactions WHERE id=%s", (t,))
    assert row['payment_reference'] == 'SFK123' and int(row['amount_paid']) == 1025
    assert not db.q("SELECT 1 FROM transaction_logs WHERE action='PAYMENT_ON_CLOSED_DEAL'")


def test_paying_the_first_of_two_requests_still_funds(client, H, db, gateway):
    _, b, t = deal(H, db)
    db.x("INSERT INTO mpesa_events (kind, reference, payload) VALUES ('INTASEND_INIT','INV2',%s)",
         (json.dumps({'transaction_id': t}),))
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t, 'mpesa_reference': 'M1'}
    gateway['INV2'] = {'state': 'FAILED', 'failed_reason': 'Cancelled', 'api_ref': t}
    assert client.get(f'/api/payments/status/{t}', headers=b['h']).get_json()['is_paid'] is True


def test_second_real_payment_is_flagged_once(client, H, db, gateway):
    _, _, t = deal(H, db)
    H.make_admin()
    db.x("INSERT INTO mpesa_events (kind, reference, payload) VALUES ('INTASEND_INIT','INV2',%s)",
         (json.dumps({'transaction_id': t}),))
    for i, ref in (('INV1', 'M1'), ('INV2', 'M2')):
        gateway[i] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t, 'mpesa_reference': ref}
    hook(client, invoice_id='INV1')
    hook(client, invoice_id='INV2')
    hook(client, invoice_id='INV2')
    assert len(db.q("SELECT 1 FROM transaction_logs WHERE action='PAYMENT_ON_CLOSED_DEAL'")) == 1


def test_cancelling_a_deal_that_was_just_paid_is_refused(client, H, db, gateway):
    _, b, t = deal(H, db)
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t}
    r = client.post(f'/api/transactions/{t}/cancel', headers=b['h'], json={'reason': 'changed my mind'})
    assert r.status_code in (400, 409) and status(db, t) == 'FUNDED'


def test_worker_finds_a_payment_whose_webhook_got_lost(app, H, db, gateway, monkeypatch):
    from app.services import scheduler
    _, _, t = deal(H, db)
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t}
    scheduler.recover_missed_payments(app)
    assert status(db, t) == 'FUNDED'


# ── Paying out ───────────────────────────────────────────────
class Reply:
    def __init__(self, code, body=None):
        self.status_code, self.ok, self._b = code, code < 400, body
        self.content = b'x'

    def json(self):
        if self._b is None:
            raise ValueError('not json')
        return self._b


@pytest.mark.parametrize('answer,retry,unsure', [
    (requests.exceptions.ReadTimeout(), False, True),
    (requests.exceptions.ConnectionError('dropped'), False, True),
    (requests.exceptions.ConnectTimeout(), True, None),
    (Reply(502), False, True), (Reply(200), False, True), (Reply(200, {}), False, True),
    (Reply(409, {}), False, True), (Reply(400, {'detail': 'bad'}), False, False)])
def test_payout_is_only_resent_when_it_never_left(monkeypatch, answer, retry, unsure):
    monkeypatch.setenv('INTASEND_SECRET_KEY', 'x')

    def post(*a, **k):
        if isinstance(answer, Exception):
            raise answer
        return answer
    monkeypatch.setattr(intasend.requests, 'post', post)
    r = intasend.send_b2c_payment('+254711000001', 500, 'T1', idempotency_key='k')
    assert not r['success'] and r['retryable'] is retry and r.get('uncertain') is unsure


@pytest.mark.parametrize('body,want', [
    ({'status': 'Completed', 'status_code': 'BC100', 'transactions': [{'status': 'Failed', 'status_code': 'TF106'}]}, 'FAILED'),
    ({'status': 'Completed', 'status_code': 'BC100', 'transactions': []}, 'PENDING'),
    ({'status': 'Completed', 'transactions': [{'status': 'Successful', 'status_code': 'TS100', 'provider_reference': 'R'}]}, 'COMPLETED'),
    ({'status': 'Processing', 'transactions': [{'status': 'Pending', 'status_code': 'TP101'}]}, 'PENDING')])
def test_payout_status_reads_the_transfer_not_the_batch(monkeypatch, body, want):
    monkeypatch.setenv('INTASEND_SECRET_KEY', 'x')
    monkeypatch.setattr(intasend.requests, 'post', lambda *a, **k: Reply(200, body))
    assert intasend.check_payout_status('TR1')['state'] == want


def payout(H, db, st='PROCESSING'):
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    t = H.make_txn(s, b, status='COMPLETED')
    db.x("INSERT INTO payouts (transaction_id, seller_id, payout_type, amount, mpesa_number, status, conversation_id, "
         "processing_started_at) VALUES (%s,%s,'SELLER_RELEASE',975,%s,%s,'TR1',NOW())",
         (t, s['id'], s['phone'], st))
    return s, db.one("SELECT * FROM payouts")


def test_spoofed_payout_webhook_changes_nothing(client, H, db, gateway, monkeypatch):
    s, p = payout(H, db)
    monkeypatch.setattr(intasend, 'check_payout_status',
                        lambda i: {'state': 'PENDING', 'receipt': None, 'reason': None})
    body = {'topic': 'send_money', 'tracking_id': 'TR1', 'status_code': 'BC100', 'status': 'Completed',
            'transactions': [{'status_code': 'TS100', 'status': 'Successful'}]}
    assert hook(client, **body).status_code == 200
    assert db.one("SELECT status FROM payouts")['status'] == 'PROCESSING'
    monkeypatch.setattr(intasend, 'check_payout_status',
                        lambda i: {'state': 'COMPLETED', 'receipt': 'R9', 'reason': None})
    hook(client, **body)
    hook(client, **body)
    assert db.one("SELECT status, mpesa_reference r FROM payouts") == {'status': 'COMPLETED', 'r': 'R9'}
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id=%s", (s['id'],))['n'] == 1


def test_retry_asks_the_gateway_first(client, H, db, gateway, monkeypatch):
    from app.routes import admin
    _, p = payout(H, db, 'NEEDS_REVIEW')
    a = H.make_admin()
    monkeypatch.setattr(admin, 'is_intasend_configured', lambda: True)
    url = f"/api/admin/payouts/{p['id']}/retry"
    monkeypatch.setattr(intasend, 'check_payout_status', lambda i: {'state': 'PENDING', 'receipt': None, 'reason': None})
    assert client.post(url, headers=a['h'], json={'confirmed_not_paid': True}).status_code == 409
    monkeypatch.setattr(intasend, 'check_payout_status', lambda i: {'state': 'COMPLETED', 'receipt': 'R', 'reason': None})
    assert client.post(url, headers=a['h'], json={'confirmed_not_paid': True}).status_code == 409
    assert db.one("SELECT status FROM payouts")['status'] == 'COMPLETED'


def test_cannot_mark_paid_while_it_is_being_sent(client, H, db):
    _, p = payout(H, db)
    a = H.make_admin()
    r = client.post(f"/api/admin/payouts/{p['id']}/mark-paid", headers=a['h'], json={'reference': 'X'})
    assert r.status_code == 409 and db.one("SELECT status FROM payouts")['status'] == 'PROCESSING'


def test_split_too_small_for_mpesa_is_refused(app, H, db):
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    t = H.make_txn(s, b, status='DISPUTED')
    with app.app_context():
        assert settle_transaction(t, SPLIT, ('DISPUTED',), 'x', split_buyer_amount=5,
                                  split_seller_amount=900).code == 'BAD_SPLIT'
    assert status(db, t) == 'DISPUTED'


# ── Signing in ───────────────────────────────────────────────
def test_old_token_dies_with_the_password_and_with_suspension(client, H, db):
    u = H.make_user('buyer')
    assert client.get('/api/auth/profile', headers=u['h']).status_code == 200
    db.x("DELETE FROM otp_verifications")     # or it says a code was sent a moment ago
    client.post('/api/auth/forgot-password', json={'phone_number': u['phone']})
    r = client.post('/api/auth/reset-password', json={
        'phone_number': u['phone'], 'otp_code': H.last_otp(u['phone']), 'new_password': 'N3w-Passw0rd'})
    assert r.status_code == 200, r.get_json()
    assert client.get('/api/auth/profile', headers=u['h']).status_code == 401
    v = H.make_user('buyer')
    db.x("UPDATE users SET is_active=0 WHERE id=%s", (v['id'],))
    assert client.get('/api/auth/profile', headers=v['h']).status_code == 401


def test_reset_does_not_reveal_who_has_an_account(client, H):
    H.make_user('buyer', phone='0711222333')
    ask = lambda p: client.post('/api/auth/reset-password', json={
        'phone_number': p, 'otp_code': '123456', 'new_password': 'N3w-Passw0rd'})
    a, b = ask('0711222333'), ask('0799888777')
    assert a.status_code == b.status_code == 400 and a.get_json() == b.get_json()


def test_very_long_password_is_refused_not_a_crash(client, H):
    u = H.make_user('buyer')
    assert client.post('/api/auth/login', json={'identifier': u['phone'], 'password': 'Aa1' * 40}).status_code == 401
    assert client.post('/api/auth/register', json={'full_name': 'A B', 'phone_number': '0712000999',
                                                   'password': 'Aa1!' * 30, 'role': 'buyer'}).status_code == 400


def test_nobody_becomes_admin_from_an_address_in_the_code(app, H, db, monkeypatch):
    from app import _ensure_schema
    u = H.make_user('buyer')
    db.x("UPDATE users SET email='boss@example.com', email_verified=0 WHERE id=%s", (u['id'],))
    monkeypatch.setenv('ADMIN_EMAILS', 'boss@example.com')
    monkeypatch.delenv('ADMIN_EMAIL', raising=False)
    with app.app_context():
        _ensure_schema()
        assert db.one("SELECT role FROM users WHERE id=%s", (u['id'],))['role'] == 'buyer'
        db.x("UPDATE users SET email_verified=1 WHERE id=%s", (u['id'],))
        _ensure_schema()
    assert db.one("SELECT role FROM users WHERE id=%s", (u['id'],))['role'] == 'admin'
    code = open(os.path.join(os.path.dirname(os.path.dirname(__file__)), 'app', '__init__.py'), encoding='utf-8').read()
    assert '@gmail.com' not in code


def test_body_that_is_not_an_object_is_a_clean_error(client, H):
    for body in ([1], 'x', 5):
        assert client.post('/api/auth/login', json=body).status_code == 400


# ── Identity check ───────────────────────────────────────────
JPG = b'\xff\xd8\xff\xe0' + b'0' * 40


def send_kyc(client, u, number='12345678', photo=JPG):
    return client.post('/api/auth/kyc/submit', headers=u['h'], content_type='multipart/form-data', data={
        'full_name': 'Jane Doe', 'national_id_number': number, 'date_of_birth': '1990-01-01',
        'id_front': (io.BytesIO(photo), 'f.jpg', 'image/jpeg'), 'selfie': (io.BytesIO(photo), 's.jpg', 'image/jpeg')})


@pytest.fixture
def cloud(monkeypatch):
    sent = []

    def go(file, uid, kind):
        sent.append(kind)
        return {'success': True, 'url': f'https://res.cloudinary.com/x/image/authenticated/s--a--/{uid}_{kind}.jpg'}
    monkeypatch.setattr(upload, 'upload_id_document', go)
    return sent


def test_id_photos_must_be_photos(client, H, cloud):
    u = H.make_user('seller')
    assert send_kyc(client, u, photo=b'<html><script>alert(1)</script>').status_code == 400
    assert not cloud


def test_decision_never_lands_on_someone_else(client, H, db, cloud):
    a = H.make_admin()
    other = H.make_user('seller')
    u = H.make_user('seller')
    assert send_kyc(client, u).status_code in (200, 201)
    sub = client.get('/api/admin/kyc/pending', headers=a['h']).get_json()['pending_kyc']
    assert len(sub) == 1
    ok = {'decision': 'APPROVED', 'review_notes': 'Matches the ID'}
    # an account number is not a submission number
    for wrong in (other['id'], u['id'], 9999):
        if wrong != sub[0]['id']:
            assert client.post(f'/api/admin/kyc/{wrong}/review', headers=a['h'], json=ok).status_code == 404
    assert client.post(f"/api/admin/kyc/{sub[0]['id']}/review", headers=a['h'], json=ok).status_code == 200
    assert client.post(f"/api/admin/kyc/{sub[0]['id']}/review", headers=a['h'], json=ok).status_code == 409
    who = {r['id']: r['verification_status'] for r in db.q("SELECT id, verification_status FROM users")}
    assert who[u['id']] == 'VERIFIED' and who[other['id']] == 'UNVERIFIED'


def test_one_id_number_one_verified_account(client, H, db, cloud):
    first = H.make_user('seller', tier=1)
    db.x("UPDATE users SET national_id='1234 5678' WHERE id=%s", (first['id'],))
    assert send_kyc(client, H.make_user('seller')).status_code == 409


def test_papers_cannot_change_while_under_review(client, H, cloud):
    u = H.make_user('seller')
    assert send_kyc(client, u).status_code in (200, 201)
    assert send_kyc(client, u, number='87654321').status_code == 409


def test_verified_name_is_locked(client, H):
    u = H.make_user('seller', tier=1)
    assert client.put('/api/auth/profile', headers=u['h'], json={'full_name': 'Safaricom PLC'}).status_code == 400
    assert client.put('/api/auth/profile', headers=u['h'], json={'bio': 'Shoes'}).status_code == 200


def test_unverified_seller_cannot_be_listed(client, H):
    a, s = H.make_admin(), H.make_user('seller')
    r = client.post(f"/api/admin/users/{s['id']}/listing", headers=a['h'], json={'listed': True})
    assert r.status_code == 400, r.get_json()


# ── Deals ────────────────────────────────────────────────────
def ask(client, b, s, **more):
    return client.post('/api/contracts/create', headers=b['h'], json={
        'seller_id': s['id'], 'item_name': 'TV', 'agreed_amount': 1000, 'delivery_method': 'IN_PERSON',
        'buyer_expectations': 'A 55 inch TV, boxed, with warranty', **more})


def test_same_person_with_two_accounts_cannot_deal(client, H, db):
    s, b = H.make_user('seller', tier=1), H.make_user('buyer', verified_kyc=True)
    assert ask(client, b, s, buyer_name='The President').status_code == 201
    assert db.one("SELECT buyer_name n FROM deal_contracts")['n'] == 'Buyer 2'
    db.x("UPDATE users SET national_id='A-123 456'")
    assert ask(client, b, s).status_code == 400


def test_one_agreement_makes_one_deal(client, H, db):
    s, b = H.make_user('seller', tier=1), H.make_user('buyer', verified_kyc=True)
    cid = ask(client, b, s).get_json()['contract_id']
    db.x("UPDATE deal_contracts SET status='AGREED'")
    go = lambda: client.post('/api/transactions/create', headers=s['h'], json={'contract_id': cid}).status_code
    assert go() == 201 and go() == 409


def test_strangers_cannot_touch_a_deal(client, H, db):
    s, b = H.make_user('seller', tier=1), H.make_user('buyer')
    t = H.make_txn(s, b, status='INSPECTION')
    x = H.make_user('buyer')
    for path in ('approve', 'cancel', 'dispute'):
        assert client.post(f'/api/transactions/{t}/{path}', headers=x['h'],
                           json={'reason': 'x', 'description': 'y' * 40}).status_code in (403, 404)
    assert client.get(f'/api/payments/status/{t}', headers=x['h']).status_code in (403, 404)
    assert status(db, t) == 'INSPECTION'


# ── Everything else ──────────────────────────────────────────
def test_admin_pages_refuse_everyone_else(app, client, H):
    u = H.make_user('seller', tier=1)
    checked = 0
    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith('/api/admin'):
            continue
        url = rule.rule.replace('<int:', '<').replace('<string:', '<')
        import re
        url = re.sub('<[^>]+>', '1', url)
        for m in rule.methods - {'HEAD', 'OPTIONS'}:
            assert client.open(url, method=m, json={}).status_code == 401, (m, url)
            assert client.open(url, method=m, json={}, headers=u['h']).status_code == 403, (m, url)
            checked += 1
    assert checked > 15


def test_product_links_cannot_run_code(client, H):
    s = H.make_user('seller', tier=1)
    p = {'name': 'Shoe', 'price': 500, 'description': 'x'}
    for bad in ('javascript:alert(1)', 'http://a.com', 'https://a.com/"onclick="x'):
        assert client.post('/api/catalog/add', headers=s['h'], json={**p, 'external_link': bad}).status_code == 400
        assert client.post('/api/catalog/add', headers=s['h'], json={**p, 'photos': [bad]}).status_code == 400
    assert client.post('/api/catalog/add', headers=s['h'], json={**p, 'external_link': 'https://a.com/x'}).status_code == 201


def test_nonsense_in_the_address_is_not_a_crash(client):
    for url in ('/api/catalog/search?min=x&max=nan&page=-4', '/api/reputation/leaderboard?limit=-5'):
        assert client.get(url).status_code == 200


def test_support_messages_go_to_the_right_inbox(client, db, monkeypatch):
    from app.services import email
    sent = []
    monkeypatch.setenv('BREVO_API_KEY', 'x')
    monkeypatch.setattr(email, '_send_via_brevo', lambda *a, **k: sent.append((a, k)) or True)
    r = client.post('/api/support/tickets', json={
        'name': 'Ann <b>', 'email': 'ann@example.com', 'subject': 'Hi\nBcc: x@y.com', 'message': '<script>1</script>'})
    assert r.status_code == 201, r.get_json()
    (to, _, title, html, _), k = sent[0]
    assert to == 'escrowzuno@gmail.com' and k['reply_to'] == 'ann@example.com'
    assert '\n' not in title and '<script>' not in html
    assert client.post('/api/support/tickets', json={'name': 'A', 'email': 'a@b.com,c@d.com', 'subject': 's',
                                                     'message': 'm'}).status_code == 400


def test_old_addresses_are_gone():
    root = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'app')
    for folder, _, files in os.walk(root):
        for name in files:
            if name.endswith('.py'):
                assert 'support@' not in open(os.path.join(folder, name), encoding='utf-8').read(), name
