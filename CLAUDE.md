# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 이 저장소는 무엇인가

Codyssey 미션 **B4-2 "컴퓨터가 갑자기 느려지거나 멈췄을 때 원인 찾아 고치기"** (Linux와 OS, 40시간, 필수) 의 제출물 저장소다.
제공 바이너리 `agent-leak-app`(Python 기반, 디컴파일 금지)을 리눅스에서 실행하며 **OOM / CPU Spike / Deadlock** 세 장애를
관제 데이터와 로그로 진단하고, GitHub Issue 형식의 기술 리포트 3건을 남기는 **트러블슈팅 실습 과제**다. 애플리케이션 코드 저장소가 아니다.

유일한 요구사항 원본은 `docs/B4-2 컴퓨터가 갑자기 느려지거나 멈췄을 때 원인 찾아 고치기.md` 다.
요구사항이 애매하면 이 문서를 먼저 읽고, 문서에 없는 내용(특히 바이너리의 내부 동작·정확한 로그 문구)은 추측하지 말 것.
실행 결과로 확인된 것만 리포트에 쓴다.

빌드/테스트 도구, 패키지 매니저, CI는 없다. 제공 데이터 `agent-app-leak.zip`(`agent-app-leak-x86` Intel용,
`agent-app-leak-arm64` Apple chip용)은 사용자가 받아 `bin/` 에 풀어야 하며 커밋하지 않는다(.gitignore).
실행 절차는 `docs/guide/00-수행-가이드.md` 가 원본이다. 요약:

```bash
docker compose -f docker/compose.yml up -d && docker compose -f docker/compose.yml exec lab bash   # macOS 는 컨테이너 필수
cp scripts/env.example.sh scripts/env.sh && source scripts/env.sh                                 # 터미널마다 source
scripts/setup-agent-home.sh && scripts/preflight.sh                                               # 부트 조건 전부 PASS 여야 함
scripts/run-scenario.sh <케이스>-<before|after> VAR=value ...                                     # 증거가 docs/evidence/<케이스>/ 에 남음
scripts/collect-deadlock-evidence.sh agent-leak-app 30 3                                          # 멈춘 프로세스 증거 (다른 터미널)
python3 scripts/analyze_schedule.py <app.log>                                                     # 보너스: 스케줄링 패턴 수치화
```

스크립트는 컨테이너(Ubuntu 24.04, bash 5) 에서 실행된다. 스크립트를 고치면 `bash -n` 과, 가짜 프로세스를 띄운 컨테이너 테스트로 검증한다
(실제 바이너리 없이도 `run-scenario.sh`/`monitor.sh`/`collect-deadlock-evidence.sh` 는 아무 프로세스로나 검증 가능).

## 제출물 계약 (PDF 또는 GitHub Repository 링크로 제출)

리포트 3건은 모두 같은 마크다운 구조를 따른다. 제목은 `[Bug] {장애 유형} - {한 줄 요약}`.

| 섹션 | 반드시 들어갈 것 |
|---|---|
| `## 1. Description` | 어떤 현상이, 언제, 어떤 조건에서 관측됐는가 |
| `## 2. Evidence & Logs` | `monitor.sh` 관제 로그(수치/그래프/스크린샷), 프로그램 실행 로그 핵심 구간, `ps`/`top` 출력 |
| `## 3. Root Cause Analysis` | 증거 기반 기술적 원인 + 관련 OS 동작 원리 |
| `## 4. Workaround & Verification` | 어떤 환경변수를 어떻게 바꿨는지, **Before & After 비교(수치/스크린샷)**, 근본 해결 제안(선택) |

케이스별 최소 증거 요건(하나라도 빠지면 미완성):

| 케이스 | 조정 환경변수 | 필수 증거 |
|---|---|---|
| OOM | `MEMORY_LIMIT` | `monitor.sh` 메모리 상승 수치 · 종료 직전/직후 로그(`Memory limit exceeded…`, `SELF-TERMINATED…`) · 변경 전후 **최소 2회 실행** 비교 |
| CPU | `CPU_MAX_OCCUPY` | CPU 급상승 구간 캡처(`top`/`ps`/관제) · 종료 로그(`WATCHDOG… SIGTERM`) · 변경 전후 비교 |
| Deadlock | `MULTI_THREAD_ENABLE` | PID 존재(`ps -ef \| grep …`) · CPU/MEM 정체(`top -H` 또는 `ps -L`) · 마지막 로그(`WAITING… BLOCKED`) · 스레드/락 순환 대기 추론 |

