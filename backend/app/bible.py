"""Scripture helpers: book lookup, reference parsing and full-text search."""

from __future__ import annotations

import re
import sqlite3

from fastapi import HTTPException

from .db import is_postgres
from .scripture import HEBRAIC_BOOK_NAMES, restore_names

ORDINALS = {
    "1st": "1",
    "first": "1",
    "2nd": "2",
    "second": "2",
    "3rd": "3",
    "third": "3",
    "i": "1",
    "ii": "2",
    "iii": "3",
}

ALIASES = {
    "psalm": "psalms",
    "songofsongs": "songofsolomon",
    "canticles": "songofsolomon",
    "revelations": "revelation",
    "apocalypse": "revelation",
    "deut": "deuteronomy",
    "josh": "joshua",
    "judg": "judges",
    "prov": "proverbs",
    "eccles": "ecclesiastes",
    "isa": "isaiah",
    "jer": "jeremiah",
    "lam": "lamentations",
    "ezek": "ezekiel",
    "dan": "daniel",
    "hos": "hosea",
    "obad": "obadiah",
    "hab": "habakkuk",
    "zeph": "zephaniah",
    "hag": "haggai",
    "zech": "zechariah",
    "mal": "malachi",
    "matt": "matthew",
    "matt": "matthew",
    "mk": "mark",
    "lk": "luke",
    "jn": "john",
    "rom": "romans",
    "cor": "corinthians",
    "gal": "galatians",
    "eph": "ephesians",
    "phil": "philippians",
    "col": "colossians",
    "thess": "thessalonians",
    "tim": "timothy",
    "tit": "titus",
    "phlm": "philemon",
    "heb": "hebrews",
    "jas": "james",
    "pet": "peter",
    "rev": "revelation",
}

REF_RE = re.compile(
    r"^(?P<book>(?:[1-3]\s*(?:st|nd|rd|th)?\s*|[ivx]{1,3}\s+)?[a-z][a-z .]*?)\s*"
    r"(?P<chapter>\d{1,3})"
    r"(?:\s*[:.]\s*(?P<v1>\d{1,3}))?"
    r"(?:\s*[-–]\s*(?P<v2>\d{1,3}))?$",
    re.IGNORECASE,
)


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def book_key(value: str) -> str:
    raw = value.lower().replace(".", " ").strip()
    parts = [p for p in raw.split() if p]
    if parts and parts[0] in ORDINALS:
        parts[0] = ORDINALS[parts[0]]
    key = re.sub(r"[^a-z0-9]", "", "".join(parts))
    key = re.sub(r"^([123])(st|nd|rd|th)", r"\1", key)
    return ALIASES.get(key, key)


def all_books(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT id, name, slug, abbrev, testament, position, chapter_count "
        "FROM bible_books ORDER BY position"
    ).fetchall()
    return [dict(r) for r in rows]


def book_lookup(conn: sqlite3.Connection) -> dict[str, dict]:
    lookup: dict[str, dict] = {}
    for book in all_books(conn):
        keys = {
            book_key(book["name"]),
            book_key(book["slug"]),
            book_key(book["abbrev"] or ""),
            book_key(book["name"].replace(" ", "")),
        }
        for key in keys:
            if key:
                lookup[key] = book
        for english, hebraic in HEBRAIC_BOOK_NAMES.items():
            if book_key(hebraic) == book_key(book["name"]):
                lookup[english] = book
    return lookup


def resolve_book(conn: sqlite3.Connection, value: str) -> dict:
    lookup = book_lookup(conn)
    book = lookup.get(book_key(value))
    if not book:
        raise HTTPException(status_code=404, detail=f"Unknown book: {value}")
    return book


def get_chapter(conn: sqlite3.Connection, book_value: str, chapter: int) -> dict:
    book = resolve_book(conn, book_value)
    if chapter < 1 or chapter > book["chapter_count"]:
        raise HTTPException(status_code=404, detail="Chapter not found.")

    rows = conn.execute(
        "SELECT verse, text FROM bible_verses WHERE book_id = ? AND chapter = ? ORDER BY verse",
        (book["id"], chapter),
    ).fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="Chapter not found.")

    books = all_books(conn)
    index = next(i for i, b in enumerate(books) if b["id"] == book["id"])
    prev_chapter = None
    next_chapter = None
    if chapter > 1:
        prev_chapter = {"book": book["slug"], "chapter": chapter - 1, "label": f"{book['name']} {chapter - 1}"}
    elif index > 0:
        prev_book = books[index - 1]
        prev_chapter = {
            "book": prev_book["slug"],
            "chapter": prev_book["chapter_count"],
            "label": f"{prev_book['name']} {prev_book['chapter_count']}",
        }
    if chapter < book["chapter_count"]:
        next_chapter = {"book": book["slug"], "chapter": chapter + 1, "label": f"{book['name']} {chapter + 1}"}
    elif index < len(books) - 1:
        next_book = books[index + 1]
        next_chapter = {"book": next_book["slug"], "chapter": 1, "label": f"{next_book['name']} 1"}

    return {
        "book": book,
        "chapter": chapter,
        "verses": [{"verse": r["verse"], "text": r["text"]} for r in rows],
        "prev": prev_chapter,
        "next": next_chapter,
    }


