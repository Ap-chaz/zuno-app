"""Verified businesses: applying, who is shown to buyers, and the figures on the dashboard."""
import io
from datetime import datetime, timedelta

import pytest

PDF = b'%PDF-1.4 certificate'


@pytest.fixture
def cloud(monkeypatch):
    from app.services import upload
    sent = []
    monkeypatch.setattr(upload, 'upload_id_document',
                        lambda f, uid, kind='x': sent.append((uid, kind)) or {'success': True, 'url': f'https://files/{uid}'})
    return sent


def apply(client, u, paper=PDF, **more):
    form = {'business_name': 'Wanjiru  Shoes Ltd', 'registration_number': 'pvt-abc123', 'kra_pin': 'p051234567x',
            'category': 'Fashion', 'location': 'Moi Avenue, Nairobi', **more}
    if paper is not None:
        form['certificate'] = (io.BytesIO(paper), 'cert.pdf')
    return client.post('/api/business/apply', headers=u['h'], data=form, content_type='multipart/form-data')


def review(client, a, u, decision='APPROVED', **more):
    return client.post(f"/api/admin/businesses/{u['id']}/review", headers=a['h'], json={'decision': decision, **more})


def names(client, query='', u=None):
    r = client.get('/api/sellers' + query, headers=u['h'] if u else {})
    assert r.status_code == 200, r.get_json()
    return [s['display_name'] for s in r.get_json()['sellers']]


def state(client, u):
    return client.get('/api/business', headers=u['h']).get_json()


# ── Applying ─────────────────────────────────────────────────
def test_from_application_to_dashboard(client, H, db, cloud):
    s, a = H.make_user('seller', tier=1), H.make_admin()
    assert state(client, s)['status'] == 'NONE' and state(client, s)['can_apply']
    assert client.get('/api/business/overview', headers=s['h']).status_code == 403
    assert apply(client, s).status_code == 201
    assert state(client, s)['status'] == 'SUBMITTED' and names(client) == []
    assert apply(client, s).status_code == 409
    q = client.get('/api/admin/businesses', headers=a['h']).get_json()['businesses']
    assert (q[0]['business_name'], q[0]['registration_number'], q[0]['kra_pin'], q[0]['certificate_url']) == \
        ('Wanjiru Shoes Ltd', 'PVT-ABC123', 'P051234567X', f"https://files/{s['id']}")
    assert client.get('/api/admin/metrics', headers=a['h']).get_json()['users']['pending_businesses'] == 1
    assert review(client, a, s).status_code == 200 and review(client, a, s).status_code == 409
    assert state(client, s)['status'] == 'APPROVED' and names(client) == ['Wanjiru Shoes Ltd']
    assert client.get('/api/business/overview', headers=s['h']).status_code == 200
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id = %s", (s['id'],))['n'] == 1


@pytest.mark.parametrize('more', [{'business_name': ' '}, {'registration_number': 'x'}, {'kra_pin': 'P05123456X'},
                                  {'category': 'Guns'}, {'location': ''}, {'paper': None}, {'paper': b'MZ program'}])
def test_bad_applications_are_refused(client, H, cloud, more):
    s = H.make_user('seller', tier=1)
    assert apply(client, s, **more).status_code == 400
    assert state(client, s)['status'] == 'NONE' and not cloud


def test_who_may_apply(client, H, cloud):
    assert apply(client, H.make_user('seller')).status_code == 403
    assert apply(client, H.make_user('buyer', verified_kyc=True)).status_code == 403
    assert apply(client, H.make_user('seller', tier=2)).status_code == 409
    assert client.post('/api/business/apply').status_code == 401


def test_turned_down_then_sent_again(client, H, cloud):
    s, a = H.make_user('seller', tier=1), H.make_admin()
    apply(client, s)
    assert review(client, a, s, 'REJECTED').status_code == 400
    assert review(client, a, s, 'REJECTED', reason='The certificate is blurry').status_code == 200
    assert state(client, s)['status'] == 'REJECTED' and 'blurry' in state(client, s)['reason']
    assert names(client) == []
    assert apply(client, s).status_code == 201 and state(client, s)['reason'] is None


def test_one_certificate_makes_one_business(client, H, cloud):
    s, t, a = H.make_user('seller', tier=1), H.make_user('seller', tier=1), H.make_admin()
    apply(client, s), apply(client, t, registration_number='PVT ABC 123')
    assert review(client, a, s).status_code == 200
    assert review(client, a, t).status_code == 409
    assert apply(client, H.make_user('seller', tier=1), registration_number='pvt/abc-123').status_code == 409


