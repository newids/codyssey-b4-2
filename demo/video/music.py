"""배경 음악 합성 (stdlib only). 외부 음원을 쓰지 않으므로 저작권 표시가 필요 없다.

120BPM 이면 한 마디가 2초라 장면이 바뀌는 시각(대부분 짝수 초)과 마디가 맞는다. 장면마다 화음과 악기 수를 바꾼다.
"""

import math
import random
import struct
import wave
from array import array

RATE = 44100
STEP = 0.25  # 16분음표 둘
CHORD = 4.0
PEAK = 0.6
CALM = ((57, 60, 64, 71), (53, 60, 64, 69), (48, 60, 64, 67), (55, 59, 62, 69))
TENSE = ((50, 57, 60, 65), (57, 60, 64, 69), (53, 57, 60, 67), (52, 59, 62, 67))
BRIGHT = ((53, 60, 64, 69), (55, 59, 62, 67), (57, 60, 64, 67), (48, 60, 64, 71))
HOME = ((48, 60, 64, 71), (53, 60, 64, 69), (48, 60, 64, 67))
# 장면 순서대로 (화음, 악기). 악기: a 분산화음, b 낮은음, p 반복 낮은음, h 하이햇, k 킥
SCENES = ((CALM, ""), (CALM, "ab"), (CALM, "ab"), (CALM, "abh"), (TENSE, "apk"), (TENSE, "apkh"),
          (TENSE, "p"), (BRIGHT, "abhk"), (BRIGHT, "abhk"), (HOME, ""))


def hertz(note):
    return 440 * 2 ** ((note - 69) / 12)


def pad(note):
    """느리게 부풀었다 사라지는 화음. 살짝 어긋난 두 음을 겹쳐 넓게 들리게 한다."""
    step, total = 2 * math.pi * hertz(note) / RATE, int((CHORD + 1.4) * RATE)
    rise, fall = 1.1 * RATE, 1.4 * RATE
    return array("d", (min(1, i / rise, (total - i) / fall) * (math.sin(step * i) + 0.7 * math.sin(step * 1.004 * i) + 0.22 * math.sin(step * 2 * i))
                       for i in range(total)))


def pluck(note):
    """전자 피아노처럼 또렷하게 시작해 금방 부드러워지는 음."""
    step, total = 2 * math.pi * hertz(note) / RATE, int(0.9 * RATE)
    return array("d", (min(1, i / 120) * (1 - i / total) ** 3 * math.sin(step * i + 1.6 * math.exp(-i / 5000) * math.sin(2 * step * i))
                       for i in range(total)))


def bass(note, length):
    step, total = 2 * math.pi * hertz(note) / RATE, int(length * RATE)
    return array("d", (min(1, i / 400) * (1 - i / total) ** 1.5 * (math.sin(step * i) + 0.35 * math.sin(2 * step * i) + 0.12 * math.sin(3 * step * i))
                       for i in range(total)))


def kick():
    total, phase, out = int(0.24 * RATE), 0.0, array("d")
    for i in range(total):
        phase += 2 * math.pi * (46 + 70 * math.exp(-i / 900)) / RATE
        out.append((1 - i / total) ** 2 * math.sin(phase))
    return out


def hat():
    rng, before, total, out = random.Random(4), 0.0, int(0.05 * RATE), array("d")
    for i in range(total):
        now = rng.uniform(-1, 1)
        out.append((1 - i / total) ** 4 * (now - before) / 2)  # 이웃한 값의 차이만 남겨 낮은 소리를 뺀다
        before = now
    return out


def score(starts, hush, duration, scenes=SCENES):
    """(시각, 음색, 인자, 크기, 좌우 -1..1) 목록. hush 구간에는 새 음을 시작하지 않는다."""
    notes, ends = [], [*starts[1:], duration]
    quiet = lambda at: hush[0] <= at < hush[1]
    for (chords, parts), begin, end in zip(scenes, starts, ends):
        for index in range(math.ceil((end - begin) / CHORD)):
            at, tones = begin + index * CHORD, chords[index % len(chords)]
            if not quiet(at):
                notes += [(at, pad, (tone,), 0.05, side) for tone, side in zip(tones, (0, -0.6, 0.6, -0.2))]
                if "b" in parts:
                    notes.append((at, bass, (tones[0] - 12, 2.6), 0.2, 0))
            for k in range(int(CHORD / STEP)):
                now = at + k * STEP
                if now >= end or quiet(now):
                    continue
                if "a" in parts:
                    notes.append((now, pluck, (tones[(1, 2, 3, 2)[k % 4]] + (12 if k % 8 == 6 else 0),), 0.075 if k % 4 else 0.1, 0.45 if k % 2 else -0.45))
                elif not parts and k % 4 == 0:
                    notes.append((now, pluck, (tones[(3, 2, 1, 2)[k // 4]] + 12,), 0.07, 0.3 if k % 8 else -0.3))
                if "p" in parts:
                    notes.append((now, bass, (tones[0] - 12, 0.3), 0.15 if k % 4 else 0.2, 0))
                if "k" in parts and k % 4 == 0:
                    notes.append((now, kick, (), 0.22, 0))
                if "h" in parts and k % 2:
                    notes.append((now, hat, (), 0.07, 0.25))
    return notes


def write_wav(path, starts, hush, duration, scenes=SCENES):
    total = int(duration * RATE)
    sides, cache = [array("d", bytes(8 * total)) for _ in range(2)], {}
    for at, make, args, gain, side in score(starts, hush, duration, scenes):
        if (make, args) not in cache:
            cache[make, args] = make(*args)
        first = round(at * RATE)
        tone = cache[make, args][: total - first]
        for out, share in zip(sides, (1 - side, 1 + side)):
            level, last = gain * share, first + len(tone)
            out[first:last] = array("d", [a + level * b for a, b in zip(out[first:last], tone)])
    top = max(max(map(abs, out)) for out in sides) or 1.0
    scale = PEAK / top * 32767
    frames = array("h", bytes(4 * total))
    for channel, out in enumerate(sides):
        frames[channel::2] = array("h", [int(v * scale) for v in out])
    with wave.open(str(path), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(struct.pack(f"<{len(frames)}h", *frames))
