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


def send_b2c_payment(phone_number, amount_kes, transaction_id, remarks="", idempotency_key=None, recipient_name="Zuno Seller"):
    """
    Sends an M-Pesa B2C payout via IntaSend Send Money API.
    Returns dict matching scheduler.py expectations:
      {success, conversation_id, originator_conversation_id, message, retryable, uncertain}
    """
    secret = get_intasend_secret()
    if not secret:
        return {"success": False, "message": "IntaSend secret key is not configured.", "retryable": False}

    phone = _normalize_kenya_phone(phone_number)
    if not phone:
        return {"success": False, "message": "Invalid Kenyan M-Pesa phone number.", "retryable": False}

    amount_int = int(round(float(amount_kes)))
    if amount_int < 10:
        return {"success": False, "message": "IntaSend minimum payout is Ksh 10.", "retryable": False}

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }
    tx_item = {
        "name": (recipient_name or "Zuno Seller")[:60],
        "account": phone,
        "amount": str(amount_int),
        "narrative": (remarks or f"Zuno payout {transaction_id}")[:100],
    }
    if idempotency_key:
        tx_item["idempotency_key"] = str(idempotency_key)[:64]

    base_url = os.getenv("BASE_URL", "").strip().rstrip("/")
    payload = {
        "currency": "KES",
        "provider": "MPESA-B2C",
        "requires_approval": "NO",
        "batch_reference": f"{transaction_id}_{int(amount_int)}",
        "transactions": [tx_item],
    }
    if base_url:
        payload["callback_url"] = f"{base_url}/api/payments/intasend/webhook"

    try:
        resp = requests.post(
            f"{get_intasend_base_url()}/send-money/initiate/",
            json=payload,
            headers=headers,
            timeout=25,
        )
        data = resp.json() if resp.content else {}
        tracking_id = data.get("tracking_id") or data.get("file_id")
        if resp.ok and tracking_id:
            return {
                "success": True,
                "conversation_id": tracking_id,
                "originator_conversation_id": idempotency_key,
                "message": "Payout accepted by IntaSend.",
                "raw": data,
            }
        err_msg = (
            data.get("detail")
            or data.get("message")
            or (data.get("errors")[0] if isinstance(data.get("errors"), list) and data.get("errors") else None)
            or f"IntaSend payout failed (HTTP {resp.status_code})"
        )
        return {
            "success": False,
            "message": str(err_msg),
            "retryable": resp.status_code >= 500,
        }
    except requests.exceptions.Timeout:
        return {
            "success": False,
            "message": "IntaSend payout request timed out.",
            "retryable": False,
            "uncertain": True,
        }
    except Exception as e:
        return {
            "success": False,
            "message": f"Failed to connect to IntaSend: {str(e)}",
            "retryable": True,
        }


def check_payout_status(tracking_id):
    """
    Queries IntaSend send-money status endpoint for a batch tracking_id.
    Returns normalized dict {state: 'COMPLETED'|'FAILED'|'PENDING', receipt, reason} or None.
    """
    secret = get_intasend_secret()
    if not secret or not tracking_id:
        return None

    headers = {
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }
    try:
        resp = requests.post(
            f"{get_intasend_base_url()}/send-money/status/",
            json={"tracking_id": tracking_id},
            headers=headers,
            timeout=15,
        )
        if not resp.ok:
            return None
        data = resp.json() if resp.content else {}
        tx_list = data.get("transactions") if isinstance(data.get("transactions"), list) else []
        tx0 = tx_list[0] if tx_list else {}
        batch_code = str(data.get("status_code") or "").upper()
        batch_status = str(data.get("status") or "").upper()
        tx_code = str(tx0.get("status_code") or "").upper()
        tx_status = str(tx0.get("status") or "").upper()

        if tx_code == "TS100" or tx_status in ("SUCCESSFUL", "COMPLETE", "COMPLETED", "SUCCESS") or batch_code == "BC100" or batch_status in ("COMPLETED", "COMPLETE"):
            receipt = tx0.get("provider_reference") or tx0.get("transaction_id") or data.get("file_id") or tracking_id
            return {"state": "COMPLETED", "receipt": str(receipt)[:64], "reason": None}

        if tx_code.startswith("TF") or batch_code.startswith("BF") or tx_status in ("FAILED", "UNSUCCESSFUL", "CANCELLED", "CANCELED", "REVERSED") or batch_status in ("FAILED", "CANCELLED", "CANCELED"):
            reason = tx0.get("status_description") or data.get("failed_reason") or data.get("status") or "IntaSend payout failed"
            return {"state": "FAILED", "receipt": None, "reason": str(reason)[:500]}

        return {"state": "PENDING", "receipt": None, "reason": None}
    except Exception as e:
        print(f"[INTASEND PAYOUT STATUS] error: {e}")
        return None
