# 배포 및 진료 일정 저장 안내

이 사이트는 정적 HTML/CSS/JS와 Vercel Serverless Function 하나로 구성됩니다.

- 정적 사이트: `index.html`, `style.css`, `script.js`, `images/`
- 일정 저장 API: `api/schedule.js` (`GET`/`PUT /api/schedule`)
- 저장소: Vercel KV(Upstash Redis REST) 또는 Upstash Redis

API가 설정되지 않은 상태에서도 사이트는 정상 동작하며, 일정 편집은 해당 브라우저의 `localStorage`에만 저장되는 미리보기로 동작합니다. API와 저장소를 연결하면 관리자 편집 내용이 서버에 저장되어 모든 방문자에게 표시됩니다.

## 1. Vercel 프로젝트 만들기

1. PR #19를 `main`에 병합합니다.
2. Vercel에서 **Add New → Project**로 `ramius-deepseek/dsh-work` 저장소를 Import합니다.
3. **Root Directory**를 `dental-clinic`으로 지정합니다.
   - 저장소 루트에는 다른 사이트가 있으므로 반드시 지정해야 합니다.
4. Framework Preset은 **Other**, Build Command는 비우고, Output Directory는 `.`로 둡니다.
5. Deploy를 누릅니다.

배포 주소는 `https://<프로젝트>.vercel.app` 형태로 생성됩니다.

## 2. 저장소(DB) 연결

Vercel 프로젝트의 **Storage** 탭에서 KV(Upstash Redis) 저장소를 만들고 프로젝트에 연결합니다. 연결하면 아래 환경 변수가 자동으로 추가됩니다.

- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`

직접 Upstash Redis를 사용하는 경우에는 다음 이름도 지원합니다.

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

## 3. 관리자 토큰 설정

Vercel 프로젝트의 **Settings → Environment Variables**에 `ADMIN_TOKEN`을 추가합니다.

- 충분히 긴 무작위 문자열을 사용하세요(예: 비밀번호 관리자에서 생성).
- 이 값은 저장소에 커밋하지 마세요.
- 관리자 화면에서 입력하는 값과 같아야 합니다.

`ADMIN_TOKEN`이 없으면 읽기는 되지만 저장은 거부됩니다.

## 4. 배포 후 관리자 일정 편집

1. `https://<프로젝트>.vercel.app/?admin=1#schedule`을 엽니다.
2. `관리자 토큰`에 Vercel에 설정한 `ADMIN_TOKEN`을 입력합니다.
3. `정상진료`·`오전진료`·`오후진료`·`휴진` 중 하나를 고르고 날짜를 클릭합니다.
4. 상태 표시가 `서버에 저장되었습니다.`로 바뀌면 모든 방문자에게 반영됩니다.
5. `기본 일정으로 초기화`는 서버의 날짜별 변경을 지우고 요일 기본값으로 돌립니다.

관리자 편집 화면은 `?admin=1`이 있을 때만 나타나며, 쓰기 요청은 `ADMIN_TOKEN`으로 보호됩니다. 토큰은 브라우저 탭의 `sessionStorage`에만 보관됩니다.

## 5. 로컬에서 확인하기

- 정적 미리보기: 저장소 루트에서 `python3 -m http.server 8123`을 실행하고 `http://127.0.0.1:8123/dental-clinic/`을 엽니다.
  - 이 경우 `/api`가 없으므로 일정은 `localStorage`에만 저장됩니다.
- API까지 로컬에서 확인하려면 Vercel CLI로 `dental-clinic` 폴더에서 `vercel dev`를 실행합니다.
  - `.env` 또는 환경 변수에 KV/Upstash 값과 `ADMIN_TOKEN`을 설정해야 합니다.

## 6. Streamlit에 대하여

Streamlit은 Python 데이터앱 프레임워크로, 이 정적 사이트를 그대로 올리는 용도에는 맞지 않습니다. Streamlit으로 감싸면 iframe/에셋 경로/SEO 측면에서 불리합니다. 공개 홈페이지는 Vercel·Netlify·Cloudflare Pages 같은 정적 호스팅을 권장하고, 별도의 Python 관리자 화면이 필요할 때만 Streamlit을 별도 앱으로 검토하세요.

## 7. 운영 시 확인 사항

- Vercel Hobby 플랜은 개인·비상업용 약관이므로, 병원 사이트를 상업적으로 운영할 때는 Pro 플랜 또는 다른 호스팅 약관을 확인하세요.
- 커스텀 도메인은 Vercel 프로젝트의 **Domains**에서 연결합니다.
- API는 일정 데이터만 저장합니다. 환자 개인정보나 진료 기록은 저장하지 마세요.
- 저장 API는 최대 500개의 날짜별 항목을 허용합니다.