보너스(선택): 정상 실행 로그의 타임스탬프·진행률 패턴으로 스케줄링 기법(Round-Robin / FCFS / Priority)을 역추론하고
장단점·적합 서비스를 분석하는 `[Analysis]` 리포트.

## agent-leak-app 부트 조건 (하나라도 틀리면 부트 시퀀스에서 자동 실패)

- **root 가 아닌 일반 사용자**로 실행.
- `AGENT_PORT=15034` 고정, `0.0.0.0:15034` 바인딩 가능해야 함(방화벽 확인).
- `AGENT_HOME` 아래에 `upload_files/` 디렉터리와 `api_keys/` 경로가 있어야 하고,
  `AGENT_UPLOAD_DIR`, `AGENT_KEY_PATH` 가 그 경로를 가리켜야 함.
- `AGENT_KEY_PATH` 쪽 `$AGENT_HOME/api_keys/secret.key` 파일 내용은 정확히 `agent_api_key_test`.
- `AGENT_LOG_DIR` 는 존재하고 쓰기 권한이 있어야 함.
- `MEMORY_LIMIT`: 정수, **50~512** (MB). `CPU_MAX_OCCUPY`: 정수, **10~100** (%).
  `MULTI_THREAD_ENABLE`: `true/false` (`1/0`, `yes/no` 허용).

환경변수 예시를 쓸 때 범위 밖 값(예: `MEMORY_LIMIT=1024`)을 제안하지 말 것.

## 절대 위반하면 안 되는 제약

- **바이너리 디컴파일·리버스 엔지니어링 금지.** `strings`, `pyinstxtractor`, 바이트코드 디컴파일 등으로 내부를 들여다보는 방법을 제안하지 않는다.
  원인 분석은 관제 데이터·로그·시스템 도구 출력만을 근거로 한다.
- 허용 도구는 `monitor.sh`, `ps`, `top`, `htop`, `pstree`, `kill` 등 **리눅스 표준 명령어와 라이브러리**뿐이다.
- 실행 환경은 리눅스(로컬 또는 Docker 같은 격리 환경 권장). macOS 호스트에서 직접 실행하는 절차를 쓰지 말 것.
  칩에 맞는 바이너리(x86 / arm64)를 골라야 한다.
- 리포트의 증거는 실제 실행에서 얻은 것이어야 한다. 미션 문서의 "결과 예시"는 정답이 아니며, 그 로그 문구나 수치를 베껴 채우지 말 것.

## 작업 시 주의

- 스크린샷, 관제 로그, 실행 로그 등 산출물은 `docs/` 아래에 둔다. 저장소 전체가 제출물이므로 임시 파일을 루트에 남기지 말 것.
- `secret.key` 내용은 미션이 정한 테스트 값이지만, 실제 키 파일과 `.env` 류 파일은 커밋하지 않는다.
- Before & After 는 동일 조건(같은 바이너리, 같은 머신)에서 환경변수 하나만 바꿔 비교한다. 생존 시간·종료 여부·자원 수치를 숫자로 남긴다.
- 커밋 메시지는 기존 관례대로 한국어 `<type>: <설명>` 형식(예: `docs: OOM 이슈 리포트 추가`).
- 프로세스를 이름으로 찾을 때 `pgrep -f 이름` 을 그대로 쓰지 말 것. 그 이름을 인자로 가진 셸/grep/tail 이 잡힌다.
  `scripts/lib-findpid.sh` 의 `find_pid_by_name_or_pid` 를 source 해서 쓴다.

## 저장소 구조 (2026-10-28 기준)

