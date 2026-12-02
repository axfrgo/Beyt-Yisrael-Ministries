"""Community courses: curated lesson lists prepared by the ministry.

Only administrators can create a course or add a lesson; everyone can read them.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from .db import get_db

router = APIRouter(prefix="/api/courses", tags=["courses"])


def course_row(row) -> dict:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "summary": row["summary"] or "",
        "body": row["body"] or "",
        "level": row["level"] or "Foundation",
        "position": row["position"],
        "updated_at": row["updated_at"] or row["created_at"],
    }


def lessons_for(db, course_id: int) -> list[dict]:
    rows = db.execute(
        "SELECT id, title, description, url, position FROM course_lessons "
        "WHERE course_id = ? ORDER BY position, id",
        (course_id,),
    ).fetchall()
    return [dict(row) for row in rows]


@router.get("")
def courses(db=Depends(get_db)) -> dict:
    rows = db.execute(
        "SELECT * FROM courses WHERE published = 1 ORDER BY position, id"
    ).fetchall()
    items = []
    for row in rows:
        item = course_row(row)
        lessons = lessons_for(db, row["id"])
        item["lesson_count"] = len(lessons)
        item["video_count"] = sum(1 for lesson in lessons if lesson["url"])
        items.append(item)
    return {"courses": items}


@router.get("/{slug}")
def course(slug: str, db=Depends(get_db)) -> dict:
    row = db.execute(
        "SELECT * FROM courses WHERE slug = ? AND published = 1", (slug,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="That course is not open yet.")
    item = course_row(row)
    item["lessons"] = lessons_for(db, row["id"])
    return {"course": item}
