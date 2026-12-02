"""Seed the database with scripture, ministry pages, media and settings."""

from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
from collections.abc import Iterable
from pathlib import Path

from PIL import Image

from .auth import hash_password
from . import scripture
from .bible import lookup_reference, slugify
from .db import DATA_DIR, MEDIA_DIR, SEED_ASSETS_DIR, connect, init_db, is_postgres, utcnow

DEFAULT_ADMIN_EMAIL = os.environ.get("BYM_ADMIN_EMAIL", "admin@beytyisrael.org")
DEFAULT_ADMIN_PASSWORD = os.environ.get("BYM_ADMIN_PASSWORD", "").strip()
DEFAULT_MEMBER_EMAIL = os.environ.get("BYM_MEMBER_EMAIL", "community@beytyisrael.org")
DEFAULT_MEMBER_PASSWORD = os.environ.get("BYM_MEMBER_PASSWORD", "").strip()

SEED_MEDIA = [
    ("bym-emblem.jpg", "bym-emblem.jpg", "Beyt Yisrael Ministries emblem"),
    ("hero-hills.jpg", "hero-hills.jpg", "Olive trees on the hills of Jerusalem at dusk"),
    ("about-bible.jpg", "about-bible.jpg", "An open Bible on a wooden table"),
    ("parchment.jpg", "parchment.jpg", "Candlelight across parchment pages"),
]

SETTINGS: dict[str, dict] = {
    "brand": {
        "name": "Beyt Yisrael Ministries",
        "short_name": "Beyt Yisrael",
        "tagline": "A house of Scripture, prayer, and covenant faithfulness.",
        "logo_url": "/media/bym-emblem.jpg",
        "footer_scripture": {
            "text": "And many people shall go and say, Come ye, and let us go up to the mountain of YHWH, to the house of the Elohim of Ya'aqov; and he will teach us of his ways, and we will walk in his paths.",
            "reference": "Yeshayahu 2:3",
        },
    },
    "theme": {
        "primary": "#171f36",
        "primary_dark": "#0f1424",
        "accent": "#b58b46",
        "accent_soft": "#ecdfc2",
        "paper": "#faf6ee",
        "ink": "#20242f",
    },
    "hero": {
        "image": "/media/hero-hills.jpg",
        "kicker": "Beyt Yisrael Ministries",
        "title": "Come and see the house of YHWH",
        "subtitle": "A community rooted in the whole counsel of Scripture, from Bereshit to Hitgalut, gathered around the Word, the Sabbath, and the appointed times of Elohim.",
        "primary_label": "Open the Scriptures",
        "primary_href": "/bible",
        "secondary_label": "Plan your visit",
        "secondary_href": "/contact",
    },
    "contact": {
        "email": "info@beytyisrael.org",
        "phone": "",
        "address": "Meeting location shared upon request.",
        "service_times": [
            "Shabbat Service, Saturdays, 10:30 AM",
            "Torah Study, Wednesdays, 7:00 PM",
            "Prayer & Intercession, Fridays, 6:30 PM",
        ],
    },
    "social": {"youtube": "", "facebook": "", "instagram": ""},
    "bible": {
        "translation_name": "Restored Names Edition",
        "translation_short": "RN",
        "note": "The public-domain King James text with the sacred names restored: YHWH for the tetragrammaton, and YAHUSHUAH for the Messiah. The Scriptures 2009 from the Institute for Scripture Research and Halleluyah Scriptures are copyrighted editions and are not bundled. A licensed electronic copy can be supplied as backend/data/scripture.json and will be seeded instead.",
    },
    "welcome": {
        "enabled": True,
        "new_text": (
            "Welcome to the house. Read the Scriptures, meet the community, and begin the "
            "aleph-bet whenever you are ready."
        ),
        "returning_text": (
            "Welcome back. The daily reading is waiting, the Hebrew game keeps your place, "
            "and the community has new posts."
        ),
    },
    "announcement": {"enabled": False, "text": "", "href": ""},
    "footer": {
        "blurb": "A house of Scripture, prayer, and covenant faithfulness, serving the household of Israel and the nations.",
        "copyright": "Beyt Yisrael Ministries. All rights reserved.",
    },
}


