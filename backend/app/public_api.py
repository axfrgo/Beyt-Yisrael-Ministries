"""Public read-only API used by the Next.js site."""

from __future__ import annotations

import html
import json
import logging
import re
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from . import hebrew_calendar
from .bible import all_books, get_chapter, lookup_reference, parse_reference, search_verses
from .emailer import EmailNotConfigured, EmailSendError, mail_to, send_email
from .events import EVENT_KINDS, list_events
from .db import fetch_settings, get_db, row_to_dict
from .rate_limit import enforce

router = APIRouter(prefix="/api", tags=["public"])
logger = logging.getLogger(__name__)
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


class ContactMessage(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=3, max_length=160)
    message: str = Field(min_length=10, max_length=5000)
    website: str = Field(default="", max_length=200)


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.post("/contact")
def contact(message: ContactMessage, request: Request, db=Depends(get_db)) -> dict:
    # The hidden website field is a honeypot for bots; pretend the message was accepted.
    if message.website.strip():
        return {"ok": True}

    name = " ".join(message.name.split()).strip()
    sender_email = message.email.strip()
    body = message.message.strip()
    if len(name) < 2 or not EMAIL_RE.fullmatch(sender_email) or len(body) < 10:
        raise HTTPException(status_code=422, detail="Please check your name, email address and message.")

    enforce(
        request,
        "contact-message",
        10,
        3600,
        "Too many messages have been sent from this connection. Please try again later.",
        global_limit=60,
    )

    settings = fetch_settings(db)
    public_email = (settings.get("contact") or {}).get("email") or "info@beytyisrael.org"
    destination = mail_to() or public_email
    safe_name = html.escape(name)
    safe_email = html.escape(sender_email)
    safe_body = html.escape(body).replace("\n", "<br>")
    text = (
        "A new message was sent through the Beyt Yisrael Ministries website.\n\n"
        f"Name: {name}\n"
        f"Email: {sender_email}\n\n"
        f"{body}\n"
    )
    page = (
        '<div style="font-family:Georgia,serif;max-width:620px;margin:0 auto;padding:28px;color:#20242f">'
        '<p style="margin:0 0 18px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#b58b46">'
        "Beyt Yisrael Ministries</p>"
        '<h1 style="margin:0 0 20px;font-size:24px;color:#171f36">New website message</h1>'
        f'<p style="margin:0 0 6px"><strong>From:</strong> {safe_name}</p>'
        f'<p style="margin:0 0 20px"><strong>Email:</strong> {safe_email}</p>'
        f'<div style="border-top:1px solid #e7e0d2;padding-top:20px;line-height:1.7">{safe_body}</div>'
        '<p style="margin:28px 0 0;font-size:12px;color:#7b7f8a">Reply to this email to answer directly.</p>'
        "</div>"
    )

    try:
        send_email(
            to=destination,
            subject=f"Website message from {name}",
            text=text,
            html=page,
            reply_to=sender_email,
        )
    except EmailNotConfigured:
        raise HTTPException(
            status_code=503,
            detail=f"Online messages are not available yet. Please email {public_email} directly.",
        )
    except EmailSendError:
        logger.exception("Resend could not deliver a contact message")
        raise HTTPException(
            status_code=502,
            detail=f"The message could not be sent just now. Please email {public_email} directly.",
        )

    return {"ok": True}


@router.get("/settings")
def settings(db=Depends(get_db)) -> dict:
    return fetch_settings(db)


@router.get("/pages")
def pages(db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT slug, title, nav_label, nav_order, summary FROM pages "
        "WHERE status = 'published' ORDER BY nav_order, title"
    ).fetchall()
    return [dict(r) for r in rows]


