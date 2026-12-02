"""Community members: public profiles, the social feed and the video library.

Every profile is public. Members create their own accounts, follow one another,
and post, like, comment on and repost what the community shares. The library is
the ministry's video shelf, managed from the admin panel.
"""

from __future__ import annotations

import datetime as dt
import io
import os
import re
import sqlite3
import tempfile
import threading
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .auth import (
    COOKIE_SECURE,
    MEMBER_COOKIE,
    TOKEN_TTL,
    clear_login_failures,
    create_member_token,
    current_member,
    hash_password,
    login_throttled,
    optional_member,
    record_login_failure,
    verify_password,
)
from .db import MEDIA_DIR, get_db, utcnow
from .payments import (
    MONTHLY_MAX_CENTS,
    MONTHLY_MIN_CENTS,
    donation_checkout as create_donation_checkout,
    monthly_checkout as create_monthly_checkout,
    stripe_configured,
)
from .rate_limit import enforce, limited
from .uploads import read_upload
from .verification import issue_verification, mark_verified, verify_token

router = APIRouter(prefix="/api/community", tags=["community"])

USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9_]{2,29}$")

POST_LIMIT = 60


def when_label(value: str) -> str:
    try:
        moment = dt.datetime.fromisoformat(value)
    except ValueError:
        return value
    return f"{moment.day} {moment.strftime('%B %Y')} at {moment.strftime('%H:%M')}"


def public_member(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "username": row["username"],
        "bio": row["bio"] or "",
        "avatar": row["avatar"] or "",
        "email_verified": bool(row["email_verified"]),
        "joined": when_label(row["created_at"]).split(" at ")[0],
    }


def _author(row: sqlite3.Row) -> dict:
    return {
        "name": row["name"],
        "username": row["username"],
        "avatar": row["avatar"] or "",
    }


def count(db, sql: str, params: tuple = ()) -> int:
    return db.execute(sql, params).fetchone()[0]


EVENT_KINDS = {
    "page_view",
    "click",
    "studio_open",
    "audio_play",
    "sign_in",
    "sign_up",
    "post",
    "follow",
    "creator_profile",
    "audio_publish",
    "audio_update",
    "audio_remove",
    "audio_upload",
    "transcribe",
    "market_listing",
}


def log_event(
    db,
    member_id: int | None,
    kind: str,
    path: str = "",
    label: str = "",
    detail: str = "",
) -> None:
    db.execute(
        "INSERT INTO activity_events (member_id, kind, path, label, detail, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (member_id, kind, path[:300], label[:200], detail[:600], utcnow()),
    )


class EventIn(BaseModel):
    kind: str = Field(max_length=40)
    path: str = Field("", max_length=300)
    label: str = Field("", max_length=200)
    detail: str = Field("", max_length=600)


@router.post("/events")
def track_event(payload: EventIn, request: Request, db=Depends(get_db)) -> dict:
    if payload.kind not in EVENT_KINDS:
        raise HTTPException(status_code=400, detail="Unknown event kind.")
    viewer = optional_member(request)
    key = f"events:{viewer['id'] if viewer else (request.client.host if request.client else 'unknown')}"
    if limited(key, 300, 60):
        raise HTTPException(status_code=429, detail="Too many events. Slow down a little.")
    log_event(
        db,
        viewer["id"] if viewer else None,
        payload.kind,
        payload.path.strip(),
        payload.label.strip(),
        payload.detail.strip(),
    )
    db.commit()
    return {"ok": True}


def _comments(db, post_id: int) -> list[dict]:
    rows = db.execute(
        "SELECT c.id, c.body, c.created_at, m.name, m.username, m.avatar "
        "FROM post_comments c JOIN members m ON m.id = c.member_id "
        "WHERE c.post_id = ? ORDER BY c.id DESC LIMIT 5",
        (post_id,),
    ).fetchall()
    items = [
        {
            "id": row["id"],
            "body": row["body"],
            "created_at": row["created_at"],
            "created_label": when_label(row["created_at"]),
            "author": _author(row),
        }
        for row in rows
    ]
    items.reverse()
    return items


def post_dict(db, row: sqlite3.Row, viewer_id: int | None) -> dict:
    post_id = row["id"]
    liked = False
    reposted = False
    if viewer_id is not None:
        liked = (
            db.execute(
                "SELECT 1 FROM post_likes WHERE post_id = ? AND member_id = ?",
                (post_id, viewer_id),
            ).fetchone()
            is not None
        )
        reposted = (
            db.execute(
                "SELECT 1 FROM post_reposts WHERE post_id = ? AND member_id = ?",
                (post_id, viewer_id),
            ).fetchone()
            is not None
        )

    reposter = db.execute(
        "SELECT m.name, m.username FROM post_reposts pr "
        "JOIN members m ON m.id = pr.member_id WHERE pr.post_id = ? "
        "ORDER BY pr.created_at DESC LIMIT 1",
        (post_id,),
    ).fetchone()

    return {
        "id": post_id,
        "body": row["body"] or "",
        "image": row["image"] or "",
        "created_at": row["created_at"],
        "created_label": when_label(row["created_at"]),
        "author": {
            "name": row["author_name"],
            "username": row["author_username"],
            "avatar": row["author_avatar"] or "",
        },
        "likes": count(db, "SELECT COUNT(*) FROM post_likes WHERE post_id = ?", (post_id,)),
        "comments_count": count(db, "SELECT COUNT(*) FROM post_comments WHERE post_id = ?", (post_id,)),
        "reposts": count(db, "SELECT COUNT(*) FROM post_reposts WHERE post_id = ?", (post_id,)),
        "liked_by_me": liked,
        "reposted_by_me": reposted,
        "last_reposter": (
            {"name": reposter["name"], "username": reposter["username"]} if reposter else None
        ),
        "mine": viewer_id is not None and viewer_id == row["member_id"],
        "comments": _comments(db, post_id),
    }


POST_SELECT = (
    "SELECT p.*, m.name AS author_name, m.username AS author_username, "
    "m.avatar AS author_avatar FROM member_posts p "
    "JOIN members m ON m.id = p.member_id"
)


def load_post(db, post_id: int) -> sqlite3.Row | None:
    return db.execute(f"{POST_SELECT} WHERE p.id = ?", (post_id,)).fetchone()


def feed_rows(
    db,
    viewer_id: int | None,
    *,
    author_id: int | None = None,
    following: bool = False,
) -> list[dict]:
    sql = POST_SELECT
    params: list = []
    if author_id is not None:
        sql += " WHERE p.member_id = ?"
        params.append(author_id)
    elif following and viewer_id is not None:
        sql += (
            " WHERE p.member_id = ? OR p.member_id IN "
            "(SELECT following_id FROM follows WHERE follower_id = ?) "
            "OR p.id IN (SELECT post_id FROM post_reposts WHERE member_id IN "
            "(SELECT following_id FROM follows WHERE follower_id = ?))"
        )
        params.extend([viewer_id, viewer_id, viewer_id])
    sql += " ORDER BY p.created_at DESC, p.id DESC LIMIT ?"
    params.append(POST_LIMIT)
    rows = db.execute(sql, params).fetchall()
    return [post_dict(db, row, viewer_id) for row in rows]


def sign_in(response: Response, member: dict) -> None:
    response.set_cookie(
        key=MEMBER_COOKIE,
        value=create_member_token(member),
        max_age=int(TOKEN_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


# ---------------------------------------------------------------- accounts


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=200)
    username: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=8, max_length=200)


