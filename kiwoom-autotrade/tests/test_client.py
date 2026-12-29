import json
import threading
import unittest
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from kiwoom_autotrade.client import (
    HttpResponse,
    KiwoomApiError,
    KiwoomClient,
    UrllibTransport,
)
from kiwoom_autotrade.config import Settings
from kiwoom_autotrade.timeutil import KST

NOW = datetime(2026, 12, 29, 12, 0, tzinfo=KST)


def make_settings(**overrides):
    values = {
        "app_key": "app-key",
        "app_secret": "app-secret",
        "env": "mock",
        "dry_run": True,
        "rate_limit_per_sec": 1000.0,
        "state_file": Path("/tmp/kiwoom-state-test.json"),
    }
    values.update(overrides)
    return Settings(**values)


def json_response(payload, *, headers=None, status=200):
    return HttpResponse(
        status=status,
        headers=headers or {},
        body=json.dumps(payload).encode("utf-8"),
    )


def token_response(token="token-1", expires_dt="20991231235959"):
    return json_response(
        {
            "token": token,
            "token_type": "bearer",
            "expires_dt": expires_dt,
            "return_code": 0,
            "return_msg": "ok",
        }
    )


def quote_response(price="70000", name="삼성전자", flu_rt="+1.25", volume="12345"):
    return json_response(
        {
            "stk_cd": "005930",
            "stk_nm": name,
            "cur_prc": price,
            "flu_rt": flu_rt,
            "trde_qty": volume,
            "return_code": 0,
            "return_msg": "ok",
        }
    )


class FakeClock:
    def __init__(self):
        self.time = 0.0
        self.sleeps = []

    def monotonic(self):
        return self.time

    def sleep(self, seconds):
        self.sleeps.append(seconds)
        self.time += seconds


class FakeTransport:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.requests = []

    def post(self, url, headers, body, timeout):
        self.requests.append(
            {
                "url": url,
                "headers": dict(headers),
                "json": json.loads(body.decode("utf-8")),
                "timeout": timeout,
            }
        )
        if not self.responses:
            raise AssertionError(f"unexpected request to {url}")
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def make_client(transport, **overrides):
    clock = overrides.pop("clock", None) or FakeClock()
    now = overrides.pop("now", None) or (lambda: NOW)
    settings = make_settings(**overrides)
    client = KiwoomClient(
        settings,
        transport=transport,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
        now=now,
    )
    return client, clock


