"""Password hashing, JWT sessions and admin auth dependencies."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, Request

from .db import DATA_DIR, connect

ITERATIONS = 210_000
COOKIE_NAME = "bym_admin"
ALGORITHM = "HS256"
TOKEN_TTL = timedelta(days=7)
COOKIE_SECURE = os.environ.get("BYM_COOKIE_SECURE", "").strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}


def _load_secret() -> str:
    env_secret = os.environ.get("BYM_JWT_SECRET")
    if env_secret:
        return env_secret
    path = DATA_DIR / "jwt_secret"
    if not path.exists():
        path.write_text(secrets.token_urlsafe(48), encoding="utf-8")
    return path.read_text(encoding="utf-8").strip()


SECRET = _load_secret()

# Very small in-memory throttle for failed logins: email -> [attempts, first_ts]
_FAILED_LOGINS: dict[str, list[float]] = {}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        )
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def create_token(user: dict) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user["id"]),
        "kind": "admin",
        "email": user["email"],
        "iat": int(now.timestamp()),
        "exp": int((now + TOKEN_TTL).timestamp()),
    }
    return jwt.encode(payload, SECRET, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, SECRET, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid session token.")


def login_throttled(email: str) -> bool:
    key = email.lower().strip()
    record = _FAILED_LOGINS.get(key)
    if not record:
        return False
    attempts, first = record
    if time.time() - first > 300:
        _FAILED_LOGINS.pop(key, None)
        return False
    return attempts >= 8


def record_login_failure(email: str) -> None:
    key = email.lower().strip()
    record = _FAILED_LOGINS.get(key)
    if not record or time.time() - record[1] > 300:
        _FAILED_LOGINS[key] = [1, time.time()]
    else:
        record[0] += 1


def clear_login_failures(email: str) -> None:
    _FAILED_LOGINS.pop(email.lower().strip(), None)


def current_admin(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        header = request.headers.get("authorization", "")
        if header.lower().startswith("bearer "):
            token = header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")

    payload = decode_token(token)
    if payload.get("kind") != "admin":
        raise HTTPException(status_code=401, detail="Admin session required.")
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, email, name, role FROM admin_users WHERE id = ?", (payload.get("sub"),)
        ).fetchone()
    finally:
        conn.close()
    if row is None:
        raise HTTPException(status_code=401, detail="Account no longer exists.")
    return dict(row)


# Community members: every profile is public, and the session cookie is kept
# separate from the admin one so the two never interfere.
MEMBER_COOKIE = "bym_member"


def create_member_token(member: dict) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(member["id"]),
        "email": member["email"],
        "kind": "member",
        "iat": int(now.timestamp()),
        "exp": int((now + TOKEN_TTL).timestamp()),
    }
    return jwt.encode(payload, SECRET, algorithm=ALGORITHM)


def _member_token(request: Request) -> str | None:
    token = request.cookies.get(MEMBER_COOKIE)
    if token:
        return token
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return None


def optional_member(request: Request) -> dict | None:
    """The signed-in member, or None for a visitor. Never raises."""
    token = _member_token(request)
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        return None
    if payload.get("kind") != "member":
        return None
    conn = connect()
    try:
        row = conn.execute(
            "SELECT id, email, name, username, bio, avatar FROM members WHERE id = ?",
            (payload.get("sub"),),
        ).fetchone()
    finally:
        conn.close()
    return dict(row) if row is not None else None


def current_member(request: Request) -> dict:
    member = optional_member(request)
    if member is None:
        raise HTTPException(status_code=401, detail="Sign in to your community account first.")
    return member