| 경로 | 역할 |
|---|---|
| `docs/guide/00-수행-가이드.md` | 단계별 절차(환경 → 탐색 실행 → 케이스 A/B/C → 리포트 → Issue), 실험 설계 원칙, 증거 파일명 규칙, 자주 막히는 지점 |
| `docs/guide/01-평가-대비-체크리스트.md` | 요구사항 ↔ 증거 파일 대응표. 제출 전 전 항목 확인 |
| `docs/guide/02-보너스-스케줄링-추론.md` | 스케줄링 추론 절차, 가설 검증표, 장단점/적합 아키텍처 |
| `docs/issues/01-oom-memoryguard.md` ~ `03-deadlock.md` | 제출용 이슈 리포트 템플릿. `<…>` 를 실제 값으로 채우고 `<!-- -->` 지침은 삭제 |
| `docs/issues/04-bonus-scheduling.md` | 보너스 리포트 템플릿 |
| `docs/qa/문제와-답변.md` | 학습 목표 4개 + 도구 + 시나리오 Q&A 45문항. 리포트 3절(원인 분석)의 재료 |
| `docs/evidence/<oom\|cpu\|deadlock\|scheduling>/` | 증거 원본. `run-scenario.sh` 와 `collect-deadlock-evidence.sh` 가 여기에 쓴다 |
| `scripts/env.example.sh` | 환경변수 템플릿 → `scripts/env.sh`(gitignore) 로 복사 |
| `scripts/setup-agent-home.sh`, `preflight.sh` | AGENT_HOME 생성, 부트 조건 전수 검사 |
| `scripts/monitor.sh` | 관제 로그(CPU/MEM/RSS/THR/STAT). zip 에 제공 `monitor.sh` 가 있으면 그것을 우선 |
| `scripts/run-scenario.sh` | 환경변수 덮어써 실행 + 관제 + 요약(종료 코드·생존 시간) 자동 기록 |
| `scripts/collect-deadlock-evidence.sh` | PID/`/proc/status`/`ps -L`/wchan/`top -H`/로그 mtime 을 시간차 샘플로 수집 |
| `scripts/rehearsal/` | 모의 프로세스 `mock-agent-leak-app`(leak/cpu/deadlock) + `rehearse.sh`. 도구 검증·시연 리허설용, 산출물은 `docs/evidence/rehearsal/`(gitignore), 증거로 쓰지 않음 |
| `docs/평가-답변서.md`, `docs/guide/03-시연-시나리오.md` | 평가항목 답변서, 평가 면담 시연 순서 |
| `scripts/analyze_schedule.py` | 로그 타임스탬프로 전환 순서·버스트 길이·점유 비율 정량화 (stdlib only) |
| `demo/player/` | 시연 재생기. `record.sh`(컨테이너에서 모의 실행 기록) → `recordings/` → `build_player.py` → `index.html`. 실제 증거가 before/after 모두 있으면 그쪽을 우선한다. 증거·템플릿을 바꾸면 다시 빌드하고 `python3 -m unittest discover -s tests` 실행 |
| `demo/video/` | 수행 과정 모션 그래픽 생성기 `build_motion.py` 와 영상 플레이어 `index.html`. `walkthrough.mp4` 는 커밋하지 않고(gitignore) `pages.yml` 이 녹화해 배포한다. 영상에 영향을 주는 파일을 추가하면 그 캐시 키에도 넣는다. 사용법은 `demo/video/README.md` |
| `demo/evaluation/` | 평가 질문 21개 답변 영상. 대본은 `content.json`(질문은 `B4-2 평가항목.md` 원문 그대로), 대본을 바꾸면 `narrate.py` 로 음성을, `build_evaluation.py` 로 `index.html` 을 다시 만든다. 그리기 도구·음악·녹화 코드는 `demo/video` 것을 쓴다. `evaluation.mp4` 는 커밋하지 않는다. 사용법은 `demo/evaluation/README.md` |
| `docker/Dockerfile`, `docker/compose.yml` | Ubuntu 24.04 실습 컨테이너, 일반 사용자 `ubuntu`, 포트 15034 매핑 |
| `README.md` | 제출 표지. Issue 번호·실행 환경 표의 `<…>` 를 채워야 함 |
