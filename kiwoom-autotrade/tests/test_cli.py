import io
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from kiwoom_autotrade import cli
from kiwoom_autotrade.client import KiwoomApiError
from kiwoom_autotrade.config import ConfigError, Settings
from kiwoom_autotrade.models import Quote
from kiwoom_autotrade.state import State
from kiwoom_autotrade.strategy import Decision, Signal
from kiwoom_autotrade.trader import Analysis


class _QuoteClientStub:
    def __init__(self, quotes):
        self.quotes = quotes

    def get_quote(self, symbol):
        if symbol not in self.quotes:
            raise KiwoomApiError(f"no quote for {symbol}", api_id="ka10001")
        return self.quotes[symbol]


class _BrokerStub:
    def __init__(self, holdings):
        self._holdings = holdings

    def holdings(self):
        return dict(self._holdings)


class _TraderStub:
    def __init__(self, *, analyses=None, quotes=None, holdings=None):
        self._analyses = analyses or []
        self.client = _QuoteClientStub(quotes or {})
        self.broker = _BrokerStub(holdings or {})
        self.state = State(kind="paper", cash=0)
        self.run_calls = []

    def analyze(self, symbols=None):
        return self._analyses

    def run(self, *, once=False, ignore_market_hours=False):
        self.run_calls.append((once, ignore_market_hours))


def make_settings(tmp, **overrides):
    values = dict(
        app_key="key",
        app_secret="secret",
        state_file=Path(tmp) / "state.json",
    )
    values.update(overrides)
    return Settings(**values)


class CliTests(unittest.TestCase):
    def test_balance_paper_uses_local_state(self):
        with TemporaryDirectory() as tmp:
            settings = make_settings(tmp, initial_cash_krw=5000)
            stdout = io.StringIO()
            with patch.object(
                cli, "load_settings", return_value=settings
            ), redirect_stdout(stdout):
                code = cli.main(["balance"])
            self.assertEqual(code, 0)
            out = stdout.getvalue()
            self.assertIn("paper cash: 5000 KRW", out)
            self.assertIn("paper positions: none", out)
            self.assertFalse(settings.state_file.exists())

    def test_signal_prints_decision_and_places_no_orders(self):
        with TemporaryDirectory() as tmp:
            settings = make_settings(tmp, symbols=("005930",))
            analysis = Analysis(
                symbol="005930",
                quote=Quote("005930", "삼성전자", 70000, 1.0, 100),
                decision=Decision(
                    Signal.BUY,
                    "short MA 71000.00 > long MA 70000.00",
                    71000.0,
                    70000.0,
                ),
                holding=None,
            )
            trader = _TraderStub(analyses=[analysis])
            stdout = io.StringIO()
            with patch.object(
                cli, "load_settings", return_value=settings
            ), patch.object(
                cli, "build_trader", return_value=trader
            ), redirect_stdout(stdout):
                code = cli.main(["signal", "005930"])
            self.assertEqual(code, 0)
            out = stdout.getvalue()
            self.assertIn("signal=BUY", out)
            self.assertIn("no orders were placed", out)
            self.assertEqual(trader.run_calls, [])

    def test_quote_prints_quotes_and_reports_failures(self):
        with TemporaryDirectory() as tmp:
            settings = make_settings(tmp, symbols=("005930", "000660"))
            client = _QuoteClientStub(
                quotes={
                    "005930": Quote("005930", "삼성전자", 70000, 1.5, 100)
                }
            )
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch.object(
                cli, "load_settings", return_value=settings
            ), patch.object(
                cli, "build_client", return_value=client
            ), redirect_stdout(stdout), redirect_stderr(stderr):
                code = cli.main(["quote"])
            self.assertEqual(code, 1)
            self.assertIn("005930 삼성전자 price=70000", stdout.getvalue())
            self.assertIn("000660: ERROR", stderr.getvalue())

    def test_check_prints_quote(self):
        with TemporaryDirectory() as tmp:
            settings = make_settings(tmp, symbols=("005930",))
            client = _QuoteClientStub(
                quotes={
                    "005930": Quote("005930", "삼성전자", 70000, 1.5, 100)
                }
            )
            stdout = io.StringIO()
            with patch.object(
                cli, "load_settings", return_value=settings
            ), patch.object(
                cli, "build_client", return_value=client
            ), redirect_stdout(stdout):
                code = cli.main(["check"])
            self.assertEqual(code, 0)
            self.assertIn("OK: 005930 삼성전자 price=70000", stdout.getvalue())

    def test_run_passes_flags_and_warns_for_non_dry_run(self):
        with TemporaryDirectory() as tmp:
            settings = make_settings(tmp, dry_run=False, env="mock")
            trader = _TraderStub()
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch.object(
                cli, "load_settings", return_value=settings
            ), patch.object(
                cli, "build_trader", return_value=trader
            ), redirect_stdout(stdout), redirect_stderr(stderr):
                code = cli.main(["run", "--once", "--ignore-market-hours"])
            self.assertEqual(code, 0)
            self.assertEqual(trader.run_calls, [(True, True)])
            self.assertIn("ignored", stderr.getvalue())

    def test_config_error_returns_nonzero(self):
        stdout, stderr = io.StringIO(), io.StringIO()
        with patch.object(
            cli, "load_settings", side_effect=ConfigError("bad config")
        ), redirect_stdout(stdout), redirect_stderr(stderr):
            code = cli.main(["check"])
        self.assertEqual(code, 1)
        self.assertIn("error: bad config", stderr.getvalue())

    def test_parser_requires_a_command(self):
        with redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit) as ctx:
                cli.main([])
        self.assertNotEqual(ctx.exception.code, 0)


if __name__ == "__main__":
    unittest.main()
