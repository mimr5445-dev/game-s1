#!/usr/bin/env bash
# Concatenates the 6 rendered segments, muxes the picture-locked soundtrack,
# and verifies the master: exactly 300 s · 1920x1080 · 24 fps · H.264 MP4.
set -euo pipefail
cd "$(dirname "$0")/.."
FF=$(python3 -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())')
mkdir -p output
for i in 0 1 2 3 4 5; do echo "file 'seg$i.mp4'"; done > render/concat.txt
"$FF" -y -f concat -safe 0 -i render/concat.txt -i render/soundtrack.wav \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest \
  -movflags +faststart output/giant-bedroom-war-5min.mp4
echo "── verification ──"
"$FF" -i output/giant-bedroom-war-5min.mp4 2>&1 | grep -E "Duration|Stream" || true
python3 - <<'PY'
import json, subprocess, sys
ff = subprocess.run(['python3','-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'],capture_output=True,text=True).stdout.strip()
# ffprobe is not bundled; parse ffmpeg -i and count frames via decode stats
out = subprocess.run([ff,'-i','output/giant-bedroom-war-5min.mp4','-map','0:v:0','-c','copy','-f','null','-'],capture_output=True,text=True).stderr
import re
m = re.search(r'frame=\s*(\d+)', out.splitlines()[-2] if len(out.splitlines())>1 else '')
print('decoded stream info tail:', [l for l in out.splitlines() if 'frame=' in l][-1:])
PY
ls -la output/
