"""Configuration loading and validation.

Every setting comes from an environment variable.  When ``load_settings`` is
called without an explicit ``environ`` mapping it also reads ``./.env`` (if the
file exists) and lets existing environment variables take precedence.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Mapping

MOCK_BASE_URL = "https://mockapi.kiwoom.com"
LIVE_BASE_URL = "https://api.kiwoom.com"

ENV_MOCK = "mock"
ENV_LIVE = "live"

#: Must be set to this exact phrase (together with KIWOOM_DRY_RUN=false and
#: KIWOOM_ENV=live) before real-money orders are allowed.
LIVE_CONFIRM_PHRASE = "YES_TRADE_REAL_MONEY"

DEFAULT_SYMBOL = "005930"


class ConfigError(Exception):
    """Raised when the configuration is missing or invalid."""


@dataclass(frozen=True)
class Settings:
    """Resolved settings.  Secrets are excluded from ``repr``."""

    app_key: str = field(default="", repr=False)
    app_secret: str = field(default="", repr=False)
    env: str = ENV_MOCK
    dry_run: bool = True
    symbols: tuple[str, ...] = (DEFAULT_SYMBOL,)
    short_window: int = 5
    long_window: int = 20
    order_amount_krw: int = 100_000
    initial_cash_krw: int = 1_000_000
    max_positions: int = 3
    poll_interval_sec: int = 60
    rate_limit_per_sec: float = 1.0
    holidays: frozenset[date] = frozenset()
    state_file: Path = Path("~/.kiwoom_autotrade/state.json")

    @property
    def base_url(self) -> str:
        """Kiwoom API host for the selected environment."""
        return LIVE_BASE_URL if self.env == ENV_LIVE else MOCK_BASE_URL

    @property
    def state_kind(self) -> str:
        """``paper`` for dry runs, ``orders`` for order submission ledgers."""
        return "paper" if self.dry_run else "orders"

    @property
    def live_orders(self) -> bool:
        """True when orders would be sent to a real-money account."""
        return self.env == ENV_LIVE and not self.dry_run


def default_state_file(env: str, dry_run: bool) -> Path:
    """Default state path, separated per environment and trading mode."""
    kind = "paper" if dry_run else "orders"
    return Path.home() / ".kiwoom_autotrade" / f"{env}-{kind}.json"


def read_env_file(path: Path) -> dict[str, str]:
    """Parse a simple ``KEY=VALUE`` file.

    Blank lines and lines starting with ``#`` are skipped, an optional
    ``export `` prefix is accepted, surrounding quotes are removed and inline
    `` #`` comments are stripped from unquoted values.
    """
    values: dict[str, str] = {}
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        raise ConfigError(f"cannot read env file {path}: {exc}") from exc
    for lineno, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        if "=" not in line:
            raise ConfigError(f"{path}:{lineno}: expected KEY=VALUE")
        key, value = line.split("=", 1)
        key = key.strip()
        if not key:
            raise ConfigError(f"{path}:{lineno}: empty variable name")
        value = value.strip()
        if value and value[0] in "\"'":
            quote = value[0]
            end = value.find(quote, 1)
            if end == -1:
                raise ConfigError(f"{path}:{lineno}: unterminated quote")
            trailing = value[end + 1:].strip()
            if trailing and not trailing.startswith("#"):
                raise ConfigError(
                    f"{path}:{lineno}: unexpected text after quoted value"
                )
            value = value[1:end]
        else:
            comment = value.find(" #")
            if comment != -1:
                value = value[:comment].rstrip()
        values[key] = value
    return values


def _parse_bool(raw: str | None, default: bool, name: str) -> bool:
    if raw is None or raw.strip() == "":
        return default
    lowered = raw.strip().lower()
    if lowered in {"1", "true", "yes", "y", "on"}:
        return True
    if lowered in {"0", "false", "no", "n", "off"}:
        return False
    raise ConfigError(f"{name} must be a boolean (true/false), got {raw!r}")


def _parse_int(raw: str | None, default: int, name: str, minimum: int | None = None) -> int:
    if raw is None or raw.strip() == "":
        return default
    try:
        parsed = int(raw.strip(), 10)
    except ValueError:
        raise ConfigError(f"{name} must be an integer, got {raw!r}") from None
    if minimum is not None and parsed < minimum:
        raise ConfigError(f"{name} must be >= {minimum}, got {parsed}")
    return parsed


def _parse_rate(raw: str | None, default: float, name: str) -> float:
    if raw is None or raw.strip() == "":
        return default
    try:
        parsed = float(raw.strip())
    except ValueError:
        raise ConfigError(f"{name} must be a number, got {raw!r}") from None
    if parsed <= 0:
        raise ConfigError(f"{name} must be greater than 0, got {parsed}")
    return parsed


def _parse_holidays(raw: str | None) -> frozenset[date]:
    if raw is None or raw.strip() == "":
        return frozenset()
    holidays: set[date] = set()
    for token in raw.split(","):
        token = token.strip()
        if not token:
            continue
        try:
            if len(token) == 8 and token.isdigit():
                day = date(int(token[:4]), int(token[4:6]), int(token[6:8]))
            else:
                day = date.fromisoformat(token)
        except ValueError:
            raise ConfigError(
                f"KIWOOM_HOLIDAYS must be comma-separated YYYYMMDD or YYYY-MM-DD dates, got {token!r}"
            ) from None
        holidays.add(day)
    return frozenset(holidays)


def _parse_symbols(raw: str | None, name: str) -> tuple[str, ...]:
    text = DEFAULT_SYMBOL if raw is None or raw.strip() == "" else raw
    symbols = tuple(dict.fromkeys(part.strip() for part in text.split(",") if part.strip()))
    if not symbols:
        raise ConfigError(f"{name} must contain at least one stock code")
    return symbols


def load_settings(
    environ: Mapping[str, str] | None = None,
    env_file: Path | str | None = None,
) -> Settings:
    """Build :class:`Settings` from the environment.

    Args:
        environ: Mapping to read instead of ``os.environ`` (used by tests).
        env_file: Optional ``.env`` path.  When omitted and no ``environ`` is
            given, ``./.env`` is loaded if it exists.
    """
    environment: dict[str, str] = dict(os.environ if environ is None else environ)
    if env_file is None and environ is None:
        candidate = Path(".env")
        if candidate.is_file():
            env_file = candidate
    if env_file is not None:
        path = Path(env_file)
        if not path.is_file():
            raise ConfigError(f"env file not found: {path}")
        for key, value in read_env_file(path).items():
            environment.setdefault(key, value)

    def value(name: str) -> str | None:
        raw = environment.get(name)
        if raw is None or raw.strip() == "":
            return None
        return raw.strip()

    app_key = value("KIWOOM_APP_KEY") or ""
    app_secret = value("KIWOOM_APP_SECRET") or ""
    if not app_key or not app_secret:
        raise ConfigError(
            "KIWOOM_APP_KEY and KIWOOM_APP_SECRET are required; copy .env.example to .env and fill them in"
        )

    env = (value("KIWOOM_ENV") or ENV_MOCK).lower()
    if env not in (ENV_MOCK, ENV_LIVE):
        raise ConfigError(f"KIWOOM_ENV must be {ENV_MOCK!r} or {ENV_LIVE!r}, got {env!r}")

    dry_run = _parse_bool(value("KIWOOM_DRY_RUN"), True, "KIWOOM_DRY_RUN")
    symbols = _parse_symbols(value("KIWOOM_SYMBOLS"), "KIWOOM_SYMBOLS")
    short_window = _parse_int(value("KIWOOM_SHORT_WINDOW"), 5, "KIWOOM_SHORT_WINDOW", minimum=1)
    long_window = _parse_int(value("KIWOOM_LONG_WINDOW"), 20, "KIWOOM_LONG_WINDOW", minimum=2)
    if short_window >= long_window:
        raise ConfigError("KIWOOM_SHORT_WINDOW must be smaller than KIWOOM_LONG_WINDOW")
    order_amount_krw = _parse_int(
        value("KIWOOM_ORDER_AMOUNT_KRW"), 100_000, "KIWOOM_ORDER_AMOUNT_KRW", minimum=1
    )
    initial_cash_krw = _parse_int(
        value("KIWOOM_INITIAL_CASH_KRW"), 1_000_000, "KIWOOM_INITIAL_CASH_KRW", minimum=1
    )
    max_positions = _parse_int(value("KIWOOM_MAX_POSITIONS"), 3, "KIWOOM_MAX_POSITIONS", minimum=1)
    poll_interval_sec = _parse_int(
        value("KIWOOM_POLL_INTERVAL"), 60, "KIWOOM_POLL_INTERVAL", minimum=1
    )
    default_rate = 5.0 if env == ENV_LIVE else 1.0
    rate_limit_per_sec = _parse_rate(
        value("KIWOOM_RATE_LIMIT_PER_SEC"), default_rate, "KIWOOM_RATE_LIMIT_PER_SEC"
    )
    holidays = _parse_holidays(value("KIWOOM_HOLIDAYS"))
    state_raw = value("KIWOOM_STATE_FILE")
    state_file = Path(state_raw).expanduser() if state_raw else default_state_file(env, dry_run)

    if env == ENV_LIVE and not dry_run:
        confirmation = environment.get("KIWOOM_LIVE_CONFIRM", "").strip()
        if confirmation != LIVE_CONFIRM_PHRASE:
            raise ConfigError(
                "Refusing to place real-money orders. Set KIWOOM_ENV=live, "
                f"KIWOOM_DRY_RUN=false and KIWOOM_LIVE_CONFIRM={LIVE_CONFIRM_PHRASE} "
                "only if you understand the risk. Use the mock environment first."
            )

    return Settings(
        app_key=app_key,
        app_secret=app_secret,
        env=env,
        dry_run=dry_run,
        symbols=symbols,
        short_window=short_window,
        long_window=long_window,
        order_amount_krw=order_amount_krw,
        initial_cash_krw=initial_cash_krw,
        max_positions=max_positions,
        poll_interval_sec=poll_interval_sec,
        rate_limit_per_sec=rate_limit_per_sec,
        holidays=holidays,
        state_file=state_file,
    )
