"""ZUNO checkout on a seller's own website."""
import hashlib
import hmac
import json

import pytest

from app.services import email as email_mod, funding, webhooks


@pytest.fixture
def shop(client, H):
    """A verified seller with a test key and a live key."""
    s = H.make_user('seller', tier=1)

    def key(mode='test', **more):
        r = client.post('/api/seller/developers/keys', headers=s['h'], json={'mode': mode, 'label': 'Shop', **more})
        assert r.status_code == 201, r.get_json()
        return r.get_json()
    s['key'] = key
    return s


@pytest.fixture
def inbox(monkeypatch):
    sent = []
    monkeypatch.setattr(email_mod, 'send_guest_email', lambda *a: sent.append(a) or True)
    return sent


@pytest.fixture
def gateway(monkeypatch):
    from app.routes import payments
    paid, prompts = {}, []

    def push(phone, amount, txn_id):
        prompts.append((phone, int(amount), txn_id))
        return {'success': True, 'invoice_id': f'INV{len(prompts)}', 'state': 'PENDING'}
    for m in (funding, payments):
        monkeypatch.setattr(m, 'is_intasend_configured', lambda: True)
        monkeypatch.setattr(m, 'intasend_verify', lambda i: paid.get(i))
    monkeypatch.setattr(payments, 'intasend_stk_push', push)
    funding._last_check.clear()
    payments._last_push.clear()
    paid['prompts'] = prompts
    return paid


def bearer(k):
    return {'Authorization': f'Bearer {k}'}


def start(client, k, **more):
    return client.post('/api/v1/checkout/sessions', headers=bearer(k),
                       json={'amount': 1000, 'item_name': 'Bag', 'api_ref': 'ORDER-1', **more})


BUYER = {'name': 'Ann Wanjiru', 'phone': '0722333444', 'email': 'ann@example.com'}


def pay(client, sid, **more):
    return client.post(f'/api/v1/checkout/sessions/{sid}/pay', json={**BUYER, **more})


def paid_order(client, shop, **key):
    k = shop['key'](**key)
    sid = start(client, k['key']['public_key']).get_json()['session_id']
    r = pay(client, sid)
    assert r.status_code == 200, r.get_json()
    return k, sid, r.get_json()


# ── Keys ─────────────────────────────────────────────────────
def test_secret_is_shown_once_and_only_its_hash_is_kept(client, shop, db):
    k = shop['key']()
    secret = k['secret_key']
    assert secret.startswith('zuno_sk_test_') and k['key']['public_key'].startswith('zuno_pk_test_')
    row = db.one("SELECT * FROM merchant_api_keys")
    assert row['secret_key_hash'] == hashlib.sha256(secret.encode()).hexdigest()
    assert secret not in str(row)
    listed = client.get('/api/seller/developers/keys', headers=shop['h']).get_data(as_text=True)
    assert secret not in listed and k['webhook_secret'] not in listed and row['secret_key_hash'] not in listed


def test_live_keys_need_a_checked_identity_and_a_seller_account(client, H):
    s, b = H.make_user('seller'), H.make_user('buyer', verified_kyc=True)
    go = lambda u, m: client.post('/api/seller/developers/keys', headers=u['h'], json={'mode': m}).status_code
    assert go(s, 'live') == 403 and go(s, 'test') == 201 and go(b, 'test') == 403
    assert client.post('/api/seller/developers/keys', json={'mode': 'test'}).status_code == 401


def test_only_the_owner_can_change_or_turn_off_a_key(client, H, shop):
    k = shop['key']()
    url = f"/api/seller/developers/keys/{k['key']['id']}"
    other = H.make_user('seller', tier=1)
    assert client.patch(url, headers=other['h'], json={'label': 'x'}).status_code == 404
    assert client.delete(url, headers=other['h']).status_code == 404
    assert client.patch(url, headers=shop['h'], json={'webhook_url': 'https://shop.example.com/hook'}).status_code == 200
    assert client.delete(url, headers=shop['h']).status_code == 200
    assert start(client, k['key']['public_key']).status_code == 401
    assert start(client, k['secret_key']).status_code == 401


