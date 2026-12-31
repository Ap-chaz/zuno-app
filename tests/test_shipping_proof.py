"""A seller cannot mark an item as shipped without a tracking number or a receipt photo."""
import io

import pytest

from app.services import upload


@pytest.fixture
def deal(H):
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    return s, b, H.make_txn(s, b)


def fake_upload(monkeypatch, ok=True):
    calls = []

    def go(file, txn_id):
        calls.append(txn_id)
        return {'success': True, 'url': 'https://img.test/receipt.jpg'} if ok else {'success': False, 'error': 'x'}
    monkeypatch.setattr(upload, 'upload_shipping_receipt', go)
    return calls


JPEG = b'\xff\xd8\xff\xe0' + b'photo' * 5


def ship_photo(client, s, t, mime='image/jpeg', **fields):
    return client.post(f'/api/transactions/{t}/ship', headers=s['h'], content_type='multipart/form-data',
                       data={'receipt': (io.BytesIO(JPEG if mime.startswith('image/jp') else b'photo'), 'r.jpg', mime), **fields})


def row(db, t):
    return db.one("SELECT * FROM transactions WHERE id=%s", (t,))


def test_no_proof_or_filler_is_refused(client, db, deal):
    s, _, t = deal
    for value, code in ((None, 'SHIPPING_PROOF_REQUIRED'), ('   ', 'SHIPPING_PROOF_REQUIRED'),
                        ('n/a', 'INVALID_TRACKING'), ('none', 'INVALID_TRACKING'), ('000000', 'INVALID_TRACKING')):
        r = client.post(f'/api/transactions/{t}/ship', headers=s['h'], json={'tracking_number': value})
        assert r.status_code == 400 and r.get_json()['code'] == code, (value, r.get_json())
    assert row(db, t)['status'] == 'FUNDED'


def test_tracking_number_alone_is_enough(client, db, deal):
    s, _, t = deal
    r = client.post(f'/api/transactions/{t}/ship', headers=s['h'], json={'tracking_number': ' G4S-48213 '})
    assert r.status_code == 200
    x = row(db, t)
    assert x['status'] == 'IN_TRANSIT' and x['tracking_number'] == 'G4S-48213' and x['shipping_receipt_url'] is None


def test_receipt_photo_alone_is_enough_and_both_sides_see_it(app, client, db, deal, monkeypatch):
    s, b, t = deal
    fake_upload(monkeypatch)
    app.fake_sms.sent.clear()
    assert ship_photo(client, s, t, courier_name='Matatu').status_code == 200
    x = row(db, t)
    assert x['status'] == 'IN_TRANSIT' and x['shipping_receipt_url'] and x['courier_name'] == 'Matatu'
    assert any('receipt is on your deal' in m for to, m in app.fake_sms.sent if to == b['phone'])
    for who in (s, b):
        mine = client.get('/api/transactions/my', headers=who['h']).get_json()['transactions']
        assert mine[0]['shipping_receipt_url'] == 'https://img.test/receipt.jpg'
    # The single-deal endpoint needs no login, so the photo must not be there
    assert 'receipt.jpg' not in client.get(f'/api/transactions/{t}').get_data(as_text=True)


def test_failed_upload_does_not_ship(client, db, deal, monkeypatch):
    s, _, t = deal
    fake_upload(monkeypatch, ok=False)
    assert ship_photo(client, s, t).status_code == 502
    assert row(db, t)['status'] == 'FUNDED'


def test_wrong_file_wrong_person_or_wrong_state_never_uploads(client, H, db, deal, monkeypatch):
    s, b, t = deal
    calls = fake_upload(monkeypatch)
    assert ship_photo(client, s, t, mime='application/pdf').status_code == 400
    assert ship_photo(client, b, t).status_code == 404
    db.x("UPDATE transactions SET status='PENDING' WHERE id=%s", (t,))
    assert ship_photo(client, s, t).status_code == 400
    assert calls == []


def test_existing_database_gets_the_new_column(db, deal):
    from app import _ensure_schema
    db.x("ALTER TABLE transactions DROP COLUMN shipping_receipt_url")
    _ensure_schema()
    _ensure_schema()
    assert 'shipping_receipt_url' in row(db, deal[2])