def test_only_admins_decide(client, H, cloud):
    s = H.make_user('seller', tier=1)
    apply(client, s)
    assert review(client, s, s).status_code == 403 and names(client) == []


def test_taking_it_back(client, H, cloud):
    s, a = H.make_user('seller', tier=1), H.make_admin()
    apply(client, s), review(client, a, s)
    assert client.post(f"/api/admin/users/{s['id']}/tier", headers=a['h'],
                       json={'tier': 1, 'notes': 'Certificate expired'}).status_code == 200
    assert names(client) == [] and state(client, s)['status'] == 'REMOVED'
    assert client.get('/api/business/overview', headers=s['h']).status_code == 403
    assert apply(client, s).status_code == 201


def test_checked_name_is_locked(client, H, cloud):
    s, a = H.make_user('seller', tier=1), H.make_admin()
    apply(client, s), review(client, a, s)
    assert client.put('/api/auth/profile', headers=s['h'], json={'business_name': 'Safaricom'}).status_code == 400
    r = client.put('/api/business/profile', headers=s['h'], json={
        'category': 'Beauty', 'location': 'Kisumu', 'about': 'Hair', 'business_name': 'Safaricom'})
    assert r.status_code == 200
    b = state(client, s)['business']
    assert (b['name'], b['category'], b['location'], b['about']) == ('Wanjiru Shoes Ltd', 'Beauty', 'Kisumu', 'Hair')


# ── Who is shown ─────────────────────────────────────────────
def test_other_sellers_only_appear_when_someone_types_their_name(client, H, db):
    biz, person, buyer = H.make_user('seller', tier=2), H.make_user('seller', tier=1), H.make_user('buyer')
    db.x("UPDATE users SET business_name='Big Shop' WHERE id=%s", (biz['id'],))
    db.x("UPDATE users SET full_name='Mary Achieng', business_name='Safaricom' WHERE id=%s", (person['id'],))
    assert names(client) == ['Big Shop'] == names(client, '?all=1') == names(client, '?all=1', buyer)
    assert names(client, '?q=mary') == [] == names(client, '?q=mary', buyer)
    assert names(client, '?all=1&q=mary') == []                 # not signed in
    assert names(client, '?all=1&q=m', buyer) == []             # one letter is not a name
    assert names(client, '?all=1&q=mary', buyer) == ['Mary Achieng']
    assert names(client, '?all=1&q=safaricom', buyer) == []     # nobody checked that name
    assert names(client, '?all=1&q=%25%25', buyer) == [] == names(client, '?all=1&q=__', buyer)
    url = f"/api/sellers/{person['id']}"
    assert client.get(url).status_code == 404
    seen = client.get(url, headers=buyer['h']).get_json()['seller']
    assert seen['display_name'] == 'Mary Achieng' and seen['business_name'] is None and not seen['is_business']
    assert client.get(f"/api/reputation/seller/{person['id']}").status_code == 404


def test_hidden_or_suspended_business_is_not_shown(client, H, db):
    s = H.make_user('seller', tier=2)
    for change in ('is_verified = FALSE', 'is_active = FALSE', "role = 'buyer'"):
        db.x("UPDATE users SET is_verified = TRUE, is_active = TRUE, role = 'seller'")
        assert len(names(client)) == 1
        db.x(f"UPDATE users SET {change}")
        assert names(client) == []


def test_social_pages_instead_of_products(client, H, db):
    s, person = H.make_user('seller', tier=2), H.make_user('seller', tier=1)
    save = lambda **social: client.put('/api/business/profile', headers=s['h'], json={
        'category': 'Fashion', 'location': 'Nairobi', 'about': '', 'social': social})
    links = lambda: client.get(f"/api/sellers/{s['id']}").get_json()['seller']['links']
    assert client.post('/api/catalog/add', headers=s['h'], json={'name': 'Shoe', 'price': 500}).status_code in (404, 405)
    assert links() == {}
    assert save(instagram='https://www.instagram.com/wanjiru.shoes/?igsh=abc', facebook='facebook.com/profile.php?id=10001',
                tiktok='@wanjirushoes', whatsapp='0712 345 678').status_code == 200
    assert links() == {'instagram': 'https://instagram.com/wanjiru.shoes', 'facebook': 'https://facebook.com/10001',
                       'tiktok': 'https://tiktok.com/@wanjirushoes', 'whatsapp': 'https://wa.me/254712345678'}
    assert state(client, s)['business']['social']['instagram'] == 'wanjiru.shoes'
    assert len(names(client, '?q=@wanjiru.shoes')) == 1
    for bad in ({'instagram': 'https://evil.com/x'}, {'tiktok': 'evil.com'}, {'facebook': 'javascript:alert(1)'},
                {'whatsapp': '123'}, {'instagram': 'a b'}, {'facebook': 'https://evil.com'}):
        assert save(**bad).status_code == 400, bad
    assert save(tiktok='wanjiru_shoes').status_code == 200 and list(links()) == ['tiktok']
    db.x("INSERT INTO business_profiles (seller_id, business_name, instagram) VALUES (%s, 'x', 'hidden')", (person['id'],))
    seen = client.get(f"/api/sellers/{person['id']}", headers=s['h']).get_json()['seller']
    assert seen['links'] == {} and 'instagram' not in seen


