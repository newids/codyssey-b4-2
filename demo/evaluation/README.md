# 평가 답변 영상

[`B4-2 평가항목.md`](../../B4-2%20평가항목.md)의 질문 21개를 하나씩 보여 주고 답하는 영상이다
([웹에서 보기](https://newids.github.io/codyssey-b4-2/evaluation/), 8분 44초, 1920×1080, 배경 음악, 효과음, 한국어 내레이션 있음).
`evaluation.mp4` 는 저장소에 넣지 않는다. `main` 에 푸시하면 GitHub Actions 가 녹화해 올리고, 영상에 영향을 주는 파일이 그대로면 전에 녹화한 파일을 쓴다.

**수치는 모두 모의 프로세스 기록이며 리포트 증거가 아니다.** 실제 실행 기록이 없는 항목(1-1 ~ 1-8)은 영상에서도 없다고 말한다.
실제 증거를 모은 뒤에는 `content.json` 의 답변을 고치고, `build_evaluation.py` 의 `load_records` 가 `docs/evidence` 를 읽게 바꾼다.

| 파일 | 내용 |
|---|---|
| `content.json` | 질문 원문, 화면에 나오는 한 줄 답(`head`), 설명(`text`), 읽는 법이 다를 때의 대본(`say`), 근거 파일 |
| `plan.py` | 음성 길이로 시간표를 만든다. 대본과 음성이 다르면 멈춘다 |
| `narrate.py`, `narration/` | 음성 생성기와 결과 |
| `stage.html`, `frame.js`, `evidence.js`, `ideas.js`, `timeline.js` | 녹화용 화면. 틀, 항목 1·2, 항목 3·4, 시간표와 효과음 |
| `player.html` → `index.html` | 영상 플레이어. 질문별 이동, 답변 글, 근거 링크 |
| `build_evaluation.py` | 플레이어와 영상을 만든다 |

그리기 도구, 글꼴, 음악, 효과음, 녹화 코드는 [`demo/video`](../video/README.md)의 것을 쓴다.

## 다시 만들기

```bash
python3 demo/evaluation/build_evaluation.py                     # index.html
python3 demo/evaluation/build_evaluation.py --still 40 88 /tmp/stills   # 40초, 88초 화면만 PNG 로 확인
python3 demo/evaluation/build_evaluation.py --video             # evaluation.mp4 (playwright, ffmpeg 필요)
python3 -m unittest discover -s tests

pip install supertonic==1.3.1 && python3 demo/evaluation/narrate.py   # 대본을 바꿨을 때만. 바뀐 문장만 다시 만든다
```

## 움직임

[video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)(Apache-2.0)의 샷 레시피를 참고해 새로 구현했다. 원본 코드와 소재는 넣지 않았다.

| 레시피 | 쓴 곳 |
|---|---|
| `graze-face-tour` | 소개의 질문 판, 2-3 진단 순서 |
| `vertical-word-roll-blur-cycle` | 항목 표지 |
| `list-stack-press` | 1-3 한도 초과 로그, 4-3 예방 방법 |
| `word-relay-filmstrip` | 1-5 세 번 잰 표본 |
| `integration-hub-map` | 1-7 리포트 앞뒷면, 4-5 고치기 전과 뒤의 코드 |
| `glass-pill-dictation-typing` | 2-1 명령 입력 |
| `element-body-moves` | 3-1 누수 프로세스, 4-2 Deadlock 카드 |
| `typewriter-moves` | 4-6 고쳐 쓰는 문장 |

음성은 Supertonic 3(모델 라이선스 OpenRAIL-M)로 합성한 AI 음성이다.