def test_webhooks_cannot_point_inside_our_network(client, shop, monkeypatch):
    url = f"/api/seller/developers/keys/{shop['key']()['key']['id']}"
    for bad in ('http://shop.example.com', 'https://127.0.0.1/', 'https://localhost/', 'https://a:b@shop.example.com/',
                'https://shop.example.com:3306/', 'file:///etc/passwd'):
        assert client.patch(url, headers=shop['h'], json={'webhook_url': bad}).status_code == 400, bad
    for ip in ('10.0.0.5', '169.254.169.254', '127.0.0.1', 'fd00::1'):
        monkeypatch.setattr(webhooks.socket, 'getaddrinfo', lambda *a, ip=ip, **k: [(2, 1, 6, '', (ip, 443))])
        with pytest_raises(ValueError):
            webhooks.post_json('https://shop.example.com/', '{}', {})


class pytest_raises:
    def __init__(self, kind):
        self.kind = kind

    def __enter__(self):
        return self

    def __exit__(self, kind, *_):
        assert kind and issubclass(kind, self.kind), f'expected {self.kind}, got {kind}'
        return True


# ── Opening a checkout ───────────────────────────────────────
def test_checkout_checks_price_key_and_website(client, shop):
    k = shop['key'](allowed_origins=['https://shop.example.com'])
    pk = k['key']['public_key']
    ok = {**bearer(pk), 'Origin': 'https://shop.example.com'}
    body = {'amount': 1000, 'item_name': 'Bag'}
    post = lambda h, **m: client.post('/api/v1/checkout/sessions', headers=h, json={**body, **m})
    r = post(ok)
    assert r.status_code == 201 and r.get_json()['checkout_url'].endswith('/checkout/' + r.get_json()['session_id'])
    assert r.headers['Access-Control-Allow-Origin'] in ('*', 'https://shop.example.com')
    assert 'Access-Control-Allow-Credentials' not in r.headers
    other = client.get('/health', headers={'Origin': 'https://evil.example.com'})
    assert 'Access-Control-Allow-Origin' not in other.headers
    assert post({**ok, 'Origin': 'https://evil.example.com'}).status_code == 403
    assert post(bearer('zuno_pk_test_nope')).status_code == 401
    assert post({**bearer(k['secret_key']), 'Origin': 'https://shop.example.com'}).status_code == 403
    for bad in ({'amount': 199}, {'amount': 1000.5}, {'amount': 'nan'}, {'amount': -5}, {'item_name': ' '},
                {'currency': 'USD'}, {'redirect_url': 'javascript:alert(1)'}, {'redirect_url': 'http://shop.example.com'}):
        assert post(ok, **bad).status_code == 400, bad


def test_live_checkout_respects_the_seller_limit(client, shop):
    pk = shop['key']('live')['key']['public_key']
    assert start(client, pk, amount=50000).status_code == 201
    assert start(client, pk, amount=50001).status_code == 400


def test_page_shows_our_own_fee_sum(client, shop):
    sid = start(client, shop['key']()['key']['public_key'], fee=0, buyer_pays=1).get_json()['session_id']
    s = client.get(f'/api/v1/checkout/sessions/{sid}').get_json()
    assert s['fee_breakdown'] == {'item_price': 1000, 'buyer_fee_share': 25, 'buyer_pays': 1025}
    assert s['seller']['verified'] is True and s['status'] == 'OPEN'


# ── Test mode ────────────────────────────────────────────────
def test_test_order_runs_to_the_end_without_any_money(client, shop, db, inbox, app):
    app.fake_sms.sent.clear()
    k, sid, r = paid_order(client, shop)
    t = r['transaction_id']
    assert r['status'] == 'PAID' and db.one("SELECT status s FROM checkout_sessions")['s'] == 'PAID'
    sig = r['test_deal_url'].split('sig=')[1]
    ship = lambda key: client.post(f'/api/v1/deals/{t}/ship', headers=bearer(key), json={'tracking_number': 'G4S-12345'})
    assert ship(k['key']['public_key']).status_code == 403
    assert ship(k['secret_key']).status_code == 200
    assert client.post(f'/api/v1/deals/{t}/confirm', json={'sig': sig}).status_code == 200
    assert client.post(f'/api/v1/deals/{t}/approve', json={'sig': sig}).status_code == 200
    assert client.get(f'/api/v1/deals/{t}?sig={sig}').get_json()['deal']['status'] == 'COMPLETED'
    assert db.one("SELECT COUNT(*) n FROM payouts")['n'] == 0
    assert not inbox and not [m for m in app.fake_sms.sent if 'code is' not in m[1]]
    assert client.get('/api/transactions/my', headers=shop['h']).get_json()['total'] == 0


