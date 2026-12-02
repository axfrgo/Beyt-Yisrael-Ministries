"""Admin API: authentication and full content management."""

from __future__ import annotations

import datetime
import io
import json
import re
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from PIL import Image, UnidentifiedImageError

from .auth import (
    COOKIE_NAME,
    COOKIE_SECURE,
    TOKEN_TTL,
    clear_login_failures,
    create_token,
    current_admin,
    hash_password,
    login_throttled,
    record_login_failure,
    verify_password,
)
from .bible import lookup_reference, slugify
from .db import MEDIA_DIR, connect, fetch_settings, get_db, utcnow
from .events import EVENT_KINDS, RECURRENCES, store_datetime
from .rate_limit import enforce
from .uploads import read_upload

router = APIRouter(prefix="/api/admin", tags=["admin"])

BLOCK_TYPES = {
    "heading",
    "rich_text",
    "scripture",
    "image",
    "image_text",
    "cards",
    "quote",
    "cta",
    "gallery",
    "faq",
    "divider",
}

ALLOWED_IMAGE_TYPES = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
    "GIF": ".gif",
}

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000


def public_user(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}


# ---------------------------------------------------------------- auth


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


@router.post("/login")
def login(payload: LoginIn, request: Request, response: Response, db=Depends(get_db)) -> dict:
    enforce(request, "admin-login", 20, 600, "Too many sign-in attempts. Wait a few minutes.")
    email = payload.email.strip().lower()
    if login_throttled(email):
        raise HTTPException(status_code=429, detail="Too many attempts. Please wait a few minutes.")

    user = db.execute("SELECT * FROM admin_users WHERE email = ?", (email,)).fetchone()
    if user is None or not verify_password(payload.password, user["password_hash"]):
        record_login_failure(email)
        raise HTTPException(status_code=401, detail="Incorrect email or password.")

    clear_login_failures(email)
    token = create_token(dict(user))
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=int(TOKEN_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )
    return {"user": public_user(dict(user))}


