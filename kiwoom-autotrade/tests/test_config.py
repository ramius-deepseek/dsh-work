import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from kiwoom_autotrade.config import (
    LIVE_CONFIRM_PHRASE,
    ConfigError,
    default_state_file,
    load_settings,
    read_env_file,
)


def base_env(**overrides):
    env = {"KIWOOM_APP_KEY": "app-key", "KIWOOM_APP_SECRET": "app-secret"}
    env.update(overrides)
    return env


class LoadSettingsTests(unittest.TestCase):
    def test_defaults_are_safe_and_use_mock_paper_mode(self):
        settings = load_settings(environ=base_env())
        self.assertEqual(settings.env, "mock")
        self.assertTrue(settings.dry_run)
        self.assertEqual(settings.base_url, "https://mockapi.kiwoom.com")
        self.assertEqual(settings.symbols, ("005930",))
        self.assertEqual(settings.short_window, 5)
        self.assertEqual(settings.long_window, 20)
        self.assertEqual(settings.order_amount_krw, 100_000)
        self.assertEqual(settings.initial_cash_krw, 1_000_000)
        self.assertEqual(settings.max_positions, 3)
        self.assertEqual(settings.poll_interval_sec, 60)
        self.assertEqual(settings.rate_limit_per_sec, 1.0)
        self.assertEqual(settings.holidays, frozenset())
        self.assertEqual(settings.state_file, default_state_file("mock", True))
        self.assertEqual(settings.state_file.name, "mock-paper.json")
        self.assertEqual(settings.state_kind, "paper")
        self.assertFalse(settings.live_orders)
        self.assertNotIn("app-key", repr(settings))
        self.assertNotIn("app-secret", repr(settings))

    def test_missing_keys_raise(self):
        with self.assertRaises(ConfigError):
            load_settings(environ={})
        with self.assertRaises(ConfigError):
            load_settings(environ=base_env(KIWOOM_APP_KEY="  "))
        with self.assertRaises(ConfigError):
            load_settings(environ={"KIWOOM_APP_KEY": "only-key"})

    def test_live_orders_require_confirmation(self):
        env = base_env(KIWOOM_ENV="live", KIWOOM_DRY_RUN="false")
        with self.assertRaises(ConfigError) as ctx:
            load_settings(environ=env)
        self.assertIn(LIVE_CONFIRM_PHRASE, str(ctx.exception))
        with self.assertRaises(ConfigError):
            load_settings(
                environ={**env, "KIWOOM_LIVE_CONFIRM": "yes"}
            )

        settings = load_settings(
            environ={**env, "KIWOOM_LIVE_CONFIRM": LIVE_CONFIRM_PHRASE}
        )
        self.assertEqual(settings.env, "live")
        self.assertFalse(settings.dry_run)
        self.assertTrue(settings.live_orders)
        self.assertEqual(settings.base_url, "https://api.kiwoom.com")
        self.assertEqual(settings.rate_limit_per_sec, 5.0)
        self.assertEqual(settings.state_kind, "orders")
        self.assertEqual(settings.state_file.name, "live-orders.json")

    def test_live_dry_run_is_allowed_without_confirmation(self):
        settings = load_settings(environ=base_env(KIWOOM_ENV="live"))
        self.assertEqual(settings.env, "live")
        self.assertTrue(settings.dry_run)
        self.assertFalse(settings.live_orders)
        self.assertEqual(settings.base_url, "https://api.kiwoom.com")
        self.assertEqual(settings.rate_limit_per_sec, 5.0)
        self.assertEqual(settings.state_file.name, "live-paper.json")

    def test_mock_orders_do_not_need_confirmation(self):
        settings = load_settings(
            environ=base_env(KIWOOM_ENV="mock", KIWOOM_DRY_RUN="false")
        )
        self.assertFalse(settings.dry_run)
        self.assertFalse(settings.live_orders)
        self.assertEqual(settings.base_url, "https://mockapi.kiwoom.com")
        self.assertEqual(settings.state_file.name, "mock-orders.json")

    def test_symbols_are_trimmed_and_deduplicated(self):
        settings = load_settings(
            environ=base_env(KIWOOM_SYMBOLS=" 005930, 000660,005930 ,")
        )
        self.assertEqual(settings.symbols, ("005930", "000660"))

    def test_holidays_and_state_file_override(self):
        settings = load_settings(
            environ=base_env(
                KIWOOM_HOLIDAYS="20260101, 2026-12-25",
                KIWOOM_STATE_FILE="~/custom-state.json",
                KIWOOM_RATE_LIMIT_PER_SEC="0.5",
            )
        )
        self.assertEqual(
            settings.holidays,
            frozenset({date(2026, 1, 1), date(2026, 12, 25)}),
        )
        self.assertEqual(
            settings.state_file, Path("~/custom-state.json").expanduser()
        )
        self.assertEqual(settings.rate_limit_per_sec, 0.5)

    def test_invalid_values_raise_config_error(self):
        cases = [
            {"KIWOOM_ENV": "prod"},
            {"KIWOOM_DRY_RUN": "maybe"},
            {"KIWOOM_SHORT_WINDOW": "20", "KIWOOM_LONG_WINDOW": "20"},
            {"KIWOOM_SHORT_WINDOW": "21", "KIWOOM_LONG_WINDOW": "20"},
            {"KIWOOM_SHORT_WINDOW": "0"},
            {"KIWOOM_LONG_WINDOW": "1"},
            {"KIWOOM_SHORT_WINDOW": "abc"},
            {"KIWOOM_ORDER_AMOUNT_KRW": "0"},
            {"KIWOOM_INITIAL_CASH_KRW": "-1"},
            {"KIWOOM_MAX_POSITIONS": "0"},
            {"KIWOOM_POLL_INTERVAL": "0"},
            {"KIWOOM_RATE_LIMIT_PER_SEC": "0"},
            {"KIWOOM_RATE_LIMIT_PER_SEC": "fast"},
            {"KIWOOM_HOLIDAYS": "2026-13-01"},
            {"KIWOOM_HOLIDAYS": "soon"},
            {"KIWOOM_SYMBOLS": " , "},
        ]
        for overrides in cases:
            with self.subTest(overrides=overrides):
                with self.assertRaises(ConfigError):
                    load_settings(environ=base_env(**overrides))

    def test_env_file_is_loaded_without_overriding_existing_env(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text(
                "# comment\n"
                "\n"
                "KIWOOM_APP_KEY=file-key\n"
                'KIWOOM_APP_SECRET="file-secret"\n'
                'export KIWOOM_SYMBOLS="000660, 005930"  # two symbols\n'
                "KIWOOM_POLL_INTERVAL=5 # five seconds\n",
                encoding="utf-8",
            )
            settings = load_settings(
                environ={"KIWOOM_APP_KEY": "env-key"}, env_file=path
            )
            self.assertEqual(settings.app_key, "env-key")
            self.assertEqual(settings.app_secret, "file-secret")
            self.assertEqual(settings.symbols, ("000660", "005930"))
            self.assertEqual(settings.poll_interval_sec, 5)

            file_only = load_settings(environ={}, env_file=path)
            self.assertEqual(file_only.app_key, "file-key")

    def test_missing_explicit_env_file_raises(self):
        with TemporaryDirectory() as tmp:
            with self.assertRaises(ConfigError):
                load_settings(
                    environ={}, env_file=Path(tmp) / "does-not-exist.env"
                )

    def test_repr_of_settings_has_no_secrets(self):
        settings = load_settings(environ=base_env())
        text = repr(settings)
        self.assertNotIn("app-key", text)
        self.assertNotIn("app-secret", text)


class ReadEnvFileTests(unittest.TestCase):
    def test_parse_errors(self):
        with TemporaryDirectory() as tmp:
            bad_line = Path(tmp) / "bad.env"
            bad_line.write_text("NOT_A_PAIR\n", encoding="utf-8")
            with self.assertRaises(ConfigError):
                read_env_file(bad_line)

            unterminated = Path(tmp) / "quote.env"
            unterminated.write_text('KEY="oops\n', encoding="utf-8")
            with self.assertRaises(ConfigError):
                read_env_file(unterminated)

            trailing = Path(tmp) / "trailing.env"
            trailing.write_text('KEY="ok" junk\n', encoding="utf-8")
            with self.assertRaises(ConfigError):
                read_env_file(trailing)

    def test_quoted_and_unquoted_values(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text(
                "A=plain\n"
                "B='single quoted'\n"
                'C="double quoted"\n'
                "D=value # comment\n"
                "export E=exported\n",
                encoding="utf-8",
            )
            self.assertEqual(
                read_env_file(path),
                {
                    "A": "plain",
                    "B": "single quoted",
                    "C": "double quoted",
                    "D": "value",
                    "E": "exported",
                },
            )


if __name__ == "__main__":
    unittest.main()
