import json
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from kiwoom_autotrade.broker import BrokerError, PaperBroker
from kiwoom_autotrade.client import KiwoomApiError
from kiwoom_autotrade.config import Settings
from kiwoom_autotrade.models import DailyBar, Holding, OrderResult, Quote
from kiwoom_autotrade.risk import RiskManager
from kiwoom_autotrade.state import Position, State, StateStore
from kiwoom_autotrade.strategy import MovingAverageStrategy, Signal
from kiwoom_autotrade.timeutil import KST
from kiwoom_autotrade.trader import Trader

TUESDAY = datetime(2026, 12, 29, 10, 0, tzinfo=KST)
WEDNESDAY = datetime(2026, 12, 30, 10, 0, tzinfo=KST)
SATURDAY = datetime(2027, 1, 2, 10, 0, tzinfo=KST)


class FakeClient:
    def __init__(self):
        self.quotes = {}
        self.bars = {}
        self.quote_errors = set()
        self.bar_errors = set()
        self.quote_calls = []
        self.bar_calls = []

    def set(self, symbol, price, closes):
        self.quotes[symbol] = Quote(
            symbol=symbol,
            name=f"name-{symbol}",
            price=price,
            change_rate=0.0,
            volume=0,
        )
        start = TUESDAY.date() - timedelta(days=len(closes))
        self.bars[symbol] = [
            DailyBar(date=start + timedelta(days=index), close=close)
            for index, close in enumerate(closes)
        ]

    def get_quote(self, symbol):
        self.quote_calls.append(symbol)
        if symbol in self.quote_errors:
            raise KiwoomApiError(f"quote failed for {symbol}", api_id="ka10001")
        return self.quotes[symbol]

    def get_daily_bars(self, symbol, *, base_date=None, limit=20):
        self.bar_calls.append((symbol, base_date, limit))
        if symbol in self.bar_errors:
            raise KiwoomApiError(f"chart failed for {symbol}", api_id="ka10081")
        return self.bars[symbol][-limit:]


class FakeBroker:
    def __init__(
        self,
        holdings=None,
        cash=1_000_000,
        update_holdings=True,
        fail_cash=False,
        fail_holdings=False,
        fail_buy=False,
        fail_sell=False,
    ):
        self._holdings = dict(holdings or {})
        self._cash = cash
        self.update_holdings = update_holdings
        self.buys = []
        self.sells = []
        self.fail_cash = fail_cash
        self.fail_holdings = fail_holdings
        self.fail_buy = fail_buy
        self.fail_sell = fail_sell

    def holdings(self):
        if self.fail_holdings:
            raise KiwoomApiError("holdings down", api_id="kt00018")
        return dict(self._holdings)

    def available_cash(self):
        if self.fail_cash:
            raise KiwoomApiError("cash down", api_id="kt00001")
        return self._cash

    def buy(self, symbol, qty, price):
        if self.fail_buy:
            raise KiwoomApiError("buy down", api_id="kt10000")
        self.buys.append((symbol, qty, price))
        self._cash -= qty * price
        if self.update_holdings:
            self._holdings[symbol] = Holding(
                symbol=symbol,
                name=symbol,
                qty=qty,
                sellable_qty=qty,
                avg_price=price,
                current_price=price,
            )
        return OrderResult(symbol, "BUY", qty, price, f"B{len(self.buys):03d}")

    def sell(self, symbol, qty, price):
        if self.fail_sell:
            raise BrokerError("sell down")
        self.sells.append((symbol, qty, price))
        holding = self._holdings.get(symbol)
        if holding is not None:
            remaining = holding.qty - qty
            if remaining > 0:
                self._holdings[symbol] = Holding(
                    symbol=symbol,
                    name=holding.name,
                    qty=remaining,
                    sellable_qty=remaining,
                    avg_price=holding.avg_price,
                    current_price=price,
                )
            else:
                self._holdings.pop(symbol, None)
        self._cash += qty * price
        return OrderResult(symbol, "SELL", qty, price, f"S{len(self.sells):03d}")


