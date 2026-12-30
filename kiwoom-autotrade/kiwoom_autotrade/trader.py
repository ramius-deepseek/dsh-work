"""Signal evaluation and order execution loop."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Callable, Sequence

from .broker import Broker, BrokerError
from .client import KiwoomApiError, KiwoomClient
from .config import Settings
from .models import Holding, OrderResult, Quote
from .risk import RiskManager
from .state import State, StateStore
from .strategy import Decision, MovingAverageStrategy, Signal
from .timeutil import is_market_open, now_kst, to_kst

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Analysis:
    """Per-symbol snapshot used by both ``signal`` and ``run``."""

    symbol: str
    quote: Quote | None
    decision: Decision | None
    holding: Holding | None


class Trader:
    """Turns strategy decisions into orders, with safety checks."""

    def __init__(
        self,
        settings: Settings,
        *,
        client: KiwoomClient,
        broker: Broker,
        strategy: MovingAverageStrategy,
        risk: RiskManager,
        store: StateStore,
        state: State,
        now_fn: Callable[[], datetime] = now_kst,
        sleep_fn: Callable[[float], None] = time.sleep,
        log: logging.Logger | None = None,
    ) -> None:
        self.settings = settings
        self.client = client
        self.broker = broker
        self.strategy = strategy
        self.risk = risk
        self.store = store
        self.state = state
        self._now = now_fn
        self._sleep = sleep_fn
        self.log = log or logger

    # -- analysis ---------------------------------------------------------
    def analyze(self, symbols: Sequence[str] | None = None) -> list[Analysis]:
        """Evaluate symbols without placing any orders."""
        holdings = self.broker.holdings()
        return self._analyze(holdings, symbols)

    def _analyze(
        self,
        holdings: dict[str, Holding],
        symbols: Sequence[str] | None = None,
    ) -> list[Analysis]:
        today = to_kst(self._now()).date()
        selected = tuple(symbols) if symbols else self.settings.symbols
        results: list[Analysis] = []
        for symbol in selected:
            holding = holdings.get(symbol)
            has_position = holding is not None and holding.qty > 0
            try:
                quote = self.client.get_quote(symbol)
                history = self.client.get_daily_bars(
                    symbol,
                    base_date=today,
                    limit=self.settings.long_window + 1,
                )
            except KiwoomApiError as exc:
                self.log.warning("%s: market data unavailable: %s", symbol, exc)
                results.append(Analysis(symbol, None, None, holding))
                continue
            decision = self.strategy.evaluate(
                history, quote.price, has_position, today=today
            )
            results.append(Analysis(symbol, quote, decision, holding))
        return results

    def _log_decision(
        self,
        item: Analysis,
        decision: Decision,
    ) -> None:
        held = item.holding.qty if item.holding is not None else 0
        assert item.quote is not None
        if decision.short_ma is None or decision.long_ma is None:
            self.log.info(
                "%s price=%d held=%d signal=%s (%s)",
                item.symbol,
                item.quote.price,
                held,
                decision.signal.value,
                decision.reason,
            )
            return
        self.log.info(
            "%s price=%d MA%d=%.2f MA%d=%.2f held=%d signal=%s (%s)",
            item.symbol,
            item.quote.price,
            self.settings.short_window,
            decision.short_ma,
            self.settings.long_window,
            decision.long_ma,
            held,
            decision.signal.value,
            decision.reason,
        )

    # -- execution --------------------------------------------------------
    def step(self, *, ignore_market_hours: bool = False) -> list[OrderResult]:
        """Run one evaluation/execution cycle and return submitted orders."""
        now = self._now()
        if not is_market_open(now, self.settings.holidays):
            if not (ignore_market_hours and self.settings.dry_run):
                self.log.info(
                    "market is closed (KST %s); skipping cycle",
                    to_kst(now).strftime("%Y-%m-%d %H:%M"),
                )
                return []
            self.log.warning(
                "market is closed, but ignore_market_hours is set for dry-run"
            )

        holdings = self.broker.holdings()
        analyses = self._analyze(holdings)
        held_symbols = set(holdings)
        day = to_kst(now).date()
        submitted: list[OrderResult] = []
        cash_available: int | None = None

        for item in analyses:
            decision = item.decision
            if decision is None or item.quote is None:
                continue
            self._log_decision(item, decision)
            if decision.signal is Signal.HOLD:
                continue

            symbol = item.symbol
            side = decision.signal.value
            if self.state.already_ordered(symbol, side, day):
                self.log.info(
                    "%s: %s already processed today; skipping", symbol, side
                )
                continue

            if decision.signal is Signal.BUY:
                if item.holding is not None and item.holding.qty > 0:
                    continue
                if not self.risk.can_open(held_symbols):
                    self.log.info(
                        "%s: maximum positions (%d) reached; skipping",
                        symbol,
                        self.risk.max_positions,
                    )
                    continue
                if cash_available is None:
                    try:
                        cash_available = self.broker.available_cash()
                    except (KiwoomApiError, BrokerError) as exc:
                        self.log.error(
                            "cash lookup failed; skipping buys this cycle: %s", exc
                        )
                        cash_available = 0
                qty = self.risk.buy_quantity(item.quote.price, cash_available)
                if qty < 1:
                    self.log.info(
                        "%s: cash/budget too small for one share at %d (cash=%d); skipping",
                        symbol,
                        item.quote.price,
                        cash_available,
                    )
                    continue
                try:
                    result = self.broker.buy(symbol, qty, item.quote.price)
                except (KiwoomApiError, BrokerError) as exc:
                    self.log.error("%s: buy order failed: %s", symbol, exc)
                    continue
                held_symbols.add(symbol)
                # Re-read cash from the broker before another buy in this cycle.
                cash_available = None
                self._record(now, symbol, "BUY", qty, item.quote.price, result)
                submitted.append(result)
            else:  # SELL
                if item.holding is None or item.holding.qty <= 0:
                    continue
                qty = self.risk.sell_quantity(item.holding)
                if qty < 1:
                    self.log.info("%s: no sellable quantity; skipping", symbol)
                    continue
                try:
                    result = self.broker.sell(symbol, qty, item.quote.price)
                except (KiwoomApiError, BrokerError) as exc:
                    self.log.error("%s: sell order failed: %s", symbol, exc)
                    continue
                if self.settings.dry_run:
                    held_symbols.discard(symbol)
                self._record(now, symbol, "SELL", qty, item.quote.price, result)
                submitted.append(result)
        return submitted

    def _record(
        self,
        now: datetime,
        symbol: str,
        side: str,
        qty: int,
        price: int,
        result: OrderResult,
    ) -> None:
        local = to_kst(now)
        self.state.record_order(
            symbol=symbol,
            side=side,
            day=local.date(),
            qty=qty,
            price=price,
            order_no=result.order_no,
            filled=self.settings.dry_run,
            at=local.isoformat(timespec="seconds"),
        )
        self.store.save(self.state)
        status = "paper fill" if self.settings.dry_run else "submitted"
        self.log.info(
            "%s %s %s: qty=%d ref_price=%d order_no=%s",
            symbol,
            side,
            status,
            qty,
            price,
            result.order_no or "-",
        )

    # -- loop -------------------------------------------------------------
    def run(self, *, once: bool = False, ignore_market_hours: bool = False) -> None:
        """Evaluate forever (or once), sleeping ``poll_interval_sec`` between cycles.

        In loop mode transient Kiwoom/broker errors are logged and retried on the
        next cycle.  With ``once=True`` they propagate to the caller.
        """
        while True:
            try:
                self.step(ignore_market_hours=ignore_market_hours)
            except (KiwoomApiError, BrokerError) as exc:
                if once:
                    raise
                self.log.error("cycle failed: %s", exc)
            if once:
                return
            self._sleep(self.settings.poll_interval_sec)
