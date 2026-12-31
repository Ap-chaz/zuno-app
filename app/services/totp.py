# app/services/totp.py
#
# The 6-digit codes an authenticator app shows (Google Authenticator, Authy, 1Password...).
# This is the open standard they all follow: RFC 6238, a new code every 30 seconds.

import base64
import hashlib
import hmac
import os
import secrets
import time

STEP = 30
# No 0/O or 1/I/L, so a code written on paper cannot be misread
ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'


def new_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode()


def code_at(secret, step):
    digest = hmac.new(base64.b32decode(secret), step.to_bytes(8, 'big'), hashlib.sha1).digest()
    start = digest[-1] & 15
    return f"{(int.from_bytes(digest[start:start + 4], 'big') & 0x7FFFFFFF) % 1_000_000:06d}"


def matching_step(secret, code, now=None):
    """The time step this code belongs to, or None. One step either side allows for a slow clock."""
    current = int((time.time() if now is None else now) // STEP)
    for step in (current, current - 1, current + 1):
        if hmac.compare_digest(code_at(secret, step).encode(), str(code).encode()):
            return step
    return None


# ── Keeping the secret ────────────────────────────────────────
# Sealed before it is stored, so a stolen copy of the database is not enough to make codes.

def _key(purpose):
    main = os.getenv('SECRET_KEY') or ''
    if len(main) < 16:
        raise RuntimeError('SECRET_KEY is missing or too short to protect authenticator secrets.')
    return hmac.new(main.encode(), f"totp-{purpose}".encode(), hashlib.sha256).digest()


def _mark(user_id, nonce, hidden):
    return hmac.new(_key('mark'), f"{user_id}:".encode() + nonce + hidden, hashlib.sha256).digest()


def seal(secret, user_id):
    nonce = secrets.token_bytes(16)
    pad = hmac.new(_key('pad'), nonce, hashlib.sha256).digest()
    hidden = bytes(a ^ b for a, b in zip(base64.b32decode(secret), pad))
    return base64.urlsafe_b64encode(nonce + hidden + _mark(user_id, nonce, hidden)).decode()


def unseal(sealed, user_id):
    raw = base64.urlsafe_b64decode(sealed)
    nonce, hidden, mark = raw[:16], raw[16:-32], raw[-32:]
    if not hmac.compare_digest(mark, _mark(user_id, nonce, hidden)):
        raise ValueError('This authenticator secret was not sealed for this account.')
    pad = hmac.new(_key('pad'), nonce, hashlib.sha256).digest()
    return base64.b32encode(bytes(a ^ b for a, b in zip(hidden, pad))).decode()


# ── Backup codes ──────────────────────────────────────────────

def new_backup_codes(count=8):
    def part():
        return ''.join(secrets.choice(ALPHABET) for _ in range(5))
    return [f"{part()}-{part()}" for _ in range(count)]


def backup_hash(code, user_id):
    plain = ''.join(c for c in str(code).upper() if c.isalnum())
    return hmac.new(_key('backup'), f"{user_id}:{plain}".encode(), hashlib.sha256).hexdigest()
