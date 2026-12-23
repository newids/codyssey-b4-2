# 수행 과정과 결과 모션 그래픽

[`motion.mp4`](motion.mp4) 는 [수행 가이드](../../docs/guide/00-수행-가이드.md)의 1~8단계와 세 장애의 Before/After 결과를 보여 주는 영상이다
(1분 49초, 1920×1080, 효과음 있음, 내레이션 없음).

| 시각 | 장면 | 가이드 |
|---|---|---|
| 0:00 | 제목 | |
| 0:06 | 여덟 단계와 권장 시간 | 0절 |
| 0:13 | 환경 준비, 사전 점검 | 1절 |
| 0:22 | 탐색 실행, 변수 하나만 바꾸는 실험 설계 | 2, 3절 |
| 0:32 | OOM | 4절 |
| 0:50 | CPU Spike | 5절 |
| 1:03 | Deadlock (멈춘 구간은 일부러 무음) | 6절 |
| 1:24 | 결과 비교 | |
| 1:33 | 리포트 작성, Issue 등록 | 8절 |
| 1:42 | 마무리 | |

## 화면의 수치

수치와 로그는 시연 재생기와 같은 기록 파일에서 읽는다. **현재는 모의 프로세스 기록이며 리포트 증거가 아니다**(화면 아래와 마지막 장면에 표시).
그래서 `MEMORY_LIMIT` 등의 값도 가이드의 예시가 아니라 기록에 쓰인 값이다.
`docs/evidence/<케이스>/` 에 실제 기록이 모두 생기면 다시 만들 때 그 기록을 쓴다. 바꾼 뒤에는 설명 문장이 결과와 맞는지 확인한다.

## 다시 만들기

```bash
pip install playwright && playwright install chromium   # 최초 1회. ffmpeg 도 필요하다
python3 demo/motion/build_motion.py                     # motion.mp4
python3 demo/motion/build_motion.py --still 40 88 /tmp/stills   # 40초, 88초 화면만 PNG 로 확인
python3 -m unittest discover -s tests
```

글꼴은 Pretendard 와 RobotoMono Nerd Font 를 쓴다. 없으면 시스템 글꼴로 대체된다.
