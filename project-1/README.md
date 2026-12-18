# Fury Birds — 분노의 새들

`project-1`에 만든 2D 슬링샷 액션 게임입니다. 새총을 당겨 돼지 요새를 무너뜨리고,
8개 레벨을 모두 클리어해 보세요. 빌드 도구나 외부 서버 없이 브라우저에서 바로 실행됩니다.

## 실행 방법

`index.html`을 브라우저에서 열면 바로 플레이할 수 있습니다. (별도 설치·빌드 불필요)

로컬 서버로 실행하려면:

```bash
cd project-1
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080 접속
```

## Streamlit 배포

저장소 루트의 [`streamlit_app.py`](../streamlit_app.py)가 Streamlit 진입 파일입니다. `project-1/`의 CSS와 JS를 하나의 HTML 문서로 인라인해 `st.components.v1.html`로 렌더링하므로 별도 정적 서버나 Node 빌드 없이 동작합니다. (루트 `requirements.txt`에 `streamlit` 의존성이 들어 있습니다.)

로컬에서 Streamlit으로 실행:

```bash
python3 -m pip install -r requirements.txt
streamlit run streamlit_app.py
```

Streamlit Community Cloud 배포:

1. <https://share.streamlit.io> 에서 **Create app** → 저장소 `ramius-deepseek/dsh-work` 연결 (Streamlit Cloud가 저장소에 접근할 수 있어야 합니다. 비공개 저장소는 공개 전환 또는 사용 중인 플랜의 비공개 저장소 지원 여부를 확인하세요.)
2. Branch: `main` (또는 이 변경이 머지된 브랜치), **Main file path: `streamlit_app.py`**
3. **Deploy** — `requirements.txt`가 자동 설치되고 페이지 전체에 게임이 표시됩니다.

`streamlit_app.py`는 저장소 루트와 `project-1/` 안 어느 위치에 있어도 `index.html`을 찾도록 작성되어 있습니다.

## 게임 내용

