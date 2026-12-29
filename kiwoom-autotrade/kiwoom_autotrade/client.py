"""Minimal Kiwoom Securities REST API client (standard library only).

Endpoint and field names follow the Kiwoom OpenAPI REST guide:

* ``au10001``  POST ``/oauth2/token``      access token
* ``ka10001``  POST ``/api/dostk/stkinfo`` stock quote
* ``ka10081``  POST ``/api/dostk/chart``   daily chart
* ``kt00001``  POST ``/api/dostk/acnt``    deposit / orderable cash
* ``kt00018``  POST ``/api/dostk/acnt``    account balance holdings
* ``kt10000``  POST ``/api/dostk/ordr``    buy order
* ``kt10001``  POST ``/api/dostk/ordr``    sell order
* ``kt10003``  POST ``/api/dostk/ordr``    cancel order

Only the KRX exchange is used.  The client is synchronous and not thread-safe.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Protocol
from zoneinfo import ZoneInfo

from .config import Settings
from .models import DailyBar, Holding, OrderResult, Quote
from .parsing import to_float, to_int

KST = ZoneInfo("Asia/Seoul")
EXCHANGE = "KRX"
_JSON_CONTENT_TYPE = "application/json;charset=UTF-8"

#: Error codes (official guide + older deployments) that mean the token is
#: missing, expired or rejected and a single reissue may help.
TOKEN_REISSUE_CODES = frozenset({3, 8003, 8005, 8031})
#: Error codes that mean the API call rate was exceeded.
RATE_LIMIT_CODES = frozenset({5, 1700})


class KiwoomApiError(Exception):
    """A Kiwoom API, transport or response-format failure."""

    def __init__(
        self,
        message: str,
        *,
        api_id: str | None = None,
        return_code: int | None = None,
        http_status: int | None = None,
    ) -> None:
        super().__init__(message)
        self.api_id = api_id
        self.return_code = return_code
        self.http_status = http_status


@dataclass(frozen=True)
class HttpResponse:
    """Transport-independent HTTP response."""

    status: int
    headers: Mapping[str, str]
    body: bytes


class HttpTransport(Protocol):
    """Anything that can POST JSON bytes and return a response."""

    def post(
        self,
        url: str,
        headers: Mapping[str, str],
        body: bytes,
        timeout: float,
    ) -> HttpResponse: ...


class UrllibTransport:
    """Default transport built on :mod:`urllib.request`."""

    def post(
        self,
        url: str,
        headers: Mapping[str, str],
        body: bytes,
        timeout: float,
    ) -> HttpResponse:
        request = urllib.request.Request(
            url, data=body, headers=dict(headers), method="POST"
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return HttpResponse(
                    int(response.status),
                    dict(response.headers.items()),
                    response.read(),
                )
        except urllib.error.HTTPError as exc:
            try:
                payload = exc.read()
                response_headers = dict((exc.headers or {}).items())
                status = int(exc.code)
            finally:
                exc.close()
            return HttpResponse(status, response_headers, payload)
        except OSError as exc:
            raise KiwoomApiError(f"network error: {exc}") from exc


def _header(headers: Mapping[str, str], name: str) -> str:
    wanted = name.lower()
    for key, value in headers.items():
        if str(key).lower() == wanted:
            return str(value)
    return ""


def normalize_symbol(raw: str) -> str:
    """Strip the ``A`` prefix Kiwoom uses for KRX codes (``A005930``)."""
    code = raw.strip()
    if len(code) == 7 and code[0] == "A" and code[1:].isdigit():
        return code[1:]
    return code


class KiwoomClient:
    """Talks to the Kiwoom REST API with token caching and rate limiting."""

    TOKEN_API_ID = "au10001"
    MAX_PAGES = 10

    def __init__(
        self,
        settings: Settings,
        *,
        transport: HttpTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
        monotonic: Callable[[], float] = time.monotonic,
        now: Callable[[], datetime] | None = None,
        request_timeout: float = 15.0,
        base_url: str | None = None,
    ) -> None:
        if settings.rate_limit_per_sec <= 0:
            raise ValueError("rate_limit_per_sec must be positive")
        self._settings = settings
        self._base_url = (
            base_url if base_url is not None else settings.base_url
        ).rstrip("/")
        self._transport = transport if transport is not None else UrllibTransport()
        self._sleep = sleep
        self._monotonic = monotonic
        self._now = now if now is not None else (lambda: datetime.now(KST))
        self._request_timeout = request_timeout
        self._token: str | None = None
        self._token_expires_at: datetime | None = None
        self._last_request_at: float | None = None
        self._min_interval = 1.0 / settings.rate_limit_per_sec

    # -- token -------------------------------------------------------------
    def _ensure_token(self, *, force: bool = False) -> str:
        now = self._now()
        if (
            not force
            and self._token
            and (self._token_expires_at is None or now < self._token_expires_at)
        ):
            return self._token
        payload = {
            "grant_type": "client_credentials",
            "appkey": self._settings.app_key,
            "secretkey": self._settings.app_secret,
        }
        data, _ = self._send(self.TOKEN_API_ID, "/oauth2/token", payload, token=None)
        token = data.get("token")
        if not isinstance(token, str) or not token:
            raise KiwoomApiError(
                "token response did not contain a token", api_id=self.TOKEN_API_ID
            )
        self._token = token
        self._token_expires_at = self._parse_expiry(data.get("expires_dt"))
        return token

    def _parse_expiry(self, raw: Any) -> datetime:
        if isinstance(raw, str) and len(raw.strip()) >= 14:
            try:
                expires = datetime.strptime(
                    raw.strip()[:14], "%Y%m%d%H%M%S"
                ).replace(tzinfo=KST)
                return expires - timedelta(minutes=1)
            except ValueError:
                pass
        # Unknown expiry format: assume 12 hours and rely on token-error retry.
        return self._now() + timedelta(hours=12)

    # -- low-level HTTP ----------------------------------------------------
    def _send(
        self,
        api_id: str,
        path: str,
        payload: Mapping[str, Any],
        *,
        token: str | None,
        cont_yn: str = "N",
        next_key: str = "",
    ) -> tuple[dict[str, Any], Mapping[str, str]]:
        headers: dict[str, str] = {"Content-Type": _JSON_CONTENT_TYPE}
        if token is not None:
            headers["api-id"] = api_id
            headers["authorization"] = f"Bearer {token}"
            headers["cont-yn"] = cont_yn
            headers["next-key"] = next_key
        try:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        except (TypeError, ValueError) as exc:
            raise KiwoomApiError(
                f"cannot encode request for {api_id}: {exc}", api_id=api_id
            ) from exc
        response = self._transport.post(
            self._base_url + path, headers, body, self._request_timeout
        )
        if response.status >= 400:
            error_data = self._try_json(response.body)
            code = None
            message = f"HTTP {response.status}"
            if isinstance(error_data, dict):
                code = self._return_code(api_id, error_data)
                message = self._message(error_data) or message
            raise KiwoomApiError(
                f"{api_id} failed with HTTP {response.status}: {message}",
                api_id=api_id,
                return_code=code,
                http_status=response.status,
            )
        data = self._decode_json(api_id, response)
        if not isinstance(data, dict):
            raise KiwoomApiError(
                f"{api_id} returned a non-object JSON response",
                api_id=api_id,
                http_status=response.status,
            )
        code = self._return_code(api_id, data)
        if code != 0:
            message = self._message(data) or "unknown error"
            raise KiwoomApiError(
                f"{api_id} failed with code {code}: {message}",
                api_id=api_id,
                return_code=code,
                http_status=response.status,
            )
        return data, response.headers

    @staticmethod
    def _try_json(body: bytes) -> Any:
        try:
            return json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    @staticmethod
    def _decode_json(api_id: str, response: HttpResponse) -> Any:
        try:
            return json.loads(response.body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise KiwoomApiError(
                f"{api_id} returned invalid JSON: {exc}",
                api_id=api_id,
                http_status=response.status,
            ) from exc

    @staticmethod
    def _return_code(api_id: str, data: Mapping[str, Any]) -> int:
        raw = data.get("return_code", 0)
        if raw is None or raw == "":
            return 0
        try:
            return int(raw)
        except (TypeError, ValueError):
            raise KiwoomApiError(
                f"{api_id} returned an invalid return_code: {raw!r}", api_id=api_id
            ) from None

    @staticmethod
    def _message(data: Mapping[str, Any]) -> str:
        message = data.get("return_msg") or data.get("message") or ""
        return str(message).strip()

    def _throttle(self) -> None:
        now = self._monotonic()
        if self._last_request_at is not None:
            remaining = self._min_interval - (now - self._last_request_at)
            if remaining > 0:
                self._sleep(remaining)
                now = self._monotonic()
        self._last_request_at = now

    def _request(
        self,
        api_id: str,
        path: str,
        payload: Mapping[str, Any],
        *,
        cont_yn: str = "N",
        next_key: str = "",
    ) -> tuple[dict[str, Any], Mapping[str, str]]:
        """Call a data API, reissuing the token or backing off once if needed."""
        token = self._ensure_token()
        reissued = False
        rate_waited = False
        while True:
            self._throttle()
            try:
                return self._send(
                    api_id,
                    path,
                    payload,
                    token=token,
                    cont_yn=cont_yn,
                    next_key=next_key,
                )
            except KiwoomApiError as exc:
                if not reissued and (
                    exc.http_status == 401
                    or exc.return_code in TOKEN_REISSUE_CODES
                ):
                    reissued = True
                    token = self._ensure_token(force=True)
                    continue
                if not rate_waited and (
                    exc.http_status == 429
                    or exc.return_code in RATE_LIMIT_CODES
                ):
                    rate_waited = True
                    self._sleep(1.0)
                    continue
                raise

    # -- market data -------------------------------------------------------
    def get_quote(self, symbol: str) -> Quote:
        """Fetch the current quote for *symbol* (ka10001)."""
        data, _ = self._request("ka10001", "/api/dostk/stkinfo", {"stk_cd": symbol})
        try:
            price = abs(to_int(data.get("cur_prc")))
            change_rate = to_float(data.get("flu_rt"))
            volume = to_int(data.get("trde_qty"))
        except (TypeError, ValueError) as exc:
            raise KiwoomApiError(
                f"ka10001 returned unparseable data for {symbol}: {exc}",
                api_id="ka10001",
            ) from exc
        if price <= 0:
            raise KiwoomApiError(
                f"ka10001 returned no current price for {symbol}", api_id="ka10001"
            )
        name = str(data.get("stk_nm") or symbol).strip() or symbol
        return Quote(
            symbol=symbol,
            name=name,
            price=price,
            change_rate=change_rate,
            volume=volume,
            raw=data,
        )

    def get_daily_bars(
        self,
        symbol: str,
        *,
        base_date: date | None = None,
        limit: int = 20,
    ) -> list[DailyBar]:
        """Fetch daily candles (ka10081), oldest first, at most *limit* bars.

        The API returns newest bars first and may paginate with ``cont-yn`` /
        ``next-key`` response headers; pages are followed until enough bars are
        collected.  A bar dated ``base_date`` is returned as-is (the strategy
        drops it when it represents the still-forming session).
        """
        if limit < 1:
            raise ValueError("limit must be >= 1")
        day = base_date if base_date is not None else self._now().date()
        base_dt = day.strftime("%Y%m%d")
        bars: dict[date, DailyBar] = {}
        cont_yn, next_key = "N", ""
        for _ in range(self.MAX_PAGES):
            payload = {"stk_cd": symbol, "base_dt": base_dt, "upd_stkpc_tp": "1"}
            data, headers = self._request(
                "ka10081",
                "/api/dostk/chart",
                payload,
                cont_yn=cont_yn,
                next_key=next_key,
            )
            rows = data.get("stk_dt_pole_chart_qry")
            if rows is None:
                rows = []
            if not isinstance(rows, list):
                raise KiwoomApiError(
                    "ka10081 returned an invalid chart list", api_id="ka10081"
                )
            for row in rows:
                bar = self._parse_daily_bar("ka10081", row)
                bars.setdefault(bar.date, bar)
            cont_yn = _header(headers, "cont-yn").strip().upper() or "N"
            next_key = _header(headers, "next-key").strip()
            if cont_yn != "Y" or not next_key or len(bars) >= limit:
                break
        ordered = sorted(bars.values(), key=lambda bar: bar.date)
        return ordered[-limit:]

    @staticmethod
    def _parse_daily_bar(api_id: str, row: Any) -> DailyBar:
        if not isinstance(row, dict):
            raise KiwoomApiError(f"{api_id} returned an invalid chart row", api_id=api_id)
        raw_date = str(row.get("dt") or "").strip()
        try:
            day = datetime.strptime(raw_date[:8], "%Y%m%d").date()
            return DailyBar(
                date=day,
                close=abs(to_int(row.get("cur_prc"))),
                open=abs(to_int(row.get("open_pric"))),
                high=abs(to_int(row.get("high_pric"))),
                low=abs(to_int(row.get("low_pric"))),
                volume=to_int(row.get("trde_qty")),
            )
        except (TypeError, ValueError) as exc:
            raise KiwoomApiError(
                f"{api_id} returned an invalid chart row: {row!r}", api_id=api_id
            ) from exc

    # -- account -----------------------------------------------------------
    def get_deposit(self) -> int:
        """Return cash available for new orders (kt00001)."""
        data, _ = self._request("kt00001", "/api/dostk/acnt", {"qry_tp": "2"})
        try:
            for key in ("ord_alow_amt", "entr"):
                raw = data.get(key)
                if raw not in (None, ""):
                    return abs(to_int(raw))
        except (TypeError, ValueError) as exc:
            raise KiwoomApiError(
                f"kt00001 returned unparseable cash: {exc}", api_id="kt00001"
            ) from exc
        return 0

    def get_holdings(self) -> dict[str, Holding]:
        """Return current positions keyed by stock code (kt00018)."""
        data, _ = self._request(
            "kt00018",
            "/api/dostk/acnt",
            {"qry_tp": "1", "dmst_stex_tp": EXCHANGE},
        )
        rows = data.get("acnt_evlt_remn_indv_tot")
        if rows is None:
            rows = []
        if not isinstance(rows, list):
            raise KiwoomApiError(
                "kt00018 returned an invalid holdings list", api_id="kt00018"
            )
        combined: dict[str, dict[str, Any]] = {}
        try:
            for row in rows:
                if not isinstance(row, dict):
                    raise KiwoomApiError(
                        "kt00018 returned an invalid holding row", api_id="kt00018"
                    )
                symbol = normalize_symbol(str(row.get("stk_cd") or ""))
                if not symbol:
                    continue
                qty = to_int(row.get("rmnd_qty"))
                if qty <= 0:
                    continue
                raw_sellable = row.get("trde_able_qty")
                sellable = (
                    max(0, to_int(raw_sellable))
                    if raw_sellable not in (None, "")
                    else qty
                )
                avg_price = abs(to_int(row.get("pur_pric")))
                current_price = abs(to_int(row.get("cur_prc")))
                entry = combined.setdefault(
                    symbol,
                    {
                        "name": str(row.get("stk_nm") or symbol).strip() or symbol,
                        "qty": 0,
                        "sellable": 0,
                        "cost": 0,
                        "current": 0,
                    },
                )
                entry["qty"] += qty
                entry["sellable"] += sellable
                entry["cost"] += avg_price * qty
                entry["current"] = current_price or entry["current"]
        except (TypeError, ValueError) as exc:
            raise KiwoomApiError(
                f"kt00018 returned unparseable holdings: {exc}", api_id="kt00018"
            ) from exc
        return {
            symbol: Holding(
                symbol=symbol,
                name=entry["name"],
                qty=entry["qty"],
                sellable_qty=entry["sellable"],
                avg_price=entry["cost"] // entry["qty"] if entry["qty"] else 0,
                current_price=entry["current"],
            )
            for symbol, entry in combined.items()
        }

    # -- orders ------------------------------------------------------------
    def buy(self, symbol: str, qty: int, price: int | None = None) -> OrderResult:
        """Buy *qty* shares; a market order when *price* is ``None`` (kt10000)."""
        return self._order("kt10000", "BUY", symbol, qty, price)

    def sell(self, symbol: str, qty: int, price: int | None = None) -> OrderResult:
        """Sell *qty* shares; a market order when *price* is ``None`` (kt10001)."""
        return self._order("kt10001", "SELL", symbol, qty, price)

    def _order(
        self,
        api_id: str,
        side: str,
        symbol: str,
        qty: int,
        price: int | None,
    ) -> OrderResult:
        if qty <= 0:
            raise ValueError("order quantity must be positive")
        if price is not None and price <= 0:
            raise ValueError("limit price must be positive")
        payload = {
            "dmst_stex_tp": EXCHANGE,
            "stk_cd": symbol,
            "ord_qty": str(int(qty)),
            "ord_uv": "" if price is None else str(int(price)),
            # 0 = normal limit order, 3 = market order
            "trde_tp": "3" if price is None else "0",
            "cond_uv": "",
        }
        data, _ = self._request(api_id, "/api/dostk/ordr", payload)
        order_no = data.get("ord_no")
        return OrderResult(
            symbol=symbol,
            side=side,
            qty=int(qty),
            price=price,
            order_no=str(order_no) if order_no not in (None, "") else None,
            message=self._message(data),
        )

    def cancel(self, order_no: str, symbol: str, qty: int = 0) -> OrderResult:
        """Cancel a pending order; *qty* 0 cancels the remaining quantity (kt10003)."""
        if not order_no:
            raise ValueError("order_no is required")
        if qty < 0:
            raise ValueError("cancel quantity cannot be negative")
        payload = {
            "dmst_stex_tp": EXCHANGE,
            "orig_ord_no": str(order_no),
            "stk_cd": symbol,
            "cncl_qty": str(int(qty)),
        }
        data, _ = self._request("kt10003", "/api/dostk/ordr", payload)
        result_no = data.get("ord_no")
        return OrderResult(
            symbol=symbol,
            side="CANCEL",
            qty=int(qty),
            price=None,
            order_no=str(result_no) if result_no not in (None, "") else None,
            message=self._message(data),
        )