class Harness:
    def __init__(
        self,
        tmp,
        *,
        dry_run=True,
        settings_overrides=None,
        broker=None,
        now=TUESDAY,
    ):
        values = dict(
            app_key="key",
            app_secret="secret",
            env="mock",
            dry_run=dry_run,
            symbols=("005930",),
            short_window=2,
            long_window=3,
            order_amount_krw=100_000,
            initial_cash_krw=1_000_000,
            max_positions=2,
            poll_interval_sec=1,
            rate_limit_per_sec=1000.0,
            state_file=Path(tmp) / "state.json",
        )
        values.update(settings_overrides or {})
        self.settings = Settings(**values)
        self.client = FakeClient()
        self.broker = (
            broker if broker is not None else (None if dry_run else FakeBroker())
        )
        self.now = now
        self.sleeps = []
        self.reload()

    def reload(self):
        store = StateStore(self.settings.state_file, self.settings.state_kind)
        state = store.load(
            initial_cash=(
                self.settings.initial_cash_krw if self.settings.dry_run else None
            )
        )
        broker = PaperBroker(state) if self.settings.dry_run else self.broker
        self.trader = Trader(
            self.settings,
            client=self.client,
            broker=broker,
            strategy=MovingAverageStrategy(
                self.settings.short_window, self.settings.long_window
            ),
            risk=RiskManager(
                self.settings.order_amount_krw, self.settings.max_positions
            ),
            store=store,
            state=state,
            now_fn=lambda: self.now,
            sleep_fn=lambda seconds: self.sleeps.append(seconds),
        )
        return self.trader


class PaperTradingTests(unittest.TestCase):
    def test_buy_creates_paper_position_and_persists(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp)
            h.client.set("005930", 130, [100, 100])
            orders = h.trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "BUY")
            self.assertEqual(orders[0].qty, 769)  # 100000 // 130
            state = h.trader.state
            self.assertEqual(state.cash, 1_000_000 - 769 * 130)
            self.assertEqual(state.positions["005930"].qty, 769)
            self.assertEqual(state.positions["005930"].avg_price, 130.0)
            self.assertTrue(state.already_ordered("005930", "BUY", TUESDAY.date()))
            saved = json.loads(h.settings.state_file.read_text(encoding="utf-8"))
            self.assertEqual(saved["kind"], "paper")
            self.assertEqual(saved["positions"]["005930"]["qty"], 769)
            self.assertEqual(saved["cash"], state.cash)

            h.reload()
            self.assertEqual(h.trader.state.positions["005930"].qty, 769)
            self.assertEqual(h.trader.state.cash, 1_000_000 - 769 * 130)
            # Uptrend while already holding -> no further order.
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(len(h.client.quote_calls), 2)

    def test_sell_closes_paper_position(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "state.json", "paper")
            store.save(
                State(
                    kind="paper",
                    cash=5000,
                    positions={"005930": Position(2, 100.0)},
                )
            )
            h = Harness(tmp)
            h.client.set("005930", 70, [100, 100])
            orders = h.trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "SELL")
            self.assertEqual(orders[0].qty, 2)
            self.assertEqual(h.trader.state.positions, {})
            self.assertEqual(h.trader.state.cash, 5140)
            self.assertEqual(h.trader.broker.holdings(), {})

    def test_hold_does_not_create_state_file(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp)
            h.client.set("005930", 100, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.trader.state.orders, {})
            self.assertFalse(h.settings.state_file.exists())

    def test_insufficient_cash_skips_buy(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp, settings_overrides={"initial_cash_krw": 100})
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.trader.state.orders, {})
            self.assertEqual(h.trader.state.cash, 100)

    def test_buy_quantity_is_capped_by_available_cash(self):
        with TemporaryDirectory() as tmp:
            h = Harness(
                tmp,
                settings_overrides={
                    "order_amount_krw": 1_000_000,
                    "initial_cash_krw": 200,
                },
            )
            h.client.set("005930", 130, [100, 100])
            orders = h.trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].qty, 1)
            self.assertEqual(h.trader.state.cash, 70)

    def test_max_positions_blocks_new_positions(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "state.json", "paper")
            store.save(
                State(
                    kind="paper",
                    cash=1_000_000,
                    positions={"000660": Position(1, 100.0)},
                )
            )
            h = Harness(tmp, settings_overrides={"max_positions": 1})
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.trader.state.orders, {})
            self.assertNotIn("005930", h.trader.state.positions)
            self.assertEqual(len(h.client.quote_calls), 1)

    def test_preview_does_not_order_or_write_state(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp)
            h.client.set("005930", 130, [100, 100])
            analyses = h.trader.analyze()
            self.assertEqual(analyses[0].decision.signal, Signal.BUY)
            self.assertEqual(h.trader.state.orders, {})
            self.assertFalse(h.settings.state_file.exists())

    def test_run_once_places_order(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp)
            h.client.set("005930", 130, [100, 100])
            h.trader.run(once=True)
            self.assertEqual(len(h.trader.state.orders), 1)


