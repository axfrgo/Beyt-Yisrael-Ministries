"""A small in-memory limiter for the public forms.

It stops a stranger from filling the admin with fake pledges or ideas. Two
layers are used: a limit per connection, and a small site-wide cap so a bot that
changes its address still cannot flood the records. The counters live in memory
for one process; if the API is ever run with several workers, move them into the
database.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

_LOCK = threading.Lock()
_HITS: dict[str, deque[float]] = defaultdict(deque)


def client_ip(request: Request) -> str:
    # X-Forwarded-For is not trusted: a public client can set it and walk past
    # every limit. Behind a proxy this becomes the proxy address, which only
    # makes the per-connection limit stricter, while the site-wide cap below
    # still protects the records.
    return request.client.host if request.client else "unknown"


def limited(key: str, limit: int, window: int) -> bool:
    """Record a hit and say whether this key has now gone over its limit."""
    now = time.monotonic()
    with _LOCK:
        bucket = _HITS.setdefault(key, deque())
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= limit:
            return True
        bucket.append(now)
        if len(_HITS) > 5000:
            for stale in [name for name, hits in _HITS.items() if not hits]:
                _HITS.pop(stale, None)
        return False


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
