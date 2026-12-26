# codyssey-b4-2 — 컴퓨터가 갑자기 느려지거나 멈췄을 때 원인 찾아 고치기

Codyssey 미션 B4-2 (Linux와 OS) 제출물. 제공 바이너리 `agent-leak-app` 을 리눅스에서 실행하며 발생하는
세 가지 장애(OOM / CPU Spike / Deadlock)를 관제 데이터와 로그로 진단하고 GitHub Issue 형식의 기술 리포트로 남긴다.

## 제출물

| # | 리포트 | 파일 | GitHub Issue |
|---|---|---|---|
| 1 | [Bug] OOM - 메모리 보호 정책(MemoryGuard)에 의한 강제 종료 | [docs/issues/01-oom-memoryguard.md](docs/issues/01-oom-memoryguard.md) | #<번호> |
| 2 | [Bug] CPU Spike - 과점유 방지 정책(Watchdog)에 의한 종료 | [docs/issues/02-cpu-watchdog.md](docs/issues/02-cpu-watchdog.md) | #<번호> |
| 3 | [Bug] Deadlock - 멀티스레드 교착상태로 프로세스 무응답 | [docs/issues/03-deadlock.md](docs/issues/03-deadlock.md) | #<번호> |
| 보너스 | [Analysis] 로그 패턴 분석을 통한 스케줄링 알고리즘 추론 | [docs/issues/04-bonus-scheduling.md](docs/issues/04-bonus-scheduling.md) | #<번호> / 미수행 |

증거 원본(관제 로그, 실행 로그, `ps`/`top` 출력, 스크린샷)은 `docs/evidence/<케이스>/` 에 있다.

## 평가·시연 준비물

| 문서 | 용도 |
|---|---|
| [docs/평가-답변서.md](docs/평가-답변서.md) | `B4-2 평가항목.md` 항목 1~4 에 대한 간단 명료한 답변 |
| [docs/guide/03-시연-시나리오.md](docs/guide/03-시연-시나리오.md) | 평가 면담 15분 시연 순서 (명령어 + 말할 것) |
| [demo/player/index.html](demo/player/index.html) | 시연 재생기. 브라우저로 열면 시연 과정이 단계별로 재생된다 ([웹에서 바로 보기](https://newids.github.io/codyssey-b4-2/), [사용법](demo/player/README.md)) |
| [demo/video/index.html](demo/video/index.html) | 수행 과정과 결과 모션 그래픽 2분 7초 (한국어 내레이션). 현재 수치는 모의 프로세스 기록 ([웹에서 바로 보기](https://newids.github.io/codyssey-b4-2/video/), [mp4](https://newids.github.io/codyssey-b4-2/video/walkthrough.mp4), [설명](demo/video/README.md)) |
| [demo/evaluation/index.html](demo/evaluation/index.html) | 평가 질문 21개에 답하는 모션 그래픽 8분 44초 (한국어 내레이션, 질문별 이동). 수치는 모의 프로세스 기록이고 실제 증거가 없는 항목은 없다고 밝힌다 ([웹에서 바로 보기](https://newids.github.io/codyssey-b4-2/evaluation/), [mp4](https://newids.github.io/codyssey-b4-2/evaluation/evaluation.mp4), [설명](demo/evaluation/README.md)) |
| [docs/guide/01-평가-대비-체크리스트.md](docs/guide/01-평가-대비-체크리스트.md) | 요구사항 ↔ 증거 파일 대응표 |
| [docs/qa/문제와-답변.md](docs/qa/문제와-답변.md) | 개념 Q&A 45문항 |
| [scripts/rehearsal/](scripts/rehearsal/) | 도구 리허설용 모의 프로세스 (누수·CPU 폭주·락 순환 대기). 증거로 쓰지 않음 |

## 실행 환경

| 항목 | 값 |
|---|---|
| 호스트 | Apple M2 Pro / macOS 27.3 |
| 실행 환경 | Docker Ubuntu 24.04.4 LTS (Linux 7.0 linuxkit, aarch64), `docker/compose.yml` |
| 바이너리 | `agent-app-leak-arm64` (Apple chip) |
| 실행 계정 | ubuntu (uid 1000, root 아님) |
| 코어 수 / 메모리 | 10 코어 / 7834 MB (컨테이너 `nproc`, `free -m`) |

## 재현 방법

```bash
# 1. 바이너리를 bin/ 에 풀고 아키텍처에 맞는 것을 bin/agent-leak-app 으로 링크 (가이드 1-1)
# 2. 리눅스 컨테이너
docker compose -f docker/compose.yml up -d && docker compose -f docker/compose.yml exec lab bash
# 3. 환경변수·디렉터리·사전 점검
cp scripts/env.example.sh scripts/env.sh && source scripts/env.sh
scripts/setup-agent-home.sh && scripts/preflight.sh
# 4. 시나리오 실행 (실행 로그 + 관제 로그 + 요약이 docs/evidence/<케이스>/ 에 남는다)
scripts/run-scenario.sh oom-before      MEMORY_LIMIT=128 CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false
scripts/run-scenario.sh oom-after       MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false
scripts/run-scenario.sh cpu-before      CPU_MAX_OCCUPY=20 MEMORY_LIMIT=512  MULTI_THREAD_ENABLE=false
scripts/run-scenario.sh cpu-after       CPU_MAX_OCCUPY=100 MEMORY_LIMIT=512 MULTI_THREAD_ENABLE=false
scripts/run-scenario.sh deadlock-before MULTI_THREAD_ENABLE=true  MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100
scripts/collect-deadlock-evidence.sh agent-leak-app 30 3      # 다른 터미널에서
scripts/run-scenario.sh deadlock-after  MULTI_THREAD_ENABLE=false MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100
```

자세한 절차는 [docs/guide/00-수행-가이드.md](docs/guide/00-수행-가이드.md), 제출 전 점검은 [docs/guide/01-평가-대비-체크리스트.md](docs/guide/01-평가-대비-체크리스트.md), 개념 정리는 [docs/qa/문제와-답변.md](docs/qa/문제와-답변.md).

## 저장소 구조

```
docs/
  B4-2 … .md                 미션 원문
  guide/                     수행 가이드, 체크리스트, 보너스 가이드
  issues/                    이슈 리포트 (제출물)
  evidence/<oom|cpu|deadlock|scheduling>/   증거 원본
  qa/문제와-답변.md           학습 목표 기반 Q&A
  평가-답변서.md              평가항목별 답변
scripts/                     env 템플릿, 사전 점검, 관제, 시나리오 실행, 데드락 증거 수집, 스케줄링 분석
  rehearsal/                 모의 프로세스 + 리허설 실행기 (시연 연습·스크립트 검증용)
demo/player/                 시연 재생기 (모의 프로세스 기록 + 생성기 + 단일 HTML)
demo/video/                  모션 그래픽 생성기 (영상은 배포할 때 녹화)
tests/                       재생기·모션 그래픽 테스트
docker/                      Ubuntu 24.04 실습 컨테이너
bin/                         바이너리 위치 (커밋 안 함)
```

제약 준수: 바이너리 디컴파일·리버스 엔지니어링을 하지 않았다. 모든 분석은 `monitor.sh`, `ps`, `top`, `htop`, `pstree`, `kill`, `/proc` 등 리눅스 표준 도구 출력만을 근거로 한다.
