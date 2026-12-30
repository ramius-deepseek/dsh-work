"""Persistent paper portfolio and per-day order ledger."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

STATE_VERSION = 1
STATE_KINDS = ("paper", "orders")


class StateError(Exception):
    """Raised when the state file cannot be read or is inconsistent."""


@dataclass
class Position:
    """A simulated paper position."""

    qty: int
    avg_price: float

    def to_dict(self) -> dict[str, Any]:
        return {"qty": self.qty, "avg_price": self.avg_price}

    @classmethod
    def from_dict(cls, raw: Any) -> "Position":
        if not isinstance(raw, dict):
            raise StateError("position must be a JSON object")
        try:
            qty = int(raw["qty"])
            avg_price = float(raw["avg_price"])
        except (KeyError, TypeError, ValueError) as exc:
            raise StateError(f"invalid position: {raw!r}") from exc
        if qty < 0:
            raise StateError(f"position quantity cannot be negative: {qty}")
        return cls(qty=qty, avg_price=avg_price)


@dataclass
class State:
    """Everything the trader remembers between runs."""

    kind: str
    cash: int | None = None
    positions: dict[str, Position] = field(default_factory=dict)
    orders: dict[str, dict[str, Any]] = field(default_factory=dict)
    history: list[dict[str, Any]] = field(default_factory=list)

    def already_ordered(self, symbol: str, side: str, day: date) -> bool:
        """True if the same side was already processed for *symbol* on *day*."""
        entry = self.orders.get(symbol)
        return bool(
            entry
            and entry.get("side") == side
            and entry.get("date") == day.isoformat()
        )

    def record_order(
        self,
        *,
        symbol: str,
        side: str,
        day: date,
        qty: int,
        price: int,
        order_no: str | None,
        filled: bool,
        at: str,
    ) -> None:
        entry: dict[str, Any] = {
            "date": day.isoformat(),
            "side": side,
            "qty": qty,
            "price": price,
            "order_no": order_no,
            "filled": filled,
            "at": at,
        }
        self.orders[symbol] = entry
        self.history.append({"symbol": symbol, **entry})

    def to_dict(self) -> dict[str, Any]:
        return {
            "version": STATE_VERSION,
            "kind": self.kind,
            "cash": self.cash,
            "positions": {
                symbol: position.to_dict()
                for symbol, position in self.positions.items()
            },
            "orders": self.orders,
            "history": self.history,
        }


class StateStore:
    """Loads and atomically saves a :class:`State` JSON file."""

    def __init__(self, path: Path, kind: str) -> None:
        if kind not in STATE_KINDS:
            raise ValueError(f"unknown state kind: {kind!r}")
        self.path = Path(path).expanduser()
        self.kind = kind

    def load(self, *, initial_cash: int | None = None) -> State:
        """Load state, creating an empty one when the file does not exist."""
        if not self.path.exists():
            if self.kind == "paper":
                if initial_cash is None:
                    raise StateError("paper trading needs initial cash")
                return State(kind="paper", cash=int(initial_cash))
            return State(kind="orders")
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise StateError(f"cannot read state file {self.path}: {exc}") from exc
        if not isinstance(raw, dict):
            raise StateError(f"state file {self.path} does not contain a JSON object")
        version = raw.get("version")
        if version != STATE_VERSION:
            raise StateError(
                f"unsupported state file version in {self.path}: {version!r}"
            )
        if raw.get("kind") != self.kind:
            raise StateError(
                f"state file {self.path} has kind {raw.get('kind')!r}, expected "
                f"{self.kind!r}; use another KIWOOM_STATE_FILE or delete it"
            )

        cash_raw = raw.get("cash")
        if self.kind == "paper":
            if (
                not isinstance(cash_raw, int)
                or isinstance(cash_raw, bool)
                or cash_raw < 0
            ):
                raise StateError(
                    f"paper state file {self.path} has invalid cash: {cash_raw!r}"
                )
            cash: int | None = cash_raw
        else:
            cash = None

        positions_raw = raw.get("positions", {})
        if not isinstance(positions_raw, dict):
            raise StateError(f"state file {self.path} has invalid positions")
        positions = {
            str(symbol): Position.from_dict(value)
            for symbol, value in positions_raw.items()
        }
        if self.kind == "orders":
            positions = {}

        orders_raw = raw.get("orders", {})
        if not isinstance(orders_raw, dict):
            raise StateError(f"state file {self.path} has invalid orders")
        orders = {
            str(symbol): dict(value)
            for symbol, value in orders_raw.items()
            if isinstance(value, dict)
        }

        history_raw = raw.get("history", [])
        if not isinstance(history_raw, list):
            raise StateError(f"state file {self.path} has invalid history")
        history = [dict(item) for item in history_raw if isinstance(item, dict)]

        return State(
            kind=self.kind,
            cash=cash,
            positions=positions,
            orders=orders,
            history=history,
        )

    def save(self, state: State) -> None:
        """Atomically write *state* to disk (temp file + ``os.replace``)."""
        if state.kind != self.kind:
            raise StateError(
                f"refusing to save {state.kind!r} state into a {self.kind!r} store"
            )
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, temp_name = tempfile.mkstemp(
            prefix=self.path.name + ".", suffix=".tmp", dir=str(self.path.parent)
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(state.to_dict(), handle, ensure_ascii=False, indent=2)
                handle.write("\n")
            os.replace(temp_name, self.path)
        except BaseException:
            try:
                os.unlink(temp_name)
            except OSError:
                pass
            raise
