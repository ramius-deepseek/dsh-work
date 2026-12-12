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

- `index.html` · `style.css` · `script.js`: 병원 소개, 의료진, 진료과목(임플란트·충치치료·신경치료·치아미백), 시설 갤러리, 진료 시간·오시는 길, 상담 문의를 담은 메인 페이지
- `schedule.html` · `styles.css` · `schedule.js`: 오늘부터 두 달간의 진료 일정을 달력으로 보여 주는 상세 일정 페이지
- `images/`: 메인 페이지와 시설 갤러리에서 사용하는 이미지

진료 일정 페이지의 요일별 진료 유형(정상진료·오후진료·휴진)과 공휴일, 진료 시간은 `dental-clinic/schedule.js` 상단의 `CONFIG`에서 수정합니다.

상담 문의 폼은 정적 페이지용 프런트엔드 검증·성공 상태 데모이며, 실제 접수에는 백엔드 또는 폼 서비스 연동이 필요합니다.

주소·연락처·의료진 소개·통계 수치는 예시 콘텐츠이고, 시설 사진은 Unsplash 스톡 이미지입니다. 실제 운영 전에 병원 정보와 사진으로 교체해 주세요.