PAGES = [
    {
        "slug": "about",
        "title": "About Us",
        "nav_label": "About",
        "nav_order": 10,
        "summary": "Who we are, and why we gather.",
        "hero_kicker": "Our story",
        "hero_title": "A house built on the Word",
        "hero_subtitle": "Beyt Yisrael began with a small study and a large conviction: the Scriptures are one story, and the God of Israel has not changed.",
        "hero_image": "/media/about-bible.jpg",
        "blocks": [
            {
                "type": "heading",
                "data": {"eyebrow": "Who we are", "text": "A congregation of the Word", "level": 2},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "Beyt Yisrael Ministries, the House of Israel, began with a simple conviction: the Scriptures are one seamless story, and the God of Israel has not changed. What started as a small study in a living room has grown into a congregation that gathers weekly to pray, sing, and open the Word together.\n\nWe are not building a new tradition. We are returning to an old one, the faith once delivered to the saints, held in the hands of Israel's Scriptures and the testimony of YAHUSHUAH the Messiah.\n\nWe believe the house of God is a house of prayer for all people, and we work to make this a place where every person can belong before they believe, and grow after they do.",
                },
            },
            {
                "type": "image_text",
                "data": {
                    "eyebrow": "Our vision",
                    "heading": "Rooted in Scripture. Gathered in covenant.",
                    "body": "Our vision is a community that knows the Word deeply, keeps the Sabbath joyfully, and carries the hope of the Kingdom into everyday life. We teach the Scriptures in context, honour the covenant of Israel, and welcome the stranger and the sojourner among us.",
                    "url": "/media/about-bible.jpg",
                    "alt": "An open Bible on a wooden table",
                    "image_side": "left",
                    "button_label": "Our statement of faith",
                    "button_href": "/beliefs",
                },
            },
            {
                "type": "cards",
                "data": {
                    "eyebrow": "What we hold to",
                    "heading": "Four commitments that shape our life together",
                    "items": [
                        {
                            "title": "Scripture Alone",
                            "body": "The Word of God is our final authority and our daily bread, read in context, from beginning to end.",
                        },
                        {
                            "title": "Sabbath Rest",
                            "body": "The seventh day is a gift, a sign, and a weekly invitation to stop, worship, and remember.",
                        },
                        {
                            "title": "Covenant & Community",
                            "body": "We belong to one another. No one walks this road alone, and every table has room.",
                        },
                        {
                            "title": "The Coming Kingdom",
                            "body": "We live now in the light of the promise that the King is returning to make all things new.",
                        },
                    ],
                },
            },
            {
                "type": "quote",
                "data": {
                    "text": "And they continued stedfastly in the apostles' doctrine and fellowship, and in breaking of bread, and in prayers.",
                    "attribution": "Acts 2:42",
                },
            },
            {
                "type": "cta",
                "data": {
                    "heading": "Join us this Shabbat",
                    "body": "Doors open every Sabbath. Visitors are always welcome, no prior knowledge required, only a willing heart.",
                    "button_label": "Plan your visit",
                    "button_href": "/contact",
                    "image": "/media/parchment.jpg",
                },
            },
        ],
    },
    {
        "slug": "beliefs",
        "title": "Statement of Faith",
        "nav_label": "Beliefs",
        "nav_order": 20,
        "summary": "What we believe, in brief.",
        "hero_kicker": "Statement of faith",
        "hero_title": "One God. One Word. One people.",
        "hero_subtitle": "We hold to the faith once delivered to the saints, the Scriptures of Israel and the testimony of YAHUSHUAH the Messiah.",
        "hero_image": "/media/parchment.jpg",
        "blocks": [
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "These are the convictions we teach and by which we seek to live. They are not a substitute for the Scriptures themselves, they are a doorway into them. We hold them in charity, and we welcome those who are still working out their own understanding.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "I", "text": "The Scriptures", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe the Scriptures of Israel, the Law, the Prophets, and the Writings, together with the apostolic writings, are the inspired and trustworthy Word of God. They are our final authority for faith and practice, and they are to be read as a unified story that finds its centre in YAHUSHUAH the Messiah.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "II", "text": "One God", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe in one God, the Creator of heaven and earth, who revealed Himself to Israel as YHWH, the God of Abraham, Isaac, and Jacob. He is one, and His name is one. There is no other.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "III", "text": "YAHUSHUAH the Messiah", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe YAHUSHUAH is the promised Messiah of Israel, the Word made flesh, who lived a sinless life, died for the sins of the world, rose on the third day, and now reigns at the right hand of the Father. He is the Lamb of God and the Lion of Judah.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "IV", "text": "Torah & Covenant", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe the commandments of God are good, holy, and instructive for the life of the believer. Salvation is by grace through faith, never by works, and the redeemed are called to walk in the ways of their Father, taught by His Spirit.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "V", "text": "Sabbath & Appointed Times", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe the seventh-day Sabbath is a gift and a sign between God and His people, and that the feasts of the LORD are His appointed times, rehearsals of redemption that point to Messiah and to the world to come.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "VI", "text": "Israel & the Nations", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe God has not cast away His people Israel, and that through YAHUSHUAH both Jew and Gentile are brought near, made one new humanity, and joined to the commonwealth of Israel.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "VII", "text": "Salvation & Repentance", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe all have sinned and fall short of the glory of God; that repentance and faith in YAHUSHUAH bring forgiveness of sins and new life by the Holy Spirit; and that those who endure to the end will be saved.",
                },
            },
            {
                "type": "heading",
                "data": {"eyebrow": "VIII", "text": "Resurrection & Kingdom", "level": 3},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "We believe YAHUSHUAH will return to establish His kingdom on earth, raise the dead, judge the world in righteousness, and dwell with His people forever.",
                },
            },
            {
                "type": "scripture",
                "data": {
                    "reference": "Deuteronomy 6:4-5",
                    "text": "Hear, O Israel: YHWH our God is one YHWH: And thou shalt love YHWH thy God with all thine heart, and with all thy soul, and with all thy might.",
                    "note": "The Shema, the confession at the heart of our faith.",
                },
            },
        ],
    },
    {
        "slug": "contact",
        "title": "Visit Us",
        "nav_label": "Visit",
        "nav_order": 30,
        "summary": "Gatherings, directions and how to reach us.",
        "hero_kicker": "Visit",
        "hero_title": "There is a place for you here",
        "hero_subtitle": "We gather every Sabbath to worship, pray, and study the Word. Visitors are always welcome.",
        "hero_image": "/media/hero-hills.jpg",
        "blocks": [
            {
                "type": "heading",
                "data": {"eyebrow": "Come and see", "text": "Gather with us", "level": 2},
            },
            {
                "type": "rich_text",
                "data": {
                    "width": "narrow",
                    "body": "Whether you are local or passing through, you are welcome at our table. Write to us and someone from our team will respond within a few days.\n\nShabbat shalom.",
                },
            },
            {
                "type": "cards",
                "data": {
                    "eyebrow": "Weekly rhythm",
                    "heading": "When we meet",
                    "items": [
                        {
                            "title": "Shabbat Service",
                            "body": "Saturdays at 10:30 AM, worship, reading of the Torah and Prophets, and teaching from the Word.",
                        },
                        {
                            "title": "Torah Study",
                            "body": "Wednesdays at 7:00 PM, a verse-by-verse study through the weekly portion.",
                        },
                        {
                            "title": "Prayer & Intercession",
                            "body": "Fridays at 6:30 PM, a quiet hour of prayer for the congregation, Israel, and the nations.",
                        },
                    ],
                },
            },
            {
                "type": "cta",
                "data": {
                    "heading": "Let us know you are coming",
                    "body": "Send us a note and we will share directions, service times, and what to expect on your first visit.",
                    "button_label": "Email the ministry",
                    "button_href": "mailto:info@beytyisrael.org",
                    "image": "/media/about-bible.jpg",
                },
            },
        ],
    },
]


