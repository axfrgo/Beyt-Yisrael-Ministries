"""Database-backed rate limits.

The counters live in the database so a restart, a second API worker or a
redeploy does not reset them. Each counter is a fixed window: the first hit in
the window starts it, later hits increment it, and a hit after the window ends
starts a new window.
"""

from __future__ import annotations

import time

from fastapi import HTTPException, Request

from .db import connect


def client_ip(request: Request) -> str:
    # X-Forwarded-For is not trusted: a public client can set it and walk past
    # every limit. Behind a proxy this becomes the proxy address, which only
    # makes the per-connection limit stricter, while site-wide caps still
    # protect the records.
    return request.client.host if request.client else "unknown"


def _value(row, index: int = 0):
    if row is None:
        return None
    try:
        return row[index]
    except (KeyError, IndexError, TypeError):
        return None


def _increment(key: str, window: int) -> int:
    """Atomically add a hit and return the count for the active window."""
    now = int(time.time())
    cutoff = now - window
    conn = connect()
    try:
        conn.execute(
            "INSERT INTO rate_limits (key, window_start, hits) VALUES (?, ?, 1) "
            "ON CONFLICT(key) DO UPDATE SET "
            "hits = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.hits + 1 END, "
            "window_start = CASE WHEN rate_limits.window_start <= ? THEN ? "
            "ELSE rate_limits.window_start END",
            (key, now, cutoff, cutoff, now),
        )
        row = conn.execute(
            "SELECT hits FROM rate_limits WHERE key = ?", (key,)
        ).fetchone()
        hits = int(_value(row) or 0)
        # Keep the table from growing forever without a separate cron job.
        conn.execute("DELETE FROM rate_limits WHERE window_start < ?", (now - 86_400,))
        conn.commit()
        return hits
    finally:
        conn.close()


def limited(key: str, limit: int, window: int) -> bool:
    """Record a hit and say whether this key has now gone over its limit."""
    return _increment(key, window) > limit


def count_hits(key: str, window: int) -> int:
    """Read a counter without adding a hit."""
    now = int(time.time())
    conn = connect()
    try:
        row = conn.execute(
            "SELECT hits FROM rate_limits WHERE key = ? AND window_start > ?",
            (key, now - window),
        ).fetchone()
        return int(_value(row) or 0)
    finally:
        conn.close()


def bump_hit(key: str, window: int) -> int:
    """Add one hit and return the new count."""
    return _increment(key, window)


def clear_hits(key: str) -> None:
    conn = connect()
    try:
        conn.execute("DELETE FROM rate_limits WHERE key = ?", (key,))
        conn.commit()
    finally:
        conn.close()


def enforce(
    request: Request,
    bucket: str,
    limit: int,
    window: int,
    message: str,
    global_limit: int | None = None,
) -> None:
    if limited(f"{bucket}:{client_ip(request)}", limit, window) or (
        global_limit is not None and limited(f"{bucket}:site", global_limit, window)
    ):
        raise HTTPException(
            status_code=429,
            detail=message,
            headers={"Retry-After": str(window)},
        )
