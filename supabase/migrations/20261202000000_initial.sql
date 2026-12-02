CREATE TABLE IF NOT EXISTS admin_users (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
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
    id              BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
    page_id    INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    position   INTEGER NOT NULL DEFAULT 0,
    type       TEXT NOT NULL,
    data       TEXT NOT NULL DEFAULT '{}',
    created_at TEXT,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_blocks_page ON blocks(page_id, position);

CREATE TABLE IF NOT EXISTS media (
    id            BIGSERIAL PRIMARY KEY,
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
    id      BIGSERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL REFERENCES bible_books(id),
    chapter INTEGER NOT NULL,
    verse   INTEGER NOT NULL,
    text    TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_verse_ref ON bible_verses(book_id, chapter, verse);
CREATE INDEX IF NOT EXISTS idx_verse_chapter ON bible_verses(book_id, chapter);

CREATE TABLE IF NOT EXISTS events (
    id          BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
    reference  TEXT NOT NULL,
    text       TEXT NOT NULL,
    note       TEXT,
    active     INTEGER NOT NULL DEFAULT 1,
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    bio           TEXT NOT NULL DEFAULT '',
    avatar        TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS member_posts (
    id         BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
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
    id          BIGSERIAL PRIMARY KEY,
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
    id            BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
    slug       TEXT NOT NULL UNIQUE,
    title      TEXT NOT NULL,
    subtitle   TEXT NOT NULL DEFAULT '',
    summary    TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    position   INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_book_chapters (
    id      BIGSERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
    number  INTEGER NOT NULL,
    title   TEXT NOT NULL DEFAULT '',
    text    TEXT NOT NULL,
    UNIQUE(book_id, number)
);
CREATE INDEX IF NOT EXISTS idx_book_chapters ON library_book_chapters(book_id, number);

CREATE TABLE IF NOT EXISTS courses (
    id         BIGSERIAL PRIMARY KEY,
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
    id          BIGSERIAL PRIMARY KEY,
    course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_course_lessons ON course_lessons(course_id, position, id);

CREATE TABLE IF NOT EXISTS campaigns (
    id         BIGSERIAL PRIMARY KEY,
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
    id          BIGSERIAL PRIMARY KEY,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    member_id   INTEGER REFERENCES members(id) ON DELETE SET NULL,
    name        TEXT NOT NULL,
    email       TEXT NOT NULL DEFAULT '',
    amount_cents INTEGER NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pledged',
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pledges_campaign ON pledges(campaign_id, created_at);

CREATE TABLE IF NOT EXISTS ideas (
    id         BIGSERIAL PRIMARY KEY,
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
    id           BIGSERIAL PRIMARY KEY,
    member_id    INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    bio          TEXT NOT NULL DEFAULT '',
    looking_for  TEXT NOT NULL DEFAULT '',
    location     TEXT NOT NULL DEFAULT '',
    contact      TEXT NOT NULL DEFAULT '',
    approved     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT
);

CREATE TABLE IF NOT EXISTS market_listings (
    id          BIGSERIAL PRIMARY KEY,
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

CREATE TABLE IF NOT EXISTS audio_creators (
    id           BIGSERIAL PRIMARY KEY,
    member_id    INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    bio          TEXT NOT NULL DEFAULT '',
    approved     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL,
    updated_at   TEXT
);

CREATE TABLE IF NOT EXISTS community_audio (
    id          BIGSERIAL PRIMARY KEY,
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
    id         BIGSERIAL PRIMARY KEY,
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
