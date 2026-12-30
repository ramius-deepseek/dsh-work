import unittest

from kiwoom_autotrade.broker import BrokerError, KiwoomBroker, PaperBroker
from kiwoom_autotrade.models import Holding, OrderResult
from kiwoom_autotrade.state import State


class PaperBrokerTests(unittest.TestCase):
    def test_buy_partial_sell_updates_cash_and_average_price(self):
        state = State(kind="paper", cash=1000)
        broker = PaperBroker(state)
        result = broker.buy("005930", 2, 100)
        self.assertEqual(result.side, "BUY")
        self.assertEqual(state.cash, 800)
        broker.buy("005930", 2, 200)
        self.assertEqual(state.positions["005930"].qty, 4)
        self.assertEqual(state.positions["005930"].avg_price, 150.0)
        self.assertEqual(state.cash, 400)

        sell = broker.sell("005930", 1, 250)
        self.assertEqual(sell.side, "SELL")
        self.assertEqual(state.cash, 650)
        self.assertEqual(state.positions["005930"].qty, 3)
        holding = broker.holdings()["005930"]
        self.assertEqual(holding.qty, 3)
        self.assertEqual(holding.sellable_qty, 3)
        self.assertEqual(holding.avg_price, 150)
        self.assertEqual(broker.available_cash(), 650)

        broker.sell("005930", 3, 250)
        self.assertNotIn("005930", state.positions)
        self.assertEqual(state.cash, 650 + 750)
        self.assertEqual(broker.holdings(), {})

    def test_errors(self):
        state = State(kind="paper", cash=50)
        broker = PaperBroker(state)
        with self.assertRaises(BrokerError):
            broker.buy("005930", 1, 100)
        self.assertEqual(state.cash, 50)
        with self.assertRaises(BrokerError):
            broker.sell("005930", 1, 100)
        with self.assertRaises(BrokerError):
            broker.buy("005930", 0, 100)
        with self.assertRaises(BrokerError):
            broker.sell("005930", 0, 100)
        self.assertEqual(state.positions, {})

    def test_requires_paper_state(self):
        with self.assertRaises(ValueError):
            PaperBroker(State(kind="orders"))


class _StubClient:
    def __init__(self):
        self.calls = []

    def get_holdings(self):
        self.calls.append(("holdings",))
        return {"005930": Holding("005930", "x", 1, 1, 100)}

    def get_deposit(self):
        self.calls.append(("deposit",))
        return 1234

    def buy(self, symbol, qty, price=None):
        self.calls.append(("buy", symbol, qty, price))
        return OrderResult(symbol, "BUY", qty, price, "1")

    def sell(self, symbol, qty, price=None):
        self.calls.append(("sell", symbol, qty, price))
        return OrderResult(symbol, "SELL", qty, price, "2")


class KiwoomBrokerTests(unittest.TestCase):
    def test_delegates_and_places_market_orders(self):
        client = _StubClient()
        broker = KiwoomBroker(client)
        self.assertEqual(set(broker.holdings()), {"005930"})
        self.assertEqual(broker.available_cash(), 1234)

        buy = broker.buy("005930", 3, 70000)
        self.assertEqual(buy.side, "BUY")
        self.assertEqual(client.calls[-1], ("buy", "005930", 3, None))

        sell = broker.sell("005930", 1, 70000)
        self.assertEqual(sell.side, "SELL")
        self.assertEqual(client.calls[-1], ("sell", "005930", 1, None))


if __name__ == "__main__":
    unittest.main()
