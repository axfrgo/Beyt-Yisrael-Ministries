"""Email verification for community accounts.

Market contact details are only released to accounts that have proved they can
receive mail at the address they registered. Tokens are stored as SHA-256
hashes, are single use, and expire after 48 hours.
"""

from __future__ import annotations

import hashlib
import html
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from .db import utcnow
from .emailer import EmailNotConfigured, EmailSendError, send_email

logger = logging.getLogger(__name__)

TOKEN_TTL = timedelta(hours=48)


def app_origin() -> str:
    configured = os.environ.get("APP_ORIGIN", "").strip()
    if configured:
        return configured.rstrip("/")
    cors = os.environ.get("BYM_CORS_ORIGINS", "").split(",")
    first = next((item.strip() for item in cors if item.strip()), "")
    return (first or "http://127.0.0.1:3000").rstrip("/")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _verification_email(name: str, token: str) -> tuple[str, str, str]:
    link = f"{app_origin()}/verify-email?token={quote(token)}"
    safe_name = html.escape(name)
    subject = "Verify your Beyt Yisrael community email"
    text = (
        f"Shalom {name},\n\n"
        "Please verify the email address on your community account by opening this link:\n\n"
        f"{link}\n\n"
        "The link expires in 48 hours. If you did not create this account, you can ignore this message.\n"
    )
    html_body = (
        '<div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;padding:28px;color:#20242f">'
        '<p style="margin:0 0 18px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#b58b46">'
        "Beyt Yisrael Ministries</p>"
        '<h1 style="margin:0 0 18px;font-size:24px;color:#171f36">Verify your email</h1>'
        f"<p>Shalom {safe_name},</p>"
        "<p>Please verify the email address on your community account. The link expires in 48 hours.</p>"
        f'<p style="margin:28px 0"><a href="{link}" style="background:#171f36;color:#faf6ee;'
        'padding:12px 18px;text-decoration:none">Verify my email</a></p>'
        '<p style="font-size:12px;color:#7b7f8a">If you did not create this account, you can ignore this message.</p>'
        "</div>"
    )
    return subject, text, html_body


def issue_verification(db, member: dict) -> bool:
    """Create a fresh token, store its hash, and try to send the link."""
    token = secrets.token_urlsafe(32)
    db.execute(
        "UPDATE members SET email_verification_token = ?, email_verification_sent_at = ? "
        "WHERE id = ?",
        (_token_hash(token), utcnow(), member["id"]),
    )
    db.commit()
    subject, text, html = _verification_email(member["name"], token)
    try:
        send_email(to=member["email"], subject=subject, text=text, html=html)
        return True
    except EmailNotConfigured:
        logger.warning("RESEND_API_KEY is not set; verification email was not sent.")
    except EmailSendError:
        logger.exception("Resend could not deliver a verification email.")
    return False


def verify_token(db, token: str) -> dict | None:
    """Return the member row for a valid token, or None."""
    clean = token.strip()
    if not clean:
        return None
    row = db.execute(
        "SELECT * FROM members WHERE email_verification_token = ?",
        (_token_hash(clean),),
    ).fetchone()
    if row is None:
        return None
    sent_at = row["email_verification_sent_at"] or ""
    try:
        sent = datetime.fromisoformat(sent_at)
        if sent.tzinfo is None:
            sent = sent.replace(tzinfo=timezone.utc)
    except ValueError:
        return None
    if datetime.now(timezone.utc) - sent > TOKEN_TTL:
        return None
    return dict(row) if not isinstance(row, dict) else row


def mark_verified(db, member_id: int) -> None:
    db.execute(
        "UPDATE members SET email_verified = 1, email_verification_token = '', "
        "email_verification_sent_at = '' WHERE id = ?",
        (member_id,),
    )
    db.commit()
