import hmac
import os
import requests


def get_intasend_secret():
    return os.getenv("INTASEND_SECRET_KEY", "").strip()


def get_intasend_publishable():
    return os.getenv("INTASEND_PUBLISHABLE_KEY", "").strip()


def get_intasend_base_url():
    secret = get_intasend_secret()
    test_flag = os.getenv("INTASEND_TEST_MODE", "").strip().lower() in ("1", "true", "yes")
    if test_flag or secret.startswith("ISSecretKey_test_"):
        return "https://sandbox.intasend.com/api/v1"
    return "https://api.intasend.com/api/v1"


def is_intasend_configured():
    return bool(get_intasend_secret())


def _normalize_kenya_phone(phone_number):
    digits = "".join(ch for ch in str(phone_number or "") if ch.isdigit())
    if digits.startswith("0") and len(digits) == 10:
        return "254" + digits[1:]
    if digits.startswith("254") and len(digits) == 12:
        return digits
    if len(digits) == 9 and digits[0] in ("7", "1"):
        return "254" + digits
    return digits


def initiate_stk_push(phone_number, amount_kes, transaction_id):
    """
    Triggers an IntaSend M-Pesa STK Push to the buyer's phone.
    Returns dict with success, invoice_id, state, message (or error).
    """
    secret = get_intasend_secret()
    if not secret:
        return {"success": False, "error": "IntaSend secret key is not configured."}

    phone = _normalize_kenya_phone(phone_number)
    if not phone:
        return {"success": False, "error": "Invalid Kenyan M-Pesa phone number."}

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }
    payload = {
        "amount": int(round(float(amount_kes))),
        "phone_number": phone,
        "api_ref": transaction_id,
    }

    try:
        resp = requests.post(
            f"{get_intasend_base_url()}/payment/mpesa-stk-push/",
            json=payload,
            headers=headers,
            timeout=20,
        )
        data = resp.json() if resp.content else {}
        invoice = data.get("invoice") if isinstance(data.get("invoice"), dict) else data
        invoice_id = (invoice or {}).get("invoice_id")
        if resp.ok and invoice_id:
            return {
                "success": True,
                "invoice_id": invoice_id,
                "state": (invoice or {}).get("state", "PENDING"),
                "message": "M-Pesa payment prompt sent to your phone.",
            }
        err_msg = (
            data.get("detail")
            or data.get("message")
            or (data.get("errors")[0] if isinstance(data.get("errors"), list) and data.get("errors") else None)
            or f"IntaSend STK push failed (HTTP {resp.status_code})"
        )
        return {"success": False, "error": str(err_msg)}
    except Exception as e:
        return {"success": False, "error": f"Connection to IntaSend failed: {str(e)}"}


def verify_payment(invoice_id):
    """
    Queries IntaSend payment status endpoint for an invoice_id.
    Returns normalized invoice dict or None on failure.
    """
    secret = get_intasend_secret()
    if not secret or not invoice_id:
        return None

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }
    try:
        resp = requests.post(
            f"{get_intasend_base_url()}/payment/status/",
            json={"invoice_id": invoice_id},
            headers=headers,
            timeout=15,
        )
        if not resp.ok:
            return None
        data = resp.json() if resp.content else {}
        return data.get("invoice") if isinstance(data.get("invoice"), dict) else data
    except Exception as e:
        print(f"[INTASEND VERIFY] error: {e}")
        return None


def verify_webhook_challenge(payload):
    """
    Validates INTASEND_WEBHOOK_CHALLENGE when configured.
    Returns (is_valid, challenge_configured).
    """
    expected = os.getenv("INTASEND_WEBHOOK_CHALLENGE", "").strip()
    if not expected:
        return True, False
    provided = str((payload or {}).get("challenge") or "")
    return hmac.compare_digest(expected, provided), True