HOME_BLOCKS = [
    {
        "type": "heading",
        "data": {"eyebrow": "Beyt Yisrael Ministries", "text": "A house built on the Word", "level": 2},
    },
    {
        "type": "rich_text",
        "data": {
            "width": "narrow",
            "body": "Beyt Yisrael, the House of Israel, is a gathering of believers who love the whole counsel of Scripture. We read it as one book, from Bereshit to Hitgalut, and we seek to live it out in covenant faithfulness.\n\nWhether you are opening the Scriptures for the first time or have walked with them for decades, there is a place for you at our table. Come study, pray, and worship with us.",
        },
    },
    {
        "type": "cards",
        "data": {
            "eyebrow": "Our life together",
            "heading": "Where to begin",
            "items": [
                {
                    "title": "Open the Scriptures",
                    "body": "The complete Scriptures, free to read on any device, with a quiet and uncluttered reading experience.",
                    "href": "/bible",
                },
                {
                    "title": "Shabbat Gatherings",
                    "body": "We welcome the Sabbath weekly with prayer, praise, and the reading of the Word.",
                    "href": "/contact",
                },
                {
                    "title": "Teachings & Study",
                    "body": "Weekly study and teaching for every level of student, from first questions to deep waters.",
                    "href": "/about",
                },
                {
                    "title": "The Appointed Times",
                    "body": "We observe the feasts of the LORD as rehearsals of the promises of God.",
                    "href": "/beliefs",
                },
            ],
        },
    },
    {
        "type": "scripture",
        "data": {
            "reference": "Isaiah 56:7",
            "text": "Even them will I bring to my holy mountain, and make them joyful in my house of prayer: their burnt offerings and their sacrifices shall be accepted upon mine altar; for mine house shall be called an house of prayer for all people.",
            "note": "The verse painted above the door of our sanctuary.",
        },
    },
    {
        "type": "cta",
        "data": {
            "heading": "Come and worship with us",
            "body": "Doors open every Sabbath. Visitors are always welcome, no prior knowledge required, only a willing heart.",
            "button_label": "Plan your visit",
            "button_href": "/contact",
            "image": "/media/parchment.jpg",
        },
    },
]

DAILY_REFS = [
    ("Deuteronomy 6:4-5", "Begin the day with the confession of Israel."),
    ("Psalm 122:1", "The joy of going up to the house of the LORD."),
    ("Isaiah 56:7", "A house of prayer for all people."),
    ("John 3:16", "The love of God, given for the world."),
    ("Matthew 5:14-16", "Let your light shine before men."),
    ("Jeremiah 31:33", "The covenant written on the heart."),
]


def normalize_verse(text: str) -> str:
    text = text.replace("\u00a0", " ")
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r"\s{2,}", " ", text)
    return text.strip()


COPY_REVISION = 5
MINIMUM_VERSES = 30000

KJV_SOURCE = DATA_DIR / "bible_kjv.json"
LICENSED_SOURCE = DATA_DIR / "scripture.json"


def meta_get(conn: sqlite3.Connection, key: str, default: str | None = None) -> str | None:
    row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row["value"] if row is not None else default


def meta_set(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        "INSERT INTO meta (key, value, updated_at) VALUES (?, ?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        (key, str(value), utcnow()),
    )


def scripture_source() -> Path:
    """A licensed edition dropped in by the administrator wins over the bundled text."""
    return LICENSED_SOURCE if LICENSED_SOURCE.exists() else KJV_SOURCE


