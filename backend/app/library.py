"""The book shelf: Chanoch (1 Enoch) and Yashar (Sefer HaYashar).

The full public-domain translations live in the ministry database, one row per
chapter, and are read here chapter by chapter.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from .db import get_db

router = APIRouter(prefix="/api/library", tags=["library"])


def book_dict(row) -> dict:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "subtitle": row["subtitle"] or "",
        "summary": row["summary"] or "",
        "source_url": row["source_url"] or "",
        "position": row["position"],
    }


@router.get("/books")
def books(db=Depends(get_db)) -> dict:
    rows = db.execute(
        "SELECT b.*, (SELECT COUNT(*) FROM library_book_chapters c WHERE c.book_id = b.id) AS chapter_count "
        "FROM library_books b ORDER BY b.position, b.id"
    ).fetchall()
    items = []
    for row in rows:
        item = book_dict(row)
        item["chapter_count"] = row["chapter_count"]
        items.append(item)
    return {"books": items}


@router.get("/books/{slug}")
def book(slug: str, db=Depends(get_db)) -> dict:
    row = db.execute("SELECT * FROM library_books WHERE slug = ?", (slug,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That book is not on the shelf.")

    chapters = db.execute(
        "SELECT number, title, LENGTH(text) AS size FROM library_book_chapters "
        "WHERE book_id = ? ORDER BY number",
        (row["id"],),
    ).fetchall()

    item = book_dict(row)
    item["chapter_count"] = len(chapters)
    item["chapters"] = [dict(chapter) for chapter in chapters]
    return {"book": item}


@router.get("/books/{slug}/{number}")
def chapter(slug: str, number: int, db=Depends(get_db)) -> dict:
    book_row = db.execute("SELECT * FROM library_books WHERE slug = ?", (slug,)).fetchone()
    if book_row is None:
        raise HTTPException(status_code=404, detail="That book is not on the shelf.")

    row = db.execute(
        "SELECT number, title, text FROM library_book_chapters WHERE book_id = ? AND number = ?",
        (book_row["id"], number),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That chapter does not exist.")

    previous = db.execute(
        "SELECT number FROM library_book_chapters WHERE book_id = ? AND number < ? "
        "ORDER BY number DESC LIMIT 1",
        (book_row["id"], number),
    ).fetchone()
    following = db.execute(
        "SELECT number FROM library_book_chapters WHERE book_id = ? AND number > ? "
        "ORDER BY number ASC LIMIT 1",
        (book_row["id"], number),
    ).fetchone()
    total = db.execute(
        "SELECT COUNT(*) FROM library_book_chapters WHERE book_id = ?", (book_row["id"],)
    ).fetchone()[0]

    return {
        "book": book_dict(book_row),
        "chapter": dict(row),
        "total": total,
        "prev": previous["number"] if previous else None,
        "next": following["number"] if following else None,
    }
