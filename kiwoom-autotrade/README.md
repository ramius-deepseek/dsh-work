# 키움증권 REST API 자동매매 프로그램

관련 이슈: [#24 키움 자동매매 프로그램 만들기](https://github.com/ramius-deepseek/dsh-work/issues/24)

키움증권 OpenAPI(REST)로 국내 주식을 자동매매하는 파이썬 프로그램입니다.
이동평균 추세 전략(기본 5일/20일)으로 매수·매도 신호를 만들고, 주문 전에
주문 금액·보유 종목 수·시장 시간 같은 안전장치를 확인합니다.

**기본값은 모의투자 환경 + 가상(종이) 매매입니다.** 키움 API 키가 있어야
시세를 조회하며, 실제 계좌로 주문하려면 여러 설정을 명시적으로 바꿔야 합니다.
외부 패키지 없이 파이썬 표준 라이브러리만 사용합니다.

> ⚠️ 이 프로그램은 투자 권유가 아니며 투자 손익의 책임은 사용자에게 있습니다.
> 실제 돈이 오가는 주문은 반드시 모의투자와 가상 매매로 먼저 검증하세요.

## 주요 기능

- 키움 REST API 클라이언트: OAuth 토큰 발급·캐시·재발급, 호출 속도 제한,
  오류 코드 처리 (`urllib`만 사용)
- 시세·일봉 조회와 이동평균 추세 전략
- 가상(종이) 매매: 실제 시세로 평가하되 주문은 로컬 시뮬레이션, 대기 자금과
  보유 종목을 파일에 저장해 재시작 후에도 유지
- 리스크 관리: 종목당 주문 금액, 최대 보유 종목 수, 시장 시간(평일
  09:00~15:30 KST), 종목별·방향별 하루 1회 주문
- CLI: 자격증명 확인, 시세 조회, 신호 확인, 잔고 확인, 1회/반복 실행

## 요구 사항

- Python 3.10 이상 (표준 라이브러리만 사용)
- 키움증권 OpenAPI 사용 신청과 App Key / App Secret
  ([openapi.kiwoom.com](https://openapi.kiwoom.com))
- 실전 계좌와 모의투자 계좌는 **App Key가 서로 다릅니다.** 환경에 맞는 키를
  사용하세요. (잘못된 조합은 `8030`/`8031` 오류로 거절됩니다.)
- 거래소는 **KRX만** 지원합니다. 모의투자 도메인도 KRX만 지원합니다.

## 빠른 시작

```bash
cd kiwoom-autotrade
cp .env.example .env
# .env 파일에 KIWOOM_APP_KEY, KIWOOM_APP_SECRET 입력
python3 -m kiwoom_autotrade check                 # 토큰 발급 + 시세 조회로 연결 확인
python3 -m kiwoom_autotrade signal 005930         # 이동평균·신호만 확인 (주문 없음)
python3 -m kiwoom_autotrade balance               # 가상 포트폴리오 확인
python3 -m kiwoom_autotrade run --once            # 장중이면 1회 평가 (기본값)
python3 -m kiwoom_autotrade run --once --ignore-market-hours   # 장외에서 가상 매매 연습
python3 -m kiwoom_autotrade run                   # 60초 간격 반복 (Ctrl+C로 종료)
```

명령은 `kiwoom-autotrade/` 폴더에서 실행해야 합니다. `.env`는 현재 폴더에서
자동으로 읽으며, 다른 파일을 쓰려면 `--env-file PATH`를 붙이세요.

### 모드 조합

| `KIWOOM_ENV` | `KIWOOM_DRY_RUN` | 동작 |
| --- | --- | --- |
| `mock` (기본) | `true` (기본) | 모의투자 시세 + 로컬 가상 체결. 주문 API 호출 없음 |
| `mock` | `false` | 모의투자 계좌로 시장가 주문 전송 (주문 연습) |
| `live` | `true` | 실전 시세 + 로컬 가상 체결. 주문 API 호출 없음 |
| `live` | `false` | **실계좌 시장가 주문.** `KIWOOM_LIVE_CONFIRM=YES_TRADE_REAL_MONEY` 필요 |

실제 돈이 나가는 마지막 조합은 `KIWOOM_LIVE_CONFIRM=YES_TRADE_REAL_MONEY`를
정확히 입력해야 시작합니다. 이 확인 문구가 없으면 프로그램이 시작 단계에서
거부합니다. 모의투자·가상 매매로 먼저 충분히 확인한 뒤 사용하세요.

## 설정

모든 설정은 환경 변수 또는 `.env` 파일로 지정합니다. `.env.example`을 복사해
사용하세요.

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `KIWOOM_APP_KEY` | (필수) | 키움 OpenAPI App Key |
| `KIWOOM_APP_SECRET` | (필수) | 키움 OpenAPI App Secret |
| `KIWOOM_ENV` | `mock` | `mock`(모의투자 도메인) 또는 `live`(실전 도메인) |
| `KIWOOM_DRY_RUN` | `true` | `true`면 주문 대신 로컬 가상 체결 |
| `KIWOOM_LIVE_CONFIRM` | (없음) | `live` + `DRY_RUN=false`일 때 `YES_TRADE_REAL_MONEY` 필요 |
| `KIWOOM_SYMBOLS` | `005930` | 감시할 종목 코드, 쉼표로 구분 (예: `005930,000660`) |
| `KIWOOM_SHORT_WINDOW` | `5` | 단기 이동평균 기간 |
| `KIWOOM_LONG_WINDOW` | `20` | 장기 이동평균 기간 (단기보다 커야 함) |
| `KIWOOM_ORDER_AMOUNT_KRW` | `100000` | 종목당 1회 매수 예산(원) |
| `KIWOOM_INITIAL_CASH_KRW` | `1000000` | 가상 매매 시작 자금(원) |
| `KIWOOM_MAX_POSITIONS` | `3` | 동시에 보유할 수 있는 최대 종목 수 |
| `KIWOOM_POLL_INTERVAL` | `60` | 반복 실행 간격(초) |
| `KIWOOM_RATE_LIMIT_PER_SEC` | `mock`: `1`, `live`: `5` | API 호출 속도 상한(초당) |
| `KIWOOM_HOLIDAYS` | (없음) | 휴장일 목록. `20260101,2026-03-01` 형식 |
| `KIWOOM_STATE_FILE` | 아래 참고 | 상태 파일 경로 |

호출 제한 기본값은 보수적으로 잡은 값입니다. 계좌·TR별로 실제 허용량이 다를 수
있으므로, 필요하면 `KIWOOM_RATE_LIMIT_PER_SEC`를 더 낮추세요. 한도 초과 응답을
받으면 클라이언트가 1초 쉬고 한 번만 다시 시도합니다.

## 전략과 주문 규칙

**전략 (`MovingAverageStrategy`)**

- 완료된 일봉 종가들 + 현재가(오늘의 종가로 간주)로 단기·장기 이동평균을
  계산합니다. API가 오늘 진행 중인 일봉을 돌려줘도 이중 계산하지 않도록
  오늘 날짜의 봉은 버립니다.
- 보유 중이 아니고 **단기 이동평균 > 장기 이동평균**이면 `BUY`
- 보유 중이고 **단기 이동평균 < 장기 이동평균**이면 `SELL`
- 그 외에는 `HOLD` (신호가 없으면 주문하지 않음)

**주문 규칙 (`Trader`, `RiskManager`)**

- 매수 수량 = `min(주문 예산, 주문가능금액) // 현재가` (1주 미만이면 건너뜀)
- 매도는 브로커가 알려준 매도가능수량을 전량 주문합니다.
- 새 매수는 보유 종목 수가 `KIWOOM_MAX_POSITIONS` 미만일 때만 허용합니다.
  (실전 모드에서는 설정한 종목 외에 계좌에 있는 보유 종목도 포함합니다.)
- 실전/모의투자 주문은 **시장가 주문**입니다. 가상 매매는 현재가로 즉시
  체결된 것으로 처리하며 수수료·세금을 반영하지 않습니다.
- 같은 종목·같은 방향의 주문은 하루에 한 번만 접수합니다. 미체결 주문이
  보유 수량에 잡히지 않아도 같은 날 중복 주문하지 않도록 상태 파일에 기록하며,
  재시작 후에도 유지됩니다. (접수 후 취소·미체결된 주문도 그날은 재주문하지
  않습니다.)
- API 오류가 난 종목은 그 주기에서 건너뛰고 다음 주기에 다시 평가합니다.
  보유 종목·주문가능금액 조회 자체가 실패한 주기는 주문하지 않습니다.
- 시장 시간(평일 09:00~15:30 KST)이 아니면 동작하지 않습니다. 휴장일은
  `KIWOOM_HOLIDAYS`에 등록해야 알 수 있습니다.
  `--ignore-market-hours`는 **가상 매매에서만** 적용됩니다.
- 미체결 주문 조회·정정·취소 자동화는 포함하지 않습니다. 필요하면
  `KiwoomClient.cancel()`을 호출하세요.

## 상태 파일

기본 위치는 환경과 모드에 따라 나뉩니다.

- `~/.kiwoom_autotrade/mock-paper.json` — 모의투자 시세 + 가상 매매
- `~/.kiwoom_autotrade/live-paper.json` — 실전 시세 + 가상 매매
- `~/.kiwoom_autotrade/mock-orders.json` — 모의투자 계좌 주문 기록
- `~/.kiwoom_autotrade/live-orders.json` — 실전 계좌 주문 기록

가상 매매 파일에는 남은 가상 자금, 보유 종목(수량·평균가), 최근 주문과 이력이
저장됩니다. 주문 모드 파일에는 중복 주문을 막기 위한 최근 주문과 이력만
저장되며 계좌 자체는 키움 API에서 조회합니다. 파일에는 App Key/Secret을
저장하지 않습니다. 가상 매매를 처음부터 다시 하려면 프로그램을 멈추고 해당
파일을 삭제하세요. `KIWOOM_STATE_FILE`로 다른 경로를 지정할 수 있습니다.

## CLI 명령

```
python3 -m kiwoom_autotrade [--env-file PATH] [--verbose] <command> [options]
```

| 명령 | 설명 |
| --- | --- |
| `check` | 토큰을 발급하고 첫 종목 시세를 조회해 연결·키를 확인합니다 |
| `quote [종목...]` | 종목 현재가를 출력합니다 (생략 시 `KIWOOM_SYMBOLS`) |
| `signal [종목...]` | 이동평균·보유 수량·신호를 출력합니다. 주문하지 않습니다 |
| `balance` | 가상 매매면 가상 자금·보유 종목, 주문 모드면 예수금·실제 보유 종목 |
| `run [--once] [--ignore-market-hours]` | 전략을 실행합니다. `--once`는 한 주기만 |

`signal` 출력 예시(형식 설명용):

```
env=mock base_url=https://mockapi.kiwoom.com mode=paper (local simulated fills) symbols=005930 state=...
005930 삼성전자 price=70000 short_ma=70120.00 long_ma=69850.00 held=0 signal=BUY (short MA 70120.00 > long MA 69850.00)
no orders were placed
```

## 구현 메모

| API ID | 경로 | 용도 | 클라이언트 메서드 |
| --- | --- | --- | --- |
| `au10001` | `/oauth2/token` | 접근토큰 발급 | 내부 자동 처리 |
| `ka10001` | `/api/dostk/stkinfo` | 주식 기본 정보(현재가) | `get_quote()` |
| `ka10081` | `/api/dostk/chart` | 주식 일봉 차트 | `get_daily_bars()` |
| `kt00001` | `/api/dostk/acnt` | 예수금·주문가능금액 | `get_deposit()` |
| `kt00018` | `/api/dostk/acnt` | 계좌 평가 잔고 | `get_holdings()` |
| `kt10000` | `/api/dostk/ordr` | 시장가 매수 | `buy()` |
| `kt10001` | `/api/dostk/ordr` | 시장가 매도 | `sell()` |
| `kt10003` | `/api/dostk/ordr` | 주문 취소 | `cancel()` |

- 요청 헤더: `api-id`, `authorization: Bearer <token>`,
  `Content-Type: application/json;charset=UTF-8`, 연속 조회용 `cont-yn`/`next-key`
- 응답의 `return_code`가 0이 아니면 `KiwoomApiError`를 발생시킵니다.
- 토큰 오류 코드(예: `8005`)나 HTTP 401을 받으면 토큰을 한 번 재발급해
  재시도합니다.
- 계좌 잔고의 종목 코드는 `A005930`처럼 `A`가 붙어 오므로 정규화합니다.
- 일봉 응답은 최신순으로 오며, `cont-yn`/`next-key` 헤더로 다음 페이지를
  이어 받아 충분한 봉 수를 모읍니다.

API 필드는 키움증권 REST API 안내(주문/계좌/차트/종목정보)를 기준으로
구현했습니다. 실제 응답 필드가 다르면 `kiwoom_autotrade/client.py`의 파싱
부분을 확인하세요.

## 프로젝트 구조

```
kiwoom-autotrade/
├── README.md
├── .env.example
├── .gitignore
├── kiwoom_autotrade/
│   ├── __main__.py    # python -m 진입점
│   ├── cli.py         # 명령줄 인터페이스와 조립
│   ├── client.py      # Kiwoom REST 클라이언트 (토큰/호출 제한/파싱)
│   ├── config.py      # 환경 변수·.env 설정
│   ├── broker.py      # 가상 체결 / 실제 주문 어댑터
│   ├── trader.py      # 신호 평가 → 주문 실행 루프
│   ├── strategy.py    # 이동평균 전략
│   ├── risk.py        # 주문 수량·보유 종목 수 제한
│   ├── state.py       # 가상 포트폴리오·주문 장부 저장
│   ├── models.py      # 데이터 모델
│   ├── parsing.py     # 키움 숫자 문자열 파싱
│   └── timeutil.py    # KST·시장 시간
└── tests/             # 표준 라이브러리 unittest
```

## 테스트

```bash
cd kiwoom-autotrade
python3 -m unittest discover -s tests -v
```

네트워크 없이 실행됩니다. 가짜 HTTP 전송/시계로 클라이언트·전략·리스크·상태
저장·트레이더를 검증하고, 로컬 HTTP 스텁 서버를 띄워 토큰 발급부터 가상
체결과 주문 전송까지의 종단간 흐름도 검증합니다. 실제 키움 계정과의 통신은
테스트에 포함되지 않으므로, 실제 키로는 `check`와 `signal`부터 확인하세요.

## 알려진 한계

- 실제 계좌에서의 라이브 주문은 이 저장소의 테스트 환경에서 검증할 수 없습니다.
  배포 전 모의투자 계좌(`KIWOOM_ENV=mock`, `KIWOOM_DRY_RUN=false`)로 주문 흐름을
  직접 확인하세요.
- 전략은 예시용 단순 이동평균 추세 추종입니다. 수익성을 보장하지 않습니다.
- 시장가 주문만 사용하므로 실제 체결가가 현재가와 다를 수 있습니다(슬리피지).
- 가상 매매는 수수료·세금·슬리피지와 부분 체결을 반영하지 않습니다.
- 휴장일은 자동으로 알지 못합니다. `KIWOOM_HOLIDAYS`에 직접 등록해야 하며,
  등록하지 않으면 휴장일에 주문이 거절되거나 가상 매매가 실행될 수 있습니다.
- WebSocket 실시간 시세와 조건검색은 사용하지 않고 REST 폴링만 사용합니다.
- KRX 거래소만 지원합니다(NXT/SOR 미지원). 시장가·시간외 등 주문 유형은
  시장가(정규장)만 사용합니다.
