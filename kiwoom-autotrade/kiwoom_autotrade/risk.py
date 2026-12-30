"""Position sizing and simple portfolio limits."""

from __future__ import annotations

from typing import Collection

from .models import Holding


class RiskManager:
    """Caps order size, position count and respects broker-reported quantities."""

    def __init__(self, order_amount_krw: int, max_positions: int) -> None:
        if order_amount_krw < 1:
            raise ValueError("order_amount_krw must be >= 1")
        if max_positions < 1:
            raise ValueError("max_positions must be >= 1")
        self.order_amount_krw = order_amount_krw
        self.max_positions = max_positions

    def can_open(self, held_symbols: Collection[str]) -> bool:
        """Whether another position may be opened."""
        return len(held_symbols) < self.max_positions

    def buy_quantity(self, price: int, available_cash: int) -> int:
        """Whole-share quantity affordable within both the budget and cash."""
        if price <= 0 or available_cash <= 0:
            return 0
        budget = min(self.order_amount_krw, available_cash)
        return budget // price

    def sell_quantity(self, holding: Holding) -> int:
        """Quantity the broker says can be sold right now."""
        return max(0, holding.sellable_qty)
