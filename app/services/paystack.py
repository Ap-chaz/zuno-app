import os
import time
import hmac
import hashlib
import requests

PAYSTACK_BASE_URL = "https://api.paystack.co"


def get_paystack_secret():
    return os.getenv("PAYSTACK_SECRET_KEY", "").strip()


def get_paystack_public():
    return os.getenv("PAYSTACK_PUBLIC_KEY", "").strip()


def is_paystack_configured():
    return bool(get_paystack_secret())


def initialize_payment(email, amount_kes, transaction_id, callback_url=None):
    """
    Initializes a Paystack transaction session.
    amount_kes is converted to cents (x 100).
    Returns dict with authorization_url, access_code, reference.
    """
    secret = get_paystack_secret()
    if not secret:
        return {"success": False, "error": "Paystack secret key is not configured."}

    amount_cents = int(round(float(amount_kes) * 100))
    reference = f"{transaction_id}_{int(time.time())}"

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json"
    }

    frontend_base = os.getenv("FRONTEND_URL", "https://escrowzuno.co.ke").rstrip("/")
    resolved_callback = callback_url or f"{frontend_base}/app/pay?tx={transaction_id}"

    payload = {
        "email": email or f"buyer_{transaction_id.lower()}@escrowzuno.co.ke",
        "amount": amount_cents,
        "currency": "KES",
        "reference": reference,
        "callback_url": resolved_callback,
        "metadata": {
            "transaction_id": transaction_id
        },
        "channels": ["mobile_money", "card"]
    }

    try:
        resp = requests.post(f"{PAYSTACK_BASE_URL}/transaction/initialize", json=payload, headers=headers, timeout=15)
        data = resp.json()
        if data.get("status") and "data" in data:
            return {
                "success": True,
                "authorization_url": data["data"]["authorization_url"],
                "access_code": data["data"]["access_code"],
                "reference": data["data"]["reference"]
            }
        return {"success": False, "error": data.get("message", "Paystack initialization failed")}
    except Exception as e:
        return {"success": False, "error": f"Connection to Paystack failed: {str(e)}"}


def charge_mpesa(email, amount_kes, phone_number, transaction_id):
    """
    Charges mobile money (M-Pesa) directly via Paystack Charge API.
    Paystack triggers an STK push to the user's phone.
    """
    secret = get_paystack_secret()
    if not secret:
        return {"success": False, "error": "Paystack secret key is not configured."}

    amount_cents = int(round(float(amount_kes) * 100))
    reference = f"{transaction_id}_{int(time.time())}"

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json"
    }

    # Normalize phone: e.g. 0712345678 or 254712345678
    phone_clean = str(phone_number).replace("+", "").replace(" ", "").strip()
    if phone_clean.startswith("254"):
        phone_clean = "0" + phone_clean[3:]

    payload = {
        "email": email or f"buyer_{transaction_id.lower()}@escrowzuno.co.ke",
        "amount": amount_cents,
        "currency": "KES",
        "reference": reference,
        "mobile_money": {
            "phone": phone_clean,
            "provider": "mpesa"
        },
        "metadata": {
            "transaction_id": transaction_id
        }
    }

    try:
        resp = requests.post(f"{PAYSTACK_BASE_URL}/charge", json=payload, headers=headers, timeout=15)
        data = resp.json()
        if data.get("status") and "data" in data:
            return {
                "success": True,
                "message": data.get("message", "M-Pesa payment prompt sent to your phone."),
                "reference": data["data"]["reference"],
                "status": data["data"].get("status")
            }
        # If direct charge is not enabled on this starter tier, fallback to initialize URL
        return {"success": False, "error": data.get("message", "Paystack charge failed"), "data": data}
    except Exception as e:
        return {"success": False, "error": f"Connection to Paystack failed: {str(e)}"}


def verify_payment(reference):
    """
    Queries Paystack verify endpoint to confirm if a transaction succeeded.
    Returns the transaction payload dict if success, else None.
    """
    secret = get_paystack_secret()
    if not secret or not reference:
        return None

    headers = {"Authorization": f"Bearer {secret}"}
    try:
        resp = requests.get(f"{PAYSTACK_BASE_URL}/transaction/verify/{reference}", headers=headers, timeout=15)
        data = resp.json()
        if data.get("status") and data.get("data", {}).get("status") == "success":
            return data["data"]
        return None
    except Exception as e:
        print(f"[PAYSTACK VERIFY] error: {e}")
        return None


def verify_webhook_signature(payload_bytes, signature):
    """
    Validates the Paystack webhook HMAC SHA512 signature.
    """
    secret = get_paystack_secret()
    if not secret or not signature:
        return False
    computed = hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha512).hexdigest()
    return hmac.compare_digest(computed, signature)
