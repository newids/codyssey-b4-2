"""시연 장면 구성. 화면의 숫자와 로그는 모두 records.py 가 읽은 기록에서 가져온다."""

import re

from records import lock_events

SIGNALS = {0: "정상 종료", 137: "SIGKILL", 143: "SIGTERM"}
CHECK_PANES = {0: "account", 2: "range", 3: "path", 5: "port"}  # 나머지 항목은 터미널 출력으로만 보여 준다
MODES = {"oom": "leak", "cpu": "cpu", "deadlock": "deadlock"}


class Script:
    """장(chapter) → 명령(cmd) → 단계(step) 순서로 장면을 쌓는다."""

    def __init__(self):
        self.chapters = []

    def chapter(self, cid, label, title, desc):
        self.chapters.append({"id": cid, "label": label, "title": title, "desc": desc, "cmds": []})

    def cmd(self, term, line):
        self.chapters[-1]["cmds"].append({"term": term, "line": line, "steps": []})

    def step(self, op, cap, why, at, scene, state, out="", item="", tone=""):
        self.chapters[-1]["cmds"][-1]["steps"].append(
            {"op": op, "cap": cap, "why": why, "at": at, "scene": scene, "s": state, "out": out, "item": item, "tone": tone})


# ---- 기록에서 문장 재료 만들기 ----
def case_of(run):
    return run["name"].split("-")[0]


def file_base(run):
    if not run["mock"]:
        return f"docs/evidence/{case_of(run)}/{run['name']}"
    phase = "after" if run["name"].endswith("ordered") else run["name"].split("-")[1]
    return f"docs/evidence/rehearsal/rehearsal-{MODES[case_of(run)]}-{phase}"


def run_command(run):
    env = " ".join(f"{key}={value}" for key, value in run["env"].items())
    prefix = f"MON_INTERVAL={run['interval']} "
    if not run["mock"]:
        return f"{prefix}scripts/run-scenario.sh {run['name']} {env}"
    ordered = run["name"].endswith("ordered")
    phase = "after" if ordered else run["name"].split("-")[1]
    return f"{'MOCK_LOCK_ORDERED=true ' if ordered else ''}{prefix}scripts/rehearsal/rehearse.sh {MODES[case_of(run)]} {phase} {env}"


def ending(run):
    how = SIGNALS.get(run["code"], "기타")
    return f"{run['code']} ({how}{', 운영자가 종료' if run['stopped'] else ''})"


def rate(run):
    first, last = run["mon"][0], run["mon"][-1]
    return (last[1] - first[1]) / max(last[0] - first[0], 1)


def drops(run):
    values = [sample[1] for sample in run["mon"]]
    return sum(b < a for a, b in zip(values, values[1:]))


def cpu_values(run):
    return [sample[2] for sample in run["mon"] if sample[2] is not None]


def app_tail(run, count):
    return "\n".join(line for _, line in run["app"][-count:])


def live(run, metric, start, end, quiet=False):
    return {"run": run["name"], "metric": metric, "t0": round(start, 2), "t": round(end, 2), "quiet": quiet}


def show_summary(script, run, cap, why, state, scene="live", at=None, item="", tone=""):
    script.cmd("터미널 1 · 실행", f"sed -n '5,11p' {file_base(run)}-summary.txt")
    script.step("종료 기록", cap, why, at or [["cmd", "종료 코드와 생존 시간"]], scene, state, run["summary"], item, tone)


