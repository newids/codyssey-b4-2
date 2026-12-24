"""장면 신호(cue)에 맞춘 효과음 합성 (stdlib only). 데드락으로 멈춘 구간에는 신호를 넣지 않는다."""

import math
import random
import struct
import wave
from array import array

RATE = 44100
PEAK = 0.7
# 이름: (시작 Hz, 끝 Hz, 길이 초, 크기, 잡음 비율)
VOICES = {
    "beat": (92, 52, 0.22, 0.55, 0.0),
    "tick": (1250, 1250, 0.05, 0.13, 0.15),
    "key": (2100, 1700, 0.022, 0.07, 0.5),
    "back": (1300, 1050, 0.026, 0.08, 0.5),
    "land": (170, 88, 0.12, 0.38, 0.12),
    "lift": (260, 420, 0.16, 0.09, 0.3),
    "whoosh": (180, 420, 0.7, 0.13, 0.85),
    "soft": (440, 440, 0.5, 0.12, 0.0),
    "hit": (130, 36, 0.8, 0.95, 0.12),
    "lock": (320, 210, 0.13, 0.4, 0.1),
    "swish": (320, 900, 0.45, 0.10, 0.9),
    "alarm": (740, 700, 0.32, 0.16, 0.0),
    "down": (420, 38, 1.1, 0.5, 0.05),
    "up": (120, 520, 0.8, 0.16, 0.1),
    "pop": (520, 880, 0.09, 0.16, 0.0),
    "good": (659.3, 659.3, 0.8, 0.17, 0.0),
    "good2": (987.8, 987.8, 1.0, 0.15, 0.0),
}


def voice(name):
    start, end, length, gain, noise = VOICES[name]
    rng, phase, out = random.Random(name), 0.0, []
    total = int(length * RATE)
    for i in range(total):
        x = i / total
        phase += 2 * math.pi * (start + (end - start) * math.sqrt(x)) / RATE
        envelope = min(1.0, i / (0.003 * RATE)) * (1 - x) ** 2.5
        out.append(gain * envelope * ((1 - noise) * math.sin(phase) + noise * rng.uniform(-1, 1)))
    return out


def ramp(out, begin, end, low, high):
    """값이 차오르는 구간의 상승음."""
    phase, first, total = 0.0, int(begin * RATE), int((end - begin) * RATE)
    for i in range(total):
        x = i / total
        phase += 2 * math.pi * (low + (high - low) * x) / RATE
        envelope = min(1.0, x * 8, (1 - x) * 60) * (0.05 + 0.13 * x)
        out[first + i] += envelope * (math.sin(phase) + 0.35 * math.sin(2 * phase))


def mix(cues, duration):
    out = array("d", bytes(8 * (int(duration * RATE) + 2 * RATE)))
    cache = {}
    for at, name, *extra in cues:
        if name == "ramp":
            ramp(out, at, *extra)
            continue
        samples = cache.setdefault(name, voice(name))
        first = int(at * RATE)
        for i, value in enumerate(samples):
            out[first + i] += value
    return out[: int(duration * RATE)]


def write_wav(path, cues, duration):
    samples = mix(cues, duration)
    top = max(map(abs, samples)) or 1.0
    scale = PEAK / top * 32767
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(struct.pack(f"<{len(samples)}h", *(int(v * scale) for v in samples)))