def seed_bible(conn: sqlite3.Connection) -> None:
    source = scripture_source()
    if not source.exists():
        raise RuntimeError(f"Missing scripture data at {source}")

    fingerprint = scripture.fingerprint(source)
    count = conn.execute("SELECT COUNT(*) AS c FROM bible_verses").fetchone()["c"]
    if count >= MINIMUM_VERSES and meta_get(conn, "bible.source_fingerprint") == fingerprint:
        return

    data = json.loads(source.read_text(encoding="utf-8"))
    conn.execute("DELETE FROM bible_verses")
    conn.execute("DELETE FROM bible_books")

    for index, book in enumerate(data):
        english = book["name"].strip()
        name = scripture.hebraic_name(english)
        book_id = index + 1
        conn.execute(
            "INSERT INTO bible_books (id, name, slug, abbrev, testament, position, chapter_count) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                book_id,
                name,
                slugify(english),
                book.get("abbrev"),
                "OT" if index < 39 else "NT",
                book_id,
                len(book["chapters"]),
            ),
        )
        rows: list[tuple[int, int, int, str]] = []
        for chapter_number, chapter in enumerate(book["chapters"], start=1):
            for verse_number, verse in enumerate(chapter, start=1):
                rows.append(
                    (book_id, chapter_number, verse_number, scripture.restore_names(normalize_verse(verse)))
                )
        conn.executemany(
            "INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (?, ?, ?, ?)", rows
        )

    if is_postgres(conn):
        # Explicit book ids were inserted, so move the identity sequence past them.
        conn.execute(
            "SELECT setval(pg_get_serial_sequence('bible_books', 'id'), "
            "(SELECT MAX(id) FROM bible_books))"
        )
    else:
        try:
            conn.execute(
                "CREATE VIRTUAL TABLE IF NOT EXISTS verse_fts "
                "USING fts5(text, content='bible_verses', content_rowid='id')"
            )
            conn.execute("INSERT INTO verse_fts(verse_fts) VALUES('rebuild')")
        except sqlite3.OperationalError:
            pass
    meta_set(conn, "bible.source_fingerprint", fingerprint)
    conn.commit()


def seed_media(conn: sqlite3.Connection) -> dict[str, str]:
    urls: dict[str, str] = {}
    for filename, asset_name, alt in SEED_MEDIA:
        source = SEED_ASSETS_DIR / asset_name
        target = MEDIA_DIR / filename
        if source.exists() and not target.exists():
            shutil.copyfile(source, target)
        if not target.exists():
            continue
        width = height = None
        try:
            with Image.open(target) as image:
                width, height = image.size
        except OSError:
            pass
        url = f"/media/{filename}"
        urls[filename] = url
        conn.execute(
            "INSERT INTO media (filename, original_name, url, alt, mime, width, height, size, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
            (
                filename,
                asset_name,
                url,
                alt,
                "image/jpeg",
                width,
                height,
                target.stat().st_size,
                utcnow(),
            ),
        )
    conn.commit()
    return urls


def seed_settings(conn: sqlite3.Connection) -> None:
    for key, value in SETTINGS.items():
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
            (key, json.dumps(value, ensure_ascii=False), utcnow()),
        )
    conn.commit()


def insert_page(conn: sqlite3.Connection, page: dict, blocks: Iterable[dict]) -> None:
    now = utcnow()
    cursor = conn.execute(
        "INSERT INTO pages (slug, title, nav_label, summary, hero_kicker, hero_title, hero_subtitle, "
        "hero_image, show_in_nav, nav_order, status, seo_title, seo_description, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            page["slug"],
            page["title"],
            page.get("nav_label"),
            page.get("summary"),
            page.get("hero_kicker"),
            page.get("hero_title"),
            page.get("hero_subtitle"),
            page.get("hero_image"),
            page.get("show_in_nav", 1),
            page.get("nav_order", 0),
            page.get("status", "published"),
            page.get("seo_title"),
            page.get("seo_description"),
            now,
            now,
        ),
    )
    page_id = cursor.lastrowid
    for position, block in enumerate(blocks):
        conn.execute(
            "INSERT INTO blocks (page_id, position, type, data, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (page_id, position, block["type"], json.dumps(block["data"], ensure_ascii=False), now, now),
        )


def seed_pages(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) AS c FROM pages").fetchone()["c"] > 0:
        return
    home = {
        "slug": "home",
        "title": "Home",
        "nav_label": None,
        "summary": "",
        "hero_kicker": "Beyt Yisrael Ministries",
        "hero_title": "",
        "hero_subtitle": "",
        "hero_image": "/media/hero-hills.jpg",
        "show_in_nav": 0,
        "nav_order": 0,
        "status": "published",
    }
    insert_page(conn, home, HOME_BLOCKS)
    for page in PAGES:
        insert_page(conn, page, page["blocks"])
    conn.commit()


def seed_daily(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) AS c FROM daily_verses").fetchone()["c"] > 0:
        return
    position = 0
    for reference, note in DAILY_REFS:
        try:
            result = lookup_reference(conn, reference)
        except Exception:
            continue
        conn.execute(
            "INSERT INTO daily_verses (reference, text, note, active, position, created_at) "
            "VALUES (?, ?, ?, 1, ?, ?)",
            (result["reference"], result["text"], scripture.restore_names(note), position, utcnow()),
        )
        position += 1
    conn.commit()


