"""Clock and KRX regular-session helpers."""

from __future__ import annotations

from datetime import date, datetime, time
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")

MARKET_OPEN = time(9, 0)
MARKET_CLOSE = time(15, 30)


def now_kst() -> datetime:
    """Current time in Korea Standard Time."""
    return datetime.now(KST)


def to_kst(value: datetime) -> datetime:
    """Interpret naive datetimes as KST and convert aware ones to KST."""
    if value.tzinfo is None:
        return value.replace(tzinfo=KST)
    return value.astimezone(KST)


def is_market_open(now: datetime, holidays: frozenset[date] = frozenset()) -> bool:
    """Return whether *now* falls inside the KRX regular session.

    The regular session is weekdays 09:00 (inclusive) to 15:30 (exclusive)
    KST.  Exchange holidays are not known to the program unless they are passed
    in through ``KIWOOM_HOLIDAYS``.
    """
    local = to_kst(now)
    if local.weekday() >= 5:
        return False
    if local.date() in holidays:
        return False
    return MARKET_OPEN <= local.time() < MARKET_CLOSE
