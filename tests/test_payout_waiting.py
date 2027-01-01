"""IntaSend's balance is too low because buyers' payments have not cleared: wait, never give up early."""
import pytest

from app.services import email, intasend, payouts, scheduler


class Reply:
    def __init__(self, code, body):
        self.status_code, self.ok, self.content, self.json = code, code < 400, b'x', lambda: body


def payout(H, db, st='PROCESSING'):
    s, b = H.make_user('seller', tier=1), H.make_user('buyer')
    t = H.make_txn(s, b, status='COMPLETED')
    db.x("INSERT INTO payouts (transaction_id, seller_id, payout_type, amount, mpesa_number, status, conversation_id, "
         "processing_started_at) VALUES (%s,%s,'SELLER_RELEASE',975,%s,%s,IF(%s='PENDING',NULL,'TR1'),NOW())",
         (t, s['id'], s['phone'], st, st))
    return s, db.one("SELECT * FROM payouts")


LOW = {'type': 'client_error', 'errors': [{'code': 'invalid', 'detail': 'Insufficient balance in wallet', 'attr': None}]}


@pytest.fixture
def wallet(monkeypatch):
    """A pretend IntaSend. `answer` is what it replies, `sent` is every send request it got."""
    class W:
        answer = Reply(400, LOW)
        sent = []
    W.sent = []
    monkeypatch.setenv('INTASEND_SECRET_KEY', 'x')

    def post(url, json=None, **k):
        if 'send-money/initiate' in url:
            W.sent.append(json)
            return W.answer
        return Reply(503, {})
    monkeypatch.setattr(intasend.requests, 'post', post)
    return W


@pytest.fixture
def waiting(app, H, db, wallet):
    """A seller's payout that IntaSend has just refused once."""
    s, p = payout(H, db, 'PENDING')
    db.x("UPDATE users SET email = 'seller@example.com', email_verified = 1 WHERE id = %s", (s['id'],))
    scheduler.process_pending_payouts(app)
    return s, p['id']


def now_row(db):
    return db.one("SELECT *, TIMESTAMPDIFF(SECOND, NOW(), next_retry_at) AS secs FROM payouts")


def due(db, hours_waited=None):
    db.x("UPDATE payouts SET next_retry_at = NOW() - INTERVAL 1 SECOND")
    if hours_waited is not None:
        db.x("UPDATE payouts SET balance_wait_since = NOW() - INTERVAL %s MINUTE", (int(hours_waited * 60),))


@pytest.mark.parametrize('code,body,low', [
    (400, LOW, True), (400, {'detail': 'INSUFFICIENT BALANCE'}, True), (400, {'message': 'Insufficient balance.'}, True),
    (400, {'errors': ['Insufficient balance']}, True), (400, {'detail': 'Invalid account'}, False),
    (500, LOW, False), (409, LOW, False)])
def test_only_a_clear_refusal_counts_as_low_balance(monkeypatch, code, body, low):
    monkeypatch.setenv('INTASEND_SECRET_KEY', 'x')
    monkeypatch.setattr(intasend.requests, 'post', lambda *a, **k: Reply(code, body))
    r = intasend.send_b2c_payment('+254711000001', 500, 'T1', idempotency_key='k')
    assert not r['success'] and r['retryable'] is low and bool(r.get('insufficient_balance')) is low
    assert '{' not in r['message']      # words, not a printed dictionary


def test_waits_without_using_up_attempts(app, H, db, wallet, waiting):
    a = H.make_admin()
    for _ in range(6):
        row = now_row(db)
        assert row['status'] == 'PENDING' and row['attempts'] == 0
        assert row['failure_reason'] == 'Waiting for IntaSend balance to clear'
        assert 14 * 60 < row['secs'] <= 15 * 60 + 1      # MySQL rounds to whole seconds
        before = len(wallet.sent)
        scheduler.process_pending_payouts(app)          # the worker runs every 2 minutes
        assert len(wallet.sent) == before               # too early: IntaSend is not asked
        due(db)
        scheduler.process_pending_payouts(app)
        assert len(wallet.sent) == before + 1
    # the admin is told at most once, not every 15 minutes
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id = %s", (a['id'],))['n'] == 0


def test_admin_is_told_once(app, H, db, wallet):
    a = H.make_admin()
    payout(H, db, 'PENDING')
    for _ in range(3):
        scheduler.process_pending_payouts(app)
        due(db)
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id = %s", (a['id'],))['n'] == 1