class MarketHoursTests(unittest.TestCase):
    def test_market_closed_weekend_skips_entire_cycle(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp, now=SATURDAY)
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.client.quote_calls, [])
            self.assertEqual(h.client.bar_calls, [])

    def test_ignore_market_hours_only_for_dry_run(self):
        with TemporaryDirectory() as tmp:
            h = Harness(tmp, now=SATURDAY)
            h.client.set("005930", 130, [100, 100])
            orders = h.trader.step(ignore_market_hours=True)
            self.assertEqual(len(orders), 1)

        with TemporaryDirectory() as tmp:
            broker = FakeBroker()
            h = Harness(tmp, dry_run=False, broker=broker, now=SATURDAY)
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(ignore_market_hours=True), [])
            self.assertEqual(broker.buys, [])
            self.assertEqual(h.client.quote_calls, [])

    def test_holiday_is_closed(self):
        with TemporaryDirectory() as tmp:
            h = Harness(
                tmp,
                settings_overrides={"holidays": frozenset({TUESDAY.date()})},
            )
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.client.quote_calls, [])


class OrderLedgerTests(unittest.TestCase):
    def test_same_side_not_submitted_twice_per_day_even_after_restart(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(update_holdings=False)
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 130, [100, 100])
            first = h.trader.step()
            self.assertEqual(len(first), 1)
            self.assertEqual(len(broker.buys), 1)
            # Simulate an unfilled order: the broker still reports no holding.
            self.assertEqual(h.trader.broker.holdings(), {})
            h.reload()
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(len(broker.buys), 1)
            # Next trading day the daily ledger allows a new attempt.
            h.now = WEDNESDAY
            second = h.trader.step()
            self.assertEqual(len(second), 1)
            self.assertEqual(len(broker.buys), 2)
            self.assertEqual(
                h.trader.state.orders["005930"]["date"], "2026-12-30"
            )

    def test_failed_order_is_not_recorded_and_retried(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(update_holdings=False, fail_buy=True)
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(h.trader.state.orders, {})
            broker.fail_buy = False
            orders = h.trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(len(broker.buys), 1)

    def test_sell_does_not_require_cash_lookup(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(
                holdings={"005930": Holding("005930", "x", 3, 3, 100)},
                fail_cash=True,
            )
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 70, [100, 100])
            orders = h.trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "SELL")
            self.assertEqual(broker.sells, [("005930", 3, 70)])

    def test_cash_lookup_failure_skips_buys(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(fail_cash=True)
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 130, [100, 100])
            self.assertEqual(h.trader.step(), [])
            self.assertEqual(broker.buys, [])


class FailureHandlingTests(unittest.TestCase):
    def test_one_symbols_quote_failure_does_not_block_another(self):
        with TemporaryDirectory() as tmp:
            h = Harness(
                tmp, settings_overrides={"symbols": ("005930", "000660")}
            )
            h.client.set("005930", 130, [100, 100])
            h.client.set("000660", 130, [100, 100])
            h.client.quote_errors.add("000660")
            orders = h.trader.step()
            self.assertEqual([order.symbol for order in orders], ["005930"])

    def test_chart_failure_is_isolated(self):
        with TemporaryDirectory() as tmp:
            h = Harness(
                tmp, settings_overrides={"symbols": ("005930", "000660")}
            )
            h.client.set("005930", 130, [100, 100])
            h.client.set("000660", 130, [100, 100])
            h.client.bar_errors.add("000660")
            orders = h.trader.step()
            self.assertEqual([order.symbol for order in orders], ["005930"])
            self.assertEqual(len(h.client.bar_calls), 2)

    def test_holdings_failure_propagates(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(fail_holdings=True)
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 130, [100, 100])
            with self.assertRaises(KiwoomApiError):
                h.trader.step()
            with self.assertRaises(KiwoomApiError):
                h.trader.run(once=True)

    def test_loop_survives_transient_errors(self):
        with TemporaryDirectory() as tmp:
            broker = FakeBroker(fail_holdings=True)
            h = Harness(tmp, dry_run=False, broker=broker)
            h.client.set("005930", 130, [100, 100])
            sleeps = []

            def sleep_fn(seconds):
                sleeps.append(seconds)
                if len(sleeps) == 1:
                    broker.fail_holdings = False
                else:
                    raise KeyboardInterrupt

            h.trader._sleep = sleep_fn
            with self.assertRaises(KeyboardInterrupt):
                h.trader.run()
            self.assertEqual(sleeps, [1, 1])
            self.assertEqual(len(broker.buys), 1)


if __name__ == "__main__":
    unittest.main()
