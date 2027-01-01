# app/services/email.py
#
# Every email ZUNO sends. They share one design: `_page` builds it, `_send` delivers it.
#
# Email programs ignore most modern styling, so this uses tables and styles written on each tag.
# Anything typed by a person goes through `escape` before it reaches the HTML.

import os
import secrets
import threading
from datetime import datetime, timedelta
from html import escape

import requests
from flask import current_app
from flask_mail import Message

from app import mail, mysql
from app.utils.helpers import SUPPORT_EMAIL, mask_codes, mask_contact

INK, MUTED, SAND, LINE, GOLD = '#040f22', '#5b6272', '#f7f4ee', '#e6e2d9', '#ffb42e'
FONT = "font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;"


# ── The design ───────────────────────────────────────────────

def _site():
    return os.getenv('FRONTEND_URL', 'http://localhost:3000').rstrip('/')


def _hello(name):
    return f"Hello {(name or '').split(' ')[0].strip() or 'there'},"


def _p(text, small=False):
    size, colour = ('13px', MUTED) if small else ('15px', INK)
    return (f'<p style="margin:0 0 16px;{FONT}font-size:{size};line-height:1.6;color:{colour};'
            f'word-break:break-word">{text}</p>')


def _button(label, link):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>'
            f'<td bgcolor="{GOLD}" style="border-radius:999px"><a href="{escape(link)}" style="display:inline-block;'
            f'padding:14px 28px;{FONT}font-size:15px;font-weight:600;line-height:20px;color:{INK};'
            f'text-decoration:none">{label}</a></td></tr></table>')


def _box(inner):
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
            f'style="margin:8px 0 24px"><tr><td bgcolor="{SAND}" style="border-radius:16px;padding:20px">{inner}'
            f'</td></tr></table>')


def _page(title, preview, body):
    """`preview` is the grey line an inbox shows beside the subject."""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>{escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:{SAND}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{escape(preview)}{'&#847;&zwnj;&nbsp;' * 60}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{SAND}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td bgcolor="#ffffff" style="border:1px solid {LINE};border-radius:16px;padding:32px 28px 16px">
<img src="{escape(_site())}/email-logo.png" width="47" height="44" alt="ZUNO" style="display:block;border:0;{FONT}font-size:18px;font-weight:700;color:{INK}">
<h1 style="margin:28px 0 16px;{FONT}font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-0.02em;color:{INK}">{escape(title)}</h1>
{body}
</td></tr>
<tr><td style="padding:20px 28px;{FONT}font-size:12px;line-height:1.6;color:{MUTED}">
Need help? <a href="mailto:{SUPPORT_EMAIL}" style="color:{MUTED}">{SUPPORT_EMAIL}</a><br>
ZUNO holds the money until the buyer is happy. Nairobi, Kenya.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>"""


def _text(name, *parts):
    return '\n\n'.join([_hello(name), *parts, f"The ZUNO team\nNeed help? {SUPPORT_EMAIL}"])


# ── Delivery ─────────────────────────────────────────────────

def _send(email, name, subject, html, text, reply_to=SUPPORT_EMAIL):
    """Returns False if it could not be handed over. Never raises: an email must not break a payment."""
    if not email:
        return False
    subject = ' '.join(subject.split())[:200]       # one line, so nobody can add email headers
    if os.getenv('BREVO_API_KEY'):
        return _send_via_brevo(email, name, subject, html, text, reply_to=reply_to)
    if not os.getenv('MAIL_USERNAME') or not os.getenv('MAIL_PASSWORD'):
        print(f"[EMAIL DEV - not sent] '{mask_codes(subject)}' for {mask_contact(email)}")
        return True
    try:
        msg = Message(subject=subject, recipients=[email], body=text, html=html, reply_to=reply_to)
        app = current_app._get_current_object()

        def _later():
            with app.app_context():
                try:
                    mail.send(msg)
                except Exception as exc:
                    print(f"[EMAIL ERROR] '{mask_codes(subject)}' for {mask_contact(email)}: {exc}")
        threading.Thread(target=_later, daemon=True).start()
        return True
    except Exception as e:
        print(f"[EMAIL ERROR] '{mask_codes(subject)}' for {mask_contact(email)}: {e}")
        return False


def _send_via_brevo(to_email, to_name, subject, html_content, text_content=None, reply_to=None):
    """Sends a transactional email using Brevo's HTTP API (v3/smtp/email)."""
    api_key = os.getenv('BREVO_API_KEY')
    if not api_key:
        return False
    sender_email = os.getenv('BREVO_SENDER_EMAIL') or os.getenv('MAIL_DEFAULT_SENDER') or 'escrowzuno@gmail.com'
    sender_name = os.getenv('BREVO_SENDER_NAME', 'ZUNO')
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": to_email, "name": to_name or to_email}],
        "subject": subject,
        "htmlContent": html_content,
    }
    if text_content:
        payload["textContent"] = text_content
    if reply_to:
        payload["replyTo"] = {"email": reply_to}

    def _post():
        try:
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "accept": "application/json",
                    "api-key": api_key,
                    "content-type": "application/json",
                },
                json=payload,
                timeout=10,
            )
            if resp.status_code in (200, 201, 202):
                print(f"[BREVO EMAIL] Sent '{mask_codes(subject)}' to {mask_contact(to_email)}")
            else:
                print(f"[BREVO EMAIL ERROR] ({resp.status_code}) to {mask_contact(to_email)}: {resp.text[:300]}")
        except Exception as exc:
            print(f"[BREVO EMAIL ERROR] Failed to send to {mask_contact(to_email)}: {exc}")

    threading.Thread(target=_post, daemon=True).start()
    return True


# ── The emails ───────────────────────────────────────────────

