"""Broker adapters: paper fills against real quotes, or orders via Kiwoom."""

from __future__ import annotations

from typing import Protocol

from .client import KiwoomClient
from .models import Holding, OrderResult
from .state import Position, State


class BrokerError(Exception):
    """Raised when a broker action cannot be completed."""


class Broker(Protocol):
    """What the trader needs from a broker."""

    def holdings(self) -> dict[str, Holding]: ...

    def available_cash(self) -> int: ...

    def buy(self, symbol: str, qty: int, price: int) -> OrderResult: ...

    def sell(self, symbol: str, qty: int, price: int) -> OrderResult: ...


class PaperBroker:
    """Fills orders immediately at the supplied quote price.

    Cash and positions live in the persistent paper ``State`` so a dry run
    survives restarts.  Fees and taxes are not simulated: paper results are an
    optimistic approximation, not a backtest.
    """

    def __init__(self, state: State) -> None:
        if state.kind != "paper":
            raise ValueError("PaperBroker requires paper state")
        self._state = state

    def holdings(self) -> dict[str, Holding]:
        result: dict[str, Holding] = {}
        for symbol, position in self._state.positions.items():
            if position.qty <= 0:
                continue
            result[symbol] = Holding(
                symbol=symbol,
                name=symbol,
                qty=position.qty,
                sellable_qty=position.qty,
                avg_price=int(round(position.avg_price)),
                current_price=int(round(position.avg_price)),
            )
        return result

    def available_cash(self) -> int:
        return int(self._state.cash or 0)

    def buy(self, symbol: str, qty: int, price: int) -> OrderResult:
        if qty <= 0 or price <= 0:
            raise BrokerError("paper buy needs a positive quantity and price")
        cash = self._state.cash
        if cash is None:
            raise BrokerError("paper state has no cash")
        amount = qty * price
        if amount > cash:
            raise BrokerError(
                f"insufficient paper cash: need {amount}, have {cash}"
            )
        position = self._state.positions.get(symbol)
        if position is None:
            self._state.positions[symbol] = Position(qty=qty, avg_price=float(price))
        else:
            new_qty = position.qty + qty
            position.avg_price = (
                position.avg_price * position.qty + amount
            ) / new_qty
            position.qty = new_qty
        self._state.cash = cash - amount
        return OrderResult(
            symbol=symbol,
            side="BUY",
            qty=qty,
            price=price,
            order_no=None,
            message=f"paper fill at {price}",
        )

    def sell(self, symbol: str, qty: int, price: int) -> OrderResult:
        if qty <= 0 or price <= 0:
            raise BrokerError("paper sell needs a positive quantity and price")
        position = self._state.positions.get(symbol)
        if position is None or qty > position.qty:
            held = position.qty if position is not None else 0
            raise BrokerError(
                f"cannot sell {qty} {symbol}: paper holding is {held}"
            )
        position.qty -= qty
        if position.qty == 0:
            del self._state.positions[symbol]
        self._state.cash = int(self._state.cash or 0) + qty * price
        return OrderResult(
            symbol=symbol,
            side="SELL",
            qty=qty,
            price=price,
            order_no=None,
            message=f"paper fill at {price}",
        )


class KiwoomBroker:
    """Sends market orders to the Kiwoom account behind the API key."""

    def __init__(self, client: KiwoomClient) -> None:
        self._client = client

    def holdings(self) -> dict[str, Holding]:
        return self._client.get_holdings()

    def available_cash(self) -> int:
        return self._client.get_deposit()

    def buy(self, symbol: str, qty: int, price: int) -> OrderResult:
        # Live orders are market orders; ``price`` was only used for sizing.
        return self._client.buy(symbol, qty)

    def sell(self, symbol: str, qty: int, price: int) -> OrderResult:
        return self._client.sell(symbol, qty)