# ---- 장면 ----
def prepare(script, checks):
    script.chapter("prep", "준비", "실행 조건을 먼저 확인합니다", "부트 조건이 하나라도 틀리면 앱이 시작되지 않습니다. 그래서 장애를 재현하기 전에 전부 점검합니다.")
    script.cmd("터미널 1 · 실행", "source scripts/env.sh && scripts/setup-agent-home.sh && scripts/preflight.sh")
    parts = re.split(r"^== ", checks, flags=re.M)[1:]
    groups = []
    for number, part in enumerate(parts):
        if number not in CHECK_PANES:
            continue
        title, *rows = part.splitlines()
        rows = [re.match(r"\s+\[(\w+)\]\s+(.*)", row) for row in rows]
        groups.append({"id": CHECK_PANES[number], "title": re.sub(r"^\d+\.\s*", "", title), "rows": [list(row.groups()) for row in rows if row]})
    lines = checks.strip().splitlines()
    script.step("계정·변수", "일반 사용자 계정인지, 환경변수가 허용 범위인지 봅니다.",
                "root로 실행하거나 MEMORY_LIMIT이 50~512를 벗어나면 부트 단계에서 실패합니다. 장애 증상과 헷갈리지 않도록 미리 걸러 냅니다.",
                [["account", "계정"], ["range", "값 범위"]], "check", {"groups": groups}, "\n".join(lines[:16]))
    script.step("경로·포트", "키 파일과 로그 폴더가 있고 15034 포트가 비어 있습니다.",
                "앱은 0.0.0.0:15034에 바인딩하고 AGENT_LOG_DIR에 로그를 쓰므로, 둘 다 준비되어 있어야 합니다.",
                [["path", "경로"], ["port", "포트"]], "check", {"groups": groups}, "\n".join(lines[16:]))


