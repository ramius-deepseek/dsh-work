# TODO CLI

관련 이슈: [#8 TODO 앱 만들기](https://github.com/ramius-deepseek/dsh-work/issues/8) (closed)

파일 저장 기능이 있는 파이썬 명령줄 TODO 앱입니다. 표준 라이브러리만 사용합니다.

```bash
python3 todo.py add Buy milk
python3 todo.py list
python3 todo.py done 1
python3 todo.py delete 1
python3 todo.py clear --done
```

TODO는 기본적으로 `~/.todo.json`에 저장되며, `--file PATH` 또는 `TODO_FILE` 환경 변수로 저장 위치를 바꿀 수 있습니다. 전체 명령은 `python3 todo.py --help`로 확인하세요.

테스트는 이 폴더에서 `python3 -m unittest test_todo -v`로 실행합니다.
