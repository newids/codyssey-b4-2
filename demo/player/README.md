# 시연 재생기

`index.html` 을 브라우저로 열면 OOM, CPU, Deadlock 시연이 자동으로 재생된다. 서버와 Docker 는 필요 없다.
`main` 에 푸시하면 GitHub Actions 가 테스트 후 <https://newids.github.io/codyssey-b4-2/> 에 자동 배포한다.
왼쪽은 터미널 명령과 출력, 오른쪽은 관제 그래프·스레드·락 관계다. 오른쪽 위에 관련 평가 항목이 표시된다.

| 조작 | 동작 |
|---|---|
| Space | 재생 / 일시 정지 |
| ← → | 이전 / 다음 단계 |
| Enter | 다음 장 |
| Shift+Enter | 이 장의 처음으로, 이미 처음이면 이전 장으로 |
| 단계마다 멈춤 | 한 단계씩 멈추므로 설명하면서 진행할 수 있다 |
| 주소 끝 `#oom` `#cpu` `#dead` `#cycle` `#avoid` | 해당 장부터 시작 |

## 화면에 나오는 기록

- 현재는 `recordings/` 의 **모의 프로세스 기록**이다. 도구 시연용이며 리포트 증거가 아니다(화면 상단에 표시).
- 실제 바이너리로 `docs/evidence/<케이스>/` 에 `<케이스>-before`, `<케이스>-after` 기록이 모두 생기면 다음 빌드부터 그 케이스는 실제 기록을 쓴다.
  Deadlock 은 같은 PID 의 `evidence-*.txt` 도 있어야 한다. 기대한 장애 패턴이 아니면 빌드할 때 이유를 출력하고 모의 기록을 유지한다.
  실제 기록으로 바꾼 뒤에는 설명 문장이 결과와 맞는지 한 번 읽어 본다.
- "락 순서 통일" 비교는 바이너리를 고칠 수 없으므로 항상 모의 기록이다.

```bash
python3 demo/player/build_player.py          # index.html 다시 만들기
python3 -m unittest discover -s tests        # 기록과 화면 내용이 같은지 확인

# 모의 기록을 새로 만들 때 (약 70초)
docker compose -f docker/compose.yml up -d
docker compose -f docker/compose.yml exec lab demo/player/record.sh
```