class ClientTests(unittest.TestCase):
    def test_token_is_requested_once_and_quote_is_parsed(self):
        transport = FakeTransport(
            token_response("token-A"),
            quote_response(price="-70000"),
            quote_response(price="+71000", flu_rt="-0.50", volume="1"),
        )
        client, _ = make_client(transport)
        first = client.get_quote("005930")
        second = client.get_quote("005930")
        self.assertEqual(first.price, 70000)
        self.assertEqual(first.name, "삼성전자")
        self.assertAlmostEqual(first.change_rate, 1.25)
        self.assertEqual(first.volume, 12345)
        self.assertEqual(second.price, 71000)
        self.assertAlmostEqual(second.change_rate, -0.5)
        self.assertEqual(len(transport.requests), 3)

        token_req, quote_req = transport.requests[0], transport.requests[1]
        self.assertEqual(token_req["url"], "https://mockapi.kiwoom.com/oauth2/token")
        self.assertEqual(
            token_req["headers"], {"Content-Type": "application/json;charset=UTF-8"}
        )
        self.assertEqual(
            token_req["json"],
            {
                "grant_type": "client_credentials",
                "appkey": "app-key",
                "secretkey": "app-secret",
            },
        )
        self.assertEqual(
            quote_req["url"], "https://mockapi.kiwoom.com/api/dostk/stkinfo"
        )
        self.assertEqual(quote_req["headers"]["api-id"], "ka10001")
        self.assertEqual(quote_req["headers"]["authorization"], "Bearer token-A")
        self.assertEqual(
            quote_req["headers"]["Content-Type"], "application/json;charset=UTF-8"
        )
        self.assertEqual(quote_req["json"], {"stk_cd": "005930"})
        self.assertEqual(transport.requests[2]["headers"]["authorization"], "Bearer token-A")

    def test_token_is_reissued_after_token_error_code(self):
        transport = FakeTransport(
            token_response("token-old"),
            json_response(
                {"return_code": 8005, "return_msg": "Token이 유효하지 않습니다"}
            ),
            token_response("token-new"),
            quote_response(),
        )
        client, _ = make_client(transport)
        self.assertEqual(client.get_quote("005930").price, 70000)
        self.assertEqual(len(transport.requests), 4)
        self.assertTrue(transport.requests[2]["url"].endswith("/oauth2/token"))
        self.assertEqual(transport.requests[3]["headers"]["api-id"], "ka10001")
        self.assertEqual(
            transport.requests[3]["headers"]["authorization"], "Bearer token-new"
        )

    def test_token_is_reissued_after_http_401(self):
        transport = FakeTransport(
            token_response("token-old"),
            json_response({"return_msg": "unauthorized"}, status=401),
            token_response("token-new"),
            quote_response(),
        )
        client, _ = make_client(transport)
        self.assertEqual(client.get_quote("005930").price, 70000)
        self.assertEqual(
            transport.requests[3]["headers"]["authorization"], "Bearer token-new"
        )

    def test_token_reissue_happens_only_once(self):
        transport = FakeTransport(
            token_response("token-old"),
            json_response({"return_code": 8005, "return_msg": "expired"}),
            token_response("token-new"),
            json_response({"return_code": 8005, "return_msg": "still expired"}),
        )
        client, _ = make_client(transport)
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("005930")
        self.assertEqual(ctx.exception.return_code, 8005)
        self.assertEqual(len(transport.requests), 4)

    def test_expired_token_is_refreshed_before_request(self):
        state = {"now": NOW}
        transport = FakeTransport(
            token_response("token-A", expires_dt="20261229120030"),
            quote_response(),
            token_response("token-B", expires_dt="20991231235959"),
            quote_response(price="71000"),
        )
        client, _ = make_client(
            transport, now=lambda: state["now"], rate_limit_per_sec=1000.0
        )
        self.assertEqual(client.get_quote("005930").price, 70000)
        # expires_dt minus the one-minute safety margin is already past, so the
        # next data request must refresh the token.
        self.assertEqual(client.get_quote("005930").price, 71000)
        self.assertEqual(len(transport.requests), 4)
        self.assertTrue(transport.requests[2]["url"].endswith("/oauth2/token"))

    def test_rate_limit_spaces_requests(self):
        transport = FakeTransport(token_response(), quote_response(), quote_response())
        client, clock = make_client(transport, rate_limit_per_sec=2.0)
        client.get_quote("005930")
        client.get_quote("005930")
        self.assertEqual(clock.sleeps, [0.5])

    def test_rate_limit_error_is_retried_once(self):
        transport = FakeTransport(
            token_response(),
            json_response({"return_code": 1700, "return_msg": "too many requests"}),
            quote_response(),
        )
        client, clock = make_client(transport)
        self.assertEqual(client.get_quote("005930").price, 70000)
        self.assertEqual(clock.sleeps, [1.0])
        self.assertEqual(len(transport.requests), 3)

    def test_rate_limit_error_is_not_retried_twice(self):
        transport = FakeTransport(
            token_response(),
            json_response({"return_code": 1700, "return_msg": "too many requests"}),
            json_response({"return_code": 1700, "return_msg": "too many requests"}),
        )
        client, clock = make_client(transport)
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("005930")
        self.assertEqual(ctx.exception.return_code, 1700)
        self.assertEqual(clock.sleeps, [1.0])
        self.assertEqual(len(transport.requests), 3)

    def test_live_environment_uses_live_base_url(self):
        transport = FakeTransport(token_response(), quote_response())
        client, _ = make_client(transport, env="live", dry_run=True)
        client.get_quote("005930")
        self.assertTrue(
            transport.requests[0]["url"].startswith("https://api.kiwoom.com/")
        )
        self.assertTrue(
            transport.requests[1]["url"].startswith("https://api.kiwoom.com/")
        )

    def test_api_error_code_is_raised_with_context(self):
        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response(
                    {"return_code": 1902, "return_msg": "종목 정보가 없습니다"}
                ),
            )
        )
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("999999")
        error = ctx.exception
        self.assertEqual(error.return_code, 1902)
        self.assertEqual(error.api_id, "ka10001")
        self.assertIn("종목 정보가 없습니다", str(error))

    def test_http_error_with_json_body_is_raised(self):
        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response(
                    {"return_code": 1999, "return_msg": "boom"}, status=500
                ),
            )
        )
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("005930")
        self.assertEqual(ctx.exception.http_status, 500)
        self.assertEqual(ctx.exception.return_code, 1999)

    def test_invalid_json_and_invalid_return_code_raise(self):
        client, _ = make_client(
            FakeTransport(
                token_response(),
                HttpResponse(status=200, headers={}, body=b"not json"),
            )
        )
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("005930")
        self.assertEqual(ctx.exception.api_id, "ka10001")

        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response({"return_code": "weird", "return_msg": "?"}),
            )
        )
        with self.assertRaises(KiwoomApiError):
            client.get_quote("005930")

    def test_network_error_propagates(self):
        client, _ = make_client(
            FakeTransport(
                token_response(), KiwoomApiError("network error: connection refused")
            )
        )
        with self.assertRaises(KiwoomApiError) as ctx:
            client.get_quote("005930")
        self.assertIn("network error", str(ctx.exception))

    def test_missing_or_zero_price_raises(self):
        for payload in (
            {"stk_cd": "005930", "stk_nm": "x", "cur_prc": "0", "return_code": 0},
            {"stk_cd": "005930", "stk_nm": "x", "return_code": 0},
            {"stk_cd": "005930", "stk_nm": "x", "cur_prc": "oops", "return_code": 0},
        ):
            with self.subTest(payload=payload):
                client, _ = make_client(
                    FakeTransport(token_response(), json_response(payload))
                )
                with self.assertRaises(KiwoomApiError):
                    client.get_quote("005930")

    def test_token_response_without_token_raises(self):
        client, _ = make_client(
            FakeTransport(json_response({"return_code": 0, "return_msg": "ok"}))
        )
        with self.assertRaises(KiwoomApiError):
            client.get_quote("005930")

    def test_daily_bars_are_paginated_sorted_deduped_and_limited(self):
        page1_rows = [
            {
                "dt": "20251229",
                "cur_prc": "70000",
                "open_pric": "69000",
                "high_pric": "70500",
                "low_pric": "68500",
                "trde_qty": "100",
            },
            {
                "dt": "20251226",
                "cur_prc": "69000",
                "open_pric": "68000",
                "high_pric": "69500",
                "low_pric": "67500",
                "trde_qty": "90",
            },
        ]
        page2_rows = [
            {
                "dt": "20251224",
                "cur_prc": "68000",
                "open_pric": "",
                "high_pric": "",
                "low_pric": "",
                "trde_qty": "80",
            },
            {
                "dt": "20251223",
                "cur_prc": "67000",
                "open_pric": "",
                "high_pric": "",
                "low_pric": "",
                "trde_qty": "70",
            },
            {
                "dt": "20251226",
                "cur_prc": "99999",
                "open_pric": "",
                "high_pric": "",
                "low_pric": "",
                "trde_qty": "1",
            },
        ]
        transport = FakeTransport(
            token_response(),
            json_response(
                {"stk_cd": "005930", "stk_dt_pole_chart_qry": page1_rows, "return_code": 0},
                headers={"cont-yn": "Y", "next-key": "KEY-2"},
            ),
            json_response(
                {"stk_cd": "005930", "stk_dt_pole_chart_qry": page2_rows, "return_code": 0},
                headers={"cont-yn": "N", "next-key": ""},
            ),
        )
        client, _ = make_client(transport)
        bars = client.get_daily_bars("005930", base_date=date(2025, 12, 29), limit=3)
        self.assertEqual(
            [bar.date for bar in bars],
            [date(2025, 12, 24), date(2025, 12, 26), date(2025, 12, 29)],
        )
        latest = bars[-1]
        self.assertEqual(latest.close, 70000)
        self.assertEqual(latest.open, 69000)
        self.assertEqual(latest.high, 70500)
        self.assertEqual(latest.low, 68500)
        self.assertEqual(latest.volume, 100)
        self.assertEqual(bars[1].close, 69000)  # duplicate page-2 row ignored

        first_req = transport.requests[1]
        self.assertEqual(first_req["headers"]["api-id"], "ka10081")
        self.assertEqual(
            first_req["json"],
            {"stk_cd": "005930", "base_dt": "20251229", "upd_stkpc_tp": "1"},
        )
        second_req = transport.requests[2]
        self.assertEqual(second_req["headers"]["cont-yn"], "Y")
        self.assertEqual(second_req["headers"]["next-key"], "KEY-2")
        self.assertEqual(second_req["json"]["base_dt"], "20251229")

    def test_daily_bars_stop_when_limit_reached(self):
        transport = FakeTransport(
            token_response(),
            json_response(
                {
                    "stk_cd": "005930",
                    "stk_dt_pole_chart_qry": [
                        {"dt": "20251229", "cur_prc": "70000"},
                        {"dt": "20251226", "cur_prc": "69000"},
                    ],
                    "return_code": 0,
                },
                headers={"cont-yn": "Y", "next-key": "KEY-2"},
            ),
        )
        client, _ = make_client(transport)
        bars = client.get_daily_bars("005930", base_date=date(2025, 12, 29), limit=2)
        self.assertEqual([bar.close for bar in bars], [69000, 70000])
        self.assertEqual(len(transport.requests), 2)

    def test_daily_bars_validation_and_bad_rows(self):
        client, _ = make_client(FakeTransport())
        with self.assertRaises(ValueError):
            client.get_daily_bars("005930", limit=0)

        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response(
                    {
                        "stk_cd": "005930",
                        "stk_dt_pole_chart_qry": [{"dt": "bad", "cur_prc": "1"}],
                        "return_code": 0,
                    }
                ),
            )
        )
        with self.assertRaises(KiwoomApiError):
            client.get_daily_bars("005930")

        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response(
                    {"stk_cd": "005930", "stk_dt_pole_chart_qry": {}, "return_code": 0}
                ),
            )
        )
        with self.assertRaises(KiwoomApiError):
            client.get_daily_bars("005930")

    def test_deposit_and_holdings(self):
        transport = FakeTransport(
            token_response(),
            json_response(
                {"ord_alow_amt": "000001234567", "entr": "999", "return_code": 0}
            ),
            json_response(
                {
                    "acnt_evlt_remn_indv_tot": [
                        {
                            "stk_cd": "A005930",
                            "stk_nm": "삼성전자",
                            "rmnd_qty": "3",
                            "trde_able_qty": "2",
                            "pur_pric": "100",
                            "cur_prc": "110",
                        },
                        {
                            "stk_cd": "005930",
                            "stk_nm": "삼성전자",
                            "rmnd_qty": "2",
                            "trde_able_qty": "2",
                            "pur_pric": "200",
                            "cur_prc": "120",
                        },
                        {
                            "stk_cd": "A000660",
                            "stk_nm": "SK하이닉스",
                            "rmnd_qty": "5",
                            "trde_able_qty": "0",
                            "pur_pric": "300",
                            "cur_prc": "310",
                        },
                        {
                            "stk_cd": "A035420",
                            "stk_nm": "NAVER",
                            "rmnd_qty": "0",
                            "trde_able_qty": "0",
                            "pur_pric": "0",
                            "cur_prc": "0",
                        },
                        {
                            "stk_cd": "A051910",
                            "stk_nm": "LG화학",
                            "rmnd_qty": "1",
                            "pur_pric": "10",
                            "cur_prc": "11",
                        },
                    ],
                    "return_code": 0,
                }
            ),
        )
        client, _ = make_client(transport)
        self.assertEqual(client.get_deposit(), 1234567)
        holdings = client.get_holdings()
        self.assertEqual(set(holdings), {"005930", "000660", "051910"})
        self.assertEqual(holdings["005930"].qty, 5)
        self.assertEqual(holdings["005930"].sellable_qty, 4)
        self.assertEqual(holdings["005930"].avg_price, 140)
        self.assertEqual(holdings["005930"].current_price, 120)
        self.assertEqual(holdings["000660"].sellable_qty, 0)
        self.assertEqual(holdings["000660"].qty, 5)
        # Missing trde_able_qty is treated as fully sellable.
        self.assertEqual(holdings["051910"].qty, 1)
        self.assertEqual(holdings["051910"].sellable_qty, 1)

        deposit_req = transport.requests[1]
        self.assertEqual(deposit_req["headers"]["api-id"], "kt00001")
        self.assertEqual(deposit_req["json"], {"qry_tp": "2"})
        holdings_req = transport.requests[2]
        self.assertEqual(holdings_req["headers"]["api-id"], "kt00018")
        self.assertEqual(
            holdings_req["json"], {"qry_tp": "1", "dmst_stex_tp": "KRX"}
        )

    def test_deposit_falls_back_to_entr(self):
        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response({"ord_alow_amt": "", "entr": "5000", "return_code": 0}),
            )
        )
        self.assertEqual(client.get_deposit(), 5000)

    def test_holdings_invalid_list_raises(self):
        client, _ = make_client(
            FakeTransport(
                token_response(),
                json_response(
                    {"acnt_evlt_remn_indv_tot": "bad", "return_code": 0}
                ),
            )
        )
        with self.assertRaises(KiwoomApiError):
            client.get_holdings()

    def test_order_payloads(self):
        transport = FakeTransport(
            token_response(),
            json_response({"ord_no": "00024", "return_code": 0, "return_msg": "ok"}),
            json_response({"ord_no": "00025", "return_code": 0, "return_msg": "ok"}),
            json_response({"ord_no": "00026", "return_code": 0, "return_msg": "ok"}),
            json_response(
                {
                    "ord_no": "00027",
                    "base_orig_ord_no": "00026",
                    "return_code": 0,
                    "return_msg": "ok",
                }
            ),
        )
        client, _ = make_client(transport)
        market_buy = client.buy("005930", 10)
        limit_buy = client.buy("005930", 2, price=70000)
        market_sell = client.sell("005930", 4)
        cancel = client.cancel("00026", "005930")

        self.assertEqual(market_buy.order_no, "00024")
        self.assertEqual(market_buy.side, "BUY")
        self.assertEqual(limit_buy.order_no, "00025")
        self.assertEqual(market_sell.order_no, "00026")
        self.assertEqual(cancel.order_no, "00027")
        self.assertEqual(cancel.side, "CANCEL")

        buy_req = transport.requests[1]
        self.assertEqual(buy_req["headers"]["api-id"], "kt10000")
        self.assertEqual(buy_req["url"], "https://mockapi.kiwoom.com/api/dostk/ordr")
        self.assertEqual(
            buy_req["json"],
            {
                "dmst_stex_tp": "KRX",
                "stk_cd": "005930",
                "ord_qty": "10",
                "ord_uv": "",
                "trde_tp": "3",
                "cond_uv": "",
            },
        )
        limit_req = transport.requests[2]
        self.assertEqual(limit_req["headers"]["api-id"], "kt10000")
        self.assertEqual(limit_req["json"]["trde_tp"], "0")
        self.assertEqual(limit_req["json"]["ord_uv"], "70000")
        sell_req = transport.requests[3]
        self.assertEqual(sell_req["headers"]["api-id"], "kt10001")
        self.assertEqual(sell_req["json"]["ord_qty"], "4")
        self.assertEqual(sell_req["json"]["trde_tp"], "3")
        cancel_req = transport.requests[4]
        self.assertEqual(cancel_req["headers"]["api-id"], "kt10003")
        self.assertEqual(
            cancel_req["json"],
            {
                "dmst_stex_tp": "KRX",
                "orig_ord_no": "00026",
                "stk_cd": "005930",
                "cncl_qty": "0",
            },
        )

    def test_invalid_order_arguments_do_not_call_api(self):
        transport = FakeTransport()
        client, _ = make_client(transport)
        with self.assertRaises(ValueError):
            client.buy("005930", 0)
        with self.assertRaises(ValueError):
            client.buy("005930", -1)
        with self.assertRaises(ValueError):
            client.buy("005930", 1, price=0)
        with self.assertRaises(ValueError):
            client.cancel("", "005930")
        with self.assertRaises(ValueError):
            client.cancel("1", "005930", qty=-1)
        self.assertEqual(transport.requests, [])


