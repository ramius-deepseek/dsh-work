import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from kiwoom_autotrade.state import Position, State, StateError, StateStore


class StateTests(unittest.TestCase):
    def test_already_ordered_tracks_symbol_side_and_day(self):
        state = State(kind="paper", cash=1000)
        day = date(2026, 12, 29)
        self.assertFalse(state.already_ordered("005930", "BUY", day))
        state.record_order(
            symbol="005930",
            side="BUY",
            day=day,
            qty=1,
            price=100,
            order_no="1",
            filled=True,
            at="2026-12-29T10:00:00+09:00",
        )
        self.assertTrue(state.already_ordered("005930", "BUY", day))
        self.assertFalse(state.already_ordered("005930", "SELL", day))
        self.assertFalse(state.already_ordered("000660", "BUY", day))
        self.assertFalse(state.already_ordered("005930", "BUY", date(2026, 12, 30)))
        self.assertEqual(len(state.history), 1)
        self.assertEqual(state.history[0]["symbol"], "005930")
        self.assertEqual(state.orders["005930"]["order_no"], "1")

    def test_record_order_replaces_same_symbol_ledger_but_appends_history(self):
        state = State(kind="orders")
        day = date(2026, 12, 29)
        state.record_order(
            symbol="005930", side="BUY", day=day, qty=1, price=100,
            order_no="1", filled=False, at="a",
        )
        state.record_order(
            symbol="005930", side="SELL", day=day, qty=1, price=110,
            order_no="2", filled=False, at="b",
        )
        self.assertFalse(state.already_ordered("005930", "BUY", day))
        self.assertTrue(state.already_ordered("005930", "SELL", day))
        self.assertEqual(len(state.history), 2)
        self.assertEqual(len(state.orders), 1)


class StateStoreTests(unittest.TestCase):
    def test_missing_paper_state_uses_initial_cash(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "paper.json", "paper")
            state = store.load(initial_cash=5000)
            self.assertEqual(state.kind, "paper")
            self.assertEqual(state.cash, 5000)
            self.assertEqual(state.positions, {})
            self.assertFalse(store.path.exists())

    def test_missing_paper_state_without_cash_raises(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "paper.json", "paper")
            with self.assertRaises(StateError):
                store.load()

    def test_missing_orders_state_has_no_cash_or_positions(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "orders.json", "orders")
            state = store.load()
            self.assertEqual(state.kind, "orders")
            self.assertIsNone(state.cash)
            self.assertEqual(state.positions, {})

    def test_save_and_load_roundtrip(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "nested" / "state.json"
            store = StateStore(path, "paper")
            state = State(
                kind="paper",
                cash=12345,
                positions={"005930": Position(qty=3, avg_price=70000.5)},
            )
            day = date(2026, 12, 29)
            state.record_order(
                symbol="005930", side="BUY", day=day, qty=3, price=70000,
                order_no=None, filled=True, at="2026-12-29T10:00:00+09:00",
            )
            store.save(state)
            self.assertTrue(path.exists())
            raw = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(raw["version"], 1)
            self.assertEqual(raw["kind"], "paper")
            self.assertEqual(raw["positions"]["005930"]["qty"], 3)

            loaded = store.load(initial_cash=999)
            self.assertEqual(loaded, state)
            self.assertEqual(
                sorted(p.name for p in path.parent.iterdir()), ["state.json"]
            )

    def test_orders_state_ignores_saved_cash_and_positions(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "orders.json"
            path.write_text(
                json.dumps(
                    {
                        "version": 1,
                        "kind": "orders",
                        "cash": 123,
                        "positions": {"005930": {"qty": 1, "avg_price": 100}},
                        "orders": {},
                        "history": [],
                    }
                ),
                encoding="utf-8",
            )
            state = StateStore(path, "orders").load()
            self.assertIsNone(state.cash)
            self.assertEqual(state.positions, {})

    def test_kind_mismatch_raises(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.json"
            StateStore(path, "paper").save(State(kind="paper", cash=1))
            with self.assertRaises(StateError):
                StateStore(path, "orders").load()

    def test_corrupt_or_unsupported_files_raise(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.json"
            store = StateStore(path, "paper")
            cases = [
                "not json",
                "[]",
                json.dumps({"version": 999, "kind": "paper", "cash": 1}),
                json.dumps({"version": 1, "kind": "paper", "cash": "lots"}),
                json.dumps({"version": 1, "kind": "paper", "cash": -1}),
                json.dumps({"version": 1, "kind": "paper", "cash": 1, "positions": []}),
                json.dumps(
                    {
                        "version": 1,
                        "kind": "paper",
                        "cash": 1,
                        "positions": {"005930": {"qty": 1}},
                    }
                ),
                json.dumps({"version": 1, "kind": "paper", "cash": 1, "orders": []}),
                json.dumps({"version": 1, "kind": "paper", "cash": 1, "history": {}}),
            ]
            for text in cases:
                with self.subTest(text=text):
                    path.write_text(text, encoding="utf-8")
                    with self.assertRaises(StateError):
                        store.load()

    def test_save_rejects_wrong_kind(self):
        with TemporaryDirectory() as tmp:
            store = StateStore(Path(tmp) / "state.json", "paper")
            with self.assertRaises(StateError):
                store.save(State(kind="orders"))

    def test_store_rejects_unknown_kind(self):
        with self.assertRaises(ValueError):
            StateStore(Path("/tmp/x.json"), "unknown")

    def test_path_is_expanded(self):
        store = StateStore(Path("~/kiwoom-state-test.json"), "paper")
        self.assertTrue(store.path.is_absolute())
        self.assertNotIn("~", str(store.path))


if __name__ == "__main__":
    unittest.main()
