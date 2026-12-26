"""내레이션 음성 생성기: narration.json → narration/*.m4a. 대본을 바꿨을 때만 이 컴퓨터에서 실행한다.

    pip install supertonic==1.3.1        # 처음 실행할 때 음성 모델을 내려받는다. ffmpeg 도 필요하다
    python3 demo/video/narrate.py        # 모든 문장
    python3 demo/video/narrate.py 08-oom # 지정한 문장만

배포 서버는 여기서 만든 파일을 그대로 쓰므로 음성 모델이 필요 없다.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
VOICE, SPEED, STEPS = "F1", 1.05, 16
# 앞뒤 무음을 잘라 at 에 적은 시각에 바로 말하게 하고, 문장마다 크기를 맞춘다
CLEAN = ("silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
         "silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18:TP=-2:LRA=7,aresample=44100")


def record(lines, out):
    """lines 의 text 를 읽어 out/<id>.m4a 로 저장한다. 평가 답변 영상도 같은 목소리를 쓴다."""
    from supertonic import TTS

    out.mkdir(exist_ok=True)
    engine = TTS(auto_download=True)
    style = engine.get_voice_style(voice_name=VOICE)
    with tempfile.TemporaryDirectory() as name:
        raw = Path(name) / "raw.wav"
        for line in lines:
            speech, _ = engine.synthesize(line["text"], voice_style=style, lang="ko", speed=SPEED, total_steps=STEPS)
            engine.save_audio(speech, str(raw))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", CLEAN, "-ac", "1",
                            "-c:a", "aac", "-b:a", "96k", str(out / f"{line['id']}.m4a")], check=True)


def main():
    lines = json.loads((HERE / "narration.json").read_text(encoding="utf-8"))
    wanted = set(sys.argv[1:]) or {line["id"] for line in lines}
    if unknown := wanted - {line["id"] for line in lines}:
        sys.exit(f"narration.json 에 없는 id: {', '.join(sorted(unknown))}")
    record([line for line in lines if line["id"] in wanted], HERE / "narration")


if __name__ == "__main__":
    main()