class _Handler(BaseHTTPRequestHandler):
    received = []

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length)
        type(self).received.append(
            {
                "path": self.path,
                "headers": {k.lower(): v for k, v in self.headers.items()},
                "body": body,
            }
        )
        if self.path == "/fail":
            payload = b'{"error":"nope"}'
            self.send_response(400)
        else:
            payload = b'{"ok":true}'
            self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format, *args):
        pass


class UrllibTransportTests(unittest.TestCase):
    def test_posts_json_and_returns_error_responses(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        server.daemon_threads = True
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            port = server.server_address[1]
            transport = UrllibTransport()
            ok = transport.post(
                f"http://127.0.0.1:{port}/oauth2/token",
                {"Content-Type": "application/json", "api-id": "au10001"},
                b'{"a": 1}',
                5.0,
            )
            self.assertEqual(ok.status, 200)
            self.assertEqual(json.loads(ok.body), {"ok": True})
            request = _Handler.received[-1]
            self.assertEqual(request["body"], b'{"a": 1}')
            self.assertEqual(request["headers"]["api-id"], "au10001")
            self.assertEqual(request["headers"]["content-type"], "application/json")

            failed = transport.post(
                f"http://127.0.0.1:{port}/fail",
                {"Content-Type": "application/json"},
                b"{}",
                5.0,
            )
            self.assertEqual(failed.status, 400)
            self.assertEqual(json.loads(failed.body), {"error": "nope"})
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == "__main__":
    unittest.main()
