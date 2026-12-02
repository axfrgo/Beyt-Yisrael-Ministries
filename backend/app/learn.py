"""The learning library: the Hebrew aleph-bet and the creature records.

The content comes from the ministry's EMET study library: the twenty-two letters
with their paleo forms, sounds and first words, and 556 creature records with
the Torah test, the observable evidence and a source for each one.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from .db import get_db, is_postgres

router = APIRouter(prefix="/api/learn", tags=["learn"])

DOMAINS = ("land", "water", "birds", "insects", "other")
VERDICTS = ("clean", "unclean", "unresolved")


def letter_dict(row) -> dict:
    return {
        "position": row["position"],
        "modern": row["modern"],
        "paleo": row["paleo"] or "",
        "name": row["name"],
        "translit": row["translit"] or "",
        "sound": row["sound"] or "",
        "cue": row["cue"] or "",
        "word": row["word"] or "",
        "word_translit": row["word_translit"] or "",
        "meaning": row["meaning"] or "",
        "wiki_url": row["wiki_url"] or "",
    }


def creature_dict(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "verdict": row["verdict"],
        "domain": row["domain"],
        "group_name": row["group_name"] or "",
        "reason": row["reason"] or "",
        "torah": row["torah"] or "",
        "science": row["science"] or "",
        "confidence": row["confidence"] or "",
        "wiki_url": row["wiki_url"] or "",
    }


@router.get("")
def overview(db=Depends(get_db)) -> dict:
    def count(sql: str) -> int:
        return db.execute(sql).fetchone()[0]

    return {
        "letters": count("SELECT COUNT(*) FROM hebrew_letters"),
        "creatures": count("SELECT COUNT(*) FROM creatures"),
        "clean": count("SELECT COUNT(*) FROM creatures WHERE verdict = 'clean'"),
        "groups": count("SELECT COUNT(DISTINCT group_name) FROM creatures"),
    }


@router.get("/letters")
def letters(db=Depends(get_db)) -> dict:
    rows = db.execute("SELECT * FROM hebrew_letters ORDER BY position, id").fetchall()
    return {"letters": [letter_dict(row) for row in rows]}


@router.get("/creatures/quiz")
def creature_quiz(
    count: int = Query(10, ge=4, le=20), db=Depends(get_db)
) -> dict:
    rows = db.execute(
        "SELECT id, name, verdict, domain, group_name, reason FROM creatures "
        "WHERE verdict IN ('clean', 'unclean') ORDER BY RANDOM() LIMIT ?",
        (count,),
    ).fetchall()
    return {"creatures": [dict(row) for row in rows]}


@router.get("/creatures")
def creatures(
    domain: str = Query("all", max_length=20),
    verdict: str = Query("all", max_length=20),
    q: str = Query("", max_length=80),
    db=Depends(get_db),
) -> dict:
    if domain not in ("all",) + DOMAINS:
        raise HTTPException(status_code=400, detail="Domain must be all, land, water, birds, insects or other.")
    if verdict not in ("all",) + VERDICTS:
        raise HTTPException(status_code=400, detail="Verdict must be all, clean, unclean or unresolved.")

    query = "SELECT * FROM creatures"
    clauses: list[str] = []
    params: list = []
    if domain != "all":
        clauses.append("domain = ?")
        params.append(domain)
    if verdict != "all":
        clauses.append("verdict = ?")
        params.append(verdict)
    term = q.strip()
    if term:
        operator = "ILIKE" if is_postgres(db) else "LIKE"
        clauses.append(f"(name {operator} ? OR group_name {operator} ?)")
        params.extend([f"%{term}%", f"%{term}%"])
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY name, id"

    rows = db.execute(query, params).fetchall()
    verdicts = db.execute(
        "SELECT verdict, COUNT(*) AS c FROM creatures GROUP BY verdict"
    ).fetchall()
    domains = db.execute(
        "SELECT domain, COUNT(*) AS c FROM creatures GROUP BY domain ORDER BY c DESC"
    ).fetchall()

    return {
        "total": db.execute("SELECT COUNT(*) FROM creatures").fetchone()[0],
        "count": len(rows),
        "verdicts": {row["verdict"]: row["c"] for row in verdicts},
        "domains": [{"name": row["domain"], "count": row["c"]} for row in domains],
        "creatures": [creature_dict(row) for row in rows],
    }
