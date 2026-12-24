"""배경 음악, 효과음, 내레이션을 한 소리로 섞는다 (ffmpeg 필요).

말하는 동안에는 음악이 저절로 작아지고, 데드락으로 멈춘 구간(hush)에는 음악이 끊긴다.
"""

import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import music
import sound

HERE = Path(__file__).resolve().parent
FADE = 0.25


def spoken_lines(mock):
    """화면에 맞는 문장만 고른다. 모의 기록이라는 안내는 모의 기록을 쓸 때만 말한다."""
    lines = json.loads((HERE / "narration.json").read_text(encoding="utf-8"))
    return [line for line in lines if line.get("only") != "mock" or mock]


def mix_filter(count, hush, delays, duration):
    begin, end = hush
    gate = f"min(1,max(0,max(({begin}+{FADE}-t)/{FADE},(t-{end})/{FADE})))"
    voices = "".join(f"[{i + 2}:a]aresample=44100,adelay={delay}:all=1[v{i}];" for i, delay in enumerate(delays))
    return (voices + "".join(f"[v{i}]" for i in range(count)) + f"amix=inputs={count}:normalize=0,apad=whole_dur={duration},aformat=channel_layouts=stereo,"
            "volume=1.25,asplit=2[say][key];"
            f"[0:a]aecho=0.8:0.6:190|310:0.22|0.14,highpass=f=35,volume=1.0,volume='{gate}':eval=frame[song];"
            "[song][key]sidechaincompress=threshold=0.02:ratio=3:attack=60:release=500[low];"
            "[1:a]aformat=channel_layouts=stereo,volume=0.42[fx];"
            "[low][fx][say]amix=inputs=3:normalize=0:duration=first,volume=2dB,alimiter=limit=0.84:level=false[out]")


def write_mix(target, folder, cues, starts, hush, duration, mock):
    song, effects, lines = folder / "music.wav", folder / "effects.wav", spoken_lines(mock)
    with ThreadPoolExecutor(1) as pool:
        job = pool.submit(music.write_wav, song, starts, hush, duration)
        sound.write_wav(effects, cues, duration)
        job.result()
    delays = [round((starts[line["scene"]] + line["at"]) * 1000) for line in lines]
    inputs = [arg for path in (song, effects, *(HERE / "narration" / f"{line['id']}.m4a" for line in lines)) for arg in ("-i", str(path))]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", mix_filter(len(lines), hush, delays, duration),
                    "-map", "[out]", "-t", str(duration), str(target)], check=True)
