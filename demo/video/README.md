# 수행 과정과 결과 모션 그래픽

[`walkthrough.mp4`](https://newids.github.io/codyssey-b4-2/video/walkthrough.mp4) 는 [수행 가이드](../../docs/guide/00-수행-가이드.md)의 1~8단계와 세 장애의 Before/After 결과를 보여 주는 영상이다
(2분 7초, 1920×1080, 배경 음악, 효과음, 한국어 내레이션 있음).
영상 파일은 저장소에 넣지 않는다. `main` 에 푸시하면 GitHub Actions 가 녹화해 위 주소에 올린다.

| 시각 | 장면 | 가이드 | 움직임 |
|---|---|---|---|
| 0:00 | 제목. "일단 재부팅한다"를 지우고 고쳐 쓴다 | | `typewriter-moves` |
| 0:08 | 여덟 단계와 권장 시간. 시간표 위를 낮게 훑는다 | 0절 | `graze-face-tour` |
| 0:18 | 환경 준비, 사전 점검. 점검 결과가 쌓인다 | 1절 | `list-stack-press` |
| 0:29 | 탐색 실행 명령 입력 | 2절 | `glass-pill-dictation-typing` |
| 0:32 | 변수 하나만 바꾸는 실험 설계. 바꾸는 카드만 떠오른다 | 3절 | `element-body-moves` |
| 0:42 | OOM | 4절 | |
| 1:00 | CPU Spike | 5절 | |
| 1:13 | Deadlock (멈춘 구간은 음악과 효과음이 끊기고 내레이션 한 문장만 나온다) | 6절 | |
| 1:34 | 결과 비교. 증거 카드와 결론이 함께 넘어간다 | | `word-relay-filmstrip` |
| 1:46 | 원인 분석, 리포트, Issue 등록. 증거 다섯이 동시에 이어진다 | 8절 | `integration-hub-map` |
| 1:58 | 마무리 | | `vertical-word-roll-blur-cycle` |

움직임은 [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)(Apache-2.0)의 샷 레시피를 참고해 이 영상의 캔버스에 맞게 새로 구현했다.
원본 코드와 소재는 넣지 않았다.

| 파일 | 내용 |
|---|---|
| `tools.js` | 화면 크기, 색, 그리기 도구. [평가 답변 영상](../evaluation/README.md)도 쓴다 |
| `index.html` | 영상 플레이어([웹에서 보기](https://newids.github.io/codyssey-b4-2/video/)). 같은 폴더에 `walkthrough.mp4` 가 없으면 웹에 올린 영상을 재생한다 |
| `moves.js` | 움직임 도구. 시간 함수와 기울인 평면 투영은 `tests/test_motion.py` 가 확인한다(node 필요, 없으면 건너뜀) |
| `scenes.js` | 제목, 단계 지도, 점검, 실험 설계, 결과, 리포트, 마무리 |
| `fonts/` | 화면에 넣는 글꼴. Pretendard 1.3.9 서브셋, Roboto Mono (둘 다 SIL OFL 1.1, 라이선스 동봉) |
| `template.html` | 그리기 도구, 케이스 A/B/C, 시간표와 효과음 신호 |

## 소리

| 파일 | 내용 |
|---|---|
| `music.py` | 배경 음악. 코드로 합성하므로 외부 음원이 없다. 장면마다 화음과 악기가 바뀐다 |
| `sound.py` | 효과음. 시각은 `template.html` 의 `CUES` 에 있다 |
| `narration.json`, `narration/` | 내레이션 대본(장면 번호, 장면 안의 시각, 문장)과 녹음 |
| `narrate.py` | 대본으로 음성을 만든다. 대본을 바꿨을 때만 이 컴퓨터에서 실행하고 결과를 커밋한다 |
| `soundtrack.py` | 셋을 섞는다. 말하는 동안 음악이 작아진다 |

**내레이션은 사람이 아니라 AI가 합성한 음성이다.** [Supertonic 3](https://huggingface.co/Supertone/supertonic-3)(OpenRAIL-M)의 F1 목소리로 만들었고 영상 마지막 화면에도 표시한다.
대본에는 수치를 넣지 않았다. 다만 실제 기록으로 바꾼 뒤 결과가 달라지면(예: 한도를 올려도 종료됨) 문장도 고쳐야 한다.

## 화면의 수치

수치와 로그는 시연 재생기와 같은 기록 파일에서 읽는다. **현재는 모의 프로세스 기록이며 리포트 증거가 아니다**(화면 아래와 마지막 장면에 표시).
그래서 `MEMORY_LIMIT` 등의 값도 가이드의 예시가 아니라 기록에 쓰인 값이다.
`docs/evidence/<케이스>/` 에 실제 기록이 모두 생기면 다시 만들 때 그 기록을 쓴다. 바꾼 뒤에는 설명 문장이 결과와 맞는지 확인한다.

## 다시 만들기

```bash
pip install playwright && playwright install chromium   # 최초 1회. ffmpeg 도 필요하다
python3 demo/video/build_motion.py                     # walkthrough.mp4
python3 demo/video/build_motion.py --still 40 88 /tmp/stills   # 40초, 88초 화면만 PNG 로 확인
python3 -m unittest discover -s tests

pip install supertonic==1.3.1 && python3 demo/video/narrate.py # 대본을 바꿨을 때만
```

글꼴은 `fonts/` 의 파일을 쓰므로 따로 설치하지 않아도 된다.
