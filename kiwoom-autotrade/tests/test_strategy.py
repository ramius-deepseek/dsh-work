import unittest
from datetime import date, timedelta

from kiwoom_autotrade.models import DailyBar
from kiwoom_autotrade.strategy import MovingAverageStrategy, Signal


def bars(closes, end=date(2026, 12, 28)):
    start = end - timedelta(days=len(closes) - 1)
    return [
        DailyBar(date=start + timedelta(days=index), close=close)
        for index, close in enumerate(closes)
    ]


class StrategyTests(unittest.TestCase):
    def setUp(self):
        self.strategy = MovingAverageStrategy(short_window=2, long_window=4)

    def test_insufficient_history_holds(self):
        decision = self.strategy.evaluate(bars([100, 100]), 100, False)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertIsNone(decision.short_ma)
        self.assertIn("insufficient history", decision.reason)

    def test_empty_history_holds(self):
        decision = self.strategy.evaluate([], 100, False)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertIsNone(decision.long_ma)

    def test_uptrend_buys_when_flat(self):
        # closes: 100, 100, 100, current 200 -> short MA 150, long MA 125
        decision = self.strategy.evaluate(bars([100, 100, 100]), 200, False)
        self.assertEqual(decision.signal, Signal.BUY)
        self.assertEqual(decision.short_ma, 150.0)
        self.assertEqual(decision.long_ma, 125.0)

    def test_uptrend_holds_when_already_holding(self):
        decision = self.strategy.evaluate(bars([100, 100, 100]), 200, True)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertIn("already holding", decision.reason)

    def test_downtrend_sells_when_holding(self):
        # closes: 100, 100, 100, current 20 -> short MA 60, long MA 80
        decision = self.strategy.evaluate(bars([100, 100, 100]), 20, True)
        self.assertEqual(decision.signal, Signal.SELL)
        self.assertEqual(decision.short_ma, 60.0)
        self.assertEqual(decision.long_ma, 80.0)

    def test_downtrend_holds_when_flat(self):
        decision = self.strategy.evaluate(bars([100, 100, 100]), 20, False)
        self.assertEqual(decision.signal, Signal.HOLD)

    def test_equal_moving_averages_hold(self):
        decision = self.strategy.evaluate(bars([100, 100, 100]), 100, False)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertIn("equal", decision.reason)
        decision = self.strategy.evaluate(bars([100, 100, 100]), 100, True)
        self.assertEqual(decision.signal, Signal.HOLD)

    def test_todays_in_progress_bar_is_ignored(self):
        today = date(2026, 12, 29)
        history = bars([100, 100, 100], end=date(2026, 12, 28))
        history.append(DailyBar(date=today, close=1000))
        # Counting today's bar would give a bullish signal; dropping it keeps HOLD.
        decision = self.strategy.evaluate(history, 50, False, today=today)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertAlmostEqual(decision.long_ma, (100 + 100 + 100 + 50) / 4)

    def test_history_order_does_not_matter(self):
        history = bars([100, 120, 80, 90])
        forward = self.strategy.evaluate(history, 110, False)
        backward = self.strategy.evaluate(list(reversed(history)), 110, False)
        self.assertEqual(forward, backward)

    def test_non_positive_bars_are_ignored(self):
        # If the zero-close bar were counted, closes would be [100, 0, 100, 300]
        # and the short MA (200) would be above the long MA (125) -> BUY.
        history = bars([100, 0, 100])
        decision = self.strategy.evaluate(history, 300, False)
        self.assertEqual(decision.signal, Signal.HOLD)
        self.assertIsNone(decision.long_ma)
        self.assertIn("insufficient history", decision.reason)

    def test_invalid_parameters_raise(self):
        with self.assertRaises(ValueError):
            MovingAverageStrategy(1, 1)
        with self.assertRaises(ValueError):
            MovingAverageStrategy(0, 2)
        with self.assertRaises(ValueError):
            MovingAverageStrategy(5, 3)

    def test_non_positive_current_price_raises(self):
        with self.assertRaises(ValueError):
            self.strategy.evaluate(bars([100, 100, 100]), 0, False)
        with self.assertRaises(ValueError):
            self.strategy.evaluate(bars([100, 100, 100]), -5, False)


if __name__ == "__main__":
    unittest.main()
