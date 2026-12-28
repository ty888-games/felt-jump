#!/usr/bin/env node
/**
 * 离线预烘焙 44.1 kHz 单声道 64 kbps MP3 音效素材（温暖治愈系手作风格）
 * 输出到 public/assets/audio/ 并同步复制到 douyin-app/assets/audio/
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webAudioDir = path.join(rootDir, 'public', 'assets', 'audio');
const dyAudioDir = path.join(rootDir, 'douyin-app', 'assets', 'audio');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'felt-jump-audio-'));

fs.mkdirSync(webAudioDir, { recursive: true });
fs.mkdirSync(dyAudioDir, { recursive: true });

const pyScript = `
import math, os, random, struct, sys, wave

SR = 44100
out_dir = sys.argv[1]

def save_wav(name, samples):
    path = os.path.join(out_dir, name + '.wav')
    peak = max((abs(s) for s in samples), default=1.0)
    norm = 0.88 / peak if peak > 0.88 else 1.0
    with wave.open(path, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * norm))
            frames.extend(struct.pack('<h', int(v * 32767)))
        wf.writeframes(bytes(frames))

def env_ad(t, dur, attack=0.006, decay=0.0):
    if t < attack:
        return t / attack
    d = decay if decay > 0 else max(0.01, dur - attack)
    return max(0.0, 1.0 - (t - attack) / d) ** 1.7

def tone(dur, freq_fn, amp=0.8, harmonics=None, attack=0.005):
    n = int(SR * dur)
    out = []
    phase = 0.0
    harmonics = harmonics or [(1.0, 1.0), (2.0, 0.22)]
    for i in range(n):
        t = i / SR
        f = freq_fn(t, dur)
        phase += 2.0 * math.pi * f / SR
        val = sum(w * math.sin(phase * h) for h, w in harmonics)
        out.append(val * amp * env_ad(t, dur, attack=attack))
    return out

def mix(*tracks):
    length = max(len(tr) for tr in tracks)
    out = [0.0] * length
    for tr in tracks:
        for i, v in enumerate(tr):
            out[i] += v
    return out

def shift(track, sec):
    pad = [0.0] * int(SR * sec)
    return pad + track

# 1. jump: soft wooly bouncy pop (warm marimba-boing)
save_wav('jump', tone(0.14, lambda t, d: 280 + 360 * (t / d) ** 0.75, amp=0.82, harmonics=[(1.0, 1.0), (2.0, 0.18), (3.0, 0.06)], attack=0.004))

# 2. spring: joyful yarn-spool boing up two octaves
s1 = tone(0.26, lambda t, d: 260 + 620 * (t / d) ** 0.65 + 45 * math.sin(t * 95), amp=0.72, harmonics=[(1.0, 1.0), (2.0, 0.25)])
s2 = shift(tone(0.18, lambda t, d: 780 + 220 * (t / d), amp=0.35, harmonics=[(1.0, 1.0)]), 0.08)
save_wav('spring', mix(s1, s2))

# 3. cloud: soft cotton puff whoosh
rng = random.Random(42)
cloud_len = int(SR * 0.13)
cloud = []
lp = 0.0
for i in range(cloud_len):
    t = i / SR
    n = rng.uniform(-1.0, 1.0)
    lp = lp * 0.86 + n * 0.14
    cloud.append(lp * 1.6 * env_ad(t, 0.13, attack=0.01) + math.sin(2 * math.pi * (240 - 90 * t / 0.13) * t) * 0.25 * env_ad(t, 0.13))
save_wav('cloud', cloud)

# 4. hook: wooden button snap + elastic yarn zip
h1 = tone(0.06, lambda t, d: 620 - 180 * (t / d), amp=0.75, harmonics=[(1.0, 1.0), (2.5, 0.3)], attack=0.002)
h2 = shift(tone(0.22, lambda t, d: 340 + 540 * (t / d) ** 0.7, amp=0.68, harmonics=[(1.0, 1.0), (2.0, 0.2)]), 0.04)
save_wav('hook', mix(h1, h2))

# 5. plane: breezy origami glide chime arpeggio
notes = [523.25, 659.25, 783.99, 1046.5]
plane_parts = [shift(tone(0.22, lambda t, d, f=f: f, amp=0.45, harmonics=[(1.0, 1.0), (2.0, 0.15)], attack=0.006), i * 0.055) for i, f in enumerate(notes)]
save_wav('plane', mix(*plane_parts))

# 6. star: bright glockenspiel / sticker sparkle
st1 = tone(0.18, lambda t, d: 1046.5, amp=0.58, harmonics=[(1.0, 1.0), (3.0, 0.18)], attack=0.002)
st2 = shift(tone(0.22, lambda t, d: 1318.5, amp=0.52, harmonics=[(1.0, 1.0), (2.0, 0.12)], attack=0.002), 0.05)
save_wav('star', mix(st1, st2))

# 7. shoot: yarn ball pluck
save_wav('shoot', tone(0.09, lambda t, d: 520 - 260 * (t / d), amp=0.7, harmonics=[(1.0, 1.0), (2.0, 0.22)], attack=0.002))

# 8. bonk: playful wooden knock + tiny squeak when defeating scissors
b1 = tone(0.10, lambda t, d: 310 - 150 * (t / d), amp=0.72, harmonics=[(1.0, 1.0), (2.7, 0.35)], attack=0.002)
b2 = shift(tone(0.16, lambda t, d: 680 + 360 * (t / d), amp=0.5, harmonics=[(1.0, 1.0)]), 0.05)
save_wav('bonk', mix(b1, b2))

# 9. click: cozy wooden button tap
save_wav('click', tone(0.055, lambda t, d: 880 - 320 * (t / d), amp=0.55, harmonics=[(1.0, 1.0), (2.0, 0.18)], attack=0.002))

# 10. over: gentle descending music-box sigh
o_notes = [523.25, 440.0, 392.0, 293.66]
over_parts = [shift(tone(0.28, lambda t, d, f=f: f * (1.0 - 0.03 * t / d), amp=0.52, harmonics=[(1.0, 1.0), (2.0, 0.14)], attack=0.005), i * 0.11) for i, f in enumerate(o_notes)]
save_wav('over', mix(*over_parts))
`;

execFileSync('python3', ['-c', pyScript, tmpDir], { stdio: 'inherit' });

const names = ['jump', 'spring', 'cloud', 'hook', 'plane', 'star', 'shoot', 'bonk', 'click', 'over'];
let totalBytes = 0;

for (const name of names) {
  const wavPath = path.join(tmpDir, `${name}.wav`);
  const webMp3 = path.join(webAudioDir, `${name}.mp3`);
  const dyMp3 = path.join(dyAudioDir, `${name}.mp3`);
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', wavPath, '-ar', '44100', '-ac', '1', '-b:a', '64k', webMp3],
    { stdio: 'inherit' }
  );
  fs.copyFileSync(webMp3, dyMp3);
  const sz = fs.statSync(webMp3).size;
  totalBytes += sz;
  console.log(`Generated ${name}.mp3 (${(sz / 1024).toFixed(1)} KB)`);
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`Done! Total audio size: ${(totalBytes / 1024).toFixed(1)} KB`);
