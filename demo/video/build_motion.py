"""모션 그래픽 생성기: 기록 파일 → 장면 데이터 → 프레임 → MP4.

    python3 demo/video/build_motion.py                  # demo/video/walkthrough.mp4 를 다시 만든다
    python3 demo/video/build_motion.py --still 40 8 out # 지정한 초의 화면만 PNG 로 저장 (점검용)

수치와 로그는 시연 재생기와 같은 규칙으로 읽는다. docs/evidence/ 에 실제 기록이 있으면 그것을,
없으면 demo/player/recordings/ 의 모의 기록을 쓰고 화면에 표시한다.
렌더링에는 playwright(chromium) 와 ffmpeg 가 필요하다. 데이터 준비(load_data)는 stdlib 만 쓴다.
"""

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PLAYER = HERE.parent / "player"
sys.path[:0] = [str(HERE), str(PLAYER)]

from records import RecordError, load_case, lock_events, read_text  # noqa: E402

FPS = 30
MAX_WORKERS = 5
CASES = ("oom", "cpu", "deadlock")
FONTS = (  # 글꼴 이름, 굵기, fonts/ 의 파일. 설치된 글꼴에 기대지 않아야 배포 서버에서도 같은 화면이 나온다
    ("Pretendard", "500", "Pretendard-Medium.subset.woff2"),
    ("Pretendard", "600", "Pretendard-SemiBold.subset.woff2"),
    ("Pretendard", "700", "Pretendard-Bold.subset.woff2"),
    ("Pretendard", "800", "Pretendard-ExtraBold.subset.woff2"),
    ("Roboto Mono", "100 700", "RobotoMono.ttf"),
)
RSS_IN_LOG = re.compile(r"rss[ =]([\d.]+)MB")
CPU_IDLE = re.compile(r"^%Cpu\(s\):.*?([\d.]+)\s*id", re.M)


def plain(line):
    """화면에 옮길 로그 한 줄. 앞의 타임스탬프와 [MOCK] 표시만 뗀다 (모의 여부는 화면 아래에 늘 표시)."""
    return re.sub(r"^\[[^\]]*\d\d:\d\d:\d\d[^\]]*\]\s*(\[MOCK\]\s*)?", "", line)


def slim(run):
    last_rss = RSS_IN_LOG.search(run["app"][-1][1])
    return {"env": run["env"], "alive": run["alive"], "code": run["code"], "stopped": run["stopped"], "pid": run["pid"],
            "app": [[at, plain(line)] for at, line in run["app"]],
            "mon": [sample[:3] for sample in run["mon"]],
            "lastRss": float(last_rss.group(1)) if last_rss else None}


def parse_preflight(text):
    """[절 이름, [OK|WARN|FAIL, …]] 목록."""
    groups = []
    for line in text.splitlines():
        if head := re.match(r"== \d+\. (.+)", line):
            groups.append([head.group(1), []])
        elif (mark := re.match(r"\s+\[(OK|WARN|FAIL)\]", line)) and groups:
            groups[-1][1].append(mark.group(1))
    return groups


def load_data(evidence=ROOT / "docs" / "evidence", recordings=PLAYER / "recordings"):
    notes = []
    cases = {case: load_case(case, evidence, recordings, notes) for case in CASES}
    for note in notes:
        print(note, file=sys.stderr)
    locks = [event[:3] for event in lock_events(cases["deadlock"]["before"])]
    if len({(thread, kind) for thread, kind, _ in locks}) < 4:
        raise RecordError("deadlock-before: 두 스레드의 보유/대기 락을 로그에서 읽지 못함 (records.LOCK_EVENT 를 실제 문구에 맞출 것)")
    preflight = evidence / "oom" / "oom-before-preflight.txt"
    if cases["oom"]["before"]["mock"] or not preflight.is_file():
        preflight = recordings / "oom-before-preflight.txt"
    idle = CPU_IDLE.findall(cases["cpu"].get("top", {}).get("before", ""))
    return {
        "mock": {case: cases[case]["before"]["mock"] for case in CASES},
        "preflight": parse_preflight(read_text(preflight)),
        "runs": {f"{case}-{phase}": slim(cases[case][phase]) for case in CASES for phase in ("before", "after")},
        "locks": locks,
        "samples": cases["deadlock"]["evidence"]["samples"],
        "idle": float(idle[-1]) if idle else None,
    }