@router.post("/register")
def register(
    payload: RegisterIn, request: Request, response: Response, db=Depends(get_db)
) -> dict:
    enforce(request, "member-register", 5, 3600, "Too many accounts from this connection. Try again later.")
    name = payload.name.strip()
    email = payload.email.strip().lower()
    username = payload.username.strip().lower().lstrip("@")

    if not USERNAME_RE.match(username):
        raise HTTPException(
            status_code=400,
            detail="Usernames run 3 to 30 characters of letters, numbers or underscores.",
        )
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    if db.execute("SELECT id FROM members WHERE email = ?", (email,)).fetchone():
        raise HTTPException(
            status_code=409, detail="An account with that email already exists. Sign in instead."
        )
    if db.execute("SELECT id FROM members WHERE username = ?", (username,)).fetchone():
        raise HTTPException(status_code=409, detail="That username is taken. Choose another one.")

    cursor = db.execute(
        "INSERT INTO members (email, name, username, password_hash, bio, avatar, created_at) "
        "VALUES (?, ?, ?, ?, '', '', ?)",
        (email, name, username, hash_password(payload.password), utcnow()),
    )
    db.commit()
    row = db.execute("SELECT * FROM members WHERE id = ?", (cursor.lastrowid,)).fetchone()
    sign_in(response, dict(row))
    log_event(db, cursor.lastrowid, "sign_up", "/community/join", username)
    db.commit()
    sent = issue_verification(db, dict(row))
    return {
        "member": public_member(row),
        "verification_required": True,
        "verification_sent": sent,
    }


class MemberLoginIn(BaseModel):
    identifier: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=1, max_length=200)


@router.post("/login")
def member_login(
    payload: MemberLoginIn, request: Request, response: Response, db=Depends(get_db)
) -> dict:
    enforce(request, "member-login", 30, 600, "Too many sign-in attempts. Wait a few minutes.")
    identifier = payload.identifier.strip().lower()
    if login_throttled(identifier):
        raise HTTPException(status_code=429, detail="Too many attempts. Please wait a few minutes.")

    if "@" in identifier:
        row = db.execute("SELECT * FROM members WHERE email = ?", (identifier,)).fetchone()
    else:
        row = db.execute(
            "SELECT * FROM members WHERE username = ?", (identifier.lstrip("@"),)
        ).fetchone()

    if row is None or not verify_password(payload.password, row["password_hash"]):
        record_login_failure(identifier)
        raise HTTPException(status_code=401, detail="Incorrect email, username or password.")

    clear_login_failures(identifier)
    sign_in(response, dict(row))
    log_event(db, row["id"], "sign_in", "/community/join", row["username"])
    db.commit()
    return {"member": public_member(row)}


@router.post("/logout")
def member_logout(response: Response) -> dict:
    response.delete_cookie(MEMBER_COOKIE, path="/")
    return {"ok": True}


class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=10, max_length=300)


@router.post("/email/verify")
def verify_email(
    payload: VerifyEmailIn, request: Request, db=Depends(get_db)
) -> dict:
    enforce(request, "email-verify", 20, 3600, "That is several verification attempts. Try again later.")
    row = verify_token(db, payload.token)
    if row is None:
        raise HTTPException(
            status_code=400,
            detail="That verification link is invalid or has expired. Ask for a new one.",
        )
    mark_verified(db, row["id"])
    updated = db.execute("SELECT * FROM members WHERE id = ?", (row["id"],)).fetchone()
    return {"member": public_member(updated), "verified": True}


