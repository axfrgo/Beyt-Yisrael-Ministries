"""Gatherings: in-person and digital events, with optional weekly recurrence.

An event is stored once. A weekly event repeats on the weekday of its first
occurrence, and the public feed expands those repeats into real dates for the
range the visitor is looking at.
"""

from __future__ import annotations

import datetime as dt
import sqlite3

EVENT_KINDS = ("in_person", "digital")
RECURRENCES = ("once", "weekly")

KIND_LABELS = {"in_person": "In person", "digital": "Digital"}


def parse_datetime(value: str) -> dt.datetime:
    return dt.datetime.fromisoformat(value)


def time_label(value: dt.datetime) -> str:
    return value.strftime("%I:%M %p").lstrip("0")


def store_datetime(value: str) -> str:
    """Normalize an ISO datetime to the stored 'YYYY-MM-DDTHH:MM' form."""
    return parse_datetime(value).strftime("%Y-%m-%dT%H:%M")


def occurrences(row: sqlite3.Row, start: dt.date, end: dt.date):
    starts = parse_datetime(row["starts_at"])
    duration = None
    if row["ends_at"]:
        try:
            duration = parse_datetime(row["ends_at"]) - starts
        except ValueError:
            duration = None

    def emit(moment: dt.datetime) -> dict:
        finish = moment + duration if duration else None
        return {
            "id": row["id"],
            "title": row["title"],
            "kind": row["kind"],
            "kind_label": KIND_LABELS.get(row["kind"], row["kind"]),
            "description": row["description"] or "",
            "location": row["location"] or "",
            "url": row["url"] or "",
            "recurrence": row["recurrence"],
            "starts_at": moment.isoformat(timespec="minutes"),
            "ends_at": finish.isoformat(timespec="minutes") if finish else None,
            "date": moment.date().isoformat(),
            "time": time_label(moment),
            "end_time": time_label(finish) if finish else None,
        }

    if row["recurrence"] == "weekly":
        moment = starts
        if moment.date() < start:
            days = (start - moment.date()).days
            moment = moment + dt.timedelta(days=(days // 7) * 7)
            while moment.date() < start:
                moment = moment + dt.timedelta(days=7)
        while moment.date() <= end:
            yield emit(moment)
            moment = moment + dt.timedelta(days=7)
        return

    if start <= starts.date() <= end:
        yield emit(starts)


def list_events(
    conn: sqlite3.Connection, start: dt.date, end: dt.date, kind: str | None = None
) -> list[dict]:
    query = "SELECT * FROM events WHERE published = 1"
    params: list = []
    if kind in EVENT_KINDS:
        query += " AND kind = ?"
        params.append(kind)
    rows = conn.execute(query, params).fetchall()
    items = [item for row in rows for item in occurrences(row, start, end)]
    items.sort(key=lambda item: item["starts_at"])
    return items
