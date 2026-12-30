"""Moving-average trend strategy."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from enum import Enum
from typing import Sequence

from .models import DailyBar


class Signal(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"


@dataclass(frozen=True)
class Decision:
    signal: Signal
    reason: str
    short_ma: float | None = None
    long_ma: float | None = None


class MovingAverageStrategy:
    """Enter when the short moving average is above the long one, exit below.

    The current quote price is used as the latest (still forming) close.  Any
    bar dated ``today`` is ignored so a partial daily candle returned by the
    chart API is never counted twice.
    """

    def __init__(self, short_window: int, long_window: int) -> None:
        if short_window < 1:
            raise ValueError("short_window must be >= 1")
        if long_window <= short_window:
            raise ValueError("long_window must be greater than short_window")
        self.short_window = short_window
        self.long_window = long_window

    def evaluate(
        self,
        history: Sequence[DailyBar],
        current_price: int,
        holding: bool,
        today: date | None = None,
    ) -> Decision:
        """Return the signal for one symbol.

        Args:
            history: Daily bars in any order (normally newest first from the API).
            current_price: Latest quote price, used as today's close.
            holding: Whether the account currently holds this symbol.
            today: When given, history bars dated today are dropped.
        """
        if current_price <= 0:
            raise ValueError("current_price must be positive")
        completed = [
            bar
            for bar in history
            if bar.close > 0 and (today is None or bar.date < today)
        ]
        completed.sort(key=lambda bar: bar.date)
        closes = [bar.close for bar in completed] + [current_price]
        if len(closes) < self.long_window:
            return Decision(
                Signal.HOLD,
                f"insufficient history: need {self.long_window} closes, have {len(closes)}",
            )
        short_ma = sum(closes[-self.short_window:]) / self.short_window
        long_ma = sum(closes[-self.long_window:]) / self.long_window
        if short_ma > long_ma:
            if holding:
                return Decision(Signal.HOLD, "uptrend, already holding", short_ma, long_ma)
            return Decision(
                Signal.BUY,
                f"short MA {short_ma:.2f} > long MA {long_ma:.2f}",
                short_ma,
                long_ma,
            )
        if short_ma < long_ma:
            if holding:
                return Decision(
                    Signal.SELL,
                    f"short MA {short_ma:.2f} < long MA {long_ma:.2f}",
                    short_ma,
                    long_ma,
                )
            return Decision(Signal.HOLD, "downtrend, no position", short_ma, long_ma)
        return Decision(Signal.HOLD, "moving averages are equal", short_ma, long_ma)