def parse_reference(conn: sqlite3.Connection, reference: str) -> dict:
    match = REF_RE.match(reference.strip())
    if not match:
        raise HTTPException(status_code=400, detail="Could not understand that reference. Try 'John 3:16'.")
    book = resolve_book(conn, match.group("book"))
    chapter = int(match.group("chapter"))
    if chapter < 1 or chapter > book["chapter_count"]:
        raise HTTPException(status_code=404, detail="Chapter not found.")
    v1 = match.group("v1")
    v2 = match.group("v2")
    return {
        "book": book,
        "chapter": chapter,
        "verse_start": int(v1) if v1 else None,
        "verse_end": int(v2) if v2 else (int(v1) if v1 else None),
    }


def lookup_reference(conn: sqlite3.Connection, reference: str) -> dict:
    parsed = parse_reference(conn, reference)
    book = parsed["book"]
    chapter = parsed["chapter"]
    start = parsed["verse_start"]
    end = parsed["verse_end"]

    query = "SELECT verse, text FROM bible_verses WHERE book_id = ? AND chapter = ?"
    params: list = [book["id"], chapter]
    if start:
        query += " AND verse >= ?"
        params.append(start)
    if end:
        query += " AND verse <= ?"
        params.append(end)
    query += " ORDER BY verse"

    rows = conn.execute(query, params).fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="No verses found for that reference.")

    if start and end and start != end:
        label = f"{book['name']} {chapter}:{start}-{end}"
    elif start:
        label = f"{book['name']} {chapter}:{start}"
    else:
        label = f"{book['name']} {chapter}"

    return {
        "reference": label,
        "book": book["name"],
        "chapter": chapter,
        "verses": [{"verse": r["verse"], "text": r["text"]} for r in rows],
        "text": " ".join(r["text"] for r in rows),
    }


def search_verses(conn: sqlite3.Connection, query: str, limit: int = 40, offset: int = 0) -> dict:
    # The text reads the restored names, so an English search for Jacob or Jesus is
    # turned into Ya'aqov or YAHUSHUAH before it is looked up.
    restored = restore_names(query)
    tokens = re.findall(r"[A-Za-z0-9']+", restored)
    if not tokens:
        return {"query": query, "total": 0, "results": []}

    fts_query = " ".join(f'"{t}"*' for t in tokens)
    like = f"%{restored.strip()}%"
    if is_postgres(conn):
        # Postgres does not have SQLite's FTS5 virtual table. A case-insensitive
        # scan over the roughly 31,000 verses is fast enough and keeps the same
        # result shape.
        count = conn.execute(
            "SELECT COUNT(*) AS c FROM bible_verses WHERE text ILIKE ?", (like,)
        ).fetchone()["c"]
        rows = conn.execute(
            "SELECT b.name AS book, b.slug AS book_slug, v.chapter, v.verse, v.text "
            "FROM bible_verses v JOIN bible_books b ON b.id = v.book_id "
            "WHERE v.text ILIKE ? ORDER BY b.position, v.chapter, v.verse LIMIT ? OFFSET ?",
            (like, limit, offset),
        ).fetchall()
    else:
        try:
            count = conn.execute(
                "SELECT COUNT(*) AS c FROM verse_fts WHERE verse_fts MATCH ?", (fts_query,)
            ).fetchone()["c"]
            rows = conn.execute(
                "SELECT b.name AS book, b.slug AS book_slug, v.chapter, v.verse, v.text "
                "FROM verse_fts f "
                "JOIN bible_verses v ON v.id = f.rowid "
                "JOIN bible_books b ON b.id = v.book_id "
                "WHERE verse_fts MATCH ? ORDER BY rank LIMIT ? OFFSET ?",
                (fts_query, limit, offset),
            ).fetchall()
        except sqlite3.OperationalError:
            count = conn.execute(
                "SELECT COUNT(*) AS c FROM bible_verses WHERE text LIKE ?", (like,)
            ).fetchone()["c"]
            rows = conn.execute(
                "SELECT b.name AS book, b.slug AS book_slug, v.chapter, v.verse, v.text "
                "FROM bible_verses v JOIN bible_books b ON b.id = v.book_id "
                "WHERE v.text LIKE ? ORDER BY b.position, v.chapter, v.verse LIMIT ? OFFSET ?",
                (like, limit, offset),
            ).fetchall()

    return {
        "query": query,
        "total": count,
        "results": [
            {
                "book": r["book"],
                "book_slug": r["book_slug"],
                "chapter": r["chapter"],
                "verse": r["verse"],
                "text": r["text"],
                "reference": f"{r['book']} {r['chapter']}:{r['verse']}",
            }
            for r in rows
        ],
    }
