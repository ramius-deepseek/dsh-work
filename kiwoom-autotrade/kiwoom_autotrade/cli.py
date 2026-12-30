"""Command line entry point: ``python -m kiwoom_autotrade``."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from .broker import BrokerError, KiwoomBroker, PaperBroker
from .client import KiwoomApiError, KiwoomClient
from .config import ConfigError, Settings, load_settings
from .risk import RiskManager
from .state import StateError, StateStore
from .strategy import MovingAverageStrategy
from .trader import Trader


def build_client(settings: Settings) -> KiwoomClient:
    """Create the REST client (used directly by check/quote)."""
    return KiwoomClient(settings)


def build_trader(settings: Settings) -> Trader:
    """Wire settings into a ready-to-use trader."""
    client = build_client(settings)
    strategy = MovingAverageStrategy(settings.short_window, settings.long_window)
    risk = RiskManager(settings.order_amount_krw, settings.max_positions)
    kind = settings.state_kind
    store = StateStore(settings.state_file, kind)
    state = store.load(
        initial_cash=settings.initial_cash_krw if settings.dry_run else None
    )
    broker = PaperBroker(state) if settings.dry_run else KiwoomBroker(client)
    return Trader(
        settings,
        client=client,
        broker=broker,
        strategy=strategy,
        risk=risk,
        store=store,
        state=state,
    )


def _banner(settings: Settings) -> str:
    mode = (
        "paper (local simulated fills)"
        if settings.dry_run
        else "orders (sent to the Kiwoom account)"
    )
    return (
        f"env={settings.env} base_url={settings.base_url} mode={mode} "
        f"symbols={','.join(settings.symbols)} state={settings.state_file}"
    )


def _cmd_check(
    settings: Settings, client: KiwoomClient, args: argparse.Namespace
) -> int:
    print(_banner(settings))
    quote = client.get_quote(settings.symbols[0])
    print(
        f"OK: {quote.symbol} {quote.name} price={quote.price} "
        f"change_rate={quote.change_rate:+.2f}%"
    )
    return 0


def _cmd_quote(
    settings: Settings, client: KiwoomClient, args: argparse.Namespace
) -> int:
    symbols = tuple(args.symbols) if args.symbols else settings.symbols
    failed = 0
    for symbol in symbols:
        try:
            quote = client.get_quote(symbol)
        except KiwoomApiError as exc:
            print(f"{symbol}: ERROR {exc}", file=sys.stderr)
            failed += 1
            continue
        print(
            f"{quote.symbol} {quote.name} price={quote.price} "
            f"change_rate={quote.change_rate:+.2f}% volume={quote.volume}"
        )
    return 1 if failed else 0


def _cmd_signal(settings: Settings, trader: Trader, args: argparse.Namespace) -> int:
    print(_banner(settings))
    symbols = tuple(args.symbols) if args.symbols else settings.symbols
    for item in trader.analyze(symbols):
        if item.quote is None or item.decision is None:
            print(f"{item.symbol}: market data unavailable")
            continue
        decision = item.decision
        held = item.holding.qty if item.holding is not None else 0
        if decision.short_ma is None or decision.long_ma is None:
            ma = "insufficient history"
        else:
            ma = (
                f"short_ma={decision.short_ma:.2f} "
                f"long_ma={decision.long_ma:.2f}"
            )
        print(
            f"{item.symbol} {item.quote.name} price={item.quote.price} {ma} "
            f"held={held} signal={decision.signal.value} ({decision.reason})"
        )
    print("no orders were placed")
    return 0


def _cmd_balance(settings: Settings, trader: Trader, args: argparse.Namespace) -> int:
    print(_banner(settings))
    if settings.dry_run:
        state = trader.state
        print(f"paper cash: {state.cash} KRW")
        holdings = trader.broker.holdings()
        if not holdings:
            print("paper positions: none")
        for symbol, holding in sorted(holdings.items()):
            cost = holding.qty * holding.avg_price
            print(
                f"paper position: {symbol} qty={holding.qty} "
                f"avg_price={holding.avg_price} cost={cost}"
            )
        if state.orders:
            print("last order per symbol:")
            for symbol, entry in sorted(state.orders.items()):
                print(
                    f"  {symbol}: side={entry.get('side')} qty={entry.get('qty')} "
                    f"price={entry.get('price')} date={entry.get('date')} "
                    f"order_no={entry.get('order_no')}"
                )
    else:
        print(f"available cash: {trader.client.get_deposit()} KRW")
        holdings = trader.client.get_holdings()
        if not holdings:
            print("holdings: none")
        for symbol, holding in sorted(holdings.items()):
            print(
                f"holding: {symbol} {holding.name} qty={holding.qty} "
                f"sellable={holding.sellable_qty} avg_price={holding.avg_price} "
                f"current_price={holding.current_price}"
            )
    return 0


def _cmd_run(settings: Settings, trader: Trader, args: argparse.Namespace) -> int:
    print(_banner(settings), flush=True)
    if args.ignore_market_hours and not settings.dry_run:
        print(
            "note: --ignore-market-hours is ignored when orders are not dry-run",
            file=sys.stderr,
        )
    trader.run(once=args.once, ignore_market_hours=args.ignore_market_hours)
    return 0


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m kiwoom_autotrade",
        description=(
            "Kiwoom Securities REST API automated trading "
            "(moving-average strategy, paper trading by default)."
        ),
    )
    parser.add_argument(
        "--env-file",
        type=Path,
        default=None,
        help="path to a .env file (default: ./.env when present)",
    )
    parser.add_argument(
        "--verbose", "-v", action="store_true", help="enable debug logging"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check", help="validate credentials and fetch a quote")
    quote = sub.add_parser("quote", help="print current quotes for symbols")
    quote.add_argument("symbols", nargs="*", help="stock codes (default: KIWOOM_SYMBOLS)")
    signal = sub.add_parser(
        "signal", help="show moving averages and signals without ordering"
    )
    signal.add_argument(
        "symbols", nargs="*", help="stock codes (default: KIWOOM_SYMBOLS)"
    )
    sub.add_parser(
        "balance", help="show paper portfolio or account cash and holdings"
    )
    run = sub.add_parser("run", help="run the strategy loop (Ctrl+C to stop)")
    run.add_argument(
        "--once", action="store_true", help="run a single cycle and exit"
    )
    run.add_argument(
        "--ignore-market-hours",
        action="store_true",
        help="dry-run only: evaluate outside the KRX regular session",
    )
    return parser


_CLIENT_HANDLERS = {
    "check": _cmd_check,
    "quote": _cmd_quote,
}

_HANDLERS = {
    "signal": _cmd_signal,
    "balance": _cmd_balance,
    "run": _cmd_run,
}


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        datefmt="%H:%M:%S",
    )
    try:
        settings = load_settings(env_file=args.env_file)
        if args.command in _CLIENT_HANDLERS:
            return _CLIENT_HANDLERS[args.command](
                settings, build_client(settings), args
            )
        return _HANDLERS[args.command](settings, build_trader(settings), args)
    except (ConfigError, StateError, KiwoomApiError, BrokerError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped.")
        return 0