WEEKLY_GATHERINGS = [
    {
        "title": "Shabbat Service",
        "kind": "in_person",
        "description": "Worship, the reading of the Torah and the Prophets, and teaching from the Word.",
        "location": "Meeting location shared upon request.",
        "url": "",
        "starts_at": "2024-01-06T10:30",
        "ends_at": "2024-01-06T12:30",
        "recurrence": "weekly",
    },
    {
        "title": "Torah Study",
        "kind": "digital",
        "description": "A verse-by-verse study through the weekly portion. The join link is sent with the weekly announcement.",
        "location": "Online",
        "url": "",
        "starts_at": "2024-01-03T19:00",
        "ends_at": "2024-01-03T20:00",
        "recurrence": "weekly",
    },
    {
        "title": "Prayer & Intercession",
        "kind": "digital",
        "description": "A quiet hour of prayer for the congregation, Israel, and the nations. The join link is sent with the weekly announcement.",
        "location": "Online",
        "url": "",
        "starts_at": "2024-01-05T18:30",
        "ends_at": "2024-01-05T19:30",
        "recurrence": "weekly",
    },
]


def seed_events(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) AS c FROM events").fetchone()["c"] > 0:
        return
    now = utcnow()
    for event in WEEKLY_GATHERINGS:
        conn.execute(
            "INSERT INTO events (title, kind, description, location, url, starts_at, ends_at, "
            "recurrence, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)",
            (
                event["title"],
                event["kind"],
                event["description"],
                event["location"],
                event["url"],
                event["starts_at"],
                event["ends_at"],
                event["recurrence"],
                now,
                now,
            ),
        )
    conn.commit()


def seed_admin(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) AS c FROM admin_users").fetchone()["c"] > 0:
        return
    if not DEFAULT_ADMIN_PASSWORD:
        print("BYM_ADMIN_PASSWORD is not set; skipping the first admin account.")
        return
    conn.execute(
        "INSERT INTO admin_users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
        (
            DEFAULT_ADMIN_EMAIL,
            "Site Administrator",
            hash_password(DEFAULT_ADMIN_PASSWORD),
            "admin",
            utcnow(),
        ),
    )
    conn.commit()


def seed_community(conn: sqlite3.Connection) -> None:
    """A first public profile and welcome post, so the community is not empty."""
    if conn.execute("SELECT COUNT(*) AS c FROM members").fetchone()["c"] > 0:
        return
    if not DEFAULT_MEMBER_PASSWORD:
        print("BYM_MEMBER_PASSWORD is not set; skipping the first community account.")
        return
    now = utcnow()
    cursor = conn.execute(
        "INSERT INTO members (email, name, username, password_hash, bio, avatar, "
        "email_verified, created_at) VALUES (?, ?, ?, ?, ?, '', 1, ?)",
        (
            DEFAULT_MEMBER_EMAIL,
            "Beyt Yisrael Ministries",
            "beytyisrael",
            hash_password(DEFAULT_MEMBER_PASSWORD),
            "The ministry account. Announcements, teachings and gatherings from the house.",
            now,
        ),
    )
    conn.execute(
        "INSERT INTO member_posts (member_id, body, image, created_at) VALUES (?, ?, '', ?)",
        (
            cursor.lastrowid,
            "Shalom and welcome to the community. Introduce yourself, share a verse, and let "
            "us walk together in the covenant.",
            now,
        ),
    )
    conn.commit()


HEBREW_LETTERS_ASSET = SEED_ASSETS_DIR / "hebrew_letters.json"
CREATURES_ASSET = SEED_ASSETS_DIR / "creatures.json"
LIBRARY_BOOKS_ASSET = SEED_ASSETS_DIR / "library_books.json"


def seed_books(conn: sqlite3.Connection) -> None:
    """Chanoch (1 Enoch) and Yashar (Sefer HaYashar) on the book shelf."""
    if (
        conn.execute("SELECT COUNT(*) AS c FROM library_books").fetchone()["c"] > 0
        or not LIBRARY_BOOKS_ASSET.exists()
    ):
        return
    payload = json.loads(LIBRARY_BOOKS_ASSET.read_text(encoding="utf-8"))
    now = utcnow()
    for position, book in enumerate(payload.get("books", []), start=1):
        cursor = conn.execute(
            "INSERT INTO library_books (slug, title, subtitle, summary, source_url, position, "
            "created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                book.get("slug", "book"),
                book.get("title", "Untitled"),
                book.get("subtitle", ""),
                book.get("summary", ""),
                book.get("source_url", ""),
                position,
                now,
            ),
        )
        book_id = cursor.lastrowid
        for chapter in book.get("chapters", []):
            conn.execute(
                "INSERT INTO library_book_chapters (book_id, number, title, text) "
                "VALUES (?, ?, ?, ?)",
                (
                    book_id,
                    int(chapter.get("number") or 0),
                    chapter.get("title", ""),
                    chapter.get("text", ""),
                ),
            )
    conn.commit()


