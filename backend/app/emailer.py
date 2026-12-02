"""Transactional email through Resend.

The API key and sender live in the backend environment, never in the browser.
A local backend/.env file is read when present so the development server can be
started normally; variables already set in the environment always win.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from pathlib import Path

RESEND_ENDPOINT = "https://api.resend.com/emails"
DEFAULT_FROM = "Beyt Yisrael Ministries <info@beytyisrael.org>"


class EmailNotConfigured(RuntimeError):
    """No Resend API key has been supplied yet."""


class EmailSendError(RuntimeError):
    """Resend refused the message or could not be reached."""


def _load_local_env() -> None:
    path = Path(__file__).resolve().parent.parent / ".env"
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip().strip('"').strip("'")
        if name:
            os.environ.setdefault(name, value)


_load_local_env()


def mail_from() -> str:
    return os.environ.get("MAIL_FROM", "").strip() or DEFAULT_FROM


def mail_to() -> str:
    """The private delivery inbox; empty means use the public contact address."""
    return os.environ.get("MAIL_TO", "").strip()


def _header_value(value: str, label: str) -> str:
    clean = value.replace("\r", " ").replace("\n", " ").strip()
    if not clean:
        raise EmailSendError(f"{label} is empty.")
    return clean


def send_email(
    *,
    to: str,
    subject: str,
    text: str,
    html: str | None = None,
    reply_to: str | None = None,
) -> str:
    api_key = os.environ.get("RESEND_API_KEY", "").strip()
    if not api_key:
        raise EmailNotConfigured("RESEND_API_KEY is not set.")

    payload: dict[str, object] = {
        "from": _header_value(mail_from(), "MAIL_FROM"),
        "to": [_header_value(to, "MAIL_TO")],
        "subject": _header_value(subject, "Subject"),
        "text": text,
    }
    if html:
        payload["html"] = html
    if reply_to:
        payload["reply_to"] = _header_value(reply_to, "Reply-To")

    request = urllib.request.Request(
        RESEND_ENDPOINT,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "BeytYisraelSite/1.0",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            body = json.loads(response.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as error:
        detail = ""
        try:
            detail = error.read().decode("utf-8", errors="replace")[:500]
        except OSError:
            pass
        raise EmailSendError(f"Resend returned {error.code}: {detail}") from error
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise EmailSendError(f"Could not reach Resend: {error}") from error

    message_id = body.get("id")
    return str(message_id) if message_id else ""
