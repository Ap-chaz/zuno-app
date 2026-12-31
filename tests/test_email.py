"""Every email shares one design, says nothing it shouldn't, and never lets typed text become HTML."""
import pytest

from app.services import email as m

BAD = '<img src=x onerror=alert(1)>'


@pytest.fixture
def sent(monkeypatch):
    out = []
    monkeypatch.setenv('BREVO_API_KEY', 'x')
    monkeypatch.setenv('FRONTEND_URL', 'https://site.test/')
    monkeypatch.setattr(m, '_send_via_brevo',
                        lambda to, name, subject, html, text, reply_to=None:
                        out.append(dict(to=to, subject=subject, html=html, text=text, reply_to=reply_to)) or True)
    return out


def test_every_email_has_the_design_and_escapes_typed_text(client, H, sent):
    u = H.make_user('buyer')
    with H.app.app_context():
        assert m.send_otp_email('a@b.co', BAD, '123456')
        assert m.send_verification_email(u['id'], 'a@b.co', BAD)
        assert m.send_welcome_email('a@b.co', BAD)
        assert m.send_guest_email('a@b.co', BAD, 'Title ' + BAD, BAD, 'https://site.test/deal/1?sig=a&b=c')
        assert m.send_security_email('a@b.co', BAD, 'Title', BAD)
        assert m.send_support_email(7, BAD, 'a@b.co', 'Hi\r\nBcc: x@y.co ' + BAD, BAD)
    assert len(sent) == 6
    for e in sent:
        assert '<img src=x' not in e['html'] and 'https://site.test/email-logo.png' in e['html']
        assert '\n' not in e['subject'] and '\r' not in e['subject'] and e['text']
    assert '123456' in sent[0]['html'] and sent[0]['subject'].startswith('123456')
    assert 'https://site.test/verify-email?token=' in sent[1]['html'] and '/verify-email?token=' in sent[1]['text']
    assert 'sig=a&amp;b=c' in sent[3]['html'] and 'sig=a&b=c' in sent[3]['text']
    assert (sent[5]['to'], sent[5]['reply_to']) == (m.SUPPORT_EMAIL, 'a@b.co')
    assert {e['reply_to'] for e in sent[:5]} == {m.SUPPORT_EMAIL}


def test_no_address_sends_nothing(sent):
    assert m.send_otp_email(None, 'A', '123456') is False and sent == []
