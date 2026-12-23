#!/usr/bin/env bash
# record.sh - 시연 재생기에 넣을 모의 프로세스 실행을 기록한다 (약 70초).
#
# 사용법 (저장소 루트, Docker 실행 중):
#   docker compose -f docker/compose.yml up -d
#   docker compose -f docker/compose.yml exec lab demo/player/record.sh
#   python3 demo/player/build_player.py
#
# scripts/ 의 도구를 임시 폴더에 복사해 실행하므로 docs/evidence/ 는 건드리지 않는다.
# 결과는 demo/player/recordings/ 에 남는다. 모의 프로세스 기록이며 리포트 증거가 아니다.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp -R "$ROOT/scripts" "$WORK/scripts"
cd "$WORK"

export AGENT_HOME="$WORK/agent-home"
export AGENT_BIN="$ROOT/scripts/rehearsal/mock-agent-leak-app"
# shellcheck source=scripts/env.example.sh
source scripts/env.example.sh
scripts/setup-agent-home.sh >/dev/null
OUT="$WORK/docs/evidence/demo"
mkdir -p "$OUT"

run() {  # run <모드> <이름> <관제 간격> VAR=value...
  local mode="$1" name="$2" interval="$3"; shift 3
  MOCK_MODE="$mode" MON_INTERVAL="$interval" exec scripts/run-scenario.sh "demo-$name" "$@" >/dev/null
}
app_pid() {  # summary 에 pid 가 적힐 때까지 기다렸다가 읽는다
  local pid=""
  for _ in $(seq 50); do
    pid="$(awk '/^pid:/{print $2}' "$OUT/demo-$1-summary.txt" 2>/dev/null || true)"
    [ -n "$pid" ] && { echo "$pid"; return; }
    sleep 0.1
  done
  echo "$1 의 PID 를 찾지 못함" >&2; return 1
}
snapshot_top() { top -b -n 2 -d 1 -p "$(app_pid "$1")" | awk '/^top -/{f++} f==2' >"$OUT/demo-$1-top.txt"; }

run leak oom-before 1 MEMORY_LIMIT=64  CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false & JOBS=($!)
run leak oom-after  1 MEMORY_LIMIT=256 CPU_MAX_OCCUPY=100 MULTI_THREAD_ENABLE=false & JOBS+=($!)
run deadlock deadlock-before 2 MULTI_THREAD_ENABLE=true MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100 & DEAD=$!
run deadlock deadlock-after 0 MULTI_THREAD_ENABLE=false MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100 & JOBS+=($!)
MOCK_LOCK_ORDERED=true run deadlock deadlock-ordered 0 MULTI_THREAD_ENABLE=true MEMORY_LIMIT=512 CPU_MAX_OCCUPY=100 & JOBS+=($!)

# CPU 부하는 한 번에 하나만 돌린다 (top 의 시스템 전체 %Cpu 가 섞이지 않게).
run cpu cpu-before 0 CPU_MAX_OCCUPY=20 MEMORY_LIMIT=512 MULTI_THREAD_ENABLE=false & BEFORE=$!
snapshot_top cpu-before; wait "$BEFORE"
run cpu cpu-after 0 CPU_MAX_OCCUPY=100 MEMORY_LIMIT=512 MULTI_THREAD_ENABLE=false & AFTER=$!
snapshot_top cpu-after; sleep 12; kill -TERM "$AFTER"; wait "$AFTER"

# CPU 부하가 끝난 뒤 멈춘 프로세스의 증거를 모은다.
EVIDENCE_DIR="$OUT" scripts/collect-deadlock-evidence.sh "$(app_pid deadlock-before)" 5 3 >/dev/null
mv "$OUT"/evidence-*.txt "$OUT/demo-deadlock-before-evidence.txt"
kill -TERM "$DEAD"; wait "$DEAD"
for job in "${JOBS[@]}"; do wait "$job"; done

for file in "$OUT"/demo-*; do
  name="$(basename "$file")"
  cp "$file" "$HERE/recordings/${name#demo-}"
done
echo "기록 완료: $(find "$HERE/recordings" -type f | wc -l) 개 파일 → demo/player/recordings/"
