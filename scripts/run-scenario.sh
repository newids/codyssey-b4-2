#!/usr/bin/env bash
# run-scenario.sh - 환경변수를 덮어써서 agent-leak-app 을 실행하고, 실행 로그와 관제 로그를 함께 남긴다.
#
# 사용법:
#   source scripts/env.sh
#   scripts/run-scenario.sh <시나리오이름> [MEMORY_LIMIT=.. CPU_MAX_OCCUPY=.. MULTI_THREAD_ENABLE=..]
#
# 예)
#   scripts/run-scenario.sh oom-before    MEMORY_LIMIT=128 CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false
#   scripts/run-scenario.sh oom-after     MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false
#   scripts/run-scenario.sh cpu-before    CPU_MAX_OCCUPY=10 MEMORY_LIMIT=512 MULTI_THREAD_ENABLE=false
#   scripts/run-scenario.sh cpu-after     CPU_MAX_OCCUPY=100 MEMORY_LIMIT=512 MULTI_THREAD_ENABLE=false
#   scripts/run-scenario.sh deadlock-before MULTI_THREAD_ENABLE=true  MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100
#   scripts/run-scenario.sh deadlock-after  MULTI_THREAD_ENABLE=false MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100
#
# 산출물 (docs/evidence/<케이스>/ 아래, 케이스는 시나리오 이름의 첫 단어):
#   <시나리오>-app.log      프로그램 stdout/stderr (원문 그대로)
#   <시나리오>-monitor.log  monitor.sh 관제 로그
#   <시나리오>-summary.txt  시작/종료 시각, 종료 코드, 생존 시간, 적용 환경변수, 사용자 중단 여부
#
# 데드락 시나리오는 프로세스가 스스로 끝나지 않는다. 다른 터미널에서
#   scripts/collect-deadlock-evidence.sh
# 로 증거를 모은 뒤 Ctrl-C 로 끝낸다. Ctrl-C → SIGTERM, 5초 안에 안 죽으면 SIGKILL 로 올라가며
# summary 에 stopped_by_user 와 사용한 시그널이 기록되므로 앱의 자체 종료와 섞이지 않는다.
set -uo pipefail
export LC_ALL=C

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"

NAME="${1:?시나리오 이름을 넘길 것 (예: oom-before)}"; shift
for kv in "$@"; do
  key="${kv%%=*}"
  case "$kv" in *=*) ;; *) echo "VAR=value 형식이 아님: $kv" >&2; exit 2 ;; esac
  case "$key" in
    MEMORY_LIMIT|CPU_MAX_OCCUPY|MULTI_THREAD_ENABLE) export "$kv" ;;
    *) echo "덮어쓸 수 있는 변수는 MEMORY_LIMIT, CPU_MAX_OCCUPY, MULTI_THREAD_ENABLE 뿐이다: $key" >&2; exit 2 ;;
  esac
done

: "${AGENT_BIN:?AGENT_BIN 미설정 - source scripts/env.sh}"
CASE="${NAME%%-*}"
DIR="$ROOT/docs/evidence/$CASE"
mkdir -p "$DIR"
APP_LOG="$DIR/$NAME-app.log"
MON_LOG="$DIR/$NAME-monitor.log"
SUMMARY="$DIR/$NAME-summary.txt"
MON_INTERVAL="${MON_INTERVAL:-5}"
KILL_GRACE=5

"$HERE/preflight.sh" >"$DIR/$NAME-preflight.txt" 2>&1 || { cat "$DIR/$NAME-preflight.txt"; exit 1; }

{
  echo "scenario:  $NAME"
  echo "host:      $(hostname) / $(uname -srm) / cores=$(nproc 2>/dev/null || echo ?)"
  echo "user:      $(id -un) (uid $(id -u))"
  echo "binary:    $AGENT_BIN"
  echo "env:       MEMORY_LIMIT=$MEMORY_LIMIT CPU_MAX_OCCUPY=$CPU_MAX_OCCUPY MULTI_THREAD_ENABLE=$MULTI_THREAD_ENABLE"
  echo "start:     $(date '+%F %T')"
} | tee "$SUMMARY"

START_EPOCH=$(date +%s)
"$AGENT_BIN" >"$APP_LOG" 2>&1 &
APP_PID=$!
echo "pid:       $APP_PID" | tee -a "$SUMMARY"
"$HERE/monitor.sh" "$APP_PID" "$MON_INTERVAL" "$MON_LOG" >/dev/null 2>&1 &
MON_PID=$!

STOPPED=0; STOP_SIGNAL=""
cleanup() {
  STOPPED=1
  echo; echo "중단 요청 - 앱($APP_PID) 에 SIGTERM 전송, ${KILL_GRACE}s 대기"
  kill -TERM "$APP_PID" 2>/dev/null && STOP_SIGNAL="SIGTERM"
  local i=0
  while kill -0 "$APP_PID" 2>/dev/null && [ "$i" -lt "$KILL_GRACE" ]; do sleep 1; i=$((i+1)); done
  if kill -0 "$APP_PID" 2>/dev/null; then
    echo "SIGTERM 에 반응 없음 (${KILL_GRACE}s) - SIGKILL 전송"
    kill -KILL "$APP_PID" 2>/dev/null && STOP_SIGNAL="SIGTERM(무응답)→SIGKILL"
  fi
}
trap cleanup INT TERM

echo "실행 중... 실행 로그: tail -f $APP_LOG   관제 로그: tail -f $MON_LOG"
# 트랩이 wait 를 끊으면 wait 의 반환값은 앱이 아니라 시그널 번호다. 앱이 실제로 사라질 때까지 다시 기다린다.
while :; do
  wait "$APP_PID"; EXIT_CODE=$?
  kill -0 "$APP_PID" 2>/dev/null || break
done
END_EPOCH=$(date +%s)

# 관제가 "프로세스 없음" 을 기록하고 스스로 끝날 때까지 기다린다 (최대: 간격×4 + 10초).
deadline=$((MON_INTERVAL * 4 + 10)); i=0
while kill -0 "$MON_PID" 2>/dev/null && [ "$i" -lt "$deadline" ]; do sleep 1; i=$((i+1)); done
kill "$MON_PID" 2>/dev/null; wait "$MON_PID" 2>/dev/null

ELAPSED=$((END_EPOCH-START_EPOCH))
{
  echo "end:       $(date '+%F %T')"
  echo "exit_code: $EXIT_CODE  (128+N 이면 시그널 N 으로 종료: 137=SIGKILL(9), 143=SIGTERM(15))"
  echo "stopped_by_user: $STOPPED${STOP_SIGNAL:+ ($STOP_SIGNAL)}  (1 이면 운영자가 끝낸 것이므로 exit_code 는 앱 자체 종료가 아님)"
  printf 'alive:     %ds (%dm %ds)\n' "$ELAPSED" $((ELAPSED/60)) $((ELAPSED%60))
  echo "last_app_log_lines:"
  tail -n 15 "$APP_LOG" | sed 's/^/    /'
} | tee -a "$SUMMARY"
