#!/usr/bin/env bash
# Full theatrical render: 7,200 frames in 6 resumable 1,200-frame segments.
# Requires the Vite dev server on :5173 (npm run dev) — or set FILM_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p render previews
node scripts/dump_events.mjs
python3 scripts/make_audio.py
for i in 0 1 2 3 4 5; do
  a=$((i*1200)); b=$((a+1199)); out="render/seg$i.mp4"
  if [ -s "$out" ]; then echo "skip $out (exists)"; else
    node scripts/render_frames.mjs "$a" "$b" "$out" previews
  fi
done
bash scripts/finalize.sh
