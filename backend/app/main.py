"""Beyt Yisrael Ministries API entrypoint."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .admin_api import router as admin_router
from .community import router as community_router
from .courses import router as courses_router
from .db import MEDIA_DIR, init_db
from .learn import router as learn_router
from .library import router as library_router
from .payments import router as payments_router
from .public_api import router as public_router
from .seed import ensure_seeded

CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "BYM_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    ensure_seeded()
    yield


app = FastAPI(
    title="Beyt Yisrael Ministries API",
    description="Scripture, site content and administration for Beyt Yisrael Ministries.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(GZipMiddleware, minimum_size=700)

SAFE_METHODS = {"GET", "HEAD", "OPTIONS", "TRACE"}
PROTECTED_PREFIXES = ("/api/admin", "/api/community")


@app.middleware("http")
async def reject_cross_origin_writes(request: Request, call_next):
    """Refuse cookie-authenticated writes that come from another site.

    SameSite cookies already stop most cross-site form posts. This adds a
    second check for browsers that send an Origin header, while still allowing
    server-to-server calls that have no Origin.
    """
    if request.method in SAFE_METHODS or not request.url.path.startswith(PROTECTED_PREFIXES):
        return await call_next(request)

    origin = (request.headers.get("origin") or "").rstrip("/")
    if not origin:
        return await call_next(request)

    allowed = {item.rstrip("/") for item in CORS_ORIGINS}
    forwarded_host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    if forwarded_host:
        scheme = request.headers.get("x-forwarded-proto", "https").split(",")[0].strip()
        allowed.add(f"{scheme}://{forwarded_host}".rstrip("/"))

    if origin not in allowed:
        return JSONResponse({"detail": "This request came from an unrecognised origin."}, status_code=403)
    return await call_next(request)


CACHEABLE = (
    "/api/bible/",
    "/api/learn",
    "/api/library/",
    "/api/courses",
    "/api/settings",
    "/api/pages",
    "/api/calendar",
)


@app.middleware("http")
async def limit_contact_body(request: Request, call_next):
    """The public contact form never needs a large body; refuse one before parsing."""
    if request.method == "POST" and request.url.path.rstrip("/") == "/api/contact":
        raw_length = request.headers.get("content-length")
        if raw_length:
            try:
                length = int(raw_length)
            except ValueError:
                return JSONResponse({"detail": "Invalid request size."}, status_code=400)
            if length > 20_000:
                return JSONResponse({"detail": "That message is too large."}, status_code=413)
    return await call_next(request)


@app.middleware("http")
async def cache_public_reads(request: Request, call_next):
    """Public scripture, learning and library reads can sit in the browser cache."""
    response = await call_next(request)
    if request.method == "GET" and response.status_code == 200:
        if request.url.path.startswith(CACHEABLE):
            response.headers.setdefault(
                "Cache-Control", "public, max-age=120, stale-while-revalidate=600"
            )
    return response


app.include_router(public_router)
app.include_router(community_router)
app.include_router(learn_router)
app.include_router(library_router)
app.include_router(courses_router)
app.include_router(payments_router)
app.include_router(admin_router)
app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")
