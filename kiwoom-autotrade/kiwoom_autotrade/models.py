"""Domain objects shared by the client, strategy and trader."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Any


@dataclass(frozen=True)
class Quote:
    """A current stock quote (ka10001)."""

    symbol: str
    name: str
    price: int
    change_rate: float
    volume: int
    raw: dict[str, Any] = field(default_factory=dict, repr=False, compare=False)


@dataclass(frozen=True)
class DailyBar:
    """One completed daily candle (ka10081)."""

    date: date
    close: int
    open: int = 0
    high: int = 0
    low: int = 0
    volume: int = 0


@dataclass(frozen=True)
class Holding:
    """A position reported by a broker."""

    symbol: str
    name: str
    qty: int
    sellable_qty: int
    avg_price: int
    current_price: int = 0


@dataclass(frozen=True)
class OrderResult:
    """Result of an order request (or a simulated paper fill)."""

    symbol: str
    side: str
    qty: int
    price: int | None
    order_no: str | None
    message: str = ""