# ── The figures ──────────────────────────────────────────────
def test_figures_count_only_money_the_seller_got(client, H, db):
    from app.services import business
    s, other = H.make_user('seller', tier=2), H.make_user('seller', tier=2)
    b, c = H.make_user('buyer'), H.make_user('buyer')
    now = datetime(2026, 12, 31, 12, 0)

    def sale(who, days, status='COMPLETED', item='Shoe', seller=s, amount=1000, **more):
        t = H.make_txn(seller, who, status=status, amount=amount)
        db.x("UPDATE transactions SET completed_at=%s, item_name=%s WHERE id=%s", (now - timedelta(days=days), item, t))
        for k, v in more.items():
            db.x(f"UPDATE transactions SET {k}=%s WHERE id=%s", (v, t))
        return t
    sale(b, 0), sale(b, 3), sale(c, 5, item='Bag', amount=3000)
    sale(b, 40)                                             # the 30 days before
    sale(b, 1, 'REFUNDED'), sale(b, 1, is_test=True), sale(b, 1, seller=other)
    sale(b, 1, 'FUNDED'), sale(b, 1, 'PENDING')
    split = sale(c, 2, 'RESOLVED', item='Hat')
    db.x("INSERT INTO payouts (seller_id, transaction_id, payout_type, amount, mpesa_number) "
         "VALUES (%s, %s, 'SPLIT_SELLER', 400, 'x')", (s['id'], split))
    with H.app.app_context():
        o = business.overview(s['id'], 30, now)
        year = business.overview(s['id'], 365, now)
        month = business.statement(s['id'], 2026, 12)
    assert o['current'] == {'earned': 975 * 2 + 2925 + 400, 'sales': 4}
    assert o['previous'] == {'earned': 975, 'sales': 1}
    assert (o['customers'], o['returning_customers'], o['held'], o['coming']) == (2, 2, 975, 400)
    assert o['top_products'][0] == {'name': 'Bag', 'sales': 1, 'earned': 2925}
    assert len(o['series']) == 30 and sum(d['earned'] for d in o['series']) == o['current']['earned']
    assert len(year['series']) == 12 and year['current']['sales'] == 5
    assert (month['sales'], month['received'], month['fees']) == (4, 5275, 125)
    assert [r['fee'] for r in month['rows'] if r['item'] == 'Hat'] == [None]


def test_days_start_at_midnight_in_nairobi(client, H, db):
    from app.services import business
    s, b = H.make_user('seller', tier=2), H.make_user('buyer')
    t = H.make_txn(s, b, status='COMPLETED')
    db.x("UPDATE transactions SET completed_at='2026-11-30 21:30:00' WHERE id=%s", (t,))    # 00:30 on 1 December
    with H.app.app_context():
        assert business.statement(s['id'], 2026, 12)['sales'] == 1 and business.statement(s['id'], 2026, 11)['sales'] == 0
        days = business.overview(s['id'], 7, datetime(2026, 12, 2, 9, 0))['series']
    assert [d['from'] for d in days if d['sales']] == ['2026-12-01']


def test_figures_are_private_to_businesses(client, H):
    for u in (H.make_user('seller', tier=1), H.make_user('buyer')):
        for path in ('overview', 'statement?month=2026-12'):
            assert client.get('/api/business/' + path, headers=u['h']).status_code == 403
    s = H.make_user('seller', tier=2)
    assert client.get('/api/business/overview?days=9', headers=s['h']).status_code == 400
    assert client.get('/api/business/statement?month=2026-13', headers=s['h']).status_code == 400
    empty = client.get('/api/business/overview?days=90', headers=s['h']).get_json()
    assert empty['current'] == {'earned': 0, 'sales': 0} and empty['hours_to_ship'] is None
