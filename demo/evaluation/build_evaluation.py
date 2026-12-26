"""평가 답변 영상 생성기: 대본, 기록, 음성 길이 → 플레이어(index.html)와 영상(evaluation.mp4).

    python3 demo/evaluation/build_evaluation.py                  # index.html 만 다시 만든다 (stdlib only)
    python3 demo/evaluation/build_evaluation.py --video          # evaluation.mp4 를 녹화한다
    python3 demo/evaluation/build_evaluation.py --still 40 8 out # 지정한 초의 화면만 PNG 로 저장 (점검용)

그리기 도구, 글꼴, 녹화와 음악 합성은 demo/video 의 것을 그대로 쓴다.
답변 문장이 모의 기록을 설명하므로 수치도 늘 demo/player/recordings 에서 읽는다.
실제 증거가 생기면 content.json 의 답변을 고치고 load_records 의 폴더를 바꾼다.
"""

import argparse
import json
import re
import sys
import tempfile
from pathlib import Path

import plan

HERE = plan.HERE
VIDEO = HERE.parent / "video"
sys.path.insert(0, str(VIDEO))

import build_motion as motion  # noqa: E402

PLAYER_FIELDS = ("id", "short", "question", "mock", "idea", "basis")
REPO = "https://github.com/newids/codyssey-b4-2"


def load_records(recordings=motion.PLAYER / "recordings"):
    """walkthrough 와 같은 데이터에 이 영상에서만 쓰는 로그 원문을 더한다."""
    data = motion.load_data(evidence=HERE / "no-evidence", recordings=recordings)
    text = {name: motion.read_text(recordings / f"{name}.log") for name in ("deadlock-before-app", "oom-before-app", "oom-before-monitor", "deadlock-ordered-app")}
    lines = {name: [line for line in body.splitlines() if line.strip()] for name, body in text.items()}
    locks = [[line[12:24], who, kind, lock] for line in lines["deadlock-before-app"] for who, kind, lock in re.findall(r"\[(worker-\d+)\] (holding|waiting for) (\S+)", line)]
    summary = motion.read_text(recordings / "deadlock-ordered-summary.txt")
    data["extra"] = {
        "locks": locks,
        "holds": {who: lock for _, who, kind, lock in locks if kind == "holding"},
        "waits": {who: lock for _, who, kind, lock in locks if kind != "holding"},
        "lastLog": lines["deadlock-before-app"][-1][12:20],
        "threads": len(data["samples"][0]["threads"]),
        "monitor": re.match(r".*?RSS:[\d.]+MB", [line for line in lines["oom-before-monitor"] if "RSS:" in line][-1]).group(0),
        "critical": lines["oom-before-app"][-1],
        "ordered": {"code": int(re.search(r"exit_code: (\d+)", summary).group(1)), "last": motion.plain(lines["deadlock-ordered-app"][-1])},
    }
    return data


def load_plan():
    content = plan.load_content()
    return content, plan.make_plan(content, plan.read_lengths(content))


