"""Helpers for parsing Kiwoom's string-encoded numbers."""

from __future__ import annotations

from typing import Any


def to_int(value: Any) -> int:
    """Parse a numeric field into an int.

    Kiwoom encodes numbers as zero-padded strings that may carry a leading
    ``+`` or ``-`` (for example ``"+70000"`` or ``"000000059000"``).  Empty
    values are treated as zero; anything non-numeric raises ``ValueError``.
    """
    if value is None:
        return 0
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value)
    text = str(value).strip().replace(",", "")
    if text in ("", "+", "-"):
        return 0
    try:
        return int(text)
    except ValueError:
        return int(float(text))


def to_float(value: Any) -> float:
    """Parse a float field, tolerating leading signs, commas and ``%``."""
    if value is None:
        return 0.0
    if isinstance(value, bool):
        return float(value)
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("%", "")
    if text in ("", "+", "-"):
        return 0.0
    return float(text)
