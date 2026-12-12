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

## 연세김 치과의원 홈페이지

`dental-clinic/` 폴더에 반응형 진료 일정 홈페이지가 있습니다. `dental-clinic/index.html`을 브라우저로 열거나, 저장소 루트에서 `python3 -m http.server 8000`을 실행한 뒤 `http://localhost:8000/dental-clinic/`로 확인할 수 있습니다.

요일별 진료 유형(정상진료·오후진료·휴진)과 공휴일, 진료 시간은 `dental-clinic/script.js` 상단의 `CONFIG`에서 수정합니다.