COURSES = [
    {
        "title": "Crisis Preparation",
        "level": "Foundation",
        "summary": (
            "What to do in the first hours: water, food, shelter, light, medicine and a plan "
            "for every household in the assembly."
        ),
        "body": (
            "A calm, practical course for the days when the ordinary systems are not there. "
            "Each lesson is a short video and a checklist you can act on the same day, and the "
            "last lesson is how the assembly checks on every household."
        ),
        "lessons": [
            ("Make a household plan", "Meeting points, contacts, and the papers you carry with you."),
            ("Water first", "How much to store, how to rotate it, and how to make water safe."),
            ("Food that keeps", "What to store, how much for your household, and how to rotate it."),
            ("Light, heat and power", "Backup light, warmth and charging when the grid is down."),
            ("First aid and medicine", "The kit, the training, and the medicines to keep on hand."),
            ("Community response", "How the assembly checks on every household and shares what it has."),
        ],
    },
    {
        "title": "Foundations of the Hebrew Faith",
        "level": "Foundation",
        "summary": (
            "The Sabbath, the appointed times, the names, prayer, and a daily walk through the "
            "Scriptures."
        ),
        "body": (
            "A first course for anyone new to the house. The lessons move from the Sabbath to the "
            "appointed times, from the names of the Father and the Son to prayer and reading the "
            "Scriptures every day."
        ),
        "lessons": [
            ("The Sabbath", "Why the seventh day is set apart, and how the house keeps it."),
            ("The appointed times", "The feasts of YHWH through the year and what each one teaches."),
            ("The names", "YHWH and YAHUSHUAH, and why the names are restored in our reading."),
            ("Reading the Scriptures daily", "A simple habit through Bereshit to Hitgalut."),
            ("Prayer and the house", "Praying alone, praying together, and ordering the household."),
        ],
    },
]


def seed_courses(conn: sqlite3.Connection) -> None:
    if conn.execute("SELECT COUNT(*) AS c FROM courses").fetchone()["c"] > 0:
        return
    now = utcnow()
    for position, course in enumerate(COURSES, start=1):
        cursor = conn.execute(
            "INSERT INTO courses (slug, title, summary, body, level, published, position, "
            "created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)",
            (
                slugify(course["title"]),
                course["title"],
                course["summary"],
                course["body"],
                course["level"],
                position,
                now,
                now,
            ),
        )
        for lesson_position, (title, description) in enumerate(course["lessons"], start=1):
            conn.execute(
                "INSERT INTO course_lessons (course_id, title, description, url, position, "
                "created_at) VALUES (?, ?, ?, '', ?, ?)",
                (cursor.lastrowid, title, description, lesson_position, now),
            )
    conn.commit()


CAMPAIGNS = [
    {
        "title": "Building up the congregation",
        "kind": "project",
        "goal": 25000,
        "summary": "The everyday costs of the house: repairs, seating, sound and the work that keeps the doors open.",
        "body": (
            "The house is built by the people who love it. This fund carries the ordinary work, "
            "from repairs and seating to the sound and the small things nobody sees. Every gift "
            "is recorded here and reported to the assembly."
        ),
    },
    {
        "title": "Shabbat and Regalim offerings",
        "kind": "offering",
        "goal": 0,
        "summary": "The Sabbath offering and the three times of the year, when the males appear before YHWH.",
        "body": (
            "Three times in the year the men of the house come before YHWH: at Matsot, at Shavuot "
            "and at Sukkot. This fund receives the Sabbath and feast offerings, and the freewill "
            "gifts brought with them. Give according to what YHWH has given you, with a willing heart."
        ),
    },
    {
        "title": "Community care fund",
        "kind": "fundraiser",
        "goal": 8000,
        "summary": "Groceries, medicine, rent and travel for households in the assembly who are in need.",
        "body": (
            "When one household is in trouble, the whole house feels it. This fund is kept for "
            "groceries, medicine, rent and travel, and it is given quietly, without making anyone "
            "ashamed. The elders decide together how it is used."
        ),
    },
    {
        "title": "Community projects",
        "kind": "project",
        "goal": 15000,
        "summary": "Tools, materials and labour for the projects the community chooses together.",
        "body": (
            "A garden, a youth room, a kitchen that can feed the house on the feasts. The community "
            "brings the ideas, and this fund carries the materials and the labour. Bring your idea "
            "on the ideas page and help choose what is built next."
        ),
    },
    {
        "title": "Community mobile application",
        "kind": "project",
        "goal": 75000,
        "summary": (
            "A downloadable community app for the devices we use every day, built to keep the "
            "Scriptures, gatherings and community close when the internet is not."
        ),
        "body": (
            "The house should not disappear when the connection does. This fund covers the first "
            "release of a downloadable application for phones and tablets that holds the Scriptures, "
            "the daily reading, gatherings and community posts on the device, then syncs with the "
            "website whenever a connection is available again.\n\n"
            "The $75,000 target covers product design and the offline data model ($9,000), the iOS "
            "and Android app ($36,000), backend sync and security ($15,000), testing, accessibility "
            "and store submission ($8,000), and launch contingency ($7,000). Routine upkeep after "
            "launch is held in a separate monthly fund. This is a building fund for the app, not a "
            "finished product yet."
        ),
    },
    {
        "title": "Mobile app maintenance and upkeep",
        "kind": "fundraiser",
        "goal": 15000,
        "summary": (
            "The first year of hosting, store fees, security updates and routine care for the "
            "community app, at $1,250 a month."
        ),
        "body": (
            "An app is not finished when it reaches the store. This fund covers the first year of "
            "care at $1,250 a month, or $15,000 for twelve months.\n\n"
            "The monthly budget includes hosting, backups and database storage ($250), monitoring "
            "and security ($150), operating system updates and store compliance ($550), member "
            "support and small fixes ($250), and Apple and Google developer fees ($50). It does not "
            "include major new features, which would be quoted separately. Gifts are recorded as "
            "pledges; this page does not create an automatic monthly charge."
        ),
    },
    {
        "title": "Community market upkeep",
        "kind": "fundraiser",
        "goal": 0,
        "summary": (
            "The monthly gifts and 5% sale contributions that keep the community market running."
        ),
        "body": (
            "The market belongs to the house. A seller may support it with a monthly gift of $3 "
            "to $5, or with 5% of each recorded sale. This fund receives those gifts and the "
            "market's share of sales; it covers hosting, payment processing and the quiet work of "
            "keeping the stalls open. Gifts are recorded as pledges until the ministry confirms "
            "how they were sent."
        ),
    },
]