def font_faces():
    faces = []
    for family, weight, name in FONTS:
        body = base64.b64encode((HERE / "fonts" / name).read_bytes()).decode("ascii")
        faces.append(f'@font-face{{font-family:"{family}";font-weight:{weight};src:url(data:font/{name.rsplit(".", 1)[1]};base64,{body})}}')
    return "".join(faces)


def render_html(data):
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    html = read_text(HERE / "template.html")
    for slot, name in (("/*TOOLS*/", "tools.js"), ("/*MOVES*/", "moves.js"), ("/*SCENES*/", "scenes.js")):
        html = html.replace(slot, read_text(HERE / name))
    return html.replace("/*FONTS*/", font_faces()).replace("/*DATA*/null", payload)


def open_page(playwright, html_path):
    page = playwright.chromium.launch().new_page(viewport={"width": 1920, "height": 1080})
    page.on("pageerror", lambda error: sys.exit(f"화면 스크립트 오류: {error}"))
    page.goto(html_path.as_uri())
    page.evaluate("window.ready")
    return page


def grab(page, at, kind="image/jpeg"):
    """그 시각의 화면. 화면이 바로 앞 호출과 같다고 페이지가 null 로 알리면 None."""
    shot = page.evaluate("([t,k])=>window.frame(t,k)", [at, kind])
    return shot and base64.b64decode(shot.split(",", 1)[1])


def render_part(html_path, target, first, last):
    """[first, last) 프레임을 소리 없는 MP4 조각으로 만든다. 프로세스마다 브라우저를 하나씩 쓴다."""
    from playwright.sync_api import sync_playwright

    command = ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-",
               "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "19",
               "-vf", "scale=out_range=tv,format=yuv420p", str(target)]
    with sync_playwright() as playwright, subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        page = open_page(playwright, html_path)
        shot = b""
        for index in range(first, last):
            shot = grab(page, index / FPS) or shot
            encoder.stdin.write(shot)
        encoder.stdin.close()
    if encoder.returncode:
        raise RuntimeError(f"ffmpeg 실패 (종료 코드 {encoder.returncode})")


def render_video(html_path, duration, audio, folder, target, write_mix=None):
    """write_mix 를 넘기면 이 영상의 소리 대신 그것으로 만든다 (평가 답변 영상)."""
    if write_mix is None:
        from soundtrack import write_mix

    total = round(duration * FPS)
    workers = max(1, min(MAX_WORKERS, (os.cpu_count() or 2) // 2))
    edges = [total * i // workers for i in range(workers + 1)]
    parts = [folder / f"part{i}.mp4" for i in range(workers)]
    with ProcessPoolExecutor(workers) as pool:
        jobs = [pool.submit(render_part, html_path, *job) for job in zip(parts, edges, edges[1:])]
        write_mix(folder / "sound.wav", folder, **audio, duration=duration)
        for job in jobs:
            job.result()
    listing = folder / "parts.txt"
    listing.write_text("".join(f"file '{part}'\n" for part in parts), encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
                    "-i", str(folder / "sound.wav"), "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
                    "-movflags", "+faststart", str(target)], check=True)


def main():
    parser = argparse.ArgumentParser(description="수행 과정과 결과 모션 그래픽 생성")
    parser.add_argument("--still", nargs="+", metavar="초", help="마지막 인자는 저장 폴더")
    args = parser.parse_args()
    if args.still and len(args.still) < 2:
        parser.error("--still 은 초를 하나 이상, 마지막에 저장 폴더를 받는다")
    try:
        data = load_data()
        html = render_html(data)
    except (OSError, RecordError) as error:
        sys.exit(f"장면 데이터를 만들지 못함: {error}")
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory() as name:
        folder = Path(name)
        path = folder / "motion.html"
        path.write_text(html, encoding="utf-8")
        with sync_playwright() as playwright:
            page = open_page(playwright, path)
            if args.still:
                out = Path(args.still[-1])
                out.mkdir(parents=True, exist_ok=True)
                for at in map(float, args.still[:-1]):
                    (out / f"{at:06.2f}.png").write_bytes(grab(page, at, "image/png"))
                return
            duration, cues, starts, hush = page.evaluate("[window.DURATION, window.CUES, window.STARTS, window.HUSH_AT]")
        target = HERE / "walkthrough.mp4"
        audio = {"cues": cues, "starts": starts, "hush": hush, "mock": any(data["mock"].values())}
        render_video(path, duration, audio, folder, target)
        print(f"{target} ({target.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