@router.post("/email/resend")
def resend_verification(
    request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    enforce(request, "email-resend", 3, 3600, "That is several verification emails. Try again later.")
    row = db.execute("SELECT * FROM members WHERE id = ?", (member["id"],)).fetchone()
    if row["email_verified"]:
        return {"sent": False, "already_verified": True}
    sent = issue_verification(db, dict(row))
    return {"sent": sent, "already_verified": False}


@router.get("/me")
def me(member=Depends(current_member), db=Depends(get_db)) -> dict:
    return {
        "member": public_member(
            db.execute("SELECT * FROM members WHERE id = ?", (member["id"],)).fetchone()
        ),
        "followers": count(
            db, "SELECT COUNT(*) FROM follows WHERE following_id = ?", (member["id"],)
        ),
        "following": count(
            db, "SELECT COUNT(*) FROM follows WHERE follower_id = ?", (member["id"],)
        ),
    }


class ProfileEditIn(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=80)
    bio: str | None = Field(None, max_length=400)
    avatar: str | None = Field(None, max_length=600)


@router.patch("/me")
def update_me(
    payload: ProfileEditIn, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    updates: dict = {}
    if payload.name is not None:
        if not payload.name.strip():
            raise HTTPException(status_code=400, detail="Your name cannot be empty.")
        updates["name"] = payload.name.strip()
    if payload.bio is not None:
        updates["bio"] = payload.bio.strip()
    if payload.avatar is not None:
        avatar = payload.avatar.strip()
        if avatar and not (
            avatar.startswith("http://")
            or avatar.startswith("https://")
            or avatar.startswith("/media/")
        ):
            raise HTTPException(
                status_code=400,
                detail="A photo is a web link or an address from the media library.",
            )
        updates["avatar"] = avatar

    if updates:
        assignments = ", ".join(f"{column} = ?" for column in updates)
        db.execute(
            f"UPDATE members SET {assignments} WHERE id = ?",
            list(updates.values()) + [member["id"]],
        )
        db.commit()

    row = db.execute("SELECT * FROM members WHERE id = ?", (member["id"],)).fetchone()
    return {"member": public_member(row)}


# ---------------------------------------------------------------- profiles


@router.get("/members")
def member_directory(request: Request, db=Depends(get_db)) -> dict:
    viewer = optional_member(request)
    viewer_id = viewer["id"] if viewer else None
    rows = db.execute(
        "SELECT * FROM members ORDER BY created_at, id LIMIT 200"
    ).fetchall()
    members = []
    for row in rows:
        followed = False
        if viewer_id is not None and viewer_id != row["id"]:
            followed = (
                db.execute(
                    "SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?",
                    (viewer_id, row["id"]),
                ).fetchone()
                is not None
            )
        members.append(
            {
                **public_member(row),
                "followers": count(
                    db, "SELECT COUNT(*) FROM follows WHERE following_id = ?", (row["id"],)
                ),
                "posts": count(
                    db, "SELECT COUNT(*) FROM member_posts WHERE member_id = ?", (row["id"],)
                ),
                "followed_by_me": followed,
                "is_me": viewer_id == row["id"],
            }
        )
    return {"members": members}


@router.get("/members/{username}")
def member_profile(username: str, request: Request, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT * FROM members WHERE username = ?", (username.lower().lstrip("@"),)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That profile does not exist.")

    viewer = optional_member(request)
    viewer_id = viewer["id"] if viewer else None
    followed = False
    if viewer_id is not None and viewer_id != row["id"]:
        followed = (
            db.execute(
                "SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?",
                (viewer_id, row["id"]),
            ).fetchone()
            is not None
        )

    return {
        "member": public_member(row),
        "followers": count(
            db, "SELECT COUNT(*) FROM follows WHERE following_id = ?", (row["id"],)
        ),
        "following": count(
            db, "SELECT COUNT(*) FROM follows WHERE follower_id = ?", (row["id"],)
        ),
        "followed_by_me": followed,
        "is_me": viewer_id == row["id"],
        "posts": feed_rows(db, viewer_id, author_id=row["id"]),
    }


@router.post("/members/{username}/follow")
def follow_member(
    username: str, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    if limited(f"follow:{member['id']}", 120, 3600):
        raise HTTPException(status_code=429, detail="That is many follow changes in an hour. Slow down a little.")
    target = db.execute(
        "SELECT id FROM members WHERE username = ?", (username.lower().lstrip("@"),)
    ).fetchone()
    if target is None:
        raise HTTPException(status_code=404, detail="That profile does not exist.")
    if target["id"] == member["id"]:
        raise HTTPException(status_code=400, detail="You cannot follow your own profile.")

    existing = db.execute(
        "SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?",
        (member["id"], target["id"]),
    ).fetchone()
    if existing:
        db.execute(
            "DELETE FROM follows WHERE follower_id = ? AND following_id = ?",
            (member["id"], target["id"]),
        )
        following = False
    else:
        db.execute(
            "INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)",
            (member["id"], target["id"], utcnow()),
        )
        following = True
    log_event(
        db,
        member["id"],
        "follow",
        f"/community/{username}",
        username,
        "follow" if following else "unfollow",
    )
    db.commit()

    return {
        "following": following,
        "followers": count(
            db, "SELECT COUNT(*) FROM follows WHERE following_id = ?", (target["id"],)
        ),
    }


# -------------------------------------------------------------------- feed


@router.get("/posts")
def posts(request: Request, feed: str = "all", db=Depends(get_db)) -> dict:
    if feed not in ("all", "following"):
        raise HTTPException(status_code=400, detail="The feed is all or following.")
    viewer = optional_member(request)
    viewer_id = viewer["id"] if viewer else None
    if feed == "following" and viewer_id is None:
        raise HTTPException(status_code=401, detail="Sign in to see the people you follow.")
    return {
        "feed": feed,
        "posts": feed_rows(db, viewer_id, following=(feed == "following")),
    }


class PostIn(BaseModel):
    body: str = Field("", max_length=3000)
    image: str = Field("", max_length=600)


def clean_post(payload: PostIn) -> tuple[str, str]:
    body = payload.body.strip()
    image = payload.image.strip()
    if image and not (
        image.startswith("http://") or image.startswith("https://") or image.startswith("/media/")
    ):
        raise HTTPException(
            status_code=400, detail="A photo is a web link or an address from the media library."
        )
    if not body and not image:
        raise HTTPException(status_code=400, detail="Write something or add a photo to post.")
    return body, image


@router.post("/posts")
def create_post(
    payload: PostIn, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    if limited(f"post:{member['id']}", 30, 3600):
        raise HTTPException(status_code=429, detail="That is many posts in an hour. Slow down a little.")
    body, image = clean_post(payload)
    cursor = db.execute(
        "INSERT INTO member_posts (member_id, body, image, created_at) VALUES (?, ?, ?, ?)",
        (member["id"], body, image, utcnow()),
    )
    log_event(db, member["id"], "post", "/community", body[:80], "with photo" if image else "")
    db.commit()
    row = load_post(db, cursor.lastrowid)
    return post_dict(db, row, member["id"])


@router.delete("/posts/{post_id}")
def delete_post(post_id: int, member=Depends(current_member), db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT member_id FROM member_posts WHERE id = ?", (post_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That post no longer exists.")
    if row["member_id"] != member["id"]:
        raise HTTPException(status_code=403, detail="Only the author can remove a post.")
    db.execute("DELETE FROM member_posts WHERE id = ?", (post_id,))
    db.commit()
    return {"ok": True}


@router.post("/posts/{post_id}/like")
def like_post(
    post_id: int, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    if limited(f"like:{member['id']}", 300, 3600):
        raise HTTPException(status_code=429, detail="That is many reactions in an hour. Slow down a little.")
    if db.execute("SELECT id FROM member_posts WHERE id = ?", (post_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="That post no longer exists.")
    existing = db.execute(
        "SELECT 1 FROM post_likes WHERE post_id = ? AND member_id = ?",
        (post_id, member["id"]),
    ).fetchone()
    if existing:
        db.execute(
            "DELETE FROM post_likes WHERE post_id = ? AND member_id = ?",
            (post_id, member["id"]),
        )
        liked = False
    else:
        db.execute(
            "INSERT INTO post_likes (post_id, member_id, created_at) VALUES (?, ?, ?)",
            (post_id, member["id"], utcnow()),
        )
        liked = True
    db.commit()
    return {
        "liked": liked,
        "likes": count(
            db, "SELECT COUNT(*) FROM post_likes WHERE post_id = ?", (post_id,)
        ),
    }


@router.post("/posts/{post_id}/repost")
def repost_post(
    post_id: int, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    if limited(f"repost:{member['id']}", 300, 3600):
        raise HTTPException(status_code=429, detail="That is many reposts in an hour. Slow down a little.")
    if db.execute("SELECT id FROM member_posts WHERE id = ?", (post_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="That post no longer exists.")
    existing = db.execute(
        "SELECT 1 FROM post_reposts WHERE post_id = ? AND member_id = ?",
        (post_id, member["id"]),
    ).fetchone()
    if existing:
        db.execute(
            "DELETE FROM post_reposts WHERE post_id = ? AND member_id = ?",
            (post_id, member["id"]),
        )
        reposted = False
    else:
        db.execute(
            "INSERT INTO post_reposts (post_id, member_id, created_at) VALUES (?, ?, ?)",
            (post_id, member["id"], utcnow()),
        )
        reposted = True
    db.commit()
    return {
        "reposted": reposted,
        "reposts": count(
            db, "SELECT COUNT(*) FROM post_reposts WHERE post_id = ?", (post_id,)
        ),
    }


class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=800)


@router.post("/posts/{post_id}/comments")
def add_comment(
    post_id: int,
    payload: CommentIn,
    request: Request,
    member=Depends(current_member),
    db=Depends(get_db),
) -> dict:
    if limited(f"comment:{member['id']}", 120, 3600):
        raise HTTPException(status_code=429, detail="That is many comments in an hour. Slow down a little.")
    if db.execute("SELECT id FROM member_posts WHERE id = ?", (post_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="That post no longer exists.")
    body = payload.body.strip()
    if not body:
        raise HTTPException(status_code=400, detail="Write a comment before posting it.")
    cursor = db.execute(
        "INSERT INTO post_comments (post_id, member_id, body, created_at) VALUES (?, ?, ?, ?)",
        (post_id, member["id"], body, utcnow()),
    )
    db.commit()
    row = db.execute(
        "SELECT c.id, c.body, c.created_at, m.name, m.username, m.avatar "
        "FROM post_comments c JOIN members m ON m.id = c.member_id WHERE c.id = ?",
        (cursor.lastrowid,),
    ).fetchone()
    return {
        "comment": {
            "id": row["id"],
            "body": row["body"],
            "created_at": row["created_at"],
            "created_label": when_label(row["created_at"]),
            "author": _author(row),
        },
        "comments_count": count(
            db, "SELECT COUNT(*) FROM post_comments WHERE post_id = ?", (post_id,)
        ),
    }


# ----------------------------------------------------------------- library


TEACHING_SELECT = (
    "SELECT id, title, "
    "CASE WHEN slug = '' THEN 'teaching-' || id ELSE slug END AS slug, "
    "description, summary, url, speaker, category, created_at "
    "FROM videos"
)


@router.get("/videos")
def videos(db=Depends(get_db)) -> dict:
    rows = db.execute(
        f"{TEACHING_SELECT} WHERE published = 1 ORDER BY created_at DESC, id DESC"
    ).fetchall()
    items = [dict(row) for row in rows]
    categories = sorted({item["category"] for item in items})
    return {"videos": items, "categories": categories}


# ------------------------------------------------------------------- audio

AUDIO_KINDS = ("music", "podcast", "audiobook", "teaching")
AUDIO_STATUSES = ("pending", "approved", "hidden")
AUDIO_LIMIT = 40
AUDIO_EXTENSIONS = {
    ".mp3": ".mp3",
    ".m4a": ".m4a",
    ".aac": ".aac",
    ".wav": ".wav",
    ".ogg": ".ogg",
    ".webm": ".webm",
}
AUDIO_UPLOAD_TYPES = {
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/aac": ".aac",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/ogg": ".ogg",
    "audio/webm": ".webm",
}
COVER_EXTENSIONS = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
MAX_AUDIO_BYTES = 40 * 1024 * 1024
MAX_COVER_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000

AUDIO_SELECT = (
    "SELECT a.*, c.display_name, m.username "
    "FROM community_audio a "
    "JOIN audio_creators c ON c.id = a.creator_id "
    "JOIN members m ON m.id = c.member_id"
)


def audio_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"] or "",
        "kind": row["kind"],
        "category": row["category"] or "",
        "audio_url": row["audio_url"],
        "cover_url": row["cover_url"] or "",
        "status": row["status"],
        "plays": row["plays"],
        "transcript": row["transcript"] or "",
        "created_at": row["created_at"],
        "created_label": when_label(row["created_at"]),
        "creator": {
            "display_name": row["display_name"],
            "username": row["username"],
        },
    }


def audio_creator_payload(db, member_id: int) -> dict | None:
    row = db.execute(
        "SELECT c.*, m.username FROM audio_creators c "
        "JOIN members m ON m.id = c.member_id WHERE c.member_id = ?",
        (member_id,),
    ).fetchone()
    if row is None:
        return None
    items = db.execute(
        f"{AUDIO_SELECT} WHERE c.member_id = ? ORDER BY a.created_at DESC, a.id DESC",
        (member_id,),
    ).fetchall()
    return {
        "id": row["id"],
        "display_name": row["display_name"],
        "bio": row["bio"] or "",
        "approved": bool(row["approved"]),
        "username": row["username"],
        "items": [audio_dict(item) for item in items],
    }


@router.get("/audio")
def audio_library(kind: str = "all", db=Depends(get_db)) -> dict:
    query = (
        f"{AUDIO_SELECT} WHERE a.status = 'approved' AND c.approved = 1"
    )
    params: list = []
    if kind in AUDIO_KINDS:
        query += " AND a.kind = ?"
        params.append(kind)
    query += " ORDER BY a.created_at DESC, a.id DESC LIMIT 200"
    rows = db.execute(query, params).fetchall()
    creators = db.execute(
        "SELECT c.display_name, c.bio, m.username, "
        "(SELECT COUNT(*) FROM community_audio a WHERE a.creator_id = c.id "
        "AND a.status = 'approved') AS items "
        "FROM audio_creators c JOIN members m ON m.id = c.member_id "
        "WHERE c.approved = 1 ORDER BY c.display_name LIMIT 100"
    ).fetchall()
    return {
        "items": [audio_dict(row) for row in rows],
        "creators": [dict(row) for row in creators],
        "kinds": list(AUDIO_KINDS),
    }


@router.get("/audio/creators/{username}")
def audio_creator_public(username: str, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT c.*, m.username FROM audio_creators c "
        "JOIN members m ON m.id = c.member_id "
        "WHERE m.username = ? AND c.approved = 1",
        (username.lower().lstrip("@"),),
    ).fetchone()
    if row is None:
        return {"creator": None, "items": []}
    items = db.execute(
        f"{AUDIO_SELECT} WHERE a.creator_id = ? AND a.status = 'approved' "
        "ORDER BY a.created_at DESC, a.id DESC LIMIT 40",
        (row["id"],),
    ).fetchall()
    return {
        "creator": {
            "display_name": row["display_name"],
            "bio": row["bio"] or "",
            "username": row["username"],
        },
        "items": [audio_dict(item) for item in items],
    }


@router.get("/audio/me")
def audio_me(member=Depends(current_member), db=Depends(get_db)) -> dict:
    return {"creator": audio_creator_payload(db, member["id"])}


class AudioCreatorIn(BaseModel):
    display_name: str = Field(min_length=2, max_length=80)
    bio: str = Field("", max_length=600)


@router.post("/audio/creator")
def save_audio_creator(
    payload: AudioCreatorIn, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    enforce(request, "audio-creator", 10, 3600, "That is several profile saves. Try again later.")
    row = db.execute(
        "SELECT id FROM audio_creators WHERE member_id = ?", (member["id"],)
    ).fetchone()
    if row:
        db.execute(
            "UPDATE audio_creators SET display_name = ?, bio = ?, updated_at = ? WHERE id = ?",
            (payload.display_name.strip(), payload.bio.strip(), utcnow(), row["id"]),
        )
    else:
        db.execute(
            "INSERT INTO audio_creators (member_id, display_name, bio, approved, "
            "created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)",
            (member["id"], payload.display_name.strip(), payload.bio.strip(), utcnow(), utcnow()),
        )
    log_event(
        db,
        member["id"],
        "creator_profile",
        "/community/audio/studio",
        payload.display_name.strip(),
    )
    db.commit()
    return {"creator": audio_creator_payload(db, member["id"])}


class AudioIn(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field("", max_length=2000)
    kind: str = Field("teaching", max_length=20)
    category: str = Field("", max_length=60)
    audio_url: str = Field(max_length=800)
    cover_url: str = Field("", max_length=600)
    transcript: str = Field("", max_length=20000)


def clean_media(value: str, label: str) -> str:
    value = value.strip()
    if value and not (
        value.startswith("http://")
        or value.startswith("https://")
        or value.startswith("/media/")
    ):
        raise HTTPException(
            status_code=400, detail=f"{label} is a web link or an address from the media library."
        )
    return value


@router.post("/audio/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    member=Depends(current_member),
    db=Depends(get_db),
) -> dict:
    creator = db.execute(
        "SELECT approved FROM audio_creators WHERE member_id = ?", (member["id"],)
    ).fetchone()
    if creator is None:
        raise HTTPException(status_code=400, detail="Open your creator profile first.")
    if not creator["approved"]:
        raise HTTPException(
            status_code=403, detail="Your creator profile is still waiting for approval."
        )
    if limited(f"transcribe:{member['id']}", 12, 3600):
        raise HTTPException(
            status_code=429, detail="That is many transcriptions in an hour. Slow down a little."
        )
    data = await read_upload(file, MAX_AUDIO_BYTES, "The audio file")

    suffix = Path(file.filename or "audio").suffix.lower() or ".webm"
    handle, path = tempfile.mkstemp(suffix=suffix, dir=str(MEDIA_DIR))
    try:
        with os.fdopen(handle, "wb") as temp:
            temp.write(data)
        try:
            result = await run_in_threadpool(_transcribe_file, path)
        except ImportError:
            raise HTTPException(
                status_code=503,
                detail="Local transcription is not installed on this server. Install faster-whisper to enable it.",
            )
        except Exception:
            raise HTTPException(
                status_code=500,
                detail="The transcriber could not read that audio. Try a WAV, MP3 or M4A file.",
            )
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass

    source_name = (file.filename or "audio")[:200]
    log_event(
        db,
        member["id"],
        "transcribe",
        "/community/audio/studio",
        source_name,
        f"{result['language']} · {result['duration']} seconds",
    )
    db.commit()
    return {**result, "source": source_name}


WHISPER_MODEL = None
WHISPER_LOCK = threading.Lock()


def _load_whisper():
    global WHISPER_MODEL
    with WHISPER_LOCK:
        if WHISPER_MODEL is None:
            from faster_whisper import WhisperModel

            model_name = os.environ.get("BYM_WHISPER_MODEL", "tiny.en")
            WHISPER_MODEL = WhisperModel(model_name, device="cpu", compute_type="int8")
    return WHISPER_MODEL


def _transcribe_file(path: str) -> dict:
    model = _load_whisper()
    segments, info = model.transcribe(path, beam_size=1, vad_filter=True)
    text = " ".join(segment.text.strip() for segment in segments).strip()
    return {
        "text": text,
        "language": info.language or "en",
        "duration": round(float(info.duration or 0), 1),
    }


@router.post("/audio/upload")
async def upload_audio_file(
    file: UploadFile = File(...),
    kind: str = Form("audio"),
    member=Depends(current_member),
    db=Depends(get_db),
) -> dict:
    creator = db.execute(
        "SELECT approved FROM audio_creators WHERE member_id = ?", (member["id"],)
    ).fetchone()
    if creator is None:
        raise HTTPException(status_code=400, detail="Open your creator profile first.")
    if not creator["approved"]:
        raise HTTPException(
            status_code=403, detail="Your creator profile is still waiting for approval."
        )
    if limited(f"audio-upload:{member['id']}", 40, 3600):
        raise HTTPException(status_code=429, detail="That is many uploads in an hour. Slow down a little.")

    name = file.filename or "upload"
    is_cover = kind == "cover"
    limit = MAX_COVER_BYTES if is_cover else MAX_AUDIO_BYTES
    data = await read_upload(file, limit, "The cover" if is_cover else "The audio file")

    if is_cover:
        try:
            image = Image.open(io.BytesIO(data))
            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="That cover has too many pixels. Use a smaller image.",
                )
            image.verify()
            image_format = Image.open(io.BytesIO(data)).format or ""
            extension = COVER_EXTENSIONS.get(image_format.upper())
        except HTTPException:
            raise
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            extension = None
        if extension is None:
            raise HTTPException(status_code=400, detail="Please upload a JPEG, PNG or WEBP cover image.")
        filename = f"cover-{uuid.uuid4().hex}{extension}"
    else:
        extension = AUDIO_EXTENSIONS.get(Path(name).suffix.lower()) or AUDIO_UPLOAD_TYPES.get(
            (file.content_type or "").lower()
        )
        if extension is None:
            raise HTTPException(
                status_code=400,
                detail="Please upload an MP3, M4A, AAC, WAV, OGG or WEBM audio file.",
            )
        filename = f"audio-{uuid.uuid4().hex}{extension}"

    target = MEDIA_DIR / filename
    target.write_bytes(data)
    log_event(
        db,
        member["id"],
        "audio_upload",
        "/community/audio/studio",
        name[:200],
        f"{kind} · {len(data)} bytes",
    )
    db.commit()
    return {"url": f"/media/{filename}", "name": name}


@router.post("/audio/{item_id}/play")
def track_audio_play(item_id: int, request: Request, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT status, plays, title FROM community_audio WHERE id = ?", (item_id,)
    ).fetchone()
    if row is None or row["status"] != "approved":
        raise HTTPException(status_code=404, detail="That audio piece was not found.")
    db.execute("UPDATE community_audio SET plays = plays + 1 WHERE id = ?", (item_id,))
    viewer = optional_member(request)
    log_event(
        db,
        viewer["id"] if viewer else None,
        "audio_play",
        "/community/audio",
        row["title"],
        "",
    )
    db.commit()
    return {"plays": row["plays"] + 1}


@router.post("/audio")
def add_audio(payload: AudioIn, member=Depends(current_member), db=Depends(get_db)) -> dict:
    creator = db.execute(
        "SELECT id, approved FROM audio_creators WHERE member_id = ?", (member["id"],)
    ).fetchone()
    if creator is None:
        raise HTTPException(status_code=400, detail="Open your creator profile first.")
    if not creator["approved"]:
        raise HTTPException(
            status_code=403, detail="Your creator profile is still waiting for approval."
        )
    if limited(f"audio:{member['id']}", 20, 3600):
        raise HTTPException(status_code=429, detail="That is many audio pieces in an hour. Slow down a little.")
    total = count(
        db, "SELECT COUNT(*) FROM community_audio WHERE creator_id = ?", (creator["id"],)
    )
    if total >= AUDIO_LIMIT:
        raise HTTPException(
            status_code=400,
            detail=f"A creator can keep {AUDIO_LIMIT} audio pieces. Remove one first.",
        )
    audio_url = clean_media(payload.audio_url, "The audio link")
    if not audio_url:
        raise HTTPException(status_code=400, detail="Add a link to the audio file.")
    kind = payload.kind if payload.kind in AUDIO_KINDS else "teaching"
    cursor = db.execute(
        "INSERT INTO community_audio (creator_id, title, description, kind, category, "
        "audio_url, cover_url, transcript, status, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)",
        (
            creator["id"],
            payload.title.strip(),
            payload.description.strip(),
            kind,
            payload.category.strip(),
            audio_url,
            clean_media(payload.cover_url, "The cover image"),
            payload.transcript.strip(),
            utcnow(),
            utcnow(),
        ),
    )
    log_event(db, member["id"], "audio_publish", "/community/audio/studio", payload.title.strip(), kind)
    db.commit()
    profile = audio_creator_payload(db, member["id"])
    created = next(item for item in profile["items"] if item["id"] == cursor.lastrowid)
    return {"item": created, "creator": profile}


@router.patch("/audio/{item_id}")
def update_audio(
    item_id: int, payload: AudioIn, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT a.id FROM community_audio a JOIN audio_creators c ON c.id = a.creator_id "
        "WHERE a.id = ? AND c.member_id = ?",
        (item_id, member["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That audio piece was not found.")
    audio_url = clean_media(payload.audio_url, "The audio link")
    if not audio_url:
        raise HTTPException(status_code=400, detail="Add a link to the audio file.")
    kind = payload.kind if payload.kind in AUDIO_KINDS else "teaching"
    db.execute(
        "UPDATE community_audio SET title = ?, description = ?, kind = ?, category = ?, "
        "audio_url = ?, cover_url = ?, transcript = ?, status = 'pending', updated_at = ? "
        "WHERE id = ?",
        (
            payload.title.strip(),
            payload.description.strip(),
            kind,
            payload.category.strip(),
            audio_url,
            clean_media(payload.cover_url, "The cover image"),
            payload.transcript.strip(),
            utcnow(),
            item_id,
        ),
    )
    log_event(db, member["id"], "audio_update", "/community/audio/studio", payload.title.strip(), kind)
    db.commit()
    profile = audio_creator_payload(db, member["id"])
    updated = next(item for item in profile["items"] if item["id"] == item_id)
    return {"item": updated, "creator": profile}


@router.delete("/audio/{item_id}")
def remove_audio(
    item_id: int, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT a.id FROM community_audio a JOIN audio_creators c ON c.id = a.creator_id "
        "WHERE a.id = ? AND c.member_id = ?",
        (item_id, member["id"],),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That audio piece was not found.")
    db.execute("DELETE FROM community_audio WHERE id = ?", (item_id,))
    log_event(db, member["id"], "audio_remove", "/community/audio/studio", f"Audio {item_id}")
    db.commit()
    return {"ok": True}


# ----------------------------------------------------------------- market

MARKET_KINDS = ("product", "service")
LISTING_STATUSES = ("active", "sold", "hidden")
MARKET_FEE_PLANS = ("monthly", "royalty")


def current_fee_period() -> str:
    return dt.date.today().strftime("%Y-%m")


def fee_period_end(period: str) -> str:
    year, month = (int(part) for part in period.split("-", 1))
    next_month = dt.date(year + (month == 12), 1 if month == 12 else month + 1, 1)
    return (next_month - dt.timedelta(days=1)).isoformat()


def market_fee_current(row) -> bool:
    """A seller may trade while their chosen support is current."""
    try:
        plan = row["fee_plan"]
        status = row["fee_status"]
        paid_through = row["fee_paid_through"] or ""
    except (KeyError, IndexError):
        return True
    if status == "waived" or plan == "royalty":
        return True
    if plan != "monthly" or status != "active" or not paid_through:
        return False
    return paid_through >= dt.date.today().isoformat()


def ensure_monthly_fee(db, seller_id: int, amount_cents: int) -> None:
    period = current_fee_period()
    existing = db.execute(
        "SELECT id, status, amount_cents FROM market_fees "
        "WHERE seller_id = ? AND kind = 'monthly' AND period = ?",
        (seller_id, period),
    ).fetchone()
    if existing:
        if existing["status"] == "due" and int(existing["amount_cents"]) != amount_cents:
            db.execute(
                "UPDATE market_fees SET amount_cents = ? WHERE id = ?",
                (amount_cents, existing["id"]),
            )
        return
    db.execute(
        "INSERT INTO market_fees (seller_id, kind, period, amount_cents, status, "
        "created_at) VALUES (?, 'monthly', ?, ?, 'due', ?)",
        (seller_id, period, amount_cents, utcnow()),
    )


def listing_dict(row, contact: str = "") -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"] or "",
        "kind": row["kind"],
        "category": row["category"] or "",
        "price_cents": row["price_cents"],
        "unit": row["unit"] or "",
        "status": row["status"],
        "created_at": row["created_at"],
        "seller": {
            "display_name": row["display_name"],
            "username": row["username"],
            "location": row["location"] or "",
            "contact": contact,
            "approved": bool(row["approved"]),
        },
    }


@router.get("/market")
def market(request: Request, kind: str = "all", db=Depends(get_db)) -> dict:
    viewer = optional_member(request)
    contact_visible = bool(viewer and viewer.get("email_verified"))
    query = (
        "SELECT l.*, s.display_name, s.location, s.contact, s.approved, "
        "s.fee_plan, s.fee_status, s.fee_paid_through, m.username "
        "FROM market_listings l "
        "JOIN market_sellers s ON s.id = l.seller_id "
        "JOIN members m ON m.id = s.member_id "
        "WHERE l.status = 'active' AND s.approved = 1"
    )
    params: list = []
    if kind in MARKET_KINDS:
        query += " AND l.kind = ?"
        params.append(kind)
    query += " ORDER BY l.created_at DESC, l.id DESC LIMIT 200"
    rows = [row for row in db.execute(query, params).fetchall() if market_fee_current(row)]
    sellers = [
        row
        for row in db.execute(
            "SELECT s.display_name, s.bio, s.looking_for, s.location, s.contact, "
            "s.fee_plan, s.fee_status, s.fee_paid_through, m.username "
            "FROM market_sellers s JOIN members m ON m.id = s.member_id "
            "WHERE s.approved = 1 ORDER BY s.display_name LIMIT 100"
        ).fetchall()
        if market_fee_current(row)
    ]
    return {
        "listings": [listing_dict(row, row["contact"] if contact_visible else "") for row in rows],
        "sellers": [
            {
                "display_name": row["display_name"],
                "username": row["username"],
                "bio": row["bio"],
                "looking_for": row["looking_for"],
                "location": row["location"],
                "contact": row["contact"] if contact_visible else "",
            }
            for row in sellers
        ],
        "signed_in": bool(viewer),
        "viewer_verified": contact_visible,
        "verification_required": bool(viewer and not contact_visible),
    }


class SellerIn(BaseModel):
    display_name: str = Field(min_length=2, max_length=80)
    bio: str = Field("", max_length=600)
    looking_for: str = Field("", max_length=300)
    location: str = Field("", max_length=120)
    contact: str = Field("", max_length=200)
    fee_plan: str = Field("royalty", max_length=20)
    monthly_amount: float = Field(0, ge=0, le=100_000)


class ListingIn(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field("", max_length=2000)
    kind: str = Field("product", max_length=20)
    category: str = Field("", max_length=60)
    price: float = Field(0, ge=0, le=1_000_000)
    unit: str = Field("", max_length=40)
    status: str = Field("active", max_length=20)


def seller_payload(db, member_id: int) -> dict | None:
    row = db.execute(
        "SELECT s.*, m.username FROM market_sellers s JOIN members m ON m.id = s.member_id "
        "WHERE s.member_id = ?",
        (member_id,),
    ).fetchone()
    if row is None:
        return None
    listings = db.execute(
        "SELECT l.*, s.display_name, s.location, s.contact, s.approved, m.username "
        "FROM market_listings l JOIN market_sellers s ON s.id = l.seller_id "
        "JOIN members m ON m.id = s.member_id WHERE s.member_id = ? "
        "ORDER BY l.created_at DESC, l.id DESC",
        (member_id,),
    ).fetchall()
    fees = db.execute(
        "SELECT id, kind, period, amount_cents, sale_amount_cents, listing_id, status, "
        "note, created_at, paid_at FROM market_fees WHERE seller_id = ? "
        "ORDER BY created_at DESC, id DESC LIMIT 30",
        (row["id"],),
    ).fetchall()
    return {
        "id": row["id"],
        "display_name": row["display_name"],
        "bio": row["bio"],
        "looking_for": row["looking_for"],
        "location": row["location"],
        "contact": row["contact"],
        "approved": bool(row["approved"]),
        "username": row["username"],
        "fee_plan": row["fee_plan"],
        "monthly_amount_cents": row["monthly_amount_cents"],
        "fee_status": row["fee_status"],
        "fee_paid_through": row["fee_paid_through"] or "",
        "fee_current": market_fee_current(row),
        "fees": [dict(fee) for fee in fees],
        "listings": [listing_dict(item, item["contact"]) for item in listings],
    }


@router.get("/market/me")
def market_me(member=Depends(current_member), db=Depends(get_db)) -> dict:
    seller = seller_payload(db, member["id"])
    if (
        seller
        and seller["fee_plan"] == "monthly"
        and MONTHLY_MIN_CENTS <= seller["monthly_amount_cents"] <= MONTHLY_MAX_CENTS
    ):
        ensure_monthly_fee(db, seller["id"], seller["monthly_amount_cents"])
        db.commit()
        seller = seller_payload(db, member["id"])
    return {"seller": seller}


@router.post("/market/profile")
def save_market_profile(
    payload: SellerIn, request: Request, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    enforce(request, "market-profile", 10, 3600, "That is several profile saves. Try again later.")
    plan = payload.fee_plan if payload.fee_plan in MARKET_FEE_PLANS else "monthly"
    amount_cents = int(round(payload.monthly_amount * 100)) if plan == "monthly" else 0
    if plan == "monthly" and not MONTHLY_MIN_CENTS <= amount_cents <= MONTHLY_MAX_CENTS:
        raise HTTPException(
            status_code=400,
            detail="Monthly market support is $3 to $5 per month.",
        )

    values = (
        payload.display_name.strip(),
        payload.bio.strip(),
        payload.looking_for.strip(),
        payload.location.strip(),
        payload.contact.strip(),
    )
    row = db.execute(
        "SELECT * FROM market_sellers WHERE member_id = ?", (member["id"],)
    ).fetchone()
    now = utcnow()
    if row:
        # A changed contact goes back to the elders for approval.
        recheck = 0 if row["contact"] != values[4] else 1
        paid_through = row["fee_paid_through"] or ""
        fee_status = row["fee_status"] or "pending"
        if plan == "royalty":
            fee_status = "active"
            paid_through = ""
        elif row["fee_plan"] != "monthly" or fee_status not in {"active", "waived"}:
            fee_status = (
                "active"
                if paid_through and paid_through >= dt.date.today().isoformat()
                else "pending"
            )
        db.execute(
            "UPDATE market_sellers SET display_name = ?, bio = ?, looking_for = ?, location = ?, "
            "contact = ?, approved = CASE WHEN ? = 0 THEN 0 ELSE approved END, "
            "fee_plan = ?, monthly_amount_cents = ?, fee_status = ?, fee_paid_through = ?, "
            "updated_at = ? WHERE id = ?",
            (
                *values,
                recheck,
                plan,
                amount_cents,
                fee_status,
                paid_through,
                now,
                row["id"],
            ),
        )
        seller_id = row["id"]
        if plan == "monthly":
            ensure_monthly_fee(db, seller_id, amount_cents)
    else:
        fee_status = "pending" if plan == "monthly" else "active"
        cursor = db.execute(
            "INSERT INTO market_sellers (member_id, display_name, bio, looking_for, location, "
            "contact, approved, fee_plan, monthly_amount_cents, fee_status, fee_paid_through, "
            "fee_started_at, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, '', ?, ?, ?)",
            (
                member["id"],
                *values,
                plan,
                amount_cents,
                fee_status,
                now,
                now,
                now,
            ),
        )
        seller_id = cursor.lastrowid
        if plan == "monthly":
            ensure_monthly_fee(db, seller_id, amount_cents)
    db.commit()
    return {"seller": seller_payload(db, member["id"])}


@router.post("/market/listings")
def add_listing(
    payload: ListingIn, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    seller = db.execute(
        "SELECT id, approved, fee_plan, fee_status, fee_paid_through "
        "FROM market_sellers WHERE member_id = ?",
        (member["id"],),
    ).fetchone()
    if seller is None:
        raise HTTPException(status_code=400, detail="Create your seller profile first.")
    if not seller["approved"]:
        raise HTTPException(status_code=403, detail="Your market profile is still waiting for approval.")
    if not market_fee_current(seller):
        raise HTTPException(
            status_code=402,
            detail="Your monthly market support is not current. Give through the market upkeep fund, then ask the elders to confirm it.",
        )
    if limited(f"listing:{member['id']}", 20, 3600):
        raise HTTPException(status_code=429, detail="That is many listings in an hour. Slow down a little.")
    live = count(
        db,
        "SELECT COUNT(*) FROM market_listings WHERE seller_id = ? AND status = 'active'",
        (seller["id"],),
    )
    if live >= 30:
        raise HTTPException(status_code=400, detail="A seller can keep 30 listings open. Close one first.")
    kind = payload.kind if payload.kind in MARKET_KINDS else "product"
    status = payload.status if payload.status in LISTING_STATUSES else "active"
    cursor = db.execute(
        "INSERT INTO market_listings (seller_id, title, description, kind, category, "
        "price_cents, unit, status, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            seller["id"],
            payload.title.strip(),
            payload.description.strip(),
            kind,
            payload.category.strip(),
            int(round(payload.price * 100)),
            payload.unit.strip(),
            status,
            utcnow(),
            utcnow(),
        ),
    )
    db.commit()
    profile = seller_payload(db, member["id"])
    created = next(item for item in profile["listings"] if item["id"] == cursor.lastrowid)
    return {"listing": created, "seller": profile}


class MarketSaleIn(BaseModel):
    listing_id: int | None = None
    amount: float = Field(gt=0, le=1_000_000)
    note: str = Field("", max_length=300)


@router.post("/market/sales")
def record_market_sale(
    payload: MarketSaleIn, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    seller = db.execute(
        "SELECT id, approved, fee_plan, fee_status, fee_paid_through "
        "FROM market_sellers WHERE member_id = ?",
        (member["id"],),
    ).fetchone()
    if seller is None:
        raise HTTPException(status_code=400, detail="Create your seller profile first.")
    if not seller["approved"]:
        raise HTTPException(status_code=403, detail="Your market profile is still waiting for approval.")
    if seller["fee_plan"] != "royalty":
        raise HTTPException(
            status_code=400,
            detail="Only sellers on the 5% plan record sale royalties here.",
        )
    if limited(f"market-sale:{member['id']}", 60, 3600):
        raise HTTPException(status_code=429, detail="That is many sales in an hour. Slow down a little.")

    listing_id = payload.listing_id
    if listing_id is not None:
        owned = db.execute(
            "SELECT id FROM market_listings WHERE id = ? AND seller_id = ?",
            (listing_id, seller["id"]),
        ).fetchone()
        if owned is None:
            raise HTTPException(status_code=404, detail="That listing was not found in your stall.")

    sale_cents = int(round(payload.amount * 100))
    fee_cents = max(1, (sale_cents * 5 + 50) // 100)
    now = utcnow()
    cursor = db.execute(
        "INSERT INTO market_fees (seller_id, kind, period, amount_cents, sale_amount_cents, "
        "listing_id, status, note, created_at) VALUES (?, 'royalty', '', ?, ?, ?, 'due', ?, ?)",
        (seller["id"], fee_cents, sale_cents, listing_id, payload.note.strip(), now),
    )
    log_event(
        db,
        member["id"],
        "market_listing",
        "/market/account",
        f"Sale {sale_cents} cents",
        f"5% market fee {fee_cents} cents",
    )
    db.commit()
    fee = db.execute("SELECT * FROM market_fees WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return {"fee": dict(fee), "seller": seller_payload(db, member["id"])}


@router.patch("/market/listings/{listing_id}")
def update_listing(
    listing_id: int, payload: ListingIn, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT l.id FROM market_listings l JOIN market_sellers s ON s.id = l.seller_id "
        "WHERE l.id = ? AND s.member_id = ?",
        (listing_id, member["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Listing not found.")
    kind = payload.kind if payload.kind in MARKET_KINDS else "product"
    status = payload.status if payload.status in LISTING_STATUSES else "active"
    db.execute(
        "UPDATE market_listings SET title = ?, description = ?, kind = ?, category = ?, "
        "price_cents = ?, unit = ?, status = ?, updated_at = ? WHERE id = ?",
        (
            payload.title.strip(),
            payload.description.strip(),
            kind,
            payload.category.strip(),
            int(round(payload.price * 100)),
            payload.unit.strip(),
            status,
            utcnow(),
            listing_id,
        ),
    )
    db.commit()
    return {"seller": seller_payload(db, member["id"])}


@router.get("/payments/status")
def payment_status() -> dict:
    """Tell the browser which providers are ready without exposing any keys."""
    return {"stripe": stripe_configured(), "paypal": False}


@router.post("/market/subscription")
def market_subscription(member=Depends(current_member), db=Depends(get_db)) -> dict:
    if not member.get("email_verified"):
        raise HTTPException(
            status_code=403,
            detail="Verify your email before setting up monthly card support.",
        )
    seller = db.execute(
        "SELECT id, fee_plan, monthly_amount_cents, stripe_subscription_id "
        "FROM market_sellers WHERE member_id = ?",
        (member["id"],),
    ).fetchone()
    if seller is None:
        raise HTTPException(status_code=400, detail="Create your seller profile first.")
    if seller["fee_plan"] != "monthly":
        raise HTTPException(
            status_code=400,
            detail="Choose the monthly support plan before setting up card giving.",
        )
    if seller["stripe_subscription_id"]:
        raise HTTPException(
            status_code=400,
            detail="Card support is already set up for this stall.",
        )
    amount = max(
        MONTHLY_MIN_CENTS,
        min(MONTHLY_MAX_CENTS, int(seller["monthly_amount_cents"] or MONTHLY_MIN_CENTS)),
    )
    if int(seller["monthly_amount_cents"] or 0) != amount:
        db.execute(
            "UPDATE market_sellers SET monthly_amount_cents = ?, updated_at = ? WHERE id = ?",
            (amount, utcnow(), seller["id"]),
        )
        ensure_monthly_fee(db, seller["id"], amount)
        db.commit()
    url = create_monthly_checkout(
        seller_id=seller["id"],
        member_email=member["email"],
        amount_cents=amount,
    )
    return {"url": url}


@router.delete("/market/listings/{listing_id}")
def remove_listing(
    listing_id: int, member=Depends(current_member), db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT l.id FROM market_listings l JOIN market_sellers s ON s.id = l.seller_id "
        "WHERE l.id = ? AND s.member_id = ?",
        (listing_id, member["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Listing not found.")
    db.execute("DELETE FROM market_listings WHERE id = ?", (listing_id,))
    db.commit()
    return {"ok": True}


# ----------------------------------------------------------------- giving

CAMPAIGN_KINDS = ("project", "fundraiser", "offering")


def campaign_dict(db, row) -> dict:
    raised = db.execute(
        "SELECT COALESCE(SUM(amount_cents), 0) FROM pledges "
        "WHERE campaign_id = ? AND status NOT IN ('cancelled', 'pending')",
        (row["id"],),
    ).fetchone()[0]
    supporters = count(
        db,
        "SELECT COUNT(*) FROM pledges WHERE campaign_id = ? "
        "AND status NOT IN ('cancelled', 'pending')",
        (row["id"],),
    )
    goal = row["goal_cents"] or 0
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "kind": row["kind"],
        "summary": row["summary"] or "",
        "body": row["body"] or "",
        "goal_cents": goal,
        "raised_cents": raised,
        "percent": min(100, round(raised * 100 / goal)) if goal else None,
        "currency": row["currency"] or "USD",
        "closes_on": row["closes_on"] or "",
        "supporters": supporters,
    }


@router.get("/campaigns")
def campaigns(db=Depends(get_db)) -> dict:
    rows = db.execute(
        "SELECT * FROM campaigns WHERE published = 1 ORDER BY position, id"
    ).fetchall()
    return {"campaigns": [campaign_dict(db, row) for row in rows]}


@router.get("/campaigns/{slug}")
def campaign(slug: str, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT * FROM campaigns WHERE slug = ? AND published = 1", (slug,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That fund is not open.")
    return {"campaign": campaign_dict(db, row)}


class PledgeIn(BaseModel):
    name: str = Field("", max_length=80)
    email: str = Field("", max_length=200)
    amount: float = Field(gt=0, le=1_000_000)
    note: str = Field("", max_length=500)
    website: str = Field("", max_length=200)


@router.post("/campaigns/{slug}/pledges")
def add_pledge(
    slug: str, payload: PledgeIn, request: Request, db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT * FROM campaigns WHERE slug = ? AND published = 1", (slug,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That fund is not open.")

    enforce(
        request,
        "pledge-10m",
        5,
        600,
        "That is several gifts in a short time. Wait a few minutes and try again.",
        global_limit=30,
    )
    if payload.website.strip():
        # A filled honeypot is a bot: answer as if it worked and store nothing.
        return {
            "pledge": {"id": 0, "name": "Guest", "amount_cents": 0, "created_at": utcnow()},
            "campaign": campaign_dict(db, row),
        }

    viewer = optional_member(request)
    name = payload.name.strip() or (viewer["name"] if viewer else "")
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Tell us who is giving.")
    email = payload.email.strip()
    if email and ("@" not in email or "." not in email.split("@")[-1]):
        raise HTTPException(status_code=400, detail="That email address does not look right.")

    cents = int(round(payload.amount * 100))
    if cents < 100:
        raise HTTPException(status_code=400, detail="The smallest gift is 1.00.")

    cursor = db.execute(
        "INSERT INTO pledges (campaign_id, member_id, name, email, amount_cents, note, "
        "status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pledged', ?)",
        (row["id"], viewer["id"] if viewer else None, name, email, cents,
         payload.note.strip(), utcnow()),
    )
    db.commit()
    return {
        "pledge": {
            "id": cursor.lastrowid,
            "name": name,
            "amount_cents": cents,
            "created_at": utcnow(),
        },
        "campaign": campaign_dict(db, row),
    }


@router.post("/campaigns/{slug}/checkout")
def campaign_checkout(
    slug: str, payload: PledgeIn, request: Request, db=Depends(get_db)
) -> dict:
    row = db.execute(
        "SELECT * FROM campaigns WHERE slug = ? AND published = 1", (slug,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That fund is not open.")
    if not stripe_configured():
        raise HTTPException(
            status_code=503,
            detail="Card giving is not open yet. Use the pledge form and the ministry will follow up.",
        )
    enforce(
        request,
        "checkout-10m",
        5,
        600,
        "That is several checkout attempts in a short time. Wait a few minutes.",
        global_limit=30,
    )
    if payload.website.strip():
        return {"url": "", "ok": True}

    viewer = optional_member(request)
    name = payload.name.strip() or (viewer["name"] if viewer else "")
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Tell us who is giving.")
    email = payload.email.strip()
    if email and ("@" not in email or "." not in email.split("@")[-1]):
        raise HTTPException(status_code=400, detail="That email address does not look right.")
    cents = int(round(payload.amount * 100))
    if cents < 100:
        raise HTTPException(status_code=400, detail="The smallest gift is $1.00.")

    cursor = db.execute(
        "INSERT INTO pledges (campaign_id, member_id, name, email, amount_cents, note, "
        "status, provider, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'stripe', ?)",
        (
            row["id"],
            viewer["id"] if viewer else None,
            name,
            email,
            cents,
            payload.note.strip(),
            utcnow(),
        ),
    )
    db.commit()
    url = create_donation_checkout(
        pledge_id=int(cursor.lastrowid),
        campaign_title=row["title"],
        amount_cents=cents,
        name=name,
        email=email,
        note=payload.note.strip(),
    )
    return {"url": url, "pledge_id": cursor.lastrowid}


@router.get("/gifts/me")
def my_gifts(member=Depends(current_member), db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT COUNT(*) AS c, COALESCE(SUM(amount_cents), 0) AS total, MAX(created_at) AS last "
        "FROM pledges WHERE member_id = ? AND status NOT IN ('cancelled', 'pending')",
        (member["id"],),
    ).fetchone()
    return {"count": row["c"], "total_cents": row["total"], "last_gift_at": row["last"] or ""}


# ------------------------------------------------------------------ ideas


class IdeaIn(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    body: str = Field(min_length=10, max_length=3000)
    name: str = Field("", max_length=80)
    email: str = Field("", max_length=200)
    website: str = Field("", max_length=200)


@router.get("/ideas")
def list_ideas(db=Depends(get_db)) -> dict:
    rows = db.execute(
        "SELECT id, title, body, status, created_at, "
        "COALESCE((SELECT m.name FROM members m WHERE m.id = ideas.member_id), ideas.name) AS author "
        "FROM ideas WHERE status IN ('planned', 'done') ORDER BY created_at DESC, id DESC LIMIT 100"
    ).fetchall()
    return {"ideas": [dict(row) for row in rows]}


@router.post("/ideas")
def add_idea(payload: IdeaIn, request: Request, db=Depends(get_db)) -> dict:
    enforce(
        request,
        "idea-1h",
        3,
        3600,
        "That is several ideas in a short time. Wait a little and try again.",
        global_limit=15,
    )
    if payload.website.strip():
        return {
            "idea": {
                "id": 0,
                "title": payload.title.strip(),
                "body": payload.body.strip(),
                "status": "new",
                "created_at": utcnow(),
                "author": payload.name.strip() or "A member",
            }
        }

    viewer = optional_member(request)
    name = payload.name.strip() or (viewer["name"] if viewer else "")
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Tell us who is writing.")
    email = payload.email.strip()
    cursor = db.execute(
        "INSERT INTO ideas (member_id, name, email, title, body, status, created_at) "
        "VALUES (?, ?, ?, ?, ?, 'new', ?)",
        (
            viewer["id"] if viewer else None,
            name,
            email,
            payload.title.strip(),
            payload.body.strip(),
            utcnow(),
        ),
    )
    db.commit()
    return {
        "idea": {
            "id": cursor.lastrowid,
            "title": payload.title.strip(),
            "body": payload.body.strip(),
            "status": "new",
            "created_at": utcnow(),
            "author": name,
        }
    }


@router.get("/videos/{slug}")
def teaching(slug: str, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT id, title, CASE WHEN slug = '' THEN 'teaching-' || id ELSE slug END AS slug, "
        "description, summary, url, speaker, category, created_at, body FROM videos "
        "WHERE published = 1 AND (slug = ? OR 'teaching-' || id = ?)",
        (slug, slug),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That teaching is not on the shelf.")
    more = db.execute(
        f"{TEACHING_SELECT} WHERE published = 1 AND id <> ? ORDER BY created_at DESC LIMIT 3",
        (row["id"],),
    ).fetchall()
    return {"video": dict(row), "more": [dict(item) for item in more]}
