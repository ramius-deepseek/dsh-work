# 나의 첫 번째 Superagent 프로젝트

Hello from Superagent!

## TODO CLI

파일 저장 기능이 있는 파이썬 명령줄 TODO 앱입니다. 표준 라이브러리만 사용합니다.

```bash
python3 todo.py add Buy milk
python3 todo.py list
python3 todo.py done 1
python3 todo.py delete 1
python3 todo.py clear --done
```

TODO는 기본적으로 `~/.todo.json`에 저장되며, `--file PATH` 또는 `TODO_FILE` 환경 변수로 저장 위치를 바꿀 수 있습니다. 전체 명령은 `python3 todo.py --help`로 확인하세요.

테스트는 `python3 -m unittest test_todo -v`로 실행합니다.

## 연세김치과의원 홈페이지

`dental-clinic/` 폴더에 반응형 소개용 홈페이지가 있습니다. `dental-clinic/index.html`을 브라우저로 열거나, 저장소 루트에서 `python3 -m http.server 8000`을 실행한 뒤 `http://localhost:8000/dental-clinic/`로 확인할 수 있습니다.

- `index.html` · `style.css` · `script.js`: 병원 소개, 의료진, 진료과목(임플란트·충치치료·신경치료·어르신치료), 시설 갤러리, 진료 시간·오시는 길, 홈페이지 안의 진료 일정 달력, 상담 문의를 담은 메인 페이지
- `api/schedule.js`: Vercel Serverless Function — 진료 일정을 서버에 저장하는 API
- `images/`: 메인 페이지와 시설 갤러리에서 사용하는 이미지

진료 일정은 별도 페이지가 아니라 홈페이지의 `진료 일정` 섹션에서 오늘부터 4주간(28일)의 달력으로 확인합니다. 요일별 기본 진료 유형(정상진료·오전진료·오후진료·휴진)과 공휴일은 `dental-clinic/script.js`의 `CONFIG`·`DENTAL_HOLIDAYS`에서 수정합니다.

날짜별 일정은 관리자 미리보기(`dental-clinic/?admin=1#schedule`)에서 정상진료·오전진료·오후진료·휴진을 선택한 뒤 날짜를 클릭해 바꿀 수 있습니다. Vercel KV(Upstash)와 `ADMIN_TOKEN`을 설정하면 `api/schedule.js`를 통해 서버에 저장되어 모든 방문자에게 반영됩니다. 저장소가 설정되지 않은 경우에는 해당 브라우저의 `localStorage`에만 저장되는 미리보기로 동작합니다. 배포·환경 변수 설정은 `dental-clinic/DEPLOY.md`를 참고해 주세요.

상담 문의 폼은 정적 페이지용 프런트엔드 검증·성공 상태 데모이며, 실제 접수에는 백엔드 또는 폼 서비스 연동이 필요합니다.

- 전화: 032-461-2875
- 주소: 인천광역시 남동구 백범로 212, 2층 (구 만수3동 861-6)
- 대표원장: 김의수 (통합치과전문의)

병원 소개와 시설 사진은 `dental-clinic/images/`의 파일을 같은 이름으로 교체하면 HTML 수정 없이 바꿀 수 있습니다. 자세한 내용은 `dental-clinic/images/README.md`를 참고해 주세요. 현재 사진은 Unsplash 스톡 이미지이고, 병원 소개의 통계 수치(20년+·3,000+·98%)는 예시 콘텐츠이므로 실제 운영 데이터로 교체해 주세요.
