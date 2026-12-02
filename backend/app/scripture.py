"""Sacred-name restoration for the bundled Scripture text.

Beyt Yisrael Ministries reads the Scriptures with the names restored: the
tetragrammaton, printed "the LORD" in the King James, is read as YHWH, and the
Messiah is named YAHUSHUAH (KJV "Jesus") and titled Messiah (KJV "Christ").

The bundled text is the public-domain King James Version with those names
restored. The ISR edition "The Scriptures" is copyrighted by the Institute for
Scripture Research and is therefore not bundled; a licensed copy dropped in at
backend/data/scripture.json (the same shape as bible_kjv.json) is seeded instead.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

RULES_VERSION = 4

# Longest and most specific phrases first, so later rules cannot fire inside an
# earlier replacement. Case matters: "LORD" is the tetragrammaton, "Lord" the
# title (Adonai / master).
_NAME_RULES: tuple[tuple[str, str], ...] = (
    (r"\bthe LORD['\u2019]S\b", "YHWH's"),
    (r"\bThe LORD['\u2019]S\b", "YHWH's"),
    (r"\bLORD['\u2019]S\b", "YHWH's"),
    (r"\bthe LORD\b", "YHWH"),
    (r"\bThe LORD\b", "YHWH"),
    (r"\bLORD\b", "YHWH"),
    (r"\bJehovah\b", "YHWH"),
    (r"\bJEHOVAH\b", "YHWH"),
    (r"\bLord GOD\b", "Master YHWH"),
    (r"\bJesus Christ\b", "YAHUSHUAH the Messiah"),
    (r"\bChrist Jesus\b", "Messiah YAHUSHUAH"),
    (r"\bLord Jesus\b", "Master YAHUSHUAH"),
    (r"\bJESUS\b", "YAHUSHUAH"),
    (r"\bJesus\b", "YAHUSHUAH"),
    (r"\bCHRIST\b", "Messiah"),
    (r"\bJEWS\b", "Yehudim"),
    (r"\bJEW\b", "Yehudi"),
    (r"\bJEWISH\b", "Yehudi"),
    (r"\bGOD\b", "Elohim"),
    (r"\bJACOB\b", "Ya'aqov"),
    (r"\bISRAEL\b", "Yisrael"),
    (r"\bChristians\b", "Messianics"),
    (r"\bChristian\b", "Messianic"),
    (r"\bChrist\b", "Messiah"),
    (r"\bYeshua\b", "YAHUSHUAH"),
    (r"\bLord\b", "Master"),
)

# The King James also carries the Latinised forms of the Hebrew names. They are
# restored word by word, so the text reads Elohim, Ya'aqov and Yerushalayim
# rather than God, Jacob and Jerusalem. Only capitalised words are changed, so
# "the gods of the nations" is left alone.
HEBRAIC_NAMES: dict[str, str] = {
    "God": "Elohim",
    "Jacob": "Ya'aqov",
    "Israel": "Yisrael",
    "Israelites": "Yisraelites",
    "Isaac": "Yitschaq",
    "Abraham": "Avraham",
    "Abram": "Avram",
    "Moses": "Moshe",
    "Joshua": "Yehoshua",
    "David": "Dawid",
    "Solomon": "Shelomoh",
    "Samuel": "Shemuel",
    "Saul": "Shaul",
    "Jonathan": "Yehonatan",
    "Elijah": "Eliyahu",
    "Isaiah": "Yeshayahu",
    "Jeremiah": "Yirmeyahu",
    "Ezekiel": "Yechezkel",
    "Daniel": "Daniyel",
    "Hosea": "Hoshea",
    "Joel": "Yoel",
    "Obadiah": "Ovadyah",
    "Jonah": "Yonah",
    "Micah": "Mikhah",
    "Nahum": "Nachum",
    "Habakkuk": "Chavakuk",
    "Zephaniah": "Tzephanyah",
    "Haggai": "Chaggai",
    "Zechariah": "Zecharyah",
    "Malachi": "Malakhi",
    "Noah": "Noach",
    "Enoch": "Chanoch",
    "Eve": "Chawwah",
    "Cain": "Qayin",
    "Abel": "Hebel",
    "Seth": "Shet",
    "Methuselah": "Methushelach",
    "Lamech": "Lemek",
    "Joseph": "Yosef",
    "Benjamin": "Binyamin",
    "Judah": "Yehudah",
    "Levi": "Lewi",
    "Aaron": "Aharon",
    "Phinehas": "Pinchas",
    "Gideon": "Gid'on",
    "Samson": "Shimshon",
    "Ruth": "Rut",
    "Esther": "Ester",
    "Mordecai": "Mordekhai",
    "Nehemiah": "Nechemyah",
    "Hezekiah": "Chizqiyahu",
    "Josiah": "Yoshiyahu",
    "Ahab": "Achav",
    "Jezebel": "Izevel",
    "Nebuchadnezzar": "Nevukhadnetzar",
    "Pharaoh": "Par'oh",
    "Egypt": "Mitsrayim",
    "Jerusalem": "Yerushalayim",
    "Zion": "Tsiyon",
    "Babylon": "Bavel",
    "Assyria": "Ashur",
    "Bethlehem": "Beyt Lechem",
    "Nazareth": "Natsareth",
    "Galilee": "Galil",
    "Jordan": "Yarden",
    "Samaria": "Shomeron",
    "Judea": "Yehudah",
    "Jew": "Yehudi",
    "Jews": "Yehudim",
    "Jewish": "Yehudi",
    "Pharisees": "Perushim",
    "Sadducees": "Tzadduqim",
}

_NAME_WORDS = re.compile(
    r"\b(" + "|".join(sorted(map(re.escape, HEBRAIC_NAMES), key=len, reverse=True)) + r")\b"
)

_COMPILED = tuple((re.compile(pattern), replacement) for pattern, replacement in _NAME_RULES)

# The books of the Scriptures carry their Hebrew titles. Keys are normalized
# (lowercase, letters and digits only) so "Song of Solomon" and "1 Samuel" match
# however they are written.
HEBRAIC_BOOK_NAMES: dict[str, str] = {
    "genesis": "Bereshit",
    "exodus": "Shemot",
    "leviticus": "Vayikra",
    "numbers": "Bamidbar",
    "deuteronomy": "Devarim",
    "joshua": "Yehoshua",
    "judges": "Shoftim",
    "ruth": "Rut",
    "1samuel": "Shmuel Alef",
    "2samuel": "Shmuel Bet",
    "1kings": "Melakhim Alef",
    "2kings": "Melakhim Bet",
    "1chronicles": "Divrei Hayamim Alef",
    "2chronicles": "Divrei Hayamim Bet",
    "ezra": "Ezra",
    "nehemiah": "Nechemyah",
    "esther": "Ester",
    "job": "Iyov",
    "psalms": "Tehillim",
    "psalm": "Tehillim",
    "proverbs": "Mishlei",
    "ecclesiastes": "Kohelet",
    "songofsolomon": "Shir Hashirim",
    "isaiah": "Yeshayahu",
    "jeremiah": "Yirmeyahu",
    "lamentations": "Eikhah",
    "ezekiel": "Yechezkel",
    "daniel": "Daniyel",
    "hosea": "Hoshea",
    "joel": "Yoel",
    "amos": "Amos",
    "obadiah": "Ovadyah",
    "jonah": "Yonah",
    "micah": "Mikhah",
    "nahum": "Nachum",
    "habakkuk": "Chavakuk",
    "zephaniah": "Tzephanyah",
    "haggai": "Chaggai",
    "zechariah": "Zecharyah",
    "malachi": "Malakhi",
    "matthew": "Mattityahu",
    "mark": "Marqos",
    "luke": "Luqas",
    "john": "Yochanan",
    "acts": "Ma'asei",
    "romans": "Romim",
    "1corinthians": "Qorintim Alef",
    "2corinthians": "Qorintim Bet",
    "galatians": "Galatim",
    "ephesians": "Ephesim",
    "philippians": "Philippim",
    "colossians": "Qolosim",
    "1thessalonians": "Tesaloniqim Alef",
    "2thessalonians": "Tesaloniqim Bet",
    "1timothy": "Timoteos Alef",
    "2timothy": "Timoteos Bet",
    "titus": "Titos",
    "philemon": "Philemon",
    "hebrews": "Ivrim",
    "james": "Ya'aqov",
    "1peter": "Kefa Alef",
    "2peter": "Kefa Bet",
    "1john": "Yochanan Alef",
    "2john": "Yochanan Bet",
    "3john": "Yochanan Gimel",
    "jude": "Yehudah",
    "revelation": "Hitgalut",
}


def _normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.lower())


def hebraic_name(english: str) -> str:
    """Return the Hebrew title of a book given its English name."""
    cleaned = (english or "").strip()
    return HEBRAIC_BOOK_NAMES.get(_normalize(cleaned), cleaned)


def restore_names(text: str) -> str:
    """Return the text with the sacred names restored (a no-op on an ISR copy)."""
    if not text:
        return text
    for pattern, replacement in _COMPILED:
        text = pattern.sub(replacement, text)
    return _NAME_WORDS.sub(lambda match: HEBRAIC_NAMES[match.group(1)], text)


def hebraic_reference(value: str) -> str:
    """Turn "Isaiah 2:3" into "Yeshayahu 2:3" for a stored reference."""
    if not value:
        return value
    match = re.match(r"^\s*(.+?)\s+(\d[\d:\-, ]*)$", value)
    if not match:
        return value
    return f"{hebraic_name(match.group(1).strip())} {match.group(2).strip()}"


def tidy_dashes(text: str) -> str:
    """Remove em and en dashes from site copy, keeping the sentence readable."""
    if not text:
        return text
    text = text.replace(" \u2014 ", ", ").replace("\u2014", ", ")
    text = text.replace(" \u2013 ", ", ").replace("\u2013", "-")
    text = re.sub(r",(\s*,)+", ",", text)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    return text


def fingerprint(path: Path) -> str:
    """Stable id of a scripture source, so a changed file is re-seeded once."""
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    digest.update(f"names-v{RULES_VERSION}".encode())
    return digest.hexdigest()
