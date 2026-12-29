"""End-to-end tests over real HTTP against a local Kiwoom stub server."""

import json
import threading
import unittest
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from kiwoom_autotrade.broker import KiwoomBroker, PaperBroker
from kiwoom_autotrade.client import KiwoomClient
from kiwoom_autotrade.config import Settings
from kiwoom_autotrade.risk import RiskManager
from kiwoom_autotrade.state import StateStore
from kiwoom_autotrade.strategy import MovingAverageStrategy
from kiwoom_autotrade.timeutil import KST
from kiwoom_autotrade.trader import Trader

NOW = datetime(2026, 12, 29, 10, 0, tzinfo=KST)


class _KiwoomStubHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")
        headers = {key.lower(): value for key, value in self.headers.items()}
        server = self.server
        server.requests.append(
            {"path": self.path, "headers": headers, "body": body}
        )
        if self.path == "/oauth2/token":
            payload = {
                "token": "stub-token",
                "token_type": "bearer",
                "expires_dt": "20991231235959",
                "return_code": 0,
                "return_msg": "ok",
            }
        elif self.path == "/api/dostk/stkinfo":
            payload = {
                "stk_cd": body.get("stk_cd"),
                "stk_nm": "삼성전자",
                "cur_prc": str(server.price),
                "flu_rt": "0.00",
                "trde_qty": "100",
                "return_code": 0,
                "return_msg": "ok",
            }
        elif self.path == "/api/dostk/chart":
            payload = {
                "stk_cd": body.get("stk_cd"),
                "stk_dt_pole_chart_qry": server.chart_rows,
                "return_code": 0,
                "return_msg": "ok",
            }
        elif self.path == "/api/dostk/acnt":
            if headers.get("api-id") == "kt00001":
                payload = {
                    "ord_alow_amt": "1000000",
                    "entr": "1000000",
                    "return_code": 0,
                }
            else:
                payload = {
                    "acnt_evlt_remn_indv_tot": server.holdings,
                    "return_code": 0,
                }
        elif self.path == "/api/dostk/ordr":
            server.orders.append(
                {
                    "api_id": headers.get("api-id"),
                    "body": body,
                    "headers": headers,
                }
            )
            payload = {
                "ord_no": f"{len(server.orders):07d}",
                "return_code": 0,
                "return_msg": "ok",
            }
        else:
            payload = {"return_code": 1902, "return_msg": "unknown api"}
        data = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format, *args):
        pass


class LocalStubTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _KiwoomStubHandler)
        cls.server.daemon_threads = True
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def setUp(self):
        self.server.requests = []
        self.server.orders = []
        self.server.holdings = []
        self.server.price = 130
        self.server.chart_rows = [
            {
                "dt": "20261228",
                "cur_prc": "100",
                "open_pric": "100",
                "high_pric": "100",
                "low_pric": "100",
                "trde_qty": "1",
            },
            {
                "dt": "20261227",
                "cur_prc": "100",
                "open_pric": "100",
                "high_pric": "100",
                "low_pric": "100",
                "trde_qty": "1",
            },
        ]
        self.base_url = f"http://127.0.0.1:{self.port}"

    def _settings(self, tmp, *, dry_run):
        return Settings(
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

    def _trader(self, settings, client, state, broker):
        store = StateStore(settings.state_file, settings.state_kind)
        return Trader(
            settings,
            client=client,
            broker=broker,
            strategy=MovingAverageStrategy(
                settings.short_window, settings.long_window
            ),
            risk=RiskManager(
                settings.order_amount_krw, settings.max_positions
            ),
            store=store,
            state=state,
            now_fn=lambda: NOW,
        )

    def test_paper_round_trip_buy_then_sell_without_order_calls(self):
        with TemporaryDirectory() as tmp:
            settings = self._settings(tmp, dry_run=True)
            client = KiwoomClient(settings, base_url=self.base_url)
            store = StateStore(settings.state_file, "paper")
            state = store.load(initial_cash=settings.initial_cash_krw)
            trader = self._trader(settings, client, state, PaperBroker(state))

            orders = trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "BUY")
            self.assertEqual(orders[0].qty, 769)
            self.assertEqual(state.positions["005930"].qty, 769)
            self.assertEqual(
                [r["path"] for r in self.server.requests],
                ["/oauth2/token", "/api/dostk/stkinfo", "/api/dostk/chart"],
            )

            # Bearish move: the paper position is sold.
            self.server.price = 70
            orders = trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "SELL")
            self.assertEqual(state.positions, {})
            self.assertEqual(state.cash, 1_000_000 - 769 * 130 + 769 * 70)
            self.assertEqual(self.server.orders, [])
            self.assertFalse(
                any(r["path"] == "/api/dostk/ordr" for r in self.server.requests)
            )

            quote_req = next(
                r for r in self.server.requests if r["path"] == "/api/dostk/stkinfo"
            )
            self.assertEqual(quote_req["headers"]["api-id"], "ka10001")
            self.assertEqual(quote_req["headers"]["authorization"], "Bearer stub-token")
            self.assertEqual(quote_req["body"], {"stk_cd": "005930"})

    def test_live_order_round_trip_sends_market_buy(self):
        with TemporaryDirectory() as tmp:
            settings = self._settings(tmp, dry_run=False)
            client = KiwoomClient(settings, base_url=self.base_url)
            store = StateStore(settings.state_file, "orders")
            state = store.load()
            trader = self._trader(
                settings, client, state, KiwoomBroker(client)
            )

            orders = trader.step()
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0].side, "BUY")
            self.assertEqual(orders[0].order_no, "0000001")
            self.assertEqual(len(self.server.orders), 1)
            sent = self.server.orders[0]
            self.assertEqual(sent["api_id"], "kt10000")
            self.assertEqual(sent["headers"]["authorization"], "Bearer stub-token")
            self.assertEqual(
                sent["body"],
                {
                    "dmst_stex_tp": "KRX",
                    "stk_cd": "005930",
                    "ord_qty": "769",
                    "ord_uv": "",
                    "trde_tp": "3",
                    "cond_uv": "",
                },
            )
            self.assertTrue(
                state.already_ordered("005930", "BUY", NOW.date())
            )
            self.assertEqual(
                [r["path"] for r in self.server.requests],
                [
                    "/oauth2/token",
                    "/api/dostk/acnt",
                    "/api/dostk/stkinfo",
                    "/api/dostk/chart",
                    "/api/dostk/acnt",
                    "/api/dostk/ordr",
                ],
            )


if __name__ == "__main__":
    unittest.main()
