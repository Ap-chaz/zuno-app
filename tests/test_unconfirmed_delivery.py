"""Seller shipped, buyer never confirms: warn first, release only after the window."""
import threading

from app.services import scheduler
from app.services.escrow import settle_transaction, RELEASE


def shipped(H, db, days, status='IN_TRANSIT'):
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    t = H.make_txn(s, b, status=status)
    db.x("UPDATE transactions SET shipped_at = NOW() - INTERVAL %s HOUR WHERE id=%s", (int(days * 24), t))
    return s, b, t


def row(db, t):
    return db.one("SELECT * FROM transactions WHERE id=%s", (t,))


def payouts(db, t):
    return db.q("SELECT * FROM payouts WHERE transaction_id=%s", (t,))


def end_window(db, t):
    db.x("UPDATE transactions SET inspection_ends_at = NOW() - INTERVAL 1 MINUTE WHERE id=%s", (t,))


def test_recent_shipment_is_left_alone(app, H, db):
    _, _, t = shipped(H, db, 6.9)
    scheduler.open_unconfirmed_deliveries(app)
    assert row(db, t)['status'] == 'IN_TRANSIT'


def test_silent_buyer_is_warned_and_nothing_is_paid_yet(app, H, db):
    s, b, t = shipped(H, db, 7.1)
    app.fake_sms.sent.clear()
    scheduler.open_unconfirmed_deliveries(app)
    scheduler.auto_complete_expired_inspections(app)  # window still open
    r = row(db, t)
    assert r['status'] == 'INSPECTION' and r['delivered_at'] is None
    assert (r['inspection_ends_at'] - r['inspection_starts_at']).total_seconds() == 48 * 3600
    assert payouts(db, t) == ()
    assert sorted(to for to, _ in app.fake_sms.sent) == sorted([s['phone'], b['phone']])
    assert db.one("SELECT COUNT(*) c FROM notifications WHERE user_id=%s", (b['id'],))['c'] == 1
    assert db.one("SELECT COUNT(*) c FROM transaction_logs WHERE transaction_id=%s "
                  "AND performed_by='SYSTEM:UNCONFIRMED_DELIVERY'", (t,))['c'] == 1


def test_running_twice_does_not_extend_or_warn_again(app, H, db):
    _, _, t = shipped(H, db, 8)
    scheduler.open_unconfirmed_deliveries(app)
    ends = row(db, t)['inspection_ends_at']
    app.fake_sms.sent.clear()
    scheduler.open_unconfirmed_deliveries(app)
    assert row(db, t)['inspection_ends_at'] == ends and app.fake_sms.sent == []


def test_seller_is_paid_once_after_the_window(app, H, db):
    s, _, t = shipped(H, db, 8)
    scheduler.open_unconfirmed_deliveries(app)
    end_window(db, t)
    scheduler.auto_complete_expired_inspections(app)
    scheduler.auto_complete_expired_inspections(app)
    p = payouts(db, t)
    assert row(db, t)['status'] == 'COMPLETED' and len(p) == 1
    assert p[0]['payout_type'] == 'SELLER_RELEASE' and p[0]['mpesa_number'] == s['phone']


def test_dispute_during_the_window_stops_the_release(app, client, H, db):
    _, b, t = shipped(H, db, 8)
    scheduler.open_unconfirmed_deliveries(app)
    r = client.post('/api/disputes/raise', headers=b['h'], json={
        'transaction_id': t, 'category': 'ITEM_NOT_RECEIVED',
        'description': 'The parcel never arrived and the seller is not answering me.'})
    assert r.status_code in (200, 201), r.get_json()
    end_window(db, t)
    scheduler.auto_complete_expired_inspections(app)
    assert row(db, t)['status'] == 'DISPUTED' and payouts(db, t) == ()


def test_buyer_can_approve_during_the_window(app, client, H, db):
    _, b, t = shipped(H, db, 8)
    scheduler.open_unconfirmed_deliveries(app)
    assert client.post(f'/api/transactions/{t}/approve', headers=b['h']).status_code == 200
    assert len(payouts(db, t)) == 1


def test_other_states_are_never_touched(app, H, db):
    states = ('PENDING', 'FUNDED', 'DISPUTED', 'INSPECTION', 'COMPLETED', 'REFUNDED', 'CANCELLED')
    s = H.make_user('seller', tier=1)
    b = H.make_user('buyer')
    ids = {st: H.make_txn(s, b, status=st) for st in states}
    db.x("UPDATE transactions SET shipped_at = NOW() - INTERVAL 30 DAY")
    scheduler.open_unconfirmed_deliveries(app)
    for st, t in ids.items():
        assert row(db, t)['status'] == st


def test_zero_days_turns_it_off(app, H, db, monkeypatch):
    _, _, t = shipped(H, db, 30)
    monkeypatch.setattr(scheduler, 'AUTO_INSPECT_AFTER_SHIP_DAYS', 0)
    scheduler.open_unconfirmed_deliveries(app)
    assert row(db, t)['status'] == 'IN_TRANSIT'


def test_release_and_approval_together_pay_once(app, H, db):
    _, _, t = shipped(H, db, 8)
    scheduler.open_unconfirmed_deliveries(app)
    end_window(db, t)

    def approve():
        with app.app_context():
            settle_transaction(t, RELEASE, ('INSPECTION',), 'race')
    jobs = [threading.Thread(target=approve),
            threading.Thread(target=scheduler.auto_complete_expired_inspections, args=(app,))]
    [j.start() for j in jobs]
    [j.join() for j in jobs]
    assert len(payouts(db, t)) == 1
