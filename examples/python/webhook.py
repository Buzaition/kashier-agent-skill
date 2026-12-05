"""Signature verification only; reconcile before financial state changes."""
import hashlib
import hmac
import re
from urllib.parse import quote

def verify_webhook(body, signature, key):
    try:
        d = body["data"]
        keys = d["signatureKeys"]
        required = {"amount", "currency", "merchantOrderId", "transactionId", "status"}
        if not isinstance(keys, list) or len(set(keys)) != len(keys) or not required.issubset(keys):
            return False
        if not isinstance(key, str) or not key or not re.fullmatch(r"[0-9a-fA-F]{64}", signature):
            return False
        # Restrict values to strings and integers to avoid cross-language float formatting ambiguity.
        if any(not re.fullmatch(r"[A-Za-z0-9_]+", k) or type(d[k]) not in (str, int) for k in keys):
            return False
        canonical = "&".join(k + "=" + quote(str(d[k]), safe="~!*'()") for k in sorted(keys))
        return hmac.compare_digest(hmac.new(key.encode(), canonical.encode(), hashlib.sha256).hexdigest(), signature.lower())
    except (KeyError, TypeError, ValueError, UnicodeError):
        return False
