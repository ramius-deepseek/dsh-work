import unittest

from kiwoom_autotrade.models import Holding
from kiwoom_autotrade.risk import RiskManager


class RiskManagerTests(unittest.TestCase):
    def test_buy_quantity_caps_by_budget_and_cash(self):
        risk = RiskManager(order_amount_krw=100_000, max_positions=3)
        self.assertEqual(risk.buy_quantity(30_000, 1_000_000), 3)
        self.assertEqual(risk.buy_quantity(100_000, 1_000_000), 1)
        self.assertEqual(risk.buy_quantity(30_000, 50_000), 1)
        self.assertEqual(risk.buy_quantity(30_000, 29_999), 0)
        self.assertEqual(risk.buy_quantity(0, 1_000_000), 0)
        self.assertEqual(risk.buy_quantity(30_000, 0), 0)
        self.assertEqual(risk.buy_quantity(30_000, -1), 0)

    def test_can_open_checks_max_positions(self):
        risk = RiskManager(order_amount_krw=100_000, max_positions=2)
        self.assertTrue(risk.can_open([]))
        self.assertTrue(risk.can_open(["005930"]))
        self.assertFalse(risk.can_open(["005930", "000660"]))
        self.assertFalse(risk.can_open({"005930", "000660", "035420"}))

    def test_sell_quantity_uses_sellable_quantity(self):
        risk = RiskManager(order_amount_krw=100_000, max_positions=2)
        holding = Holding("005930", "삼성전자", qty=5, sellable_qty=3, avg_price=100)
        self.assertEqual(risk.sell_quantity(holding), 3)
        pending = Holding("005930", "삼성전자", qty=5, sellable_qty=0, avg_price=100)
        self.assertEqual(risk.sell_quantity(pending), 0)

    def test_invalid_limits_raise(self):
        with self.assertRaises(ValueError):
            RiskManager(0, 1)
        with self.assertRaises(ValueError):
            RiskManager(100, 0)


if __name__ == "__main__":
    unittest.main()