- **8개 레벨**: 맑은 낮 → 노을 → 설원 → 밤 → 사막 등 5가지 테마의 배경, 레벨별 구조물과 돼지 배치
- **5종의 새**: 루비(기본), 썬더(번개 가속), 트리플(삼둥이 분열), 밤(대폭발), 에그(에그 폭탄)
- **5가지 새 능력 활용**: 비행 중 화면 탭 또는 `Space`
- **파괴 가능한 구조물**: 나무·얼음·돌·TNT. 재질별 내구도와 새별 상성이 다르며, TNT는 연쇄 폭발
- **물리 엔진**: [Matter.js](https://brm.io/matter-js/) 0.19 (MIT, `js/vendor/`에 포함) 기반 강체 시뮬레이션
- **점수·별·진행 저장**: 레벨별 최고 점수와 별(최대 3개), 남은 새 보너스, `localStorage`에 저장
- **사운드**: Web Audio API로 합성한 효과음과 배경 음악 (오디오 파일 없음, 끄기/켜기 가능)
- **반응형 화면**: 16:9 프레임이 화면에 맞게 스케일, 터치·마우스·키보드 지원
- **고정 화면**: 새가 날아가거나 다음 새를 당겨도 카메라가 움직이지 않으며, 이전 샷 궤적 잔상 없이 현재 조준 궤적만 표시

## 조작법

| 동작 | 입력 |
|------|------|
| 조준/발사 | 새를 잡고 뒤로 당긴 뒤 놓기 (마우스·터치) |
| 새 능력 | 비행 중 화면 탭 / `Space` |
| 일시정지 | `Esc` 또는 `P` |
| 다시 시작 | `R` |
| 소리 끄기/켜기 | `M` 또는 우측 상단 스피커 버튼 |

## 프로젝트 구조

```
project-1/
├── index.html            # 화면 마크업 (타이틀·HUD·레벨 선택·결과·일시정지)
├── css/style.css         # UI 스타일 (16:9 프레임 기준 컨테이너 쿼리 단위)
├── js/
│   ├── vendor/           # Matter.js 0.19 + MIT 라이선스
│   ├── config.js         # 해상도·중력·재질·새·테마·튜닝 상수
│   ├── levels.js         # 8개 레벨 데이터 (블록·돼지·새·별 기준 점수)
│   ├── storage.js        # localStorage 진행 저장
│   ├── audio.js          # Web Audio 합성 효과음 + 배경 음악
│   ├── effects.js        # 파편·연기·별·충격파·화면 흔들림
│   ├── render.js         # Canvas 렌더링 (배경·캐릭터·구조물·궤적·이펙트)
│   ├── game.js           # 게임 규칙·물리·데미지·턴 진행·점수
│   ├── ui.js             # DOM UI 바인딩 (메뉴·HUD·레벨 선택·결과)
│   └── main.js           # 캔버스 DPR 처리·고정 타임스텝 루프
└── screenshots/          # Before/After 검증 스크린샷
```

## 새 능력 & 재질 상성

| 새 | 능력 | 강한 재질 |
|----|------|-----------|
| 루비 (빨강) | 없음 (기본형) | 전반적으로 무난 |
| 썬더 (노랑) | 번개 가속 | 나무 |
| 트리플 (파랑) | 셋으로 분열 | 얼음 |
| 밤 (검정) | 대폭발 (탭 또는 첫 충돌 후 자동 폭발) | 돌 |
| 에그 (흰색) | 폭탄 알 투하 + 상승 | 전반 |

- **나무**: 썬더의 가속에 쉽게 부서짐
- **얼음**: 트리플의 분열 공격에 약함
- **돌**: 밤의 폭발이나 TNT 연쇄 폭발을 노려야 함
- **TNT**: 충격을 받으면 주변을 크게 폭발시켜 주변 TNT를 연쇄 폭발시킴

## 검증

- `tests/smoke.mjs`: Playwright(`playwright-core`)로 게임을 실제 브라우저에서 실행해
  타이틀→레벨 시작→발사→클리어/실패→진행 저장→레벨 잠금 해제→일시정지→소리 토글→
  모바일 뷰포트까지 자동 검증합니다. (실행 전 `npm i playwright-core` 및 Chromium 필요)
- `tests/solve.mjs`: 디버그 API(`game.debugLaunch` / `debugStep`)로 레벨별 클리어 가능한
  샷 조합을 탐색해 모든 레벨이 실제로 클리어 가능한지 확인합니다.

```bash
cd project-1/tests
npm install
npx playwright install chromium   # 이미 있으면 생략 (또는 CHROME_PATH 환경변수로 Chromium 지정)
node smoke.mjs                    # UI·진행 저장·모바일 등 60개 체크 (약 1분)
node solve.mjs                    # 8개 레벨 클리어 가능 조합 탐색 (약 1분)
```

`smoke.mjs`는 실제 Chromium에서 마우스 드래그 발사, `Space` 능력, 일시정지, 결과 화면,
`localStorage` 저장/새로고침, 잠긴 레벨, 실패 후 재도전, 모바일 가로/세로 화면,
비행 중·조준 중 카메라 고정과 이전 샷 궤적 미보존까지 확인합니다.
`solve.mjs`는 디버그 훅으로 각 레벨의 실제 물리 시뮬레이션을 돌려 클리어 가능한 샷 조합을 찾습니다.

## 스크린샷 (Before / After)

| 시점 | 파일 | 설명 |
|------|------|------|
| Before | `screenshots/before-baseline-project-1.png` | 기준 커밋 `065c009`의 `project-1/` — README.md만 있고 게임은 없음 |
| Before (`e2210e8`) | `screenshots/fix-camera-before.png` | 첫 샷 비행 중 화면(카메라)이 오른쪽으로 이동하던 문제 (수정 전) |
| After | `screenshots/fix-camera-after.png` | 비행 중에도 화면 고정 (수정 후) |
| Before (`e2210e8`) | `screenshots/fix-trail-before.png` | 두 번째 새를 당길 때 첫 샷 궤적 잔상이 남던 문제 (수정 전) |
| After | `screenshots/fix-trail-after.png` | 이전 샷 잔상 없이 현재 조준 궤적만 표시 (수정 후) |
| After | `screenshots/after-title.png` | 타이틀 화면 |
| After | `screenshots/after-aiming.png` | 레벨 1 조준(궤적 미리보기, HUD) |
| After | `screenshots/after-in-flight.png` | 발사 직후 |
| After | `screenshots/after-result.png` | 레벨 클리어 결과(별·점수·신기록) |
| After | `screenshots/after-levels-progress.png` | 레벨 선택(별·잠금 해제) |
| After | `screenshots/after-level2-sunset.png` | 노을 테마 — 레벨 2 |
| After | `screenshots/after-level3-snow.png` | 설원 테마 — 레벨 3 |
| After | `screenshots/after-level4-night.png` | 밤 테마 — 레벨 4 |
| After | `screenshots/after-level5-tnt.png` | 사막 테마 TNT 창고 — 레벨 5 |
| After | `screenshots/after-level8-final.png` | 최종 결전 — 레벨 8 |
| After | `screenshots/after-mobile-landscape.png` | 모바일 가로 화면 |
| After | `screenshots/streamlit-app.png` | Streamlit으로 실행한 화면 (`streamlit run streamlit_app.py`) |
| After | `screenshots/after-howto.png`, `after-pause.png`, `after-levels-locked.png` | 플레이 방법·일시정지·초기 레벨 선택 |

관련 이슈: [#20](https://github.com/ramius-deepseek/dsh-work/issues/20)
