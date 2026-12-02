"""Hebrew calendar for the gatherings page.

The calendar is computed, not stored, so it is always consistent with the
administration of events. Days carry their Hebrew date and any appointed time
that falls on them.
"""

from __future__ import annotations

import datetime as dt

from pyluach import dates

MAX_RANGE_DAYS = 400

MONTH_NAMES = {
    1: "Nisan",
    2: "Iyar",
    3: "Sivan",
    4: "Tammuz",
    5: "Av",
    6: "Elul",
    7: "Tishri",
    8: "Cheshvan",
    9: "Kislev",
    10: "Tevet",
    11: "Shevat",
    12: "Adar",
    13: "Adar II",
}

_WEEKDAYS = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")


def _is_leap(year: int) -> bool:
    try:
        dates.HebrewDate(year, 13, 1)
    except ValueError:
        return False
    return True


def month_name(year: int, month: int) -> str:
    if month == 12 and _is_leap(year):
        return "Adar I"
    return MONTH_NAMES.get(month, "")


def _feast(day: dt.date, year: int, month: int, number: int) -> str | None:
    if month == 7:
        if number == 1:
            return "Yom Teruah"
        if number == 10:
            return "Yom Kippur"
        if number == 15:
            return "Sukkot begins"
        if 15 < number <= 21:
            return f"Sukkot, day {number - 14}"
        if number == 22:
            return "Shemini Atzeret"
    if month == 1:
        if number == 15:
            return "Pesach begins"
        if 15 < number <= 21:
            return f"Matzot, day {number - 14}"
    if month == 3 and number == 6:
        return "Shavuot"

    purim_month = 13 if _is_leap(year) else 12
    if month == purim_month and number == 14:
        return "Purim"

    try:
        chanukah = dates.HebrewDate(year, 9, 25).to_pydate()
    except ValueError:
        chanukah = None
    if chanukah is not None:
        offset = (day - chanukah).days
        if 0 <= offset <= 7:
            return "Chanukah begins" if offset == 0 else f"Chanukah, day {offset + 1}"

    if number == 1 and month != 7:
        return "Rosh Chodesh"
    return None


def info(day: dt.date) -> dict:
    value = dates.HebrewDate.from_pydate(day)
    year = value.year
    month = value.month
    number = value.day
    name = month_name(year, month)
    return {
        "date": day.isoformat(),
        "weekday": (day.weekday() + 1) % 7,
        "weekday_label": _WEEKDAYS[(day.weekday() + 1) % 7],
        "hebrew_year": year,
        "hebrew_month": month,
        "hebrew_month_name": name,
        "hebrew_day": number,
        "hebrew_label": f"{number} {name} {year}",
        "feast": _feast(day, year, month, number),
        "is_today": day == dt.date.today(),
    }


def _hebrew_months(days: list[dict]) -> list[dict]:
    months: list[dict] = []
    seen: set[tuple[int, int]] = set()
    for item in days:
        key = (item["hebrew_year"], item["hebrew_month"])
        if key in seen:
            continue
        seen.add(key)
        months.append(
            {
                "year": item["hebrew_year"],
                "month": item["hebrew_month"],
                "name": item["hebrew_month_name"],
                "label": f"{item['hebrew_month_name']} {item['hebrew_year']}",
            }
        )
    return months


def range_overview(start: dt.date, end: dt.date) -> dict:
    days: list[dict] = []
    moment = start
    while moment <= end:
        days.append(info(moment))
        moment += dt.timedelta(days=1)

    months = _hebrew_months(days)
    if len(months) == 1:
        hebrew_label = months[0]["label"]
    elif months and len({month["year"] for month in months}) == 1:
        hebrew_label = f"{' / '.join(month['name'] for month in months)} {months[0]['year']}"
    else:
        hebrew_label = " / ".join(month["label"] for month in months)

    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "days": days,
        "hebrew_months": months,
        "hebrew_label": hebrew_label,
        "feasts": [item for item in days if item["feast"]],
    }
