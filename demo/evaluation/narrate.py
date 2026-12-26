"""평가 답변 영상의 음성 생성기: content.json → narration/*.m4a, lengths.json. 대본을 바꿨을 때만 이 컴퓨터에서 실행한다.

    pip install supertonic==1.3.1            # ffmpeg 도 필요하다
    python3 demo/evaluation/narrate.py       # 바뀐 문장만 다시 만든다
"""

import json
import subprocess
import sys

import plan

sys.path.insert(0, str(plan.HERE.parent / "video"))
from importlib import util  # noqa: E402

spec = util.spec_from_file_location("video_narrate", plan.HERE.parent / "video" / "narrate.py")
video = util.module_from_spec(spec)
spec.loader.exec_module(video)


def seconds(path):
    done = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                          capture_output=True, text=True, check=True)
    return round(float(done.stdout), 2)


def main():
    lines = plan.spoken(plan.load_content())
    known = json.loads(plan.LENGTHS.read_text(encoding="utf-8")) if plan.LENGTHS.is_file() else {}
    changed = [line for line in lines if known.get(line["id"], {}).get("hash") != plan.digest(line["text"])
               or not (plan.VOICE / f"{line['id']}.m4a").is_file()]
    if changed:
        video.record(changed, plan.VOICE)
    names = {line["id"] for line in lines}
    for path in plan.VOICE.glob("*.m4a"):
        if path.stem not in names:
            path.unlink()
    table = {line["id"]: {"hash": plan.digest(line["text"]), "seconds": seconds(plan.VOICE / f"{line['id']}.m4a")} for line in lines}
    plan.LENGTHS.write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"다시 만든 문장 {len(changed)}개 / 전체 {len(lines)}개, 말하는 시간 {sum(row['seconds'] for row in table.values()):.0f}초")


if __name__ == "__main__":
    main()