def oom(script, case):
    before, after = case["before"], case["after"]
    limit, last = before["env"]["MEMORY_LIMIT"], before["mon"][-1]
    middle = before["mon"][len(before["mon"]) // 2]
    script.chapter("oom", "OOM 재현", "메모리가 계속 늘다가 종료됩니다", f"MEMORY_LIMIT={limit}으로 실행하고, 관제 로그의 RSS가 어떻게 변하는지 추적합니다.")
    script.cmd("터미널 1 · 실행", run_command(before))
    script.step("실행", f"메모리 한도 {limit}MB로 프로세스를 띄웁니다.", "실행 로그, 관제 로그, 종료 요약이 파일로 함께 남습니다. PID는 관제 대상과 종료 기록을 잇는 열쇠입니다.",
                [["cmd", "환경변수"], ["stat", "PID 확인"]], "live", live(before, "rss", 0, 0), f"pid:       {before['pid']}")
    script.cmd("터미널 3 · 관제", f"tail -f {file_base(before)}-monitor.log | grep -o 'PID:[0-9]* .*RSS:[0-9.]*MB'")
    tail = {"stream": "mon", "run": before["name"]}
    script.step("RSS 추적", f"RSS가 {before['mon'][0][1]}MB에서 {middle[1]}MB로 올랐습니다.",
                "monitor.sh는 ps -o rss로 실제 물리 메모리 사용량을 읽어 MB로 바꿉니다. MEMORY_LIMIT과 단위가 같아 바로 비교할 수 있습니다.",
                [["chart", "RSS 상승"], ["cmd", "관제 로그"]], "live", live(before, "rss", 0, middle[0]), tail, "항목 2 · 메모리 추적 방법")
    falls = drops(before)
    trend = "한 번도 줄지 않습니다" if not falls else f"도중에 {falls}번 줄었습니다"
    script.step("증가 속도", f"초당 약 {rate(before):.1f}MB씩 늘고, {trend}.",
                f"일이 끝날 때마다 메모리를 돌려준다면 오르내리는 모양이 나옵니다. 마지막 관제 값은 {last[1]}MB로 한도 {limit}MB에 가깝습니다.",
                [["chart", "선형 증가"]], "live", live(before, "rss", middle[0], last[0]), tail, "항목 1 · [OOM] 선형 증가")
    script.cmd("터미널 2 · 실행 로그", f"tail -n 2 {file_base(before)}-app.log")
    script.step("보호 정책", "한도에 닿자 종료 메시지를 남기고 끝났습니다.",
                "종료 사유가 앱 로그에 있으므로 앱의 메모리 보호 정책이 끝낸 것입니다. 원인 프로세스만 정리해 다른 프로세스까지 메모리가 부족해지는 일을 막습니다.",
                [["log", "마지막 로그"], ["chart", "종료 시점"]], "live", live(before, "rss", last[0], before["end"]), app_tail(before, 2), "항목 3 · 강제 종료 이유", "red")
    show_summary(script, before, f"종료 코드 {ending(before)}, 생존 시간 {before['alive']}초입니다.",
                 "128을 넘는 종료 코드는 시그널 번호에 128을 더한 값입니다. 137은 128+9, 가로챌 수 없는 SIGKILL입니다.",
                 live(before, "rss", before["end"], before["end"]), item="항목 1 · [OOM] 강제 종료", tone="red")
    oom_compare(script, before, after)


def oom_compare(script, before, after):
    low, high = before["env"]["MEMORY_LIMIT"], after["env"]["MEMORY_LIMIT"]
    script.chapter("oom2", "OOM 비교", "한도를 올리면 오래 버틸 뿐입니다", f"다른 변수는 그대로 두고 MEMORY_LIMIT만 {low}에서 {high}으로 바꿔 다시 실행합니다.")
    script.cmd("터미널 1 · 실행", run_command(after))
    script.step("After 실행", f"RSS가 {after['mon'][-1][1]}MB까지 올랐습니다.",
                "한도를 바꿨지만 그래프는 여전히 직선으로 올라갑니다. 메모리를 돌려주지 않는 문제는 그대로입니다.",
                [["chart", "같은 모양"]], "live", live(after, "rss", 0, after["end"]), f"pid:       {after['pid']}")
    rows = [["MEMORY_LIMIT", f"{low}MB", f"{high}MB"], ["생존 시간", f"{before['alive']}초", f"{after['alive']}초"],
            ["마지막 관제 RSS", f"{before['mon'][-1][1]}MB", f"{after['mon'][-1][1]}MB"],
            ["증가 속도", f"초당 {rate(before):.1f}MB", f"초당 {rate(after):.1f}MB"], ["종료 코드", ending(before), ending(after)]]
    state = {"a": before["name"], "b": after["name"], "metric": "rss", "head": ["항목", "Before", "After"], "rows": rows}
    show_summary(script, after, f"생존 시간이 {before['alive']}초에서 {after['alive']}초로 늘었습니다.",
                 "두 실행의 조건은 MEMORY_LIMIT 하나만 다릅니다. 생존 시간이 달라진 이유를 한도로 설명할 수 있습니다.",
                 {**state, "mark": [0, 1]}, "compare", [["cmp", "생존 시간"], ["cmd", "After 기록"]], "항목 1 · [OOM] Before & After")
    script.step("해석", f"증가 속도는 초당 {rate(before):.1f}MB와 {rate(after):.1f}MB입니다.",
                "속도가 비슷하다면 누수는 고쳐지지 않았고 종료만 늦춰진 것입니다. 근본 해결은 참조를 놓아주는 코드 수정이나 크기 제한이 있는 캐시입니다.",
                [["cmp", "속도 비교"], ["chart", "두 직선의 기울기"]], "compare", {**state, "mark": [3]}, after["summary"], "항목 4 · 코드 레벨 개선")


def cpu(script, case):
    before, after = case["before"], case["after"]
    limit, values = before["env"]["CPU_MAX_OCCUPY"], cpu_values(before)
    top = case.get("top")
    last = before["mon"][-1][0]
    script.chapter("cpu", "CPU 재현", "CPU를 과점유하면 Watchdog이 끝냅니다", f"CPU_MAX_OCCUPY={limit}으로 실행합니다. 한도를 낮게 잡아 정책이 동작하는 순간을 봅니다.")
    script.cmd("터미널 1 · 실행", run_command(before))
    script.step("실행", f"CPU 한도 {limit}%로 프로세스를 띄웁니다.", "MEMORY_LIMIT은 512MB로 크게 잡아 두었습니다. 메모리 종료가 먼저 일어나 결과가 섞이는 것을 막기 위해서입니다."
                if before["env"]["MEMORY_LIMIT"] == "512" else "CPU 외의 변수는 비교하는 두 실행에서 같은 값으로 둡니다.",
                [["cmd", "환경변수"], ["stat", "PID 확인"]], "live", live(before, "cpu", 0, 0), f"pid:       {before['pid']}")
    if top:
        script.cmd("터미널 3 · 관제", f"top -b -n 2 -d 1 -p {before['pid']}")
        out = top["before"]
    else:
        script.cmd("터미널 3 · 관제", f"tail -f {file_base(before)}-monitor.log | grep -o 'PID:[0-9]* .*RSS:[0-9.]*MB'")
        out = {"stream": "mon", "run": before["name"]}
    script.step("순간 CPU", f"관제 로그의 CPU가 최고 {max(values):g}%로, 한도 {limit}%를 넘었습니다.",
                "프로세스 줄의 %CPU는 코어 1개가 100%이고, 위쪽 %Cpu(s)는 전체 코어 기준입니다. top의 첫 화면은 시작 이후 평균이라 버리고 두 번째 화면의 1초 순간치를 읽습니다.",
                [["cmd", "프로세스별 %CPU"], ["chart", "한도 초과"]], "live", live(before, "cpu", 0, last), out, "항목 2 · CPU 도구와 옵션", "time")
    script.cmd("터미널 2 · 실행 로그", f"tail -n 4 {file_base(before)}-app.log")
    script.step("Watchdog", "한도를 넘은 상태가 이어지자 종료 메시지가 나왔습니다.",
                "순간적으로 튄 값과 계속되는 과점유를 구분해야 합니다. 스케줄러는 CPU를 나눠 줄 뿐 폭주를 멈추지 않으므로, 원인 프로세스를 끝내야 다른 작업의 대기 시간이 줄어듭니다.",
                [["log", "연속 초과와 종료"], ["chart", "종료 시점"]], "live", live(before, "cpu", last, before["end"]), app_tail(before, 4), "항목 3 · 단일 프로세스 종료", "red")
    show_summary(script, before, f"종료 코드 {ending(before)}, 생존 시간 {before['alive']}초입니다.",
                 "143은 128+15로 SIGTERM입니다. 앱 로그에 정책 메시지가 함께 있으므로 프로그램 오류가 아닌 정책 종료로 판단합니다.",
                 live(before, "cpu", before["end"], before["end"]), item="항목 1 · [CPU] 임계치 초과 종료", tone="red")
    cpu_compare(script, before, after)


def cpu_compare(script, before, after):
    low, high = before["env"]["CPU_MAX_OCCUPY"], after["env"]["CPU_MAX_OCCUPY"]
    values = cpu_values(after)
    same_load = max(values) >= max(cpu_values(before)) * 0.9
    script.chapter("cpu2", "CPU 비교", "한도를 올리면 종료 여부가 달라집니다", f"같은 부하에서 CPU_MAX_OCCUPY만 {low}에서 {high}으로 바꿉니다.")
    script.cmd("터미널 1 · 실행", run_command(after))
    script.step("After 실행", f"관제 CPU는 {min(values):g}~{max(values):g}%입니다. 한도는 {high}%입니다.",
                "CPU를 쓰는 양은 줄지 않았습니다. 달라진 것은 정책이 허용하는 기준뿐입니다." if same_load
                else "같은 프로그램을 한도만 바꿔 실행한 결과입니다. Before의 CPU 값과 비교합니다.",
                [["chart", "한도와 비교"]], "live", live(after, "cpu", 0, after["end"]), f"pid:       {after['pid']}")
    rows = [["CPU_MAX_OCCUPY", f"{low}%", f"{high}%"], ["최고 CPU (관제)", f"{max(cpu_values(before)):g}%", f"{max(values):g}%"],
            ["실행 시간", f"{before['alive']}초", f"{after['alive']}초"],
            ["끝낸 주체", *("운영자" if run["stopped"] else "앱 스스로" for run in (before, after))], ["종료 코드", ending(before), ending(after)]]
    state = {"a": before["name"], "b": after["name"], "metric": "cpu", "head": ["항목", "Before", "After"], "rows": rows}
    stopped = after["stopped"]
    show_summary(script, after, "After는 정책으로 종료되지 않아 운영자가 직접 끝냈습니다." if stopped else f"실행 시간이 {before['alive']}초에서 {after['alive']}초로 바뀌었습니다.",
                 "종료 코드만으로는 누가 끝냈는지 알 수 없습니다. stopped_by_user가 1이면 운영자가 끝낸 것이고, 0이면 앱이 스스로 끝난 것입니다.",
                 {**state, "mark": [2, 3, 4]}, "compare", [["cmp", "끝낸 주체"], ["cmd", "stopped_by_user"]], "항목 1 · [CPU] Before & After")
    script.step("해석", "한도 상향은 임시 조치이고, 부하는 그대로 남습니다." if same_load else "한도 상향은 임시 조치입니다.",
                "코드를 고칠 수 있다면 반복 작업 사이에 쉬는 시간을 두거나, 작업을 나누고 동시에 도는 작업 수를 제한합니다.",
                [["chart", "CPU 비교"]], "compare", {**state, "mark": []}, after["summary"], "항목 4 · 코드 레벨 개선")


def deadlock(script, case):
    before, evidence = case["before"], case["evidence"]
    samples, last_log = evidence["samples"], before["app"][-1][0]
    script.chapter("dead", "멈춤 진단", "살아 있지만 멈춰 있습니다", "살아 있는지, 일하고 있는지, 무엇을 기다리는지 순서대로 좁혀 갑니다.")
    script.cmd("터미널 1 · 실행", run_command(before))
    script.step("실행", "멀티스레드를 켜고 프로세스를 띄웁니다.", "여러 스레드가 락을 함께 쓰는 조건입니다. 이 장면에서는 종료 메시지가 나오지 않는다는 점이 단서입니다.",
                [["cmd", "환경변수"], ["stat", "PID 확인"]], "live", live(before, "cpu", 0, 0), f"pid:       {before['pid']}")
    script.cmd("터미널 2 · 실행 로그", f"tail -f {file_base(before)}-app.log")
    stream = {"stream": "app", "run": before["name"]}
    script.step("로그 정지", f"실행 후 {last_log:.1f}초에 나온 로그가 마지막입니다.",
                f"증거를 모으기 시작한 {evidence['at']:g}초까지 새 로그가 없습니다. 하지만 종료 메시지도 없으니, 죽었는지부터 확인해야 합니다.",
                [["log", "마지막 로그"], ["chart", "로그가 없는 구간"]], "live", live(before, "cpu", 0, evidence["at"], True), stream, "항목 2 · 멈춤 진단 순서", "time")
    name = "mock-agent-leak-app" if before["mock"] else "agent-leak-app"
    script.cmd("터미널 3 · 증거 수집", f"{'EVIDENCE_DIR=docs/evidence/rehearsal ' if before['mock'] else ''}scripts/collect-deadlock-evidence.sh {before['pid']} 5 {len(samples)}")
    alive = "\n".join(line for line in evidence["ps"].splitlines() if name in line or "PPID" in line)
    threads = [{"id": row[0], "state": row[1], "wchan": row[2], "cpu": row[4]} for row in samples[-1]["threads"]]
    state = {"pid": before["pid"], "threads": threads, "samples": samples, "tree": evidence["tree"]}
    script.step("살아 있나", f"PID {before['pid']}이 있고 스레드는 {len(threads)}개입니다.",
                "ps 목록에 있으니 비정상 종료가 아닙니다. pstree의 중괄호는 이 프로세스 안의 스레드입니다.",
                [["thr", "PID와 스레드"], ["cmd", "ps, pstree"]], "threads", {**state, "show": "id"}, f"{alive}\n\n{evidence['tree']}", "항목 1 · [Deadlock] PID 존재")
    metrics = [[label, *(sample[key] for sample in samples)] for label, key in (("상태", "state"), ("VmRSS", "rss"), ("컨텍스트 스위치 합", "ctxt"))]
    frozen = all(len(set(row[1:])) == 1 for row in metrics)
    out = "\n".join(f"{sample['time']}  State: {sample['state']}  VmRSS: {sample['rss']}  ctxt: {sample['ctxt']}" for sample in samples)
    script.step("일하고 있나", f"{len(samples)}번 재는 동안 상태, 메모리, 컨텍스트 스위치가 {'모두 그대로입니다' if frozen else '얼마나 변했는지 비교합니다'}.",
                "한 번만 보면 잠시 쉬는 것과 구분할 수 없습니다. 시간을 두고 다시 재야 진행이 없다는 사실을 보일 수 있습니다.",
                [["smp", "시점별 비교"]], "threads", {**state, "show": "samples", "metrics": metrics}, out, "항목 1 · [Deadlock] CPU·메모리 정체", "time")
    waits = {thread["wchan"] for thread in threads}
    futex = all("futex" in wait for wait in waits)
    idle = all(t["state"] == "S" and t["cpu"] != "-" and float(t["cpu"]) == 0 for t in threads)
    rows = "\n".join(f"{t['id']:<8}{t['state']}  {t['wchan']:<18}{t['cpu']}" for t in threads)
    script.step("무엇을 기다리나", "모든 스레드가 futex에서 잠들어 있습니다." if futex else "스레드별 커널 대기 지점을 확인합니다.",
                "futex는 락을 기다릴 때 쓰는 커널 기능입니다. 무한 루프라면 상태가 R이고 CPU 시간이 늘어야 하는데, " + ("여기서는 상태가 S이고 CPU 시간도 늘지 않았습니다." if idle else "아래 상태와 CPU 증가량으로 구분합니다."),
                [["thr", "대기 지점과 CPU 시간"]], "threads", {**state, "show": "wait", "metrics": metrics}, f"tid     상태 wchan             CPU 증가(초)\n{rows}", "항목 2 · 멈춤 진단 순서", "red")
    deadlock_cause(script, before)
    deadlock_avoid(script, case)


def find_cycle(events):
    """[스레드1, 쥔 락, 스레드2, 쥔 락]. 두 스레드가 서로의 락을 기다릴 때만 값을 돌려준다."""
    holds = {thread: lock for thread, verb, lock, _ in events if verb == "holding"}
    waits = {thread: lock for thread, verb, lock, _ in events if verb != "holding"}
    if len(holds) != 2 or len(events) != 4:
        return None
    one, two = sorted(holds)
    closed = waits.get(one) == holds[two] and waits.get(two) == holds[one]
    return [one, holds[one], two, holds[two]] if closed else None


def deadlock_cause(script, before):
    events = lock_events(before)
    nodes = find_cycle(events)
    script.chapter("cycle", "원인 추론", "서로가 쥔 락을 기다립니다" if nodes else "마지막 로그로 원인을 좁힙니다",
                   "마지막 로그를 스레드별로 나눠 쥔 자원과 기다리는 자원을 연결합니다.")
    script.cmd("터미널 2 · 실행 로그", f"tail -n 4 {file_base(before)}-app.log")
    if not nodes:
        script.step("마지막 로그", "스레드별 마지막 로그를 확인합니다.", "스레드마다 쥔 자원과 기다리는 자원을 표로 옮기고, 기다리는 자원의 주인을 따라가 원이 닫히는지 봅니다.",
                    [["log", "마지막 로그"]], "live", live(before, "cpu", before["end"], before["end"], True), app_tail(before, 4), "항목 3 · 순환 의존 추적")
        return
    seen = []
    for thread, verb, lock, _ in events:
        hold = verb == "holding"
        seen = [*seen, [thread, "hold" if hold else "wait", lock]]
        cap = f"{thread}: {lock} {'획득' if hold else '대기'}"
        why = ("락은 한 번에 한 스레드만 가질 수 있습니다. 이것이 상호 배제입니다. 놓을 때까지 다른 스레드는 기다립니다." if hold
               else "이미 다른 스레드가 쥐고 있어 잠듭니다. 자기 락은 놓지 않은 채 기다리므로 점유 대기입니다.")
        script.step("락 획득" if hold else "락 대기", cap, why, [["graph", cap]], "locks", {"nodes": nodes, "edges": seen, "cycle": False},
                    "\n".join(event[3] for event in events[:len(seen)]), "항목 3 · 상호 배제", "" if hold else "time")
    one, lock_one, two, lock_two = nodes
    script.step("순환 대기", "기다리는 락의 주인을 따라가면 처음 스레드로 돌아옵니다.",
                f"{one} → {lock_two} → {two} → {lock_one} → {one} 순서로 원이 닫혔습니다. 누구도 먼저 놓을 수 없습니다. 하나라도 끊으면 교착 상태는 생기지 않습니다.",
                [["graph", "원이 닫힘"]], "locks", {"nodes": nodes, "edges": seen, "cycle": True}, "\n".join(event[3] for event in events), "항목 3 · 순환 의존 추적", "red")


def deadlock_avoid(script, case):
    before, after, ordered = case["before"], case["after"], case["ordered"]
    script.chapter("avoid", "회피 비교", "동시 실행을 끄거나 락 순서를 맞춥니다", "환경변수로 피하는 임시 조치와 코드에서 고치는 방법을 차례로 비교합니다.")
    runs = [before, after, ordered]
    rows = [["MULTI_THREAD_ENABLE", *(run["env"]["MULTI_THREAD_ENABLE"] for run in runs)],
            ["실행 시간", *(f"{run['alive']}초" for run in runs)],
            ["끝낸 주체", *("운영자" if run["stopped"] else "앱 스스로" for run in runs)], ["종료 코드", *map(ending, runs)]]
    head = ["항목", "Before", "After", "락 순서 통일 (모의)"]

    def state(columns, mark):
        return {"head": head[:columns], "rows": [row[:columns] for row in rows], "mark": mark}

    script.cmd("터미널 1 · 실행", f"kill -TERM <run-scenario PID> && sed -n '5,11p' {file_base(before)}-summary.txt")
    script.step("복구", "운영자가 멈춘 프로세스를 직접 끝냅니다.", "메모리나 CPU 정책은 멈춘 프로세스를 잡지 못합니다. 자원을 거의 쓰지 않기 때문입니다. 그래서 처리량이나 응답을 보는 감시가 따로 필요합니다.",
                [["cmd", "stopped_by_user"], ["cmp", "Before"]], "table", state(2, [2]), before["summary"], "항목 4 · 가장 치명적인 장애", "red")
    script.cmd("터미널 1 · 실행", run_command(after))
    script.step("단일 스레드", "스레드를 하나로 줄이니 앱이 스스로 끝났습니다." if not after["stopped"] else "스레드를 하나로 줄여 다시 실행했습니다.",
                "락을 두고 다툴 상대가 없어 순환 대기가 생기지 않습니다. 대신 동시에 처리하는 이점도 사라지므로 임시 조치입니다.",
                [["cmp", "After"], ["cmd", "마지막 로그"]], "table", state(3, [0, 2]), app_tail(after, 4), "항목 1 · [Deadlock] 재현/회피 비교")
    script.cmd("터미널 1 · 실행", run_command(ordered))
    script.step("락 순서 통일", "멀티스레드를 켠 채로도 정상 종료됐습니다.",
                "모의 프로세스에서 두 스레드가 모두 lock-A, lock-B 순서로 잡게 한 결과입니다. 순환 대기를 없애면 동시 실행을 포기하지 않아도 됩니다.",
                [["cmp", "코드 수정 효과"], ["cmd", "모두 완료"]], "table", state(4, [0, 3]), app_tail(ordered, 6), "항목 4 · 코드 레벨 개선")


def closing(script, cases):
    oom_run, cpu_run, dead_run = (cases[name]["before"] for name in ("oom", "cpu", "deadlock"))
    script.chapter("end", "정리", "세 장애를 구분하는 기준", "증상, 결정적 증거, 임시 조치, 근본 해결을 한 표에 모았습니다.")
    script.cmd("정리", "# Before 실행 세 건")
    rows = [["관측", f"RSS 초당 {rate(oom_run):.1f}MB 증가", f"CPU 최고 {max(cpu_values(cpu_run)):g}%", "로그 정지, CPU 증가 없음"],
            ["종료", *map(ending, (oom_run, cpu_run, dead_run))],
            ["임시 조치", "MEMORY_LIMIT 상향", "CPU_MAX_OCCUPY 상향", "MULTI_THREAD_ENABLE 끄기"],
            ["코드 개선", "참조 해제, 캐시 크기 제한", "작업 분할, 동시 작업 수 제한", "락 순서 통일, 락 타임아웃"],
            ["사전 탐지", "RSS 증가 속도로 한도 도달 시각 예측", "연속 초과 횟수 경보", "처리량과 응답 감시"]]
    state = {"head": ["항목", "OOM", "CPU", "Deadlock"], "rows": rows}
    out = "\n".join(f"{run['name']}: PID {run['pid']}, {run['alive']}초, {ending(run)}" for run in (oom_run, cpu_run, dead_run))
    script.step("구분", "OOM과 CPU는 스스로 끝났고, Deadlock은 멈춘 채 남았습니다." if dead_run["stopped"] else "세 장애의 종료 방식을 비교합니다.",
                "가장 위험한 것은 Deadlock입니다. 종료되지 않으니 자동 재시작이 동작하지 않고, 자원 그래프도 평온해 보여 발견이 늦어집니다.",
                [["cmp", "종료 방식"]], "table", {**state, "mark": [1]}, out, "항목 4 · 가장 치명적인 장애")
    script.step("예방", "환경변수는 시간을 벌고, 해결은 코드와 감시에서 합니다.",
                "OOM과 Deadlock이 동시에 나면 다른 프로세스까지 번질 수 있는 OOM부터 막습니다. 멈춘 프로세스는 증거를 모은 뒤 재시작합니다.",
                [["cmp", "근본 해결과 탐지"]], "table", {**state, "mark": [3, 4]}, out, "항목 4 · 우선순위와 예방")