def embed(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def render_stage(content, timeline):
    html = motion.read_text(HERE / "stage.html")
    for slot, path in (("/*TOOLS*/", VIDEO / "tools.js"), ("/*MOVES*/", VIDEO / "moves.js"), ("/*FRAME*/", HERE / "frame.js"),
                       ("/*EVIDENCE*/", HERE / "evidence.js"), ("/*IDEAS*/", HERE / "ideas.js"), ("/*TIMELINE*/", HERE / "timeline.js")):
        html = html.replace(slot, motion.read_text(path))
    data = {**load_records(), "groups": content["groups"], "items": content["items"], "plan": timeline}
    return html.replace("/*FONTS*/", motion.font_faces()).replace("/*DATA*/null", embed(data))


def render_player(content, timeline):
    """영상 플레이어. 장 이동과 답변 글에 필요한 시각과 문장만 넣는다."""
    at = {voice["id"]: voice["at"] for voice in timeline["voices"]}
    start = {scene["id"]: scene["at"] for scene in timeline["scenes"]}
    items = [{**{key: item[key] for key in PLAYER_FIELDS if key in item}, "at": start[item["id"]],
              "steps": [[at[f"{item['id']}-{i}"], step["text"]] for i, step in enumerate(item["steps"], 1)]} for item in content["items"]]
    data = {"duration": timeline["duration"], "repo": REPO, "groups": [{"no": g["no"], "name": g["name"]} for g in content["groups"]], "items": items,
            "intro": content["intro"]["ask"], "outro": [start["outro"], content["outro"]["ask"]]}
    return motion.read_text(HERE / "player.html").replace("/*DATA*/null", embed(data))


def write_mix(target, folder, cues, scenes, voices, duration):
    """demo/video 의 음악, 효과음, 섞는 방식을 그대로 쓴다. 곡의 구성만 항목에 맞춘다."""
    import subprocess

    import music
    import sound
    import soundtrack

    mood = {"intro": (music.CALM, ""), "outro": (music.HOME, "ab"), "group": (music.BRIGHT, "a"),
            1: (music.CALM, "ab"), 2: (music.CALM, "abh"), 3: (music.TENSE, "ab"), 4: (music.BRIGHT, "abh")}
    parts = [mood.get(scene["scene"]) or mood[scene["group"]] for scene in scenes]
    never = [duration + 10, duration + 11]  # 이 영상에는 음악을 끊는 구간이 없다
    song, effects = folder / "music.wav", folder / "effects.wav"
    music.write_wav(song, [scene["at"] for scene in scenes], never, duration, parts)
    sound.write_wav(effects, cues, duration)
    files = [song, effects, *(plan.VOICE / f"{voice['id']}.m4a" for voice in voices)]
    graph = soundtrack.mix_filter(len(voices), never, [round(voice["at"] * 1000) for voice in voices], duration)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *(arg for path in files for arg in ("-i", str(path))), "-filter_complex", graph,
                    "-map", "[out]", "-t", str(duration), str(target)], check=True)


def record(content, timeline, still):
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory() as name:
        folder = Path(name)
        stage = folder / "stage.html"
        stage.write_text(render_stage(content, timeline), encoding="utf-8")
        with sync_playwright() as playwright:
            page = motion.open_page(playwright, stage)
            if still:
                out = Path(still[-1])
                out.mkdir(parents=True, exist_ok=True)
                for at in map(float, still[:-1]):
                    (out / f"{at:06.2f}.png").write_bytes(motion.grab(page, at, "image/png"))
                return
            cues = page.evaluate("window.CUES")
        target = HERE / "evaluation.mp4"
        motion.render_video(stage, timeline["duration"], {"cues": cues, "scenes": timeline["scenes"], "voices": timeline["voices"]}, folder, target, write_mix)
        print(f"{target} ({target.stat().st_size:,} bytes)")


def main():
    parser = argparse.ArgumentParser(description="평가 답변 영상과 플레이어 생성")
    parser.add_argument("--video", action="store_true", help="evaluation.mp4 를 녹화한다")
    parser.add_argument("--still", nargs="+", metavar="초", help="마지막 인자는 저장 폴더")
    args = parser.parse_args()
    if args.still and len(args.still) < 2:
        parser.error("--still 은 초를 하나 이상, 마지막에 저장 폴더를 받는다")
    try:
        content, timeline = load_plan()
        if args.video or args.still:
            return record(content, timeline, args.still)
        path = HERE / "index.html"
        path.write_text(render_player(content, timeline), encoding="utf-8")
        print(f"{path} ({path.stat().st_size:,} bytes)")
    except (OSError, plan.PlanError, motion.RecordError) as error:
        sys.exit(f"만들지 못함: {error}")


if __name__ == "__main__":
    main()
