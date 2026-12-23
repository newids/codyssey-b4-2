"""run-scenario.sh 와 collect-deadlock-evidence.sh 가 남긴 파일을 읽는다 (stdlib only)."""

import re
from datetime import datetime, timezone
from pathlib import Path

STAMP = re.compile(r"(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(?:[.,](\d+))?")
SAMPLE = re.compile(r"PID:\d+ .*?CPU:([\d.]+|NA)% .*?RSS:([\d.]+)MB")
SHORT_SAMPLE = re.compile(r"PID:[0-9]* .*RSS:[0-9.]*MB")  # 시연에서 쓰는 grep -o 패턴과 같다
THREAD = re.compile(r"^\s+(\d+)\s+([A-Z])\s+(\S+)\s+(\d+)\s+(-|[\d.]+)$")
SAMPLE_HEAD = re.compile(r"^===== 3-\d+\..*?\((\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\) =====$", re.M)
LOCK_EVENT = re.compile(r"\[(worker-\d+)\] (holding|waiting for) (\S+)")
SUFFIXES = ("app.log", "monitor.log", "summary.txt")


class RecordError(ValueError):
    """기록 파일이 예상한 형식이 아닐 때."""


def parse_stamp(text):
    match = STAMP.search(text)
    if not match:
        return None
    day, clock, fraction = match.groups()
    # 시각 차이만 쓰므로 UTC 로 고정한다. 빌드하는 컴퓨터의 시간대에 따라 결과가 달라지면 안 된다.
    return datetime.fromisoformat(f"{day} {clock}").replace(tzinfo=timezone.utc).timestamp() + float(f"0.{fraction or 0}")


def read_text(path):
    return path.read_text(encoding="utf-8", errors="replace")


def summary_field(text, name, path):
    match = re.search(rf"^{name}:\s*(.+)$", text, re.M)
    if not match:
        raise RecordError(f"{path}: '{name}:' 줄이 없음 (실행이 끝까지 기록됐는지 확인)")
    return match.group(1)


def app_lines(text, start):
    """[초, 원문] 목록. 타임스탬프가 없는 줄은 바로 앞 줄의 시각을 따른다."""
    lines, now = [], 0.0
    for line in text.splitlines():
        if not line.strip():
            continue
        stamp = parse_stamp(line)
        now = max(now, stamp - start) if stamp else now
        lines.append([round(now, 2), line])
    return lines


def monitor_samples(text, start):
    """[초, RSS MB, CPU % 또는 None, 짧은 원문] 목록."""
    samples = []
    for line in text.splitlines():
        match, stamp = SAMPLE.search(line), parse_stamp(line)
        if not match or not stamp:
            continue
        cpu, rss = match.groups()
        samples.append([round(max(0.0, stamp - start), 2), float(rss), None if cpu == "NA" else float(cpu),
                        SHORT_SAMPLE.search(line).group(0)])
    return samples


def load_run(folder, name, mock):
    app, monitor, summary = (read_text(folder / f"{name}-{suffix}") for suffix in SUFFIXES)
    path = folder / f"{name}-summary.txt"
    env = dict(pair.split("=", 1) for pair in summary_field(summary, "env", path).split())
    first = next((s for s in map(parse_stamp, app.splitlines()) if s), None)
    if first is None:
        raise RecordError(f"{name}-app.log: 타임스탬프가 없어 시간 순서로 재생할 수 없음")
    start = first
    lines, samples = app_lines(app, start), monitor_samples(monitor, start)
    alive = int(re.match(r"\d+", summary_field(summary, "alive", path)).group(0))
    interval = re.search(r"interval=(\S+?)s ", monitor)
    return {
        "name": name, "mock": mock, "start": start, "env": env, "app": lines, "mon": samples,
        "pid": summary_field(summary, "pid", path),
        "code": int(summary_field(summary, "exit_code", path).split()[0]),
        "stopped": summary_field(summary, "stopped_by_user", path).startswith("1"),
        "alive": alive, "interval": interval.group(1) if interval else "5",
        "end": max([alive] + [line[0] for line in lines[-1:]] + [s[0] for s in samples[-1:]]),
        "summary": "\n".join(summary.splitlines()[4:11]),
    }


def section(text, title):
    """evidence 파일에서 '===== 제목' 절의 본문을 꺼낸다."""
    match = re.search(rf"^===== {re.escape(title)}.*?=====\n(.*?)(?=^===== |\Z)", text, re.M | re.S)
    return match.group(1).strip("\n") if match else ""


