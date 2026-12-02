"""Storage for the Beyt Yisrael Ministries site.

The production database is Supabase Postgres. SQLite stays available as a
zero-setup local fallback for development and isolated tests. The small
compatibility layer below lets the existing routes use one SQL style: ``?``
parameters and cursor-style reads.
"""

from __future__ import annotations

import os
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .env import load_local_env

load_local_env()

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("BYM_DATA_DIR") or (BASE_DIR / "data"))
MEDIA_DIR = Path(os.environ.get("BYM_MEDIA_DIR") or (BASE_DIR / "media"))
SEED_ASSETS_DIR = BASE_DIR / "seed_assets"

DATA_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = (os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL") or "").strip()
DB_PATH = Path(os.environ.get("BYM_DB_PATH") or (DATA_DIR / "site.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS admin_users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'admin',
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS meta (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS pages (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    slug            TEXT NOT NULL UNIQUE,
    title           TEXT NOT NULL,
    nav_label       TEXT,
    summary         TEXT,
    hero_kicker     TEXT,
    hero_title      TEXT,
    hero_subtitle   TEXT,
    hero_image      TEXT,
    show_in_nav     INTEGER NOT NULL DEFAULT 1,
    nav_order       INTEGER NOT NULL DEFAULT 0,
    status          TEXT NOT NULL DEFAULT 'published',
    seo_title       TEXT,
    seo_description TEXT,
    created_at      TEXT,
    updated_at      TEXT
);

CREATE TABLE IF NOT EXISTS blocks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id    INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    position   INTEGER NOT NULL DEFAULT 0,
    type       TEXT NOT NULL,
    data       TEXT NOT NULL DEFAULT '{}',
    created_at TEXT,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_blocks_page ON blocks(page_id, position);

CREATE TABLE IF NOT EXISTS media (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    filename      TEXT NOT NULL UNIQUE,
    original_name TEXT,
    url           TEXT NOT NULL,
    alt           TEXT NOT NULL DEFAULT '',
    mime          TEXT,
    width         INTEGER,
    height        INTEGER,
    size          INTEGER,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bible_books (
    id            INTEGER PRIMARY KEY,
    name          TEXT NOT NULL,
    slug          TEXT NOT NULL UNIQUE,
    abbrev        TEXT,
    testament     TEXT NOT NULL,
    position      INTEGER NOT NULL,
    chapter_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bible_verses (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES bible_books(id),
    chapter INTEGER NOT NULL,
    verse   INTEGER NOT NULL,
    text    TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_verse_ref ON bible_verses(book_id, chapter, verse);
CREATE INDEX IF NOT EXISTS idx_verse_chapter ON bible_verses(book_id, chapter);

CREATE TABLE IF NOT EXISTS events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    kind        TEXT NOT NULL DEFAULT 'in_person',
    description TEXT NOT NULL DEFAULT '',
    location    TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    starts_at   TEXT NOT NULL,
    ends_at     TEXT,
    recurrence  TEXT NOT NULL DEFAULT 'once',
    published   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT,
    updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_start ON events(starts_at);

CREATE TABLE IF NOT EXISTS daily_verses (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    reference  TEXT NOT NULL,
    text       TEXT NOT NULL,
    note       TEXT,
    active     INTEGER NOT NULL DEFAULT 1,
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    bio           TEXT NOT NULL DEFAULT '',
    avatar        TEXT NOT NULL DEFAULT '',
    email_verified INTEGER NOT NULL DEFAULT 0,
    email_verification_token TEXT NOT NULL DEFAULT '',
    email_verification_sent_at TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
    key          TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    hits         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);

CREATE TABLE IF NOT EXISTS member_posts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    body       TEXT NOT NULL DEFAULT '',
    image      TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_member ON member_posts(member_id, created_at);

CREATE TABLE IF NOT EXISTS post_likes (
    post_id    INTEGER NOT NULL REFERENCES member_posts(id) ON DELETE CASCADE,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (post_id, member_id)
);

CREATE TABLE IF NOT EXISTS post_reposts (
    post_id    INTEGER NOT NULL REFERENCES member_posts(id) ON DELETE CASCADE,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (post_id, member_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id    INTEGER NOT NULL REFERENCES member_posts(id) ON DELETE CASCADE,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON post_comments(post_id, id);

CREATE TABLE IF NOT EXISTS follows (
    follower_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (follower_id, following_id)
);

CREATE TABLE IF NOT EXISTS videos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    slug        TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    summary     TEXT NOT NULL DEFAULT '',
    body        TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    speaker     TEXT NOT NULL DEFAULT '',
    category    TEXT NOT NULL DEFAULT 'Teaching',
    published   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL,
    updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_videos_created ON videos(created_at);

CREATE TABLE IF NOT EXISTS hebrew_letters (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    position      INTEGER NOT NULL,
    modern        TEXT NOT NULL,
    paleo         TEXT NOT NULL DEFAULT '',
    name          TEXT NOT NULL,
    translit      TEXT NOT NULL DEFAULT '',
    sound         TEXT NOT NULL DEFAULT '',
    cue           TEXT NOT NULL DEFAULT '',
    word          TEXT NOT NULL DEFAULT '',
    word_translit TEXT NOT NULL DEFAULT '',
    meaning       TEXT NOT NULL DEFAULT '',
    wiki_url      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS creatures (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id  INTEGER NOT NULL,
    name       TEXT NOT NULL,
    verdict    TEXT NOT NULL DEFAULT 'unresolved',
    domain     TEXT NOT NULL DEFAULT 'other',
    group_name TEXT NOT NULL DEFAULT '',
    reason     TEXT NOT NULL DEFAULT '',
    torah      TEXT NOT NULL DEFAULT '',
    science    TEXT NOT NULL DEFAULT '',
    confidence TEXT NOT NULL DEFAULT '',
    wiki_url   TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_creatures_name ON creatures(name);
CREATE INDEX IF NOT EXISTS idx_creatures_filters ON creatures(domain, verdict);

CREATE TABLE IF NOT EXISTS library_books (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    slug       TEXT NOT NULL UNIQUE,
    title      TEXT NOT NULL,
    subtitle   TEXT NOT NULL DEFAULT '',
    summary    TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_book_chapters (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
    number  INTEGER NOT NULL,
    title   TEXT NOT NULL DEFAULT '',
    text    TEXT NOT NULL,
    UNIQUE(book_id, number)
);
CREATE INDEX IF NOT EXISTS idx_book_chapters ON library_book_chapters(book_id, number);

CREATE TABLE IF NOT EXISTS courses (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    slug       TEXT NOT NULL UNIQUE,
    title      TEXT NOT NULL,
    summary    TEXT NOT NULL DEFAULT '',
    body       TEXT NOT NULL DEFAULT '',
    level      TEXT NOT NULL DEFAULT 'Foundation',
    published  INTEGER NOT NULL DEFAULT 1,
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS course_lessons (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_course_lessons ON course_lessons(course_id, position, id);

CREATE TABLE IF NOT EXISTS campaigns (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    slug       TEXT NOT NULL UNIQUE,
    title      TEXT NOT NULL,
    kind       TEXT NOT NULL DEFAULT 'project',
    summary    TEXT NOT NULL DEFAULT '',
    body       TEXT NOT NULL DEFAULT '',
    goal_cents INTEGER NOT NULL DEFAULT 0,
    currency   TEXT NOT NULL DEFAULT 'USD',
    closes_on  TEXT NOT NULL DEFAULT '',
    published  INTEGER NOT NULL DEFAULT 1,
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS pledges (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    member_id   INTEGER REFERENCES members(id) ON DELETE SET NULL,
    name        TEXT NOT NULL,
    email       TEXT NOT NULL DEFAULT '',
    amount_cents INTEGER NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pledged',
    provider    TEXT NOT NULL DEFAULT 'manual',
    provider_session_id TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pledges_campaign ON pledges(campaign_id, created_at);

CREATE TABLE IF NOT EXISTS ideas (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id  INTEGER REFERENCES members(id) ON DELETE SET NULL,
    name       TEXT NOT NULL DEFAULT '',
    email      TEXT NOT NULL DEFAULT '',
    title      TEXT NOT NULL,
    body       TEXT NOT NULL DEFAULT '',
    status     TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ideas_created ON ideas(created_at);

CREATE TABLE IF NOT EXISTS market_sellers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id    INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    bio          TEXT NOT NULL DEFAULT '',
    looking_for  TEXT NOT NULL DEFAULT '',
    location     TEXT NOT NULL DEFAULT '',
    contact      TEXT NOT NULL DEFAULT '',
    approved     INTEGER NOT NULL DEFAULT 0,
    fee_plan     TEXT NOT NULL DEFAULT 'royalty',
    monthly_amount_cents INTEGER NOT NULL DEFAULT 0,
    fee_status   TEXT NOT NULL DEFAULT 'active',
    fee_paid_through TEXT NOT NULL DEFAULT '',
    fee_started_at TEXT NOT NULL DEFAULT '',
    stripe_customer_id TEXT NOT NULL DEFAULT '',
    stripe_subscription_id TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL,
    updated_at   TEXT
);

CREATE TABLE IF NOT EXISTS market_listings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id   INTEGER NOT NULL REFERENCES market_sellers(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind        TEXT NOT NULL DEFAULT 'product',
    category    TEXT NOT NULL DEFAULT '',
    price_cents INTEGER NOT NULL DEFAULT 0,
    unit        TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'active',
    created_at  TEXT NOT NULL,
    updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_market_listings ON market_listings(status, created_at);

CREATE TABLE IF NOT EXISTS market_fees (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id         INTEGER NOT NULL REFERENCES market_sellers(id) ON DELETE CASCADE,
    kind              TEXT NOT NULL DEFAULT 'monthly',
    period            TEXT NOT NULL DEFAULT '',
    amount_cents      INTEGER NOT NULL,
    sale_amount_cents INTEGER NOT NULL DEFAULT 0,
    listing_id        INTEGER REFERENCES market_listings(id) ON DELETE SET NULL,
    status            TEXT NOT NULL DEFAULT 'due',
    note              TEXT NOT NULL DEFAULT '',
    provider          TEXT NOT NULL DEFAULT 'manual',
    provider_ref      TEXT NOT NULL DEFAULT '',
    created_at        TEXT NOT NULL,
    paid_at           TEXT
);
CREATE INDEX IF NOT EXISTS idx_market_fees_seller ON market_fees(seller_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_market_fees_monthly ON market_fees(seller_id, period) WHERE kind = 'monthly';

CREATE TABLE IF NOT EXISTS audio_creators (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id    INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    bio          TEXT NOT NULL DEFAULT '',
    approved     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT
);

CREATE TABLE IF NOT EXISTS community_audio (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    creator_id  INTEGER NOT NULL REFERENCES audio_creators(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind        TEXT NOT NULL DEFAULT 'teaching',
    category    TEXT NOT NULL DEFAULT '',
    audio_url   TEXT NOT NULL,
    cover_url   TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pending',
    plays       INTEGER NOT NULL DEFAULT 0,
    transcript  TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_community_audio ON community_audio(status, created_at);

CREATE TABLE IF NOT EXISTS activity_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id  INTEGER REFERENCES members(id) ON DELETE SET NULL,
    kind       TEXT NOT NULL,
    path       TEXT NOT NULL DEFAULT '',
    label      TEXT NOT NULL DEFAULT '',
    detail     TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_events(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_kind ON activity_events(kind, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_member ON activity_events(member_id, created_at);
"""

# The schema is written in SQLite's portable subset. These two rewrites are the
# only differences needed for Supabase Postgres. Inputs are lowercased before
# they reach the database, so case-insensitive text collation is not required.
POSTGRES_SCHEMA = (
    SCHEMA.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "BIGSERIAL PRIMARY KEY")
    .replace(" COLLATE NOCASE", "")
)

_TABLES_WITH_ID = {
    "admin_users",
    "pages",
    "blocks",
    "media",
    "bible_books",
    "bible_verses",
    "events",
    "daily_verses",
    "members",
    "member_posts",
    "post_comments",
    "videos",
    "hebrew_letters",
    "creatures",
    "library_books",
    "library_book_chapters",
    "courses",
    "course_lessons",
    "campaigns",
    "pledges",
    "ideas",
    "market_sellers",
    "market_listings",
    "market_fees",
    "audio_creators",
    "community_audio",
    "activity_events",
}

_INSERT_TABLE = re.compile(r"^\s*INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)", re.IGNORECASE)


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def is_postgres(conn: Any) -> bool:
    return getattr(conn, "dialect", "sqlite") == "postgres"


class PgRow(dict):
    """Rows that support both ``row["name"]`` and ``row[0]`` like sqlite3.Row."""

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)


def _pg_row_factory(cursor):
    names = [column.name for column in cursor.description or ()]

    def make_row(values):
        return PgRow(zip(names, values))

    return make_row


def _translate_placeholders(query: str) -> str:
    """Turn ``?`` placeholders into psycopg's ``%s`` without touching string literals."""
    out: list[str] = []
    quote: str | None = None
    index = 0
    while index < len(query):
        character = query[index]
        if quote:
            out.append(character)
            if character == quote:
                if index + 1 < len(query) and query[index + 1] == quote:
                    out.append(query[index + 1])
                    index += 1
                else:
                    quote = None
        elif character in ("'", '"'):
            quote = character
            out.append(character)
        elif character == "?":
            out.append("%s")
        else:
            out.append(character)
        index += 1
    return "".join(out)


class PgCursor:
    def __init__(self, cursor):
        self._cursor = cursor
        self.lastrowid = 0

    def execute(self, query: str, params: Any = None) -> "PgCursor":
        sql = _translate_placeholders(query)
        table_match = _INSERT_TABLE.match(sql)
        wants_id = (
            table_match is not None
            and table_match.group(1).lower() in _TABLES_WITH_ID
            and "returning" not in sql.lower()
        )
        if wants_id:
            sql = sql.rstrip().rstrip(";") + " RETURNING id"
        self._cursor.execute(sql, params)
        if wants_id:
            row = self._cursor.fetchone()
            if row is not None:
                self.lastrowid = row["id"] if isinstance(row, dict) else row[0]
        return self

    def executemany(self, query: str, rows) -> "PgCursor":
        self._cursor.executemany(_translate_placeholders(query), rows)
        return self

    def __iter__(self):
        return iter(self._cursor)

    def fetchone(self):
        return self._cursor.fetchone()

    def fetchall(self):
        return self._cursor.fetchall()

    def fetchmany(self, size: int | None = None):
        return self._cursor.fetchmany(size) if size else self._cursor.fetchmany()

    @property
    def rowcount(self) -> int:
        return self._cursor.rowcount

    def close(self) -> None:
        self._cursor.close()


class PgConnection:
    dialect = "postgres"

    def __init__(self, url: str):
        try:
            import psycopg
        except ImportError as error:  # pragma: no cover - configuration error
            raise RuntimeError(
                "Supabase is configured but psycopg is not installed. Run pip install -r requirements.txt."
            ) from error
        # Supabase's transaction pooler does not support prepared statements.
        self._conn = psycopg.connect(
            url,
            row_factory=_pg_row_factory,
            prepare_threshold=None,
            connect_timeout=15,
        )

    def execute(self, query: str, params: Any = None) -> PgCursor:
        return PgCursor(self._conn.cursor()).execute(query, params)

    def executemany(self, query: str, rows) -> PgCursor:
        return PgCursor(self._conn.cursor()).executemany(query, rows)

    def executescript(self, script: str) -> None:
        self._conn.cursor().execute(script)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def connect() -> Any:
    if DATABASE_URL:
        return PgConnection(DATABASE_URL)
    # check_same_thread=False is safe here: each request gets its own connection and
    # never shares it with another request (sync endpoints and async ones both use it).
    conn = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def _ensure_columns(conn: sqlite3.Connection, table: str, columns: list[tuple[str, str]]) -> None:
    existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
    for name, ddl in columns:
        if name not in existing:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")


def init_db() -> None:
    conn = connect()
    try:
        if is_postgres(conn):
            # Supabase migrations own the schema. Only bootstrap an empty database;
            # the runtime role deliberately has DML access, not ownership of tables.
            exists = conn.execute(
                "SELECT to_regclass('public.campaigns') AS name"
            ).fetchone()["name"]
            if not exists:
                conn.executescript(POSTGRES_SCHEMA)
                conn.commit()
            return

        conn.executescript(SCHEMA)
        # Tables created by an earlier release need the newer columns added in place.
        _ensure_columns(
            conn,
            "videos",
            [
                ("slug", "TEXT NOT NULL DEFAULT ''"),
                ("summary", "TEXT NOT NULL DEFAULT ''"),
                ("body", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_videos_slug ON videos(slug) WHERE slug <> ''"
        )
        _ensure_columns(
            conn,
            "community_audio",
            [
                ("plays", "INTEGER NOT NULL DEFAULT 0"),
                ("transcript", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        _ensure_columns(
            conn,
            "market_sellers",
            [
                ("fee_plan", "TEXT NOT NULL DEFAULT 'royalty'"),
                ("monthly_amount_cents", "INTEGER NOT NULL DEFAULT 0"),
                ("fee_status", "TEXT NOT NULL DEFAULT 'active'"),
                ("fee_paid_through", "TEXT NOT NULL DEFAULT ''"),
                ("fee_started_at", "TEXT NOT NULL DEFAULT ''"),
                ("stripe_customer_id", "TEXT NOT NULL DEFAULT ''"),
                ("stripe_subscription_id", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        _ensure_columns(
            conn,
            "members",
            [
                ("email_verified", "INTEGER NOT NULL DEFAULT 0"),
                ("email_verification_token", "TEXT NOT NULL DEFAULT ''"),
                ("email_verification_sent_at", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        _ensure_columns(
            conn,
            "pledges",
            [
                ("provider", "TEXT NOT NULL DEFAULT 'manual'"),
                ("provider_session_id", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        _ensure_columns(
            conn,
            "market_fees",
            [
                ("provider", "TEXT NOT NULL DEFAULT 'manual'"),
                ("provider_ref", "TEXT NOT NULL DEFAULT ''"),
            ],
        )
        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_market_fees_monthly "
            "ON market_fees(seller_id, period) WHERE kind = 'monthly'"
        )
        conn.commit()
    finally:
        conn.close()


def row_to_dict(row) -> dict | None:
    return dict(row) if row is not None else None


def fetch_settings(conn: sqlite3.Connection) -> dict:
    import json

    out: dict = {}
    for row in conn.execute("SELECT key, value FROM settings"):
        try:
            out[row["key"]] = json.loads(row["value"])
        except json.JSONDecodeError:
            out[row["key"]] = row["value"]
    return out