def test_is_sent_once_when_the_balance_clears(app, db, wallet, waiting, monkeypatch):
    mails = []
    monkeypatch.setattr(payouts, 'send_payout_email', lambda *a: mails.append(a))
    s, _ = waiting
    wallet.answer = Reply(200, {'tracking_id': 'TR7'})
    due(db, 47)
    scheduler.process_pending_payouts(app)
    row = now_row(db)
    assert row['status'] == 'PROCESSING' and row['conversation_id'] == 'TR7' and row['attempts'] == 1
    n = len(wallet.sent)
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == n and mails == []        # not "sent" until IntaSend says so
    monkeypatch.setattr(intasend, 'check_payout_status',
                        lambda i: {'state': 'COMPLETED', 'receipt': 'SLX1', 'reason': None})
    app.fake_sms.sent.clear()
    scheduler.process_pending_payouts(app)
    scheduler.process_pending_payouts(app)
    row = now_row(db)
    assert row['status'] == 'COMPLETED' and row['failure_reason'] is None
    assert [m for p, m in app.fake_sms.sent if p == s['phone'] and 'has been sent to your M-Pesa' in m and 'SLX1' in m]
    assert len(app.fake_sms.sent) == 1 and len(mails) == 1 and 'SLX1' in mails[0][3]


def test_an_admin_takes_over_after_48_hours(app, H, db, wallet, waiting):
    a = H.make_admin()
    due(db, 47.9)
    scheduler.process_pending_payouts(app)
    assert now_row(db)['status'] == 'PENDING'
    due(db, 48)
    scheduler.process_pending_payouts(app)
    row = now_row(db)
    assert row['status'] == 'FAILED' and '48 hours' in row['failure_reason']
    assert db.one("SELECT COUNT(*) n FROM notifications WHERE user_id = %s", (a['id'],))['n'] == 1
    n = len(wallet.sent)
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == n
    # Try again starts a fresh 48 hours instead of failing at once
    assert app.test_client().post(f"/api/admin/payouts/{row['id']}/retry", headers=a['h'], json={}).status_code == 200
    scheduler.process_pending_payouts(app)
    assert now_row(db)['status'] == 'PENDING' and len(wallet.sent) == n + 1


def test_a_big_payout_waiting_does_not_block_others(app, H, db, wallet, waiting):
    wallet.answer = Reply(200, {'tracking_id': 'TR8'})
    s, b = H.make_user('seller', tier=1), H.make_user('buyer')
    t = H.make_txn(s, b, status='COMPLETED')
    db.x("INSERT INTO payouts (transaction_id, seller_id, payout_type, amount, mpesa_number) "
         "VALUES (%s,%s,'SELLER_RELEASE',50,%s)", (t, s['id'], s['phone']))
    scheduler.process_pending_payouts(app)
    assert [r['status'] for r in db.q("SELECT status FROM payouts ORDER BY id")] == ['PENDING', 'PROCESSING']


def test_other_refusals_still_fail_at_once(app, db, wallet, waiting):
    wallet.answer = Reply(400, {'detail': 'Invalid account'})
    due(db)
    scheduler.process_pending_payouts(app)
    assert now_row(db)['status'] == 'FAILED'


def test_admin_can_try_now_or_stop_and_pay_by_hand(app, client, H, db, wallet, waiting):
    _, pid = waiting
    a, url = H.make_admin(), f'/api/admin/payouts/{waiting[1]}'
    shown = client.get('/api/admin/payouts', headers=a['h']).get_json()['payouts'][0]
    assert shown['next_retry_at'] and shown['balance_wait_since'] and shown['status'] == 'PENDING'
    since = now_row(db)['balance_wait_since']
    n = len(wallet.sent)
    assert client.post(url + '/retry', headers=a['h'], json={}).status_code == 200
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == n + 1 and now_row(db)['balance_wait_since'] == since
    # Stopped: the worker never sends it, so paying by hand cannot pay twice
    assert client.post(url + '/hold', headers=a['h']).status_code == 200
    db.x("UPDATE payouts SET next_retry_at = NULL")
    wallet.answer = Reply(200, {'tracking_id': 'TR9'})
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == n + 1 and now_row(db)['status'] == 'NEEDS_REVIEW'
    assert client.post(url + '/hold', headers=a['h']).status_code == 409
    assert client.post(url + '/mark-paid', headers=a['h'], json={'reference': 'SLX2'}).status_code == 200
    assert now_row(db)['status'] == 'COMPLETED'