def load_evidence(path, start):
    text = read_text(path)
    heads = list(SAMPLE_HEAD.finditer(text))
    if len(heads) < 2:
        raise RecordError(f"{path}: 정체를 비교할 샘플이 2개 이상 필요함")
    samples = []
    for head in heads:
        body = text[head.end():].split("\n=====", 1)[0]
        threads = [list(m.groups()) for m in map(THREAD.match, body.splitlines()) if m]
        pick = lambda pattern: re.search(pattern, body, re.M).group(1).strip()  # noqa: E731
        if not threads:
            raise RecordError(f"{path}: 스레드 표를 읽지 못함")
        samples.append({"time": head.group(1)[11:], "state": pick(r"^State:(.*)$"), "rss": pick(r"^VmRSS:(.*)$"),
                        "ctxt": pick(r"^ctxt_switches.*?:(.*)$"), "threads": threads})
    return {"samples": samples, "ps": section(text, "1. PID 존재"), "tree": section(text, "2. 프로세스 트리"),
            "at": round(parse_stamp(heads[0].group(1)) - start, 1)}


def lock_events(run):
    """앱 로그에서 (스레드, holding|waiting for, 락, 원문)을 순서대로 뽑는다. 형식이 다르면 빈 목록."""
    return [[*match.groups(), line] for _, line in run["app"] if (match := LOCK_EVENT.search(line))]


def is_complete(folder, case):
    runs = all((folder / f"{case}-{phase}-{suffix}").is_file() for phase in ("before", "after") for suffix in SUFFIXES)
    return runs and (case != "deadlock" or any(folder.glob("evidence-*.txt")))


def find_evidence(folder, run):
    """같은 실행(PID)에서 모은 증거 파일 중 가장 최근 것."""
    own = [path for path in sorted(folder.glob("evidence-*.txt"))
           if re.search(rf"^\s*{run['pid']}\s+\d+\s+[A-Z]", section(read_text(path), "1. PID 존재"), re.M)]
    if not own:
        raise RecordError(f"{folder}: PID {run['pid']} 의 evidence-*.txt 가 없음")
    return own[-1]


def require(condition, message):
    if not condition:
        raise RecordError(message)


def check_story(case, result):
    """장면의 설명이 전제하는 장애 패턴이 기록에 실제로 있는지 확인한다."""
    before, after = result["before"], result["after"]
    changed = {key for key in before["env"] if before["env"][key] != after["env"].get(key)}
    require(len(changed) == 1, f"{case}: before/after 에서 환경변수 하나만 달라야 함 (달라진 것: {sorted(changed)})")
    if case == "oom":
        require(before["code"] == 137 and not before["stopped"], "oom-before: 앱 스스로 SIGKILL(137)로 끝난 기록이 아님")
        require(len(before["mon"]) > 2 and len(after["mon"]) > 1, "oom: 관제 표본이 부족함 (MON_INTERVAL 을 줄일 것)")
        require(before["mon"][-1][1] > before["mon"][0][1], "oom-before: RSS 가 증가하지 않음")
        require(after["alive"] > before["alive"], "oom: After 생존 시간이 Before 보다 길지 않음")
    if case == "cpu":
        peaks = [[s[2] for s in run["mon"] if s[2] is not None] for run in (before, after)]
        require(all(peaks), "cpu: CPU 관제 값이 없음")
        require(before["code"] == 143 and not before["stopped"], "cpu-before: 앱 스스로 SIGTERM(143)으로 끝난 기록이 아님")
        require(max(peaks[0]) > int(before["env"]["CPU_MAX_OCCUPY"]), "cpu-before: 관제 CPU 가 한도를 넘은 표본이 없음")
    if case == "deadlock":
        require(before["stopped"], "deadlock-before: 멈춘 프로세스를 운영자가 끝낸 기록이 아님")
        require(result["evidence"]["at"] > before["app"][-1][0], "deadlock: 로그가 멈춘 뒤에 모은 증거가 아님")


def load_from(folder, case, recordings, mock):
    result = {phase: load_run(folder, f"{case}-{phase}", mock) for phase in ("before", "after")}
    if case == "deadlock":
        path = folder / "deadlock-before-evidence.txt" if mock else find_evidence(folder, result["before"])
        result["evidence"] = load_evidence(path, result["before"]["start"])
        result["ordered"] = load_run(recordings, "deadlock-ordered", True)
    if case == "cpu" and mock:
        result["top"] = {phase: read_text(folder / f"cpu-{phase}-top.txt").strip("\n") for phase in ("before", "after")}
    check_story(case, result)
    return result


def load_case(case, evidence: Path, recordings: Path, notes):
    """실제 증거가 완전하고 장애 패턴이 확인되면 그것을, 아니면 모의 기록을 쓴다. 쓰지 않은 이유는 notes 에 남긴다."""
    if is_complete(evidence / case, case):
        try:
            return load_from(evidence / case, case, recordings, False)
        except RecordError as error:
            notes.append(f"{case}: 실제 기록 대신 모의 기록을 사용 - {error}")
    return load_from(recordings, case, recordings, True)