@router.post("/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
def me(admin=Depends(current_admin)) -> dict:
    return {"user": public_user(admin)}


class ProfileIn(BaseModel):
    name: str | None = None
    email: str | None = None
    current_password: str | None = None
    new_password: str | None = None


@router.patch("/me")
def update_me(payload: ProfileIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM admin_users WHERE id = ?", (admin["id"],)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Account not found.")

    updates: list[tuple[str, Any]] = []
    if payload.name is not None and payload.name.strip():
        updates.append(("name", payload.name.strip()))
    if payload.email is not None and payload.email.strip():
        email = payload.email.strip().lower()
        existing = db.execute(
            "SELECT id FROM admin_users WHERE email = ? AND id != ?", (email, admin["id"])
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Another account already uses that email.")
        updates.append(("email", email))

    if payload.new_password:
        if len(payload.new_password) < 8:
            raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
        if not payload.current_password or not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        updates.append(("password_hash", hash_password(payload.new_password)))

    if not updates:
        return {"user": public_user(dict(row))}

    assignments = ", ".join(f"{column} = ?" for column, _ in updates)
    db.execute(
        f"UPDATE admin_users SET {assignments} WHERE id = ?",
        [value for _, value in updates] + [admin["id"]],
    )
    db.commit()
    updated = db.execute("SELECT * FROM admin_users WHERE id = ?", (admin["id"],)).fetchone()
    return {"user": public_user(dict(updated))}


# ---------------------------------------------------------------- settings


@router.get("/settings")
def admin_settings(admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    return fetch_settings(db)


@router.put("/settings")
def update_settings(payload: dict[str, Any], admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if not isinstance(payload, dict) or not payload:
        raise HTTPException(status_code=400, detail="Send at least one settings group.")
    for key, value in payload.items():
        if not re.fullmatch(r"[a-z_]{2,40}", key):
            raise HTTPException(status_code=400, detail=f"Invalid settings key: {key}")
        if not isinstance(value, (dict, list, str, int, float, bool)):
            raise HTTPException(status_code=400, detail=f"Invalid value for {key}")
        db.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            (key, json.dumps(value, ensure_ascii=False), utcnow()),
        )
    db.commit()
    return fetch_settings(db)


# ---------------------------------------------------------------- pages


def page_payload(payload: BaseModel) -> dict:
    return payload.model_dump(exclude_unset=True)


class PageIn(BaseModel):
    title: str | None = None
    slug: str | None = None
    nav_label: str | None = None
    summary: str | None = None
    hero_kicker: str | None = None
    hero_title: str | None = None
    hero_subtitle: str | None = None
    hero_image: str | None = None
    show_in_nav: bool | None = None
    nav_order: int | None = None
    status: str | None = None
    seo_title: str | None = None
    seo_description: str | None = None


@router.get("/pages")
def admin_pages(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT p.*, (SELECT COUNT(*) FROM blocks b WHERE b.page_id = p.id) AS block_count "
        "FROM pages p ORDER BY p.nav_order, p.title"
    ).fetchall()
    return [dict(r) for r in rows]


@router.post("/pages")
def create_page(payload: PageIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    title = (payload.title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="A page title is required.")
    slug = slugify(payload.slug or title)
    if not slug:
        raise HTTPException(status_code=400, detail="Choose a slug using letters and numbers.")

    if db.execute("SELECT id FROM pages WHERE slug = ?", (slug,)).fetchone():
        raise HTTPException(status_code=409, detail="That slug is already in use.")

    now = utcnow()
    cursor = db.execute(
        "INSERT INTO pages (slug, title, nav_label, summary, hero_kicker, hero_title, hero_subtitle, "
        "hero_image, show_in_nav, nav_order, status, seo_title, seo_description, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            slug,
            title,
            payload.nav_label or title,
            payload.summary or "",
            payload.hero_kicker or "",
            payload.hero_title or "",
            payload.hero_subtitle or "",
            payload.hero_image or "",
            1 if payload.show_in_nav is not False else 0,
            payload.nav_order or 0,
            payload.status or "draft",
            payload.seo_title or "",
            payload.seo_description or "",
            now,
            now,
        ),
    )
    db.commit()
    row = db.execute("SELECT * FROM pages WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@router.get("/pages/{page_id}")
def admin_page(page_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM pages WHERE id = ?", (page_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    result = dict(row)
    blocks = db.execute(
        "SELECT id, position, type, data FROM blocks WHERE page_id = ? ORDER BY position, id",
        (page_id,),
    ).fetchall()
    result["blocks"] = [
        {"id": b["id"], "position": b["position"], "type": b["type"], "data": json.loads(b["data"] or "{}")}
        for b in blocks
    ]
    return result


@router.patch("/pages/{page_id}")
def update_page(page_id: int, payload: PageIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM pages WHERE id = ?", (page_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Page not found.")

    updates = page_payload(payload)
    if "slug" in updates and updates["slug"]:
        new_slug = slugify(updates["slug"])
        clash = db.execute(
            "SELECT id FROM pages WHERE slug = ? AND id != ?", (new_slug, page_id)
        ).fetchone()
        if clash:
            raise HTTPException(status_code=409, detail="That slug is already in use.")
        updates["slug"] = new_slug
    if "show_in_nav" in updates:
        updates["show_in_nav"] = 1 if updates["show_in_nav"] else 0
    if "status" in updates and updates["status"] not in {"published", "draft"}:
        raise HTTPException(status_code=400, detail="Status must be published or draft.")

    if updates:
        updates["updated_at"] = utcnow()
        assignments = ", ".join(f"{column} = ?" for column in updates)
        db.execute(
            f"UPDATE pages SET {assignments} WHERE id = ?",
            list(updates.values()) + [page_id],
        )
        db.commit()

    row = db.execute("SELECT * FROM pages WHERE id = ?", (page_id,)).fetchone()
    return dict(row)


@router.delete("/pages/{page_id}")
def delete_page(page_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM pages WHERE id = ?", (page_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    db.execute("DELETE FROM pages WHERE id = ?", (page_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- blocks


class BlockIn(BaseModel):
    type: str | None = None
    data: dict[str, Any] | None = None
    position: int | None = None


class ReorderIn(BaseModel):
    ids: list[int]


def validate_block_type(block_type: str) -> str:
    if block_type not in BLOCK_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported block type: {block_type}")
    return block_type


@router.post("/pages/{page_id}/blocks")
def create_block(page_id: int, payload: BlockIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM pages WHERE id = ?", (page_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    block_type = validate_block_type(payload.type or "")
    data = payload.data or {}
    encoded = json.dumps(data, ensure_ascii=False)
    if len(encoded) > 200_000:
        raise HTTPException(status_code=413, detail="That block is too large.")

    position = payload.position
    if position is None:
        position = db.execute(
            "SELECT COALESCE(MAX(position), -1) + 1 AS p FROM blocks WHERE page_id = ?", (page_id,)
        ).fetchone()["p"]
    now = utcnow()
    cursor = db.execute(
        "INSERT INTO blocks (page_id, position, type, data, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (page_id, position, block_type, encoded, now, now),
    )
    db.execute("UPDATE pages SET updated_at = ? WHERE id = ?", (now, page_id))
    db.commit()
    row = db.execute("SELECT id, position, type, data FROM blocks WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return {
        "id": row["id"],
        "position": row["position"],
        "type": row["type"],
        "data": json.loads(row["data"]),
    }


@router.patch("/blocks/{block_id}")
def update_block(block_id: int, payload: BlockIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM blocks WHERE id = ?", (block_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Block not found.")

    updates: dict[str, Any] = {}
    if payload.type is not None:
        updates["type"] = validate_block_type(payload.type)
    if payload.data is not None:
        encoded = json.dumps(payload.data, ensure_ascii=False)
        if len(encoded) > 200_000:
            raise HTTPException(status_code=413, detail="That block is too large.")
        updates["data"] = encoded
    if payload.position is not None:
        updates["position"] = payload.position
    if not updates:
        return {
            "id": row["id"],
            "position": row["position"],
            "type": row["type"],
            "data": json.loads(row["data"]),
        }

    updates["updated_at"] = utcnow()
    assignments = ", ".join(f"{column} = ?" for column in updates)
    db.execute(f"UPDATE blocks SET {assignments} WHERE id = ?", list(updates.values()) + [block_id])
    db.execute("UPDATE pages SET updated_at = ? WHERE id = ?", (updates["updated_at"], row["page_id"]))
    db.commit()
    updated = db.execute("SELECT id, position, type, data FROM blocks WHERE id = ?", (block_id,)).fetchone()
    return {
        "id": updated["id"],
        "position": updated["position"],
        "type": updated["type"],
        "data": json.loads(updated["data"]),
    }


@router.delete("/blocks/{block_id}")
def delete_block(block_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT page_id FROM blocks WHERE id = ?", (block_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Block not found.")
    db.execute("DELETE FROM blocks WHERE id = ?", (block_id,))
    db.execute("UPDATE pages SET updated_at = ? WHERE id = ?", (utcnow(), row["page_id"]))
    db.commit()
    return {"ok": True}


@router.post("/pages/{page_id}/blocks/reorder")
def reorder_blocks(page_id: int, payload: ReorderIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM pages WHERE id = ?", (page_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    owned = {
        r["id"]
        for r in db.execute("SELECT id FROM blocks WHERE page_id = ?", (page_id,)).fetchall()
    }
    if set(payload.ids) != owned:
        raise HTTPException(status_code=400, detail="The block list is out of date. Reload the page.")
    now = utcnow()
    for position, block_id in enumerate(payload.ids):
        db.execute("UPDATE blocks SET position = ?, updated_at = ? WHERE id = ?", (position, now, block_id))
    db.execute("UPDATE pages SET updated_at = ? WHERE id = ?", (now, page_id))
    db.commit()
    return {"ok": True, "order": payload.ids}


# ---------------------------------------------------------------- media


@router.get("/media")
def list_media(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT * FROM media ORDER BY created_at DESC, id DESC").fetchall()
    return [dict(r) for r in rows]


@router.post("/media")
async def upload_media(
    file: UploadFile = File(...),
    alt: str = Form(""),
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    data = await read_upload(file, MAX_UPLOAD_BYTES, "The image")

    try:
        image = Image.open(io.BytesIO(data))
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            raise HTTPException(
                status_code=413,
                detail="That image has too many pixels. Use a smaller image.",
            )
        image.verify()
        image = Image.open(io.BytesIO(data))
        image_format = (image.format or "").upper()
        width, height = image.size
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status_code=400, detail="That file is not a valid image.")

    extension = ALLOWED_IMAGE_TYPES.get(image_format)
    if extension is None:
        raise HTTPException(status_code=400, detail="Please upload a JPEG, PNG, WEBP or GIF image.")

    filename = f"{uuid.uuid4().hex}{extension}"
    target = MEDIA_DIR / filename
    target.write_bytes(data)

    mime = {
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
    }[extension]
    url = f"/media/{filename}"
    cursor = db.execute(
        "INSERT INTO media (filename, original_name, url, alt, mime, width, height, size, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            filename,
            file.filename or filename,
            url,
            alt.strip(),
            mime,
            width,
            height,
            len(data),
            utcnow(),
        ),
    )
    db.commit()
    row = db.execute("SELECT * FROM media WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


class MediaIn(BaseModel):
    alt: str | None = None


@router.patch("/media/{media_id}")
def update_media(media_id: int, payload: MediaIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM media WHERE id = ?", (media_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Media not found.")
    if payload.alt is not None:
        db.execute("UPDATE media SET alt = ? WHERE id = ?", (payload.alt, media_id))
        db.commit()
    updated = db.execute("SELECT * FROM media WHERE id = ?", (media_id,)).fetchone()
    return dict(updated)


@router.delete("/media/{media_id}")
def delete_media(media_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM media WHERE id = ?", (media_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Media not found.")
    target = (MEDIA_DIR / row["filename"]).resolve()
    if target.is_relative_to(MEDIA_DIR.resolve()) and target.exists():
        target.unlink()
    db.execute("DELETE FROM media WHERE id = ?", (media_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- daily verses


class DailyIn(BaseModel):
    reference: str | None = None
    text: str | None = None
    note: str | None = None
    active: bool | None = None
    position: int | None = None


@router.get("/daily-verses")
def list_daily(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT * FROM daily_verses ORDER BY position, id").fetchall()
    return [dict(r) for r in rows]


@router.post("/daily-verses")
def create_daily(payload: DailyIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    reference = (payload.reference or "").strip()
    if not reference:
        raise HTTPException(status_code=400, detail="A scripture reference is required.")

    text = (payload.text or "").strip()
    if not text:
        try:
            text = lookup_reference(db, reference)["text"]
        except HTTPException:
            raise HTTPException(status_code=400, detail="Enter the verse text, or use a valid reference.")

    position = payload.position
    if position is None:
        position = db.execute(
            "SELECT COALESCE(MAX(position), -1) + 1 AS p FROM daily_verses"
        ).fetchone()["p"]

    cursor = db.execute(
        "INSERT INTO daily_verses (reference, text, note, active, position, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (reference, text, (payload.note or "").strip(), 1 if payload.active is not False else 0, position, utcnow()),
    )
    db.commit()
    row = db.execute("SELECT * FROM daily_verses WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@router.patch("/daily-verses/{verse_id}")
def update_daily(verse_id: int, payload: DailyIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM daily_verses WHERE id = ?", (verse_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Verse not found.")
    updates = payload.model_dump(exclude_unset=True)
    if "active" in updates:
        updates["active"] = 1 if updates["active"] else 0
    if updates:
        assignments = ", ".join(f"{column} = ?" for column in updates)
        db.execute(
            f"UPDATE daily_verses SET {assignments} WHERE id = ?",
            list(updates.values()) + [verse_id],
        )
        db.commit()
    updated = db.execute("SELECT * FROM daily_verses WHERE id = ?", (verse_id,)).fetchone()
    return dict(updated)


@router.delete("/daily-verses/{verse_id}")
def delete_daily(verse_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM daily_verses WHERE id = ?", (verse_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Verse not found.")
    db.execute("DELETE FROM daily_verses WHERE id = ?", (verse_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- events


class EventIn(BaseModel):
    title: str | None = None
    kind: str | None = None
    description: str | None = None
    location: str | None = None
    url: str | None = None
    starts_at: str | None = None
    ends_at: str | None = None
    recurrence: str | None = None
    published: bool | None = None


def clean_event(payload: EventIn) -> dict:
    updates = payload.model_dump(exclude_unset=True)
    if "kind" in updates and updates["kind"] not in EVENT_KINDS:
        raise HTTPException(status_code=400, detail="Kind must be in_person or digital.")
    if "recurrence" in updates and updates["recurrence"] not in RECURRENCES:
        raise HTTPException(status_code=400, detail="Recurrence must be once or weekly.")
    if "title" in updates:
        updates["title"] = (updates["title"] or "").strip()
    for field in ("description", "location", "url"):
        if field in updates:
            updates[field] = (updates[field] or "").strip()
    for field in ("starts_at", "ends_at"):
        if field not in updates:
            continue
        value = (updates[field] or "").strip()
        if not value:
            updates[field] = None
            continue
        try:
            updates[field] = store_datetime(value)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"{field.replace('_', ' ').title()} must look like 2026-12-05T10:30.",
            )
    if "published" in updates:
        updates["published"] = 1 if updates["published"] else 0
    return updates


@router.get("/events")
def list_admin_events(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT * FROM events ORDER BY starts_at, id").fetchall()
    return [dict(r) for r in rows]


@router.post("/events")
def create_event(payload: EventIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    updates = clean_event(payload)
    if not updates.get("title"):
        raise HTTPException(status_code=400, detail="An event title is required.")
    if not updates.get("starts_at"):
        raise HTTPException(status_code=400, detail="An event date and time is required.")

    values = {
        "kind": "in_person",
        "description": "",
        "location": "",
        "url": "",
        "ends_at": None,
        "recurrence": "once",
        "published": 1,
    }
    values.update(updates)

    now = utcnow()
    cursor = db.execute(
        "INSERT INTO events (title, kind, description, location, url, starts_at, ends_at, recurrence, "
        "published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            values["title"],
            values["kind"],
            values["description"],
            values["location"],
            values["url"],
            values["starts_at"],
            values["ends_at"],
            values["recurrence"],
            values["published"],
            now,
            now,
        ),
    )
    db.commit()
    row = db.execute("SELECT * FROM events WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@router.patch("/events/{event_id}")
def update_event(event_id: int, payload: EventIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found.")

    updates = clean_event(payload)
    if "title" in updates and not updates["title"]:
        raise HTTPException(status_code=400, detail="An event title is required.")
    if "starts_at" in updates and not updates["starts_at"]:
        raise HTTPException(status_code=400, detail="An event date and time is required.")

    if updates:
        updates["updated_at"] = utcnow()
        assignments = ", ".join(f"{column} = ?" for column in updates)
        db.execute(
            f"UPDATE events SET {assignments} WHERE id = ?",
            list(updates.values()) + [event_id],
        )
        db.commit()

    updated = db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    return dict(updated)


@router.delete("/events/{event_id}")
def delete_event(event_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM events WHERE id = ?", (event_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    db.execute("DELETE FROM events WHERE id = ?", (event_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- library


class VideoIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    slug: str = Field("", max_length=160)
    description: str = Field("", max_length=2000)
    summary: str = Field("", max_length=600)
    body: str = Field("", max_length=40000)
    url: str = Field("", max_length=600)
    speaker: str = Field("", max_length=120)
    category: str = Field("Teaching", max_length=60)
    published: bool = True


def clean_video(payload: VideoIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="A video title is required.")
    url = payload.url.strip()
    if url and not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(
            status_code=400, detail="The video link starts with http:// or https://."
        )
    return {
        "title": title,
        "slug": slugify(payload.slug.strip() or title) or "teaching",
        "description": payload.description.strip(),
        "summary": payload.summary.strip(),
        "body": payload.body.strip(),
        "url": url,
        "speaker": payload.speaker.strip(),
        "category": payload.category.strip() or "Teaching",
        "published": 1 if payload.published else 0,
    }


def unique_video_slug(db, base: str, video_id: int | None = None) -> str:
    candidate = base or "teaching"
    suffix = 2
    while db.execute(
        "SELECT id FROM videos WHERE slug = ? AND id <> ?", (candidate, video_id or 0)
    ).fetchone():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


@router.get("/videos")
def list_videos(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT * FROM videos ORDER BY created_at DESC, id DESC").fetchall()
    return [dict(r) for r in rows]


@router.post("/videos")
def create_video(payload: VideoIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    values = clean_video(payload)
    values["slug"] = unique_video_slug(db, values["slug"])
    now = utcnow()
    cursor = db.execute(
        "INSERT INTO videos (title, slug, description, summary, body, url, speaker, category, "
        "published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            values["title"],
            values["slug"],
            values["description"],
            values["summary"],
            values["body"],
            values["url"],
            values["speaker"],
            values["category"],
            values["published"],
            now,
            now,
        ),
    )
    db.commit()
    return dict(db.execute("SELECT * FROM videos WHERE id = ?", (cursor.lastrowid,)).fetchone())


@router.patch("/videos/{video_id}")
def update_video(
    video_id: int, payload: VideoIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM videos WHERE id = ?", (video_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Video not found.")
    values = clean_video(payload)
    values["slug"] = unique_video_slug(db, values["slug"], video_id)
    values["updated_at"] = utcnow()
    assignments = ", ".join(f"{column} = ?" for column in values)
    db.execute(
        f"UPDATE videos SET {assignments} WHERE id = ?",
        list(values.values()) + [video_id],
    )
    db.commit()
    return dict(db.execute("SELECT * FROM videos WHERE id = ?", (video_id,)).fetchone())


@router.delete("/videos/{video_id}")
def delete_video(
    video_id: int, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM videos WHERE id = ?", (video_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Video not found.")
    db.execute("DELETE FROM videos WHERE id = ?", (video_id,))
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- courses


class CourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    summary: str = Field("", max_length=500)
    body: str = Field("", max_length=8000)
    level: str = Field("Foundation", max_length=60)
    published: bool = True


class LessonIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field("", max_length=900)
    url: str = Field("", max_length=600)


def clean_course(payload: CourseIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="A course title is required.")
    return {
        "title": title,
        "summary": payload.summary.strip(),
        "body": payload.body.strip(),
        "level": payload.level.strip() or "Foundation",
        "published": 1 if payload.published else 0,
    }


def clean_lesson(payload: LessonIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="A lesson title is required.")
    url = payload.url.strip()
    if url and not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(
            status_code=400, detail="A lesson link starts with http:// or https://."
        )
    return {
        "title": title,
        "description": payload.description.strip(),
        "url": url,
    }


def unique_course_slug(db, base: str, course_id: int | None = None) -> str:
    candidate = base or "course"
    suffix = 2
    while db.execute(
        "SELECT id FROM courses WHERE slug = ? AND id <> ?", (candidate, course_id or 0)
    ).fetchone():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def course_payload(db, course_id: int) -> dict:
    row = db.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
    result = dict(row)
    result["lessons"] = [
        dict(lesson)
        for lesson in db.execute(
            "SELECT * FROM course_lessons WHERE course_id = ? ORDER BY position, id",
            (course_id,),
        ).fetchall()
    ]
    return result


@router.get("/courses")
def list_courses(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT id FROM courses ORDER BY position, id").fetchall()
    return [course_payload(db, row["id"]) for row in rows]


@router.post("/courses")
def create_course(payload: CourseIn, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    values = clean_course(payload)
    slug = unique_course_slug(db, slugify(values["title"]) or "course")
    now = utcnow()
    cursor = db.execute(
        "INSERT INTO courses (slug, title, summary, body, level, published, position, "
        "created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            slug,
            values["title"],
            values["summary"],
            values["body"],
            values["level"],
            values["published"],
            db.execute("SELECT COALESCE(MAX(position), 0) + 1 FROM courses").fetchone()[0],
            now,
            now,
        ),
    )
    db.commit()
    return course_payload(db, cursor.lastrowid)


@router.patch("/courses/{course_id}")
def update_course(
    course_id: int, payload: CourseIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM courses WHERE id = ?", (course_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Course not found.")
    values = clean_course(payload)
    values["updated_at"] = utcnow()
    assignments = ", ".join(f"{column} = ?" for column in values)
    db.execute(
        f"UPDATE courses SET {assignments} WHERE id = ?",
        list(values.values()) + [course_id],
    )
    db.commit()
    return course_payload(db, course_id)


@router.delete("/courses/{course_id}")
def delete_course(course_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM courses WHERE id = ?", (course_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Course not found.")
    db.execute("DELETE FROM courses WHERE id = ?", (course_id,))
    db.commit()
    return {"ok": True}


@router.post("/courses/{course_id}/lessons")
def add_lesson(
    course_id: int, payload: LessonIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM courses WHERE id = ?", (course_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Course not found.")
    values = clean_lesson(payload)
    position = db.execute(
        "SELECT COALESCE(MAX(position), 0) + 1 FROM course_lessons WHERE course_id = ?",
        (course_id,),
    ).fetchone()[0]
    cursor = db.execute(
        "INSERT INTO course_lessons (course_id, title, description, url, position, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (course_id, values["title"], values["description"], values["url"], position, utcnow()),
    )
    db.commit()
    return dict(
        db.execute("SELECT * FROM course_lessons WHERE id = ?", (cursor.lastrowid,)).fetchone()
    )


@router.patch("/lessons/{lesson_id}")
def update_lesson(
    lesson_id: int, payload: LessonIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM course_lessons WHERE id = ?", (lesson_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    values = clean_lesson(payload)
    assignments = ", ".join(f"{column} = ?" for column in values)
    db.execute(
        f"UPDATE course_lessons SET {assignments} WHERE id = ?",
        list(values.values()) + [lesson_id],
    )
    db.commit()
    return dict(
        db.execute("SELECT * FROM course_lessons WHERE id = ?", (lesson_id,)).fetchone()
    )


@router.delete("/lessons/{lesson_id}")
def delete_lesson(lesson_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    if db.execute("SELECT id FROM course_lessons WHERE id = ?", (lesson_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    db.execute("DELETE FROM course_lessons WHERE id = ?", (lesson_id,))
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------- giving


class CampaignIn(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    kind: str = Field("project", max_length=20)
    summary: str = Field("", max_length=400)
    body: str = Field("", max_length=6000)
    goal: float = Field(0, ge=0, le=1_000_000)
    closes_on: str = Field("", max_length=10)
    published: bool = True


class PledgeStatusIn(BaseModel):
    status: str = Field(max_length=20)


class IdeaStatusIn(BaseModel):
    status: str = Field(max_length=20)


CAMPAIGN_KINDS = ("project", "fundraiser", "offering")
PLEDGE_STATUSES = ("pledged", "received", "cancelled")
IDEA_STATUSES = ("new", "planned", "done", "hidden")


def clean_campaign(payload: CampaignIn) -> dict:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="A fund title is required.")
    closes_on = payload.closes_on.strip()
    if closes_on:
        try:
            datetime.date.fromisoformat(closes_on)
        except ValueError:
            raise HTTPException(status_code=400, detail="The closing date is a day, like 2026-04-03.")
    return {
        "title": title,
        "kind": payload.kind if payload.kind in CAMPAIGN_KINDS else "project",
        "summary": payload.summary.strip(),
        "body": payload.body.strip(),
        "goal_cents": int(round(payload.goal * 100)),
        "closes_on": closes_on,
        "published": 1 if payload.published else 0,
    }


def unique_campaign_slug(db, base: str, campaign_id: int | None = None) -> str:
    candidate = base or "fund"
    suffix = 2
    while db.execute(
        "SELECT id FROM campaigns WHERE slug = ? AND id <> ?", (candidate, campaign_id or 0)
    ).fetchone():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def campaign_admin_payload(db, campaign_id: int) -> dict:
    row = db.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Fund not found.")
    result = dict(row)
    totals = db.execute(
        "SELECT COUNT(*) AS supporters, COALESCE(SUM(amount_cents), 0) AS raised "
        "FROM pledges WHERE campaign_id = ? AND status NOT IN ('cancelled', 'pending')",
        (campaign_id,),
    ).fetchone()
    result["raised_cents"] = totals["raised"]
    result["supporters"] = totals["supporters"]
    result["pledges"] = [
        dict(pledge)
        for pledge in db.execute(
            "SELECT * FROM pledges WHERE campaign_id = ? ORDER BY created_at DESC, id DESC",
            (campaign_id,),
        ).fetchall()
    ]
    return result


@router.get("/campaigns")
def list_campaigns(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute("SELECT id FROM campaigns ORDER BY position, id").fetchall()
    return [campaign_admin_payload(db, row["id"]) for row in rows]


@router.post("/campaigns")
def create_campaign(
    payload: CampaignIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    values = clean_campaign(payload)
    slug = unique_campaign_slug(db, slugify(values["title"]) or "fund")
    now = utcnow()
    cursor = db.execute(
        "INSERT INTO campaigns (slug, title, kind, summary, body, goal_cents, currency, "
        "closes_on, published, position, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?)",
        (
            slug,
            values["title"],
            values["kind"],
            values["summary"],
            values["body"],
            values["goal_cents"],
            values["closes_on"],
            values["published"],
            db.execute("SELECT COALESCE(MAX(position), 0) + 1 FROM campaigns").fetchone()[0],
            now,
            now,
        ),
    )
    db.commit()
    return campaign_admin_payload(db, cursor.lastrowid)


@router.patch("/campaigns/{campaign_id}")
def update_campaign(
    campaign_id: int, payload: CampaignIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM campaigns WHERE id = ?", (campaign_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Fund not found.")
    values = clean_campaign(payload)
    values["updated_at"] = utcnow()
    assignments = ", ".join(f"{column} = ?" for column in values)
    db.execute(
        f"UPDATE campaigns SET {assignments} WHERE id = ?",
        list(values.values()) + [campaign_id],
    )
    db.commit()
    return campaign_admin_payload(db, campaign_id)


@router.delete("/campaigns/{campaign_id}")
def delete_campaign(
    campaign_id: int, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if db.execute("SELECT id FROM campaigns WHERE id = ?", (campaign_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Fund not found.")
    db.execute("DELETE FROM campaigns WHERE id = ?", (campaign_id,))
    db.commit()
    return {"ok": True}


@router.get("/pledges")
def list_pledges(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT p.*, c.title AS campaign_title, c.slug AS campaign_slug FROM pledges p "
        "JOIN campaigns c ON c.id = p.campaign_id "
        "ORDER BY p.created_at DESC, p.id DESC LIMIT 300"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/pledges/{pledge_id}")
def set_pledge_status(
    pledge_id: int, payload: PledgeStatusIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if payload.status not in PLEDGE_STATUSES:
        raise HTTPException(status_code=400, detail="Unknown pledge status.")
    if db.execute("SELECT id FROM pledges WHERE id = ?", (pledge_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Pledge not found.")
    db.execute("UPDATE pledges SET status = ? WHERE id = ?", (payload.status, pledge_id))
    db.commit()
    return dict(db.execute("SELECT * FROM pledges WHERE id = ?", (pledge_id,)).fetchone())


@router.delete("/pledges/{pledge_id}")
def delete_pledge(pledge_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    db.execute("DELETE FROM pledges WHERE id = ?", (pledge_id,))
    db.commit()
    return {"ok": True}


@router.get("/ideas")
def list_ideas_admin(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT i.*, COALESCE((SELECT m.username FROM members m WHERE m.id = i.member_id), '') "
        "AS username FROM ideas i ORDER BY i.created_at DESC, i.id DESC LIMIT 300"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/ideas/{idea_id}")
def set_idea_status(
    idea_id: int, payload: IdeaStatusIn, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    if payload.status not in IDEA_STATUSES:
        raise HTTPException(status_code=400, detail="Unknown idea status.")
    if db.execute("SELECT id FROM ideas WHERE id = ?", (idea_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Idea not found.")
    db.execute("UPDATE ideas SET status = ? WHERE id = ?", (payload.status, idea_id))
    db.commit()
    return {"ok": True, "status": payload.status}


@router.delete("/ideas/{idea_id}")
def delete_idea(idea_id: int, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    db.execute("DELETE FROM ideas WHERE id = ?", (idea_id,))
    db.commit()
    return {"ok": True}


# -------------------------------------------------------------- market


class MarketApprovalIn(BaseModel):
    approved: bool


class MarketStatusIn(BaseModel):
    status: str = Field(max_length=20)


@router.get("/market/sellers")
def list_market_sellers(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT s.*, m.username, m.email, "
        "(SELECT COUNT(*) FROM market_listings l WHERE l.seller_id = s.id AND l.status = 'active') "
        "AS active_listings, "
        "(SELECT COALESCE(SUM(f.amount_cents), 0) FROM market_fees f "
        "WHERE f.seller_id = s.id AND f.status = 'due') AS fees_due_cents "
        "FROM market_sellers s JOIN members m ON m.id = s.member_id "
        "ORDER BY s.approved, s.created_at DESC"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/market/sellers/{seller_id}")
def set_market_approval(
    seller_id: int,
    payload: MarketApprovalIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    if db.execute("SELECT id FROM market_sellers WHERE id = ?", (seller_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Seller not found.")
    db.execute(
        "UPDATE market_sellers SET approved = ?, updated_at = ? WHERE id = ?",
        (1 if payload.approved else 0, utcnow(), seller_id),
    )
    db.commit()
    return {"ok": True, "approved": payload.approved}


class MarketFeeStatusIn(BaseModel):
    status: str = Field(max_length=20)


class MonthlyMarketFeeIn(BaseModel):
    amount: float | None = Field(None, ge=0, le=100_000)


def market_period_end(period: str) -> str:
    year, month = (int(part) for part in period.split("-", 1))
    next_month = datetime.date(year + (month == 12), 1 if month == 12 else month + 1, 1)
    return (next_month - datetime.timedelta(days=1)).isoformat()


def refresh_monthly_market_status(db, seller_id: int) -> None:
    paid = db.execute(
        "SELECT MAX(period) AS period FROM market_fees "
        "WHERE seller_id = ? AND kind = 'monthly' AND status = 'paid'",
        (seller_id,),
    ).fetchone()["period"]
    waived = db.execute(
        "SELECT 1 FROM market_fees WHERE seller_id = ? AND kind = 'monthly' "
        "AND status = 'waived' LIMIT 1",
        (seller_id,),
    ).fetchone()
    if paid and market_period_end(paid) >= datetime.date.today().isoformat():
        db.execute(
            "UPDATE market_sellers SET fee_status = 'active', fee_paid_through = ?, "
            "updated_at = ? WHERE id = ?",
            (market_period_end(paid), utcnow(), seller_id),
        )
    elif waived:
        db.execute(
            "UPDATE market_sellers SET fee_status = 'waived', fee_paid_through = '', "
            "updated_at = ? WHERE id = ?",
            (utcnow(), seller_id),
        )
    else:
        db.execute(
            "UPDATE market_sellers SET fee_status = 'pending', fee_paid_through = '', "
            "updated_at = ? WHERE id = ?",
            (utcnow(), seller_id),
        )


@router.get("/market/fees")
def list_market_fees(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT f.*, s.display_name, s.fee_plan, m.username, m.email "
        "FROM market_fees f JOIN market_sellers s ON s.id = f.seller_id "
        "JOIN members m ON m.id = s.member_id "
        "ORDER BY CASE WHEN f.status = 'due' THEN 0 ELSE 1 END, "
        "f.created_at DESC, f.id DESC LIMIT 400"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/market/fees/{fee_id}")
def set_market_fee_status(
    fee_id: int,
    payload: MarketFeeStatusIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    if payload.status not in ("due", "paid", "waived"):
        raise HTTPException(status_code=400, detail="Unknown fee status.")
    fee = db.execute(
        "SELECT f.*, s.fee_plan FROM market_fees f JOIN market_sellers s ON s.id = f.seller_id "
        "WHERE f.id = ?",
        (fee_id,),
    ).fetchone()
    if fee is None:
        raise HTTPException(status_code=404, detail="Market fee not found.")
    if fee["kind"] == "monthly" and payload.status == "paid" and not fee["period"]:
        raise HTTPException(status_code=400, detail="This monthly fee has no billing period.")

    db.execute(
        "UPDATE market_fees SET status = ?, paid_at = ? WHERE id = ?",
        (payload.status, utcnow() if payload.status == "paid" else None, fee_id),
    )
    if fee["kind"] == "monthly":
        refresh_monthly_market_status(db, fee["seller_id"])
    db.commit()
    updated = db.execute("SELECT * FROM market_fees WHERE id = ?", (fee_id,)).fetchone()
    return {"ok": True, "fee": dict(updated)}


@router.post("/market/sellers/{seller_id}/monthly-fee")
def add_monthly_market_fee(
    seller_id: int,
    payload: MonthlyMarketFeeIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    seller = db.execute(
        "SELECT id, fee_plan, monthly_amount_cents FROM market_sellers WHERE id = ?",
        (seller_id,),
    ).fetchone()
    if seller is None:
        raise HTTPException(status_code=404, detail="Seller not found.")
    if seller["fee_plan"] != "monthly":
        raise HTTPException(status_code=400, detail="This seller is on the 5% royalty plan.")
    amount_cents = (
        int(round(payload.amount * 100))
        if payload.amount is not None
        else int(seller["monthly_amount_cents"])
    )
    if not 300 <= amount_cents <= 500:
        raise HTTPException(status_code=400, detail="Monthly support is $3 to $5 per month.")
    period = datetime.date.today().strftime("%Y-%m")
    existing = db.execute(
        "SELECT id FROM market_fees WHERE seller_id = ? AND kind = 'monthly' AND period = ?",
        (seller_id, period),
    ).fetchone()
    if existing:
        db.execute(
            "UPDATE market_fees SET amount_cents = ? WHERE id = ? AND status = 'due'",
            (amount_cents, existing["id"]),
        )
        fee_id = existing["id"]
    else:
        cursor = db.execute(
            "INSERT INTO market_fees (seller_id, kind, period, amount_cents, status, created_at) "
            "VALUES (?, 'monthly', ?, ?, 'due', ?)",
            (seller_id, period, amount_cents, utcnow()),
        )
        fee_id = cursor.lastrowid
    db.commit()
    return {"fee": dict(db.execute("SELECT * FROM market_fees WHERE id = ?", (fee_id,)).fetchone())}


@router.get("/market/listings")
def list_market_listings(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT l.*, s.display_name, m.username FROM market_listings l "
        "JOIN market_sellers s ON s.id = l.seller_id "
        "JOIN members m ON m.id = s.member_id ORDER BY l.created_at DESC, l.id DESC LIMIT 300"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/market/listings/{listing_id}")
def set_listing_status(
    listing_id: int,
    payload: MarketStatusIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    if payload.status not in ("active", "sold", "hidden"):
        raise HTTPException(status_code=400, detail="Unknown listing status.")
    if db.execute("SELECT id FROM market_listings WHERE id = ?", (listing_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Listing not found.")
    db.execute(
        "UPDATE market_listings SET status = ?, updated_at = ? WHERE id = ?",
        (payload.status, utcnow(), listing_id),
    )
    db.commit()
    return {"ok": True, "status": payload.status}


@router.delete("/market/listings/{listing_id}")
def delete_market_listing(
    listing_id: int, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    db.execute("DELETE FROM market_listings WHERE id = ?", (listing_id,))
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------ community audio


class AudioCreatorApprovalIn(BaseModel):
    approved: bool


class AudioStatusIn(BaseModel):
    status: str = Field(max_length=20)


@router.get("/community/audio/creators")
def list_audio_creators(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT c.*, m.username, m.email, "
        "(SELECT COUNT(*) FROM community_audio a WHERE a.creator_id = c.id) AS items, "
        "(SELECT COUNT(*) FROM community_audio a WHERE a.creator_id = c.id "
        "AND a.status = 'approved') AS approved_items "
        "FROM audio_creators c JOIN members m ON m.id = c.member_id "
        "ORDER BY c.approved, c.created_at DESC"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/community/audio/creators/{creator_id}")
def set_audio_creator_approval(
    creator_id: int,
    payload: AudioCreatorApprovalIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    if db.execute("SELECT id FROM audio_creators WHERE id = ?", (creator_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Creator not found.")
    db.execute(
        "UPDATE audio_creators SET approved = ?, updated_at = ? WHERE id = ?",
        (1 if payload.approved else 0, utcnow(), creator_id),
    )
    db.commit()
    return {"ok": True, "approved": payload.approved}


@router.get("/community/audio/items")
def list_audio_items(admin=Depends(current_admin), db=Depends(get_db)) -> list[dict]:
    rows = db.execute(
        "SELECT a.*, c.display_name, m.username FROM community_audio a "
        "JOIN audio_creators c ON c.id = a.creator_id "
        "JOIN members m ON m.id = c.member_id "
        "ORDER BY a.created_at DESC, a.id DESC LIMIT 300"
    ).fetchall()
    return [dict(row) for row in rows]


@router.patch("/community/audio/items/{item_id}")
def set_audio_item_status(
    item_id: int,
    payload: AudioStatusIn,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    if payload.status not in ("pending", "approved", "hidden"):
        raise HTTPException(status_code=400, detail="Unknown audio status.")
    if db.execute("SELECT id FROM community_audio WHERE id = ?", (item_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Audio piece not found.")
    db.execute(
        "UPDATE community_audio SET status = ?, updated_at = ? WHERE id = ?",
        (payload.status, utcnow(), item_id),
    )
    db.commit()
    return {"ok": True, "status": payload.status}


@router.delete("/community/audio/items/{item_id}")
def delete_audio_item(
    item_id: int, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    db.execute("DELETE FROM community_audio WHERE id = ?", (item_id,))
    db.commit()
    return {"ok": True}


@router.get("/bible/lookup")
def admin_lookup(reference: str, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    return lookup_reference(db, reference)


# -------------------------------------------------------------------- CRM


def crm_since(days: int) -> str:
    moment = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days)
    return moment.isoformat(timespec="seconds")


def crm_events(db, where: str, params: tuple = (), limit: int = 80) -> list[dict]:
    rows = db.execute(
        "SELECT e.id, e.kind, e.path, e.label, e.detail, e.created_at, "
        "m.name, m.username FROM activity_events e "
        "LEFT JOIN members m ON m.id = e.member_id "
        f"{where} ORDER BY e.id DESC LIMIT ?",
        (*params, limit),
    ).fetchall()
    return [dict(row) for row in rows]


@router.get("/crm/overview")
def crm_overview(days: int = 7, admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    days = max(1, min(90, days))
    since = crm_since(days)

    def one(sql: str, params: tuple = ()) -> int:
        return db.execute(sql, params).fetchone()[0]

    by_kind = {
        row["kind"]: row["total"]
        for row in db.execute(
            "SELECT kind, COUNT(*) AS total FROM activity_events "
            "WHERE created_at >= ? GROUP BY kind",
            (since,),
        ).fetchall()
    }

    views_by_day = {
        row["day"]: row["total"]
        for row in db.execute(
            "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS total "
            "FROM activity_events WHERE kind = 'page_view' AND created_at >= ? "
            "GROUP BY day",
            (since,),
        ).fetchall()
    }
    events_by_day = {
        row["day"]: row["total"]
        for row in db.execute(
            "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS total "
            "FROM activity_events WHERE created_at >= ? GROUP BY day",
            (since,),
        ).fetchall()
    }
    today = datetime.datetime.now(datetime.timezone.utc).date()
    series = []
    for offset in range(days - 1, -1, -1):
        day = (today - datetime.timedelta(days=offset)).isoformat()
        series.append(
            {"day": day, "views": views_by_day.get(day, 0), "events": events_by_day.get(day, 0)}
        )

    top_pages = [
        dict(row)
        for row in db.execute(
            "SELECT path, COUNT(*) AS views FROM activity_events "
            "WHERE kind = 'page_view' AND created_at >= ? "
            "GROUP BY path ORDER BY views DESC LIMIT 12",
            (since,),
        ).fetchall()
    ]
    top_clicks = [
        dict(row)
        for row in db.execute(
            "SELECT label, path, COUNT(*) AS clicks FROM activity_events "
            "WHERE kind = 'click' AND created_at >= ? "
            "GROUP BY label, path ORDER BY clicks DESC LIMIT 12",
            (since,),
        ).fetchall()
    ]
    recent = crm_events(db, "WHERE e.created_at >= ?", (since,), 80)

    def parsed_activity(cutoff: str, kinds: tuple[str, ...]) -> list[dict]:
        placeholders = ", ".join("?" for _ in kinds)
        rows = db.execute(
            f"SELECT detail FROM activity_events WHERE kind IN ({placeholders}) "
            "AND created_at >= ?",
            (*kinds, cutoff),
        ).fetchall()
        parsed: list[dict] = []
        for row in rows:
            try:
                value = json.loads(row["detail"] or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                continue
            if isinstance(value, dict):
                parsed.append(value)
        return parsed

    page_events = parsed_activity(since, ("page_view",))
    sessions = len(
        {item["session"] for item in page_events if isinstance(item.get("session"), str) and item["session"]}
    )
    active_cutoff = (
        datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=15)
    ).isoformat(timespec="seconds")
    active_events = parsed_activity(active_cutoff, ("page_view", "click"))
    active_now = len(
        {
            item["session"]
            for item in active_events
            if isinstance(item.get("session"), str) and item["session"]
        }
    )
    device_counts: dict[str, int] = {}
    for item in page_events:
        device = item.get("device")
        if isinstance(device, str) and device:
            device_counts[device] = device_counts.get(device, 0) + 1
    devices = [
        {"device": device, "views": views}
        for device, views in sorted(device_counts.items(), key=lambda pair: pair[1], reverse=True)
    ]
    path_stats = [
        dict(row)
        for row in db.execute(
            "SELECT path, "
            "SUM(CASE WHEN kind = 'page_view' THEN 1 ELSE 0 END) AS views, "
            "SUM(CASE WHEN kind = 'click' THEN 1 ELSE 0 END) AS clicks "
            "FROM activity_events WHERE created_at >= ? AND path <> '' "
            "GROUP BY path ORDER BY views DESC, clicks DESC LIMIT 25",
            (since,),
        ).fetchall()
    ]
    people = [
        dict(row)
        for row in db.execute(
            "SELECT m.id, m.name, m.username, m.email, m.created_at, "
            "(SELECT MAX(e.created_at) FROM activity_events e WHERE e.member_id = m.id) AS last_seen, "
            "(SELECT COUNT(*) FROM activity_events e WHERE e.member_id = m.id) AS events, "
            "(SELECT kind FROM activity_events e WHERE e.member_id = m.id "
            "ORDER BY e.id DESC LIMIT 1) AS last_kind, "
            "(SELECT COUNT(*) FROM member_posts p WHERE p.member_id = m.id) AS posts, "
            "(SELECT COUNT(*) FROM community_audio a JOIN audio_creators c ON c.id = a.creator_id "
            "WHERE c.member_id = m.id) AS audio, "
            "(SELECT approved FROM audio_creators c WHERE c.member_id = m.id) AS creator_approved "
            "FROM members m ORDER BY COALESCE("
            "(SELECT MAX(e.created_at) FROM activity_events e WHERE e.member_id = m.id), "
            "m.created_at) DESC LIMIT 100"
        ).fetchall()
    ]

    return {
        "days": days,
        "totals": {
            "members": one("SELECT COUNT(*) FROM members"),
            "new_members": one(
                "SELECT COUNT(*) FROM members WHERE created_at >= ?", (since,)
            ),
            "page_views": by_kind.get("page_view", 0),
            "clicks": by_kind.get("click", 0),
            "audio_plays": one(
                "SELECT COALESCE(SUM(plays), 0) FROM community_audio WHERE status = 'approved'"
            ),
            "posts": one("SELECT COUNT(*) FROM member_posts WHERE created_at >= ?", (since,)),
            "audio_pieces": one("SELECT COUNT(*) FROM community_audio"),
            "audio_pending": one(
                "SELECT COUNT(*) FROM community_audio WHERE status = 'pending'"
            ),
            "creators": one("SELECT COUNT(*) FROM audio_creators"),
            "creators_pending": one(
                "SELECT COUNT(*) FROM audio_creators WHERE approved = 0"
            ),
            "sign_ins": by_kind.get("sign_in", 0),
            "sign_ups": by_kind.get("sign_up", 0),
            "transcriptions": by_kind.get("transcribe", 0),
            "visitors": sessions,
            "active_now": active_now,
        },
        "series": series,
        "top_pages": top_pages,
        "top_clicks": top_clicks,
        "path_stats": path_stats,
        "devices": devices,
        "recent": recent,
        "people": people,
    }


@router.get("/crm/events")
def crm_event_log(
    kind: str = "",
    days: int = 30,
    limit: int = 200,
    offset: int = 0,
    admin=Depends(current_admin),
    db=Depends(get_db),
) -> dict:
    days = max(1, min(180, days))
    limit = max(1, min(500, limit))
    offset = max(0, offset)
    since = crm_since(days)
    where = "WHERE e.created_at >= ?"
    params: list = [since]
    if kind:
        where += " AND e.kind = ?"
        params.append(kind)
    total = db.execute(
        f"SELECT COUNT(*) FROM activity_events e {where}", tuple(params)
    ).fetchone()[0]
    rows = db.execute(
        "SELECT e.id, e.kind, e.path, e.label, e.detail, e.created_at, "
        "m.name, m.username FROM activity_events e "
        "LEFT JOIN members m ON m.id = e.member_id "
        f"{where} ORDER BY e.id DESC LIMIT ? OFFSET ?",
        (*params, limit, offset),
    ).fetchall()
    return {"total": total, "events": [dict(row) for row in rows]}


@router.get("/crm/members/{member_id}")
def crm_member(
    member_id: int, admin=Depends(current_admin), db=Depends(get_db)
) -> dict:
    row = db.execute("SELECT * FROM members WHERE id = ?", (member_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Member not found.")
    events = crm_events(db, "WHERE e.member_id = ?", (member_id,), 120)
    posts = [
        dict(item)
        for item in db.execute(
            "SELECT id, body, image, created_at FROM member_posts "
            "WHERE member_id = ? ORDER BY id DESC LIMIT 20",
            (member_id,),
        ).fetchall()
    ]
    audio = [
        dict(item)
        for item in db.execute(
            "SELECT a.id, a.title, a.kind, a.status, a.plays, a.created_at "
            "FROM community_audio a JOIN audio_creators c ON c.id = a.creator_id "
            "WHERE c.member_id = ? ORDER BY a.id DESC LIMIT 40",
            (member_id,),
        ).fetchall()
    ]
    creator = db.execute(
        "SELECT display_name, bio, approved FROM audio_creators WHERE member_id = ?",
        (member_id,),
    ).fetchone()
    return {
        "member": {
            "id": row["id"],
            "name": row["name"],
            "username": row["username"],
            "email": row["email"],
            "bio": row["bio"] or "",
            "created_at": row["created_at"],
        },
        "creator": dict(creator) if creator else None,
        "events": events,
        "posts": posts,
        "audio": audio,
    }


# ---------------------------------------------------------------- dashboard


@router.get("/stats")
def stats(admin=Depends(current_admin), db=Depends(get_db)) -> dict:
    def count(table: str, where: str = "") -> int:
        return db.execute(f"SELECT COUNT(*) AS c FROM {table} {where}").fetchone()["c"]

    pages = db.execute(
        "SELECT id, slug, title, status, nav_order, updated_at FROM pages ORDER BY updated_at DESC LIMIT 6"
    ).fetchall()
    return {
        "pages": count("pages"),
        "published_pages": count("pages", "WHERE status = 'published'"),
        "blocks": count("blocks"),
        "media": count("media"),
        "daily_verses": count("daily_verses", "WHERE active = 1"),
        "events": count("events"),
        "videos": count("videos"),
        "members": count("members"),
        "community_posts": count("member_posts"),
        "campaigns": count("campaigns"),
        "pledges": count("pledges"),
        "ideas": count("ideas", "WHERE status = 'new'"),
        "market_sellers": count("market_sellers"),
        "market_pending": count("market_sellers", "WHERE approved = 0"),
        "verses": count("bible_verses"),
        "recent_pages": [dict(r) for r in pages],
    }