def test_cannot_stop_one_that_is_being_sent_and_only_admins_can(client, H, db):
    s, p = payout(H, db)
    assert client.post(f"/api/admin/payouts/{p['id']}/hold", headers=H.make_admin()['h']).status_code == 409
    assert client.post(f"/api/admin/payouts/{p['id']}/hold", headers=s['h']).status_code in (401, 403)
    assert now_row(db)['status'] == 'PROCESSING'


@pytest.mark.parametrize('by_buyer', [True, False])
def test_seller_is_told_it_is_queued_not_sent(app, client, H, db, monkeypatch, by_buyer):
    mails = []
    monkeypatch.setattr(payouts, 'send_payout_email', lambda *a: mails.append(a))
    s, b = H.make_user('seller', tier=1), H.make_user('buyer')
    t = H.make_txn(s, b, status='INSPECTION')
    db.x("UPDATE users SET email = 's@example.com', email_verified = 1 WHERE id = %s", (s['id'],))
    db.x("UPDATE transactions SET inspection_ends_at = NOW() - INTERVAL 1 MINUTE WHERE id = %s", (t,))
    app.fake_sms.sent.clear()
    if by_buyer:
        assert client.post(f'/api/transactions/{t}/approve', headers=b['h'], json={}).status_code == 200
    else:
        scheduler.auto_complete_expired_inspections(app)
    sms = [m for p, m in app.fake_sms.sent if p == s['phone']]
    bell = db.q("SELECT body FROM notifications WHERE user_id = %s", (s['id'],))
    assert len(sms) == len(bell) == len(mails) == 1
    for text in (sms[0], bell[0]['body'], mails[0][3]):
        assert 'Ksh 975 ' in text and 'queued' in text and 'within 24 hours' in text
    assert ('Buyer confirmed delivery' in sms[0]) is by_buyer


def test_no_email_to_an_address_nobody_confirmed(app, H, db, monkeypatch):
    mails = []
    monkeypatch.setattr(payouts, 'send_payout_email', lambda *a: mails.append(a))
    s = H.make_user('seller', tier=1)
    db.x("UPDATE users SET email = 'someone@example.com', email_verified = 0 WHERE id = %s", (s['id'],))
    with app.app_context():
        payouts.tell_seller_payout_queued(s['phone'], 'Shoes', 975, 'T1')
    assert mails == []


def test_the_email_itself(monkeypatch):
    got = []
    monkeypatch.setattr(email, '_send', lambda *a, **k: got.append(a) or True)
    email.send_payout_email('s@example.com', 'Ann <b>', 'Your payout is queued', "Ksh 975 for 'A & B'")
    _, _, subject, html, text = got[0]
    assert subject == 'Your payout is queued' and 'A &amp; B' in html and '<b>' not in html
    assert '/seller/transactions' in html and '/seller/transactions' in text


def test_a_crash_while_sending_is_never_sent_again(app, H, db, wallet, monkeypatch):
    """The server restarted after the request left, before IntaSend's answer was saved."""
    payout(H, db, 'PENDING')

    def post(url, json=None, **k):
        wallet.sent.append(json)
        raise SystemExit
    monkeypatch.setattr(intasend.requests, 'post', post)
    try:
        scheduler.process_pending_payouts(app)
    except SystemExit:
        pass
    assert len(wallet.sent) == 1 and now_row(db)['status'] == 'PROCESSING'
    db.x("UPDATE payouts SET processing_started_at = NOW() - INTERVAL 16 MINUTE")
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == 1 and now_row(db)['status'] == 'PROCESSING'
    scheduler.flag_stuck_payouts(app)
    scheduler.process_pending_payouts(app)
    assert len(wallet.sent) == 1 and now_row(db)['status'] == 'NEEDS_REVIEW'


def test_a_crash_before_sending_is_picked_up_again(app, H, db, wallet):
    payout(H, db, 'PENDING')
    wallet.answer = Reply(200, {'tracking_id': 'TR5'})
    db.x("UPDATE payouts SET status = 'PROCESSING', processing_started_at = NOW() - INTERVAL 2 MINUTE")
    scheduler.process_pending_payouts(app)
    row = now_row(db)
    assert len(wallet.sent) == 1 and row['conversation_id'] == 'TR5'
    # the id we saved is the one IntaSend got
    assert row['originator_conversation_id'] == wallet.sent[0]['transactions'][0]['idempotency_key']