@router.get("/pages/{slug}")
def page(slug: str, db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM pages WHERE slug = ?", (slug,)).fetchone()
    if row is None or row["status"] != "published":
        raise HTTPException(status_code=404, detail="Page not found.")
    result = dict(row)
    blocks = db.execute(
        "SELECT id, position, type, data FROM blocks WHERE page_id = ? ORDER BY position, id",
        (row["id"],),
    ).fetchall()
    result["blocks"] = [
        {"id": b["id"], "position": b["position"], "type": b["type"], "data": json.loads(b["data"] or "{}")}
        for b in blocks
    ]
    return result


def _range(start: str | None, end: str | None) -> tuple[date, date]:
    today = date.today()
    month_start = today.replace(day=1)
    if today.month == 12:
        month_end = date(today.year, 12, 31)
    else:
        month_end = date(today.year, today.month + 1, 1) - timedelta(days=1)
    try:
        first = date.fromisoformat(start) if start else month_start
        last = date.fromisoformat(end) if end else month_end
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must look like 2026-12-05.")
    if last < first:
        raise HTTPException(status_code=400, detail="The end date comes before the start date.")
    if (last - first).days > hebrew_calendar.MAX_RANGE_DAYS:
        raise HTTPException(status_code=400, detail="Choose a range of a year or less.")
    return first, last


@router.get("/events")
def events(
    start: str | None = None,
    end: str | None = None,
    kind: str = "all",
    db=Depends(get_db),
) -> dict:
    first, last = _range(start, end)
    if kind not in ("all",) + EVENT_KINDS:
        raise HTTPException(status_code=400, detail="Kind must be all, in_person or digital.")

    items = list_events(db, first, last, None if kind == "all" else kind)
    for item in items:
        day = date.fromisoformat(item["date"])
        item["hebrew_label"] = hebrew_calendar.info(day)["hebrew_label"]
        item["date_label"] = f"{day.strftime('%A')}, {day.day} {day.strftime('%B %Y')}"

    return {
        "start": first.isoformat(),
        "end": last.isoformat(),
        "events": items,
    }


@router.get("/calendar")
def calendar(start: str | None = None, end: str | None = None) -> dict:
    first, last = _range(start, end)
    return hebrew_calendar.range_overview(first, last)


@router.get("/bible/books")
def books(db=Depends(get_db)) -> dict:
    settings = fetch_settings(db)
    return {
        "translation": settings.get("bible", {}),
        "books": all_books(db),
    }


@router.get("/bible/search")
def bible_search(
    q: str = Query("", max_length=120),
    limit: int = Query(40, ge=1, le=100),
    offset: int = Query(0, ge=0, le=5000),
    db=Depends(get_db),
) -> dict:
    return search_verses(db, q.strip(), limit=limit, offset=offset)


@router.get("/bible/lookup")
def bible_lookup(reference: str = Query(..., max_length=80), db=Depends(get_db)) -> dict:
    return lookup_reference(db, reference)


@router.get("/bible/daily")
def daily(db=Depends(get_db)) -> dict:
    rows = db.execute(
        "SELECT id, reference, text, note FROM daily_verses WHERE active = 1 ORDER BY position, id"
    ).fetchall()
    if not rows:
        fallback = lookup_reference(db, "John 3:16")
        return {
            "reference": fallback["reference"],
            "text": fallback["text"],
            "note": "",
            "date": date.today().isoformat(),
            "index": 0,
            "count": 1,
            "context": {"book": "John", "book_slug": "john", "chapter": 3, "verse": 16},
        }
    index = date.today().toordinal() % len(rows)
    row = rows[index]

    context = None
    try:
        parsed = parse_reference(db, row["reference"])
        context = {
            "book": parsed["book"]["name"],
            "book_slug": parsed["book"]["slug"],
            "chapter": parsed["chapter"],
            "verse": parsed["verse_start"] or 1,
        }
    except HTTPException:
        context = None

    return {
        "reference": row["reference"],
        "text": row["text"],
        "note": row["note"] or "",
        "date": date.today().isoformat(),
        "index": index,
        "count": len(rows),
        "context": context,
    }


@router.get("/bible/{book}/{chapter}")
def chapter(book: str, chapter: int, db=Depends(get_db)) -> dict:
    settings = fetch_settings(db)
    result = get_chapter(db, book, chapter)
    result["translation"] = settings.get("bible", {})
    return result
