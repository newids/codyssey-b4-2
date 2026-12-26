"""대본(content.json)과 녹음한 음성의 길이로 시간표를 만든다 (stdlib only)."""

import hashlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
VOICE = HERE / "narration"
LENGTHS = VOICE / "lengths.json"  # narrate.py 가 문장마다 {hash, seconds} 를 적는다
LEAD, GAP, TAIL = 0.5, 0.45, 1.3
READ_CPS = 15  # 질문을 눈으로 읽는 속도(초당 글자). 접힌 뒤에도 화면 위에 계속 보인다
MIN_STEP = 3.2


class PlanError(ValueError):
    """대본과 음성이 맞지 않을 때."""


def load_content():
    return json.loads((HERE / "content.json").read_text(encoding="utf-8"))


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def spoken(content):
    """음성으로 만들 {id, text} 목록."""
    lines = [{"id": "intro", "text": content["intro"]["ask"]}]
    for group in content["groups"]:
        lines.append({"id": f"group-{group['no']}", "text": group["ask"]})
        for item in content["items"]:
            if item["id"].startswith(f"{group['no']}-"):
                lines.append({"id": f"{item['id']}-ask", "text": item["ask"]})
                lines += [{"id": f"{item['id']}-{i}", "text": step.get("say", step["text"])} for i, step in enumerate(item["steps"], 1)]
    return [*lines, {"id": "outro", "text": content["outro"]["ask"]}]


def read_lengths(content):
    known = json.loads(LENGTHS.read_text(encoding="utf-8")) if LENGTHS.is_file() else {}
    lines = spoken(content)
    stale = [line["id"] for line in lines if known.get(line["id"], {}).get("hash") != digest(line["text"])]
    if stale:
        raise PlanError(f"대본과 음성이 다름: {', '.join(stale)} (python3 demo/evaluation/narrate.py 를 다시 실행할 것)")
    return {line["id"]: known[line["id"]]["seconds"] for line in lines}


def make_plan(content, lengths):
    """장면마다 시작, 길이, 질문이 접히는 시각, 답변 단계의 시각을 정한다. steps 와 fold 는 장면 안의 초."""
    scenes, voices, now = [], [], 0

    def add(scene, length, lines):
        nonlocal now
        length = math.ceil(length)  # 장면이 정수 초에서 바뀌어야 음악 박자와 맞는다
        scenes.append({**scene, "at": now, "length": length})
        voices.extend({"id": name, "at": round(now + at, 2)} for name, at in lines)
        now += length

    add({"id": "intro", "scene": "intro"}, LEAD + lengths["intro"] + 1.6, [("intro", LEAD)])
    for group in content["groups"]:
        name = f"group-{group['no']}"
        add({"id": name, "scene": "group", "group": group["no"]}, max(3, LEAD + lengths[name] + 0.5), [(name, LEAD)])
        for item in (i for i in content["items"] if i["id"].startswith(f"{group['no']}-")):
            fold = max(LEAD + lengths[f"{item['id']}-ask"] + 0.5, len(item["question"]) / READ_CPS)
            at, steps, lines = fold + 0.6, [], [(f"{item['id']}-ask", LEAD)]
            for i in range(1, len(item["steps"]) + 1):
                steps.append(round(at, 2))
                lines.append((f"{item['id']}-{i}", at + 0.15))
                at += max(MIN_STEP, 0.15 + lengths[f"{item['id']}-{i}"] + GAP)
            add({"id": item["id"], "scene": item["scene"], "group": group["no"], "fold": round(fold, 2), "steps": steps}, at + TAIL - GAP, lines)
    add({"id": "outro", "scene": "outro"}, LEAD + lengths["outro"] + 2.5, [("outro", LEAD)])
    return {"scenes": scenes, "voices": voices, "duration": now}
