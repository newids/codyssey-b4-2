"""시연 재생기 생성기.

    python3 demo/player/build_player.py      # demo/player/index.html 을 다시 만든다

docs/evidence/<케이스>/ 에 실제 바이너리의 before/after 기록이 모두 있고 장애 패턴이 확인되면 그 기록으로,
없으면 demo/player/recordings/ 의 모의 프로세스 기록으로 장면을 만든다. 어느 쪽인지는 화면에 표시된다.
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import chapters  # noqa: E402
from records import RecordError, load_case, read_text  # noqa: E402

CASES = ("oom", "cpu", "deadlock")


def build(evidence=ROOT / "docs" / "evidence", recordings=HERE / "recordings"):
    notes = []
    cases = {case: load_case(case, evidence, recordings, notes) for case in CASES}
    oom_real = not cases["oom"]["before"]["mock"]
    preflight = evidence / "oom" / "oom-before-preflight.txt"
    if not (oom_real and preflight.is_file()):
        preflight = recordings / "oom-before-preflight.txt"
    script = chapters.Script()
    chapters.prepare(script, read_text(preflight))
    chapters.oom(script, cases["oom"])
    chapters.cpu(script, cases["cpu"])
    chapters.deadlock(script, cases["deadlock"])
    chapters.closing(script, cases)
    runs = [run for case in cases.values() for run in case.values() if isinstance(run, dict) and "app" in run]
    for note in notes:
        print(note, file=sys.stderr)
    return {"mock": {case: cases[case]["before"]["mock"] for case in CASES},
            "runs": {run["name"]: run for run in runs}, "chapters": script.chapters}


def render(**folders):
    data = json.dumps(build(**folders), ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return read_text(HERE / "template.html").replace("/*DATA*/null", data)


def main():
    path = HERE / "index.html"
    try:
        path.write_text(render(), encoding="utf-8")
    except (OSError, RecordError) as error:
        sys.exit(f"재생기를 만들지 못함: {error}")
    print(f"{path} ({path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