def insert_campaign(conn: sqlite3.Connection, campaign: dict, position: int, now: str) -> None:
    conn.execute(
        "INSERT INTO campaigns (slug, title, kind, summary, body, goal_cents, currency, "
        "closes_on, published, position, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, 'USD', '', 1, ?, ?, ?)",
        (
            slugify(campaign["title"]),
            campaign["title"],
            campaign["kind"],
            campaign["summary"],
            campaign["body"],
            int(campaign["goal"] * 100),
            position,
            now,
            now,
        ),
    )


def seed_campaigns(conn: sqlite3.Connection) -> None:
    """Seed the funds once, then add the mobile-app fund without resurrecting deleted edits."""
    now = utcnow()
    count = conn.execute("SELECT COUNT(*) AS c FROM campaigns").fetchone()["c"]
    revision = int(meta_get(conn, "campaigns.seed_revision", "0") or 0)

    if count == 0:
        for position, campaign in enumerate(CAMPAIGNS, start=1):
            insert_campaign(conn, campaign, position, now)
        meta_set(conn, "campaigns.seed_revision", "4")
        conn.commit()
        return

    mobile = next((campaign for campaign in CAMPAIGNS if campaign["title"] == "Community mobile application"), None)
    if revision < 2:
        if mobile and not conn.execute(
            "SELECT 1 FROM campaigns WHERE slug = ?", (slugify(mobile["title"]),)
        ).fetchone():
            insert_campaign(conn, mobile, count + 1, now)
        meta_set(conn, "campaigns.seed_revision", "2")
        conn.commit()

    if revision < 3:
        # Apply the public $75,000 target only if the fund has not been priced by an administrator.
        if mobile:
            existing = conn.execute(
                "SELECT id, goal_cents FROM campaigns WHERE slug = ?", (slugify(mobile["title"]),)
            ).fetchone()
            if existing and existing["goal_cents"] == 0:
                conn.execute(
                    "UPDATE campaigns SET goal_cents = ?, summary = ?, body = ?, updated_at = ? WHERE id = ?",
                    (
                        int(mobile["goal"] * 100),
                        mobile["summary"],
                        mobile["body"],
                        now,
                        existing["id"],
                    ),
                )

        upkeep = next(
            (campaign for campaign in CAMPAIGNS if campaign["title"] == "Mobile app maintenance and upkeep"),
            None,
        )
        if upkeep and not conn.execute(
            "SELECT 1 FROM campaigns WHERE slug = ?", (slugify(upkeep["title"]),)
        ).fetchone():
            insert_campaign(conn, upkeep, count + 1, now)
        meta_set(conn, "campaigns.seed_revision", "3")
        conn.commit()

    if revision < 4:
        market = next(
            (campaign for campaign in CAMPAIGNS if campaign["title"] == "Community market upkeep"),
            None,
        )
        if market and not conn.execute(
            "SELECT 1 FROM campaigns WHERE slug = ?", (slugify(market["title"]),)
        ).fetchone():
            insert_campaign(conn, market, count + 1, now)
        meta_set(conn, "campaigns.seed_revision", "4")
        conn.commit()

    if revision < 5:
        conn.execute(
            "UPDATE campaigns SET body = replace(body, ?, ?), updated_at = ? "
            "WHERE slug = 'community-market-upkeep'",
            ("monthly gift of $1 or more", "monthly gift of $3 to $5", now),
        )
        meta_set(conn, "campaigns.seed_revision", "5")
        conn.commit()