def send_otp_email(email, full_name, otp_code):
    """The 6-digit code for signing in, confirming a phone number or choosing a new password."""
    warning = "Nobody from ZUNO will ever ask you for it. If you didn't ask for a code, ignore this email."
    code = (f'<p style="margin:0;{FONT}font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;'
            f'text-align:center;color:{INK}">{escape(str(otp_code))}</p>')
    return _send(
        email, full_name, f"{otp_code} is your ZUNO code",
        _page('Your code', 'It works for 10 minutes.',
              _p(escape(_hello(full_name))) + _p('Type this code on ZUNO. It works for 10 minutes.')
              + _box(code) + _p(warning, small=True)),
        _text(full_name, f"Your ZUNO code is {otp_code}. It works for 10 minutes.", warning))


def generate_verification_token():
    return secrets.token_urlsafe(32)


def send_verification_email(user_id, email, full_name):
    """Saves a new confirmation link (it replaces any older one, and lasts 24 hours) and emails it."""
    token = generate_verification_token()
    expires_at = datetime.now() + timedelta(hours=24)
    cursor = mysql.connection.cursor()
    cursor.execute("""
        INSERT INTO email_verifications
            (user_id, email, token, expires_at)
        VALUES (%s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE
            token = %s,
            email = %s,
            expires_at = %s,
            verified_at = NULL
    """, (
        user_id, email, token, expires_at,
        token, email, expires_at
    ))
    mysql.connection.commit()
    cursor.close()

    link = f"{_site()}/verify-email?token={token}"
    why = "We use it to send your codes and to tell you about your money. The link works for 24 hours."
    ignore = "Didn't make a ZUNO account? Ignore this email."
    return _send(
        email, full_name, 'Confirm your email address',
        _page('Confirm your email', 'One tap and you are done.',
              _p(escape(_hello(full_name))) + _p('Please confirm that this is your email address. ' + why)
              + _button('Confirm my email', link)
              + _p(f'Button not working? Open this link:<br><a href="{escape(link)}" style="color:{MUTED};'
                   f'word-break:break-all">{escape(link)}</a>', small=True)
              + _p(ignore, small=True)),
        _text(full_name, 'Please confirm that this is your email address:', link, why, ignore))


def send_welcome_email(email, full_name):
    """Sent once the email address is confirmed."""
    steps = [('The buyer pays ZUNO', 'We hold the money, so nobody can run off with it.'),
             ('The seller sends the item', 'They can see that the money is already there.'),
             ('The buyer checks it', 'Then we pay the seller by M-Pesa.')]
    rows = ''.join(
        f'<tr><td width="40" valign="top" style="padding:8px 0"><div style="width:28px;height:28px;border-radius:14px;'
        f'background:#ffffff;{FONT}font-size:13px;font-weight:600;line-height:28px;text-align:center;color:{INK}">{n}'
        f'</div></td><td style="padding:8px 0;{FONT}font-size:14px;line-height:1.5;color:{MUTED}">'
        f'<strong style="font-weight:600;color:{INK}">{a}</strong><br>{b}</td></tr>' for n, (a, b) in enumerate(steps, 1))
    link = f"{_site()}/auth/login"
    return _send(
        email, full_name, 'Welcome to ZUNO',
        _page('Welcome to ZUNO', 'Your email is confirmed. Here is how a deal works.',
              _p(escape(_hello(full_name))) + _p('Your email is confirmed. This is how every deal works:')
              + _box(f'<table role="presentation" cellpadding="0" cellspacing="0" border="0">{rows}</table>')
              + _button('Open ZUNO', link)),
        _text(full_name, 'Your email is confirmed. This is how every deal works:',
              '\n'.join(f"{n}. {a}. {b}" for n, (a, b) in enumerate(steps, 1)), link))


def send_guest_email(email, name, title, body, link):
    """A store shopper has no account, so their private link travels in every email."""
    warning = ("This link is only for you. Anyone who has it can release your money, so don't share it, "
               "not even with the seller.")
    return _send(
        email, name, title,
        _page(title, body, _p(escape(_hello(name))) + _p(escape(body)) + _button('Open my order', link)
              + _p(warning, small=True)),
        _text(name, body, link, warning))


def send_payout_email(email, name, title, body):
    """To the seller: their payout is queued, or it has been sent."""
    link = f"{_site()}/seller/transactions"
    return _send(
        email, name, title,
        _page(title, body, _p(escape(_hello(name))) + _p(escape(body)) + _button('See my payouts', link)),
        _text(name, body, link))


def send_security_email(email, name, title, body):
    """Something about how this account is protected has changed."""
    when = (datetime.now() + timedelta(hours=3)).strftime('%d %b %Y, %H:%M').lstrip('0') + ' Nairobi time'
    return _send(
        email, name, f"ZUNO: {title}",
        _page(title, body, _p(escape(_hello(name))) + _p(escape(body)) + _p(when, small=True)),
        _text(name, body, when))


def send_support_email(ticket_id, name, email, subject, message):
    """
    Every support message goes to SUPPORT_EMAIL. Replying to it writes back to the person.
    The message is already saved for the admin panel.
    """
    words = f'<div style="{FONT}font-size:15px;line-height:1.6;color:{INK};white-space:pre-wrap;word-break:break-word">'
    return _send(
        SUPPORT_EMAIL, 'ZUNO Support', f"[Support #{ticket_id}] {subject}",
        _page(subject, message[:120],
              _p(f'<strong style="font-weight:600">{escape(name)}</strong><br>{escape(email)}')
              + _box(f'{words}{escape(message)}</div>')
              + _p(f'Message #{ticket_id}. Reply to this email to answer them.', small=True)),
        f"From: {name} <{email}>\nMessage #{ticket_id}\n\n{message}", reply_to=email)