def test_test_mode_can_try_a_refused_payment(client, shop):
    sid = start(client, shop['key']()['key']['public_key']).get_json()['session_id']
    assert pay(client, sid, phone='0700000001').status_code == 402
    assert pay(client, sid).get_json()['status'] == 'PAID'


# ── Real orders ──────────────────────────────────────────────
def test_guest_pays_and_only_their_email_gets_the_private_link(client, shop, db, inbox, gateway):
    k, sid, r = paid_order(client, shop, mode='live')
    t = r['transaction_id']
    assert r['status'] == 'OPEN' and gateway['prompts'] == [('+254722333444', 1025, t)]
    assert pay(client, sid).status_code == 429         # a double tap does not ask twice
    assert db.one("SELECT COUNT(*) n FROM transactions")['n'] == 1
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1025', 'api_ref': t, 'mpesa_reference': 'MP1'}
    funding._last_check.clear()
    s = client.get(f'/api/v1/checkout/sessions/{sid}/status')
    assert s.get_json()['status'] == 'PAID'
    sig = webhooks_sig(t)
    for answer in (s, client.get(f'/api/v1/checkout/sessions/{sid}'), pay(client, sid)):
        assert sig not in answer.get_data(as_text=True)
    assert inbox[0][0] == 'ann@example.com' and sig in inbox[0][4]


def webhooks_sig(t):
    return webhooks.guest_signature(t)


def test_short_payment_does_not_fund_a_checkout(client, shop, db, inbox, gateway):
    _, sid, r = paid_order(client, shop, mode='live')
    gateway['INV1'] = {'state': 'COMPLETE', 'value': '1000', 'api_ref': r['transaction_id']}
    funding._last_check.clear()
    s = client.get(f'/api/v1/checkout/sessions/{sid}/status').get_json()
    assert s['status'] == 'OPEN' and s['last_failure'] and not inbox


def test_seller_cannot_buy_from_their_own_checkout(client, shop, gateway):
    sid = start(client, shop['key']('live')['key']['public_key']).get_json()['session_id']
    assert pay(client, sid, phone=shop['phone']).status_code == 400
    assert not gateway['prompts']


def test_bad_details_and_old_checkouts_are_refused(client, shop, db, gateway):
    sid = start(client, shop['key']('live')['key']['public_key']).get_json()['session_id']
    for bad in ({'name': ''}, {'phone': '123'}, {'email': 'ann'}):
        assert pay(client, sid, **bad).status_code == 400
    db.x("UPDATE checkout_sessions SET expires_at = NOW() - INTERVAL 1 MINUTE")
    assert pay(client, sid).status_code == 410
    assert pay(client, 'cs_nope').status_code in (404, 429)


def test_private_link_is_the_only_way_in(client, H, shop, db, inbox, gateway):
    """Not the store, not a wrong link, and not an account that uses the shopper's number."""
    _, sid, r = paid_order(client, shop, mode='live')
    t = r['transaction_id']
    db.x("UPDATE transactions SET status='INSPECTION', funded_at=NOW() WHERE id=%s", (t,))
    copycat = H.make_user('buyer', phone=BUYER['phone'])
    assert client.post(f'/api/transactions/{t}/approve', headers=copycat['h'], json={}).status_code == 404
    assert client.post(f'/api/transactions/{t}/approve', headers=shop['h'], json={}).status_code == 404
    for sig in (None, '', 'x' * 40, webhooks_sig('ZNO-OTHER')):
        assert client.post(f'/api/v1/deals/{t}/approve', json={'sig': sig}).status_code == 404
    assert client.post(f'/api/v1/deals/{t}/approve', json={'sig': webhooks_sig(t)}).status_code == 200
    assert client.post(f'/api/v1/deals/{t}/approve', json={'sig': webhooks_sig(t)}).status_code == 400
    p = db.q("SELECT payout_type, amount FROM payouts")
    assert len(p) == 1 and int(p[0]['amount']) == 975


