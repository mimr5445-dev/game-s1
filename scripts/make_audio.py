#!/usr/bin/env python3
"""Original procedural sound design + cinematic score for the 5-minute film.

Reads render/events.json (exported from the film's own TimelineController)
so every blaster zap / explosion lands on the exact picture frame.
Score: slow D-minor strings pad + war drums that intensify per phase,
ducked under explosions. Output: render/soundtrack.wav (300 s, 48 kHz).
"""
import json, math, os, sys
import numpy as np

SR = 48000
DUR = 300.0
N = int(SR * DUR)
rng = np.random.default_rng(20261220)
mix = np.zeros(N, dtype=np.float64)

def add(buf, start_s, gain=1.0):
    i = int(start_s * SR)
    if i >= N: return
    j = min(N, i + len(buf))
    mix[i:j] += buf[:j - i] * gain

def adsr(n, a=0.02, d=0.2, s=0.6, r=0.4):
    t = np.linspace(0, 1, n)
    env = np.ones(n) * s
    ai, ri = int(a * n / (a + d + r + 1e-9) * 4), int(r * n)
    env[:max(ai,1)] = np.linspace(0, 1, max(ai,1))
    env[-max(ri,1):] = np.linspace(s, 0, max(ri,1))
    return env

# ── Score: D-minor pad progression, one 15 s chord per bar-block ──
CHORDS = [  # (root Hz, chord tones) Dm – Bb – F – C … dark war progression
    (73.42, [146.83, 174.61, 220.0, 293.66]), (58.27, [116.54, 146.83, 174.61, 233.08]),
    (87.31, [174.61, 220.0, 261.63, 349.23]), (65.41, [130.81, 164.81, 196.0, 261.63]),
]
phase_gain = lambda t: 0.5 + 0.5 * min(1.0, t / 240.0)  # grows toward climax
block = 15.0
for bi in range(int(DUR / block)):
    root, tones = CHORDS[bi % len(CHORDS)]
    start = bi * block
    n = int(block * SR)
    t = np.arange(n) / SR
    seg = np.zeros(n)
    for k, f in enumerate(tones):
        seg += np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 0.07 * t + k)) * (0.16 / (k + 1))
        seg += np.sin(2 * np.pi * f * 2 * t) * 0.03
    seg += np.sin(2 * np.pi * root * t) * 0.22  # bass root
    env = np.minimum(1, np.minimum(t / 2.5, (block - t) / 2.5 + 0.001))
    add(seg * env, start, 0.5 * phase_gain(start))
    # War drums: heartbeat toms, denser in phases 3–5
    beats = [0, 3.75, 7.5, 8.0, 11.25] if start > 60 else [0, 7.5]
    if start > 230: beats = [0, 1.875, 3.75, 5.625, 7.5, 8.0, 9.375, 11.25, 13.125]
    for b in beats:
        dn = int(0.35 * SR); dt = np.arange(dn) / SR
        drum = np.sin(2 * np.pi * (68 - 30 * dt) * dt) * np.exp(-dt * 14)
        add(drum, start + b, 0.5 * phase_gain(start))
# Final resolution: warm major lift under the pull-back (last 12 s)
n = int(12 * SR); t = np.arange(n) / SR
for f in [146.83, 185.0, 220.0, 293.66]:
    add(np.sin(2 * np.pi * f * t) * 0.08 * np.minimum(1, t / 3) * np.exp(-t * 0.06), DUR - 12, 0.8)

# ── Battle SFX from the picture-locked event schedule ──
events = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'render', 'events.json')))
def zap(dist):
    n = int(0.11 * SR); t = np.arange(n) / SR
    f = 720 + rng.random() * 260
    tone = np.sin(2 * np.pi * (f * np.exp(-t * 22)) * t)
    return tone * np.exp(-t * 30) * min(1.0, 60 / max(dist, 18))
def boom(p):
    n = int((0.7 + p * 0.9) * SR); t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    # crude one-pole lowpass rumble + sub thump
    lp = np.cumsum(noise) / (12 + p * 10); lp /= (np.max(np.abs(lp)) + 1e-9)
    sub = np.sin(2 * np.pi * (52 - 18 * t) * t) * np.exp(-t * 5)
    return (lp * np.exp(-t * (4.5 - p * 1.5)) * 0.9 + sub * 0.8) * (0.35 + 0.65 * p)
def crackle():
    n = int(0.5 * SR); out = np.zeros(n)
    for _ in range(14):
        i = rng.integers(0, n - 800); out[i:i + 800] += rng.standard_normal(800) * np.exp(-np.arange(800) / 160) * 0.12
    return out

for s in events['shots']:
    add(zap(s['dist']), s['f'] / 24.0, 0.5)
for e in events['explosions']:
    t0 = e['f'] / 24.0
    add(boom(e['p']), t0, 1.0)
    add(crackle(), t0 + 0.15, e['p'])
# Distant room tone: soft airy noise bed
bed = rng.standard_normal(N)
bed = np.convolve(bed, np.ones(4000) / 4000, mode='same') * 0.012
mix += bed

# Gentle limiter + fade tails
mix = np.tanh(mix * 1.15) * 0.89
fade = int(1.2 * SR)
mix[:fade] *= np.linspace(0, 1, fade); mix[-fade:] *= np.linspace(1, 0, fade)
stereo = np.stack([mix, np.roll(mix, 613) * 0.96], axis=1)  # subtle width
pcm = (np.clip(stereo, -1, 1) * 32767).astype('<i2')
out = os.path.join(os.path.dirname(__file__), '..', 'render', 'soundtrack.wav')
os.makedirs(os.path.dirname(out), exist_ok=True)
import wave
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f'soundtrack -> {out} ({DUR:.0f}s, {len(events["shots"])} zaps, {len(events["explosions"])} booms)')
