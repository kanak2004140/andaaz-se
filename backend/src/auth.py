"""Verify Amazon Cognito ID tokens (RS256 JWT) against the user pool's JWKS.

Pure Python (no native crypto wheels): RSASSA-PKCS1-v1_5 with SHA-256 is
  m = sig^e mod n,  m == 00 01 FF..FF 00 || DigestInfo(SHA-256) || sha256(header.payload)
The username always comes from the verified token, never from the request body.
"""
import base64
import hashlib
import hmac
import json
import logging
import os
import time
import urllib.request

log = logging.getLogger()

REGION = os.environ.get("AWS_REGION", "ap-south-1")
POOL_ID = os.environ.get("USER_POOL_ID", "")
CLIENT_ID = os.environ.get("USER_POOL_CLIENT_ID", "")
ISSUER = f"https://cognito-idp.{REGION}.amazonaws.com/{POOL_ID}"
SHA256_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")
CLOCK_SKEW = 120

_jwks = {"keys": {}, "at": 0}


class AuthError(Exception):
    pass


def _b64(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _int(s):
    return int.from_bytes(_b64(s), "big")


def _load_keys(force=False):
    if _jwks["keys"] and not force and time.time() - _jwks["at"] < 6 * 3600:
        return _jwks["keys"]
    with urllib.request.urlopen(f"{ISSUER}/.well-known/jwks.json", timeout=5) as r:
        data = json.loads(r.read())
    _jwks["keys"] = {k["kid"]: (_int(k["n"]), _int(k["e"])) for k in data.get("keys", []) if k.get("kty") == "RSA"}
    _jwks["at"] = time.time()
    return _jwks["keys"]


def _rsa_verify(n, e, signed, sig):
    k = (n.bit_length() + 7) // 8
    if len(sig) != k:
        return False
    s = int.from_bytes(sig, "big")
    if s >= n:
        return False
    em = pow(s, e, n).to_bytes(k, "big")
    t = SHA256_PREFIX + hashlib.sha256(signed).digest()
    expected = b"\x00\x01" + b"\xff" * (k - len(t) - 3) + b"\x00" + t
    return hmac.compare_digest(em, expected)


def verify_id_token(token):
    """Returns the verified claims of a Cognito ID token, or raises AuthError."""
    if not POOL_ID or not CLIENT_ID:
        raise AuthError("Accounts are not configured.")
    try:
        h64, p64, s64 = token.split(".")
        header = json.loads(_b64(h64))
        claims = json.loads(_b64(p64))
        sig = _b64(s64)
    except Exception:
        raise AuthError("Malformed token.")
    if header.get("alg") != "RS256":
        raise AuthError("Unsupported token algorithm.")
    keys = _load_keys()
    kid = header.get("kid")
    if kid not in keys:
        keys = _load_keys(force=True)  # the pool may have rotated its keys
    if kid not in keys:
        raise AuthError("Unknown signing key.")
    n, e = keys[kid]
    if not _rsa_verify(n, e, f"{h64}.{p64}".encode(), sig):
        raise AuthError("Bad token signature.")
    now = time.time()
    if claims.get("iss") != ISSUER:
        raise AuthError("Token is from another issuer.")
    if claims.get("token_use") != "id":
        raise AuthError("An ID token is required.")
    if claims.get("aud") != CLIENT_ID:
        raise AuthError("Token is for another app.")
    if float(claims.get("exp", 0)) < now - CLOCK_SKEW:
        raise AuthError("Your session has expired. Please log in again.")
    if float(claims.get("iat", 0)) > now + CLOCK_SKEW:
        raise AuthError("Token issued in the future.")
    if not claims.get("cognito:username"):
        raise AuthError("Token has no username.")
    return claims


def token_from_event(event):
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    value = headers.get("authorization") or ""
    if value.lower().startswith("bearer "):
        return value[7:].strip()
    return ""