def test_guest_problem_goes_to_the_team_and_can_be_refunded(client, H, shop, db, inbox, gateway):
    a = H.make_admin()
    _, sid, r = paid_order(client, shop, mode='live')
    t = r['transaction_id']
    db.x("UPDATE transactions SET status='IN_TRANSIT', funded_at=NOW() WHERE id=%s", (t,))
    d = client.post(f'/api/v1/deals/{t}/dispute', json={
        'sig': webhooks_sig(t), 'category': 'ITEM_NOT_RECEIVED', 'description': 'It never came, and the seller is silent.'})
    assert d.status_code == 201, d.get_json()
    queue = client.get('/api/admin/disputes?status=ESCALATED', headers=a['h']).get_json()['disputes']
    assert len(queue) == 1
    r = client.post(f"/api/admin/disputes/{queue[0]['id']}/resolve", headers=a['h'], json={
        'resolution': 'REFUND_BUYER', 'admin_notes': 'Courier confirms the parcel was never sent.'})
    assert r.status_code == 200, r.get_json()
    p = db.one("SELECT payout_type, amount, mpesa_number m FROM payouts")
    assert p['payout_type'] == 'BUYER_REFUND' and int(p['amount']) == 1025 and p['m'] == '+254722333444'
    assert 'refund' in inbox[-1][2].lower()


def test_one_store_cannot_ship_another_stores_order(client, H, shop):
    _, _, r = paid_order(client, shop)
    s2 = H.make_user('seller', tier=1)
    k2 = client.post('/api/seller/developers/keys', headers=s2['h'], json={'mode': 'test'}).get_json()
    live = shop['key']('live')
    for key in (k2['secret_key'], live['secret_key']):
        assert client.post(f"/api/v1/deals/{r['transaction_id']}/ship", headers=bearer(key),
                           json={'tracking_number': 'G4S-12345'}).status_code == 404


# ── Webhooks ─────────────────────────────────────────────────
def test_webhook_is_signed_retried_and_logged(app, client, shop, db, monkeypatch):
    got, answers = [], [500, 200]

    def post(url, body, headers):
        got.append((url, body, headers))
        return answers.pop(0)
    monkeypatch.setattr(webhooks, 'post_json', post)
    k, sid, r = paid_order(client, shop, webhook_url='https://shop.example.com/hook')
    with app.app_context():
        assert webhooks.deliver_due() == 0      # the store's server was down
        assert webhooks.deliver_due() == 0      # not due yet
        db.x("UPDATE webhook_deliveries SET next_attempt_at = NOW() - INTERVAL 1 SECOND")
        assert webhooks.deliver_due() == 1
        assert webhooks.deliver_due() == 0      # never sent again once it got through
    assert len(got) == 2
    url, body, headers = got[1]
    t, v1 = [p.split('=')[1] for p in headers['X-Zuno-Signature'].split(',')]
    assert hmac.compare_digest(v1, hmac.new(k['webhook_secret'].encode(), f'{t}.{body}'.encode(),
                                            hashlib.sha256).hexdigest())
    event = json.loads(body)
    assert event['type'] == 'escrow.funded' and event['data']['api_ref'] == 'ORDER-1'
    assert event['data']['amount'] == 1000 and webhooks_sig(r['transaction_id']) not in body
    log = client.get('/api/seller/developers/keys', headers=shop['h']).get_json()['webhook_logs'][0]
    assert log['status'] == 'DELIVERED' and log['attempts'] == 2


def test_every_step_sends_its_own_event(client, shop, db):
    k, sid, r = paid_order(client, shop, webhook_url='https://shop.example.com/hook')
    t, sig = r['transaction_id'], r['test_deal_url'].split('sig=')[1]
    client.post(f'/api/v1/deals/{t}/ship', headers=bearer(k['secret_key']), json={'tracking_number': 'G4S-12345'})
    client.post(f'/api/v1/deals/{t}/dispute', json={'sig': sig, 'category': 'OTHER', 'description': 'x' * 40})
    assert [e['event'] for e in db.q("SELECT event FROM webhook_deliveries ORDER BY id")] == [
        'escrow.funded', 'escrow.shipped', 'escrow.disputed']


def test_older_database_is_brought_up_to_date(app, db):
    from app import _ensure_schema
    db.x("ALTER TABLE checkout_sessions DROP FOREIGN KEY fk_session_txn")
    db.x("ALTER TABLE transactions DROP COLUMN is_test, DROP COLUMN api_ref, MODIFY contract_id INT NOT NULL")
    with app.app_context():
        _ensure_schema()
        _ensure_schema()
    cols = {c['Field']: c for c in db.q("SHOW COLUMNS FROM transactions")}
    assert 'is_test' in cols and 'api_ref' in cols and cols['contract_id']['Null'] == 'YES'
    assert db.one("SELECT COUNT(*) n FROM information_schema.table_constraints "
                  "WHERE table_schema=DATABASE() AND constraint_name='fk_session_txn'")['n'] == 1