def seed_learning(conn: sqlite3.Connection) -> None:
    """The EMET study library: the aleph-bet and the creature records."""
    if (
        conn.execute("SELECT COUNT(*) AS c FROM hebrew_letters").fetchone()["c"] == 0
        and HEBREW_LETTERS_ASSET.exists()
    ):
        letters = json.loads(HEBREW_LETTERS_ASSET.read_text(encoding="utf-8"))
        for position, letter in enumerate(letters, start=1):
            conn.execute(
                "INSERT INTO hebrew_letters (position, modern, paleo, name, translit, sound, cue, "
                "word, word_translit, meaning, wiki_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    position,
                    letter.get("modern", ""),
                    letter.get("paleo", ""),
                    letter.get("name", ""),
                    letter.get("trans", ""),
                    letter.get("sound", ""),
                    letter.get("cue", ""),
                    letter.get("word", ""),
                    letter.get("word_trans", ""),
                    letter.get("meaning", ""),
                    letter.get("wiki_url", ""),
                ),
            )

    if (
        conn.execute("SELECT COUNT(*) AS c FROM creatures").fetchone()["c"] == 0
        and CREATURES_ASSET.exists()
    ):
        creatures = json.loads(CREATURES_ASSET.read_text(encoding="utf-8"))
        for creature in creatures:
            conn.execute(
                "INSERT INTO creatures (source_id, name, verdict, domain, group_name, reason, "
                "torah, science, confidence, wiki_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    int(creature.get("id") or 0),
                    creature.get("name", ""),
                    creature.get("verdict", "unresolved"),
                    creature.get("domain", "other"),
                    creature.get("group", ""),
                    creature.get("reason", ""),
                    creature.get("torah", ""),
                    creature.get("science", ""),
                    creature.get("confidence", ""),
                    creature.get("wiki", ""),
                ),
            )
    conn.commit()


_COPY_FIXES = (
    ("Acts 2:42, KJV", "Acts 2:42"),
    ("Genesis to Revelation", "Bereshit to Hitgalut"),
)


def _renamed(value):
    if isinstance(value, str):
        for old, new in _COPY_FIXES:
            value = value.replace(old, new)
        return scripture.restore_names(scripture.tidy_dashes(value))
    if isinstance(value, list):
        return [_renamed(item) for item in value]
    if isinstance(value, dict):
        result = {key: _renamed(item) for key, item in value.items()}
        if isinstance(result.get("reference"), str):
            result["reference"] = scripture.hebraic_reference(result["reference"])
        return result
    return value


def migrate_copy(conn: sqlite3.Connection) -> None:
    """One-time rewrite of the seeded copy into the sacred names (revision 2)."""
    try:
        revision = int(meta_get(conn, "site.copy_revision", "0") or 0)
    except ValueError:
        revision = 0
    if revision >= COPY_REVISION:
        return

    for row in conn.execute("SELECT key, value FROM settings").fetchall():
        try:
            value = json.loads(row["value"])
        except json.JSONDecodeError:
            continue
        renamed = _renamed(value)
        try:
            footer = renamed["brand"]["footer_scripture"]
            footer["reference"] = scripture.hebraic_reference(footer.get("reference", ""))
        except (KeyError, TypeError, AttributeError):
            pass
        if renamed == value:
            continue
        conn.execute(
            "UPDATE settings SET value = ?, updated_at = ? WHERE key = ?",
            (json.dumps(renamed, ensure_ascii=False), utcnow(), row["key"]),
        )

    # The translation label names the bundled text, not administrator copy.
    conn.execute(
        "UPDATE settings SET value = ?, updated_at = ? WHERE key = 'bible'",
        (json.dumps(SETTINGS["bible"], ensure_ascii=False), utcnow()),
    )

    for row in conn.execute("SELECT id, data FROM blocks").fetchall():
        try:
            data = json.loads(row["data"] or "{}")
        except json.JSONDecodeError:
            continue
        renamed = _renamed(data)
        if renamed == data:
            continue
        conn.execute(
            "UPDATE blocks SET data = ?, updated_at = ? WHERE id = ?",
            (json.dumps(renamed, ensure_ascii=False), utcnow(), row["id"]),
        )

    for row in conn.execute("SELECT id, reference FROM daily_verses").fetchall():
        try:
            result = lookup_reference(conn, row["reference"])
        except Exception:
            continue
        conn.execute(
            "UPDATE daily_verses SET reference = ?, text = ? WHERE id = ?",
            (result["reference"], result["text"], row["id"]),
        )

    # Every verse now carries the restored names (revision 4).
    if revision < 4:
        rows = conn.execute("SELECT id, text FROM bible_verses").fetchall()
        conn.executemany(
            "UPDATE bible_verses SET text = ? WHERE id = ?",
            (
                (scripture.tidy_dashes(scripture.restore_names(row["text"])), row["id"])
                for row in rows
            ),
        )

    meta_set(conn, "site.copy_revision", str(COPY_REVISION))
    conn.commit()


def ensure_seeded() -> None:
    init_db()
    conn = connect()
    try:
        seed_bible(conn)
        seed_media(conn)
        seed_settings(conn)
        seed_pages(conn)
        seed_daily(conn)
        seed_admin(conn)
        seed_events(conn)
        seed_community(conn)
        seed_learning(conn)
        seed_books(conn)
        seed_courses(conn)
        seed_campaigns(conn)
        migrate_copy(conn)
    finally:
        conn.close()


if __name__ == "__main__":
    ensure_seeded()
    conn = connect()
    try:
        print("Books:", conn.execute("SELECT COUNT(*) AS c FROM bible_books").fetchone()["c"])
        print("Verses:", conn.execute("SELECT COUNT(*) AS c FROM bible_verses").fetchone()["c"])
        print("Pages:", conn.execute("SELECT COUNT(*) AS c FROM pages").fetchone()["c"])
        print("Admin login:", DEFAULT_ADMIN_EMAIL)
    finally:
        conn.close()
