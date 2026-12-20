#!/usr/bin/env bash
# SANDS AND IRON — encode frames/NNNNN.png -> H.264 MP4 (CRF 14, yuv420p)
set -euo pipefail
cd "$(dirname "$0")"

# ffmpeg resolution: PATH first, then npm-packaged static builds.
FFMPEG=""
if command -v ffmpeg >/dev/null 2>&1; then
  FFMPEG="ffmpeg"
elif [ -x "../node_modules/@ffmpeg-installer/linux-x64/ffmpeg" ]; then
  FFMPEG="../node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
elif [ -x "../node_modules/ffmpeg-static/ffmpeg" ]; then
  FFMPEG="../node_modules/ffmpeg-static/ffmpeg"
else
  echo "ffmpeg not found. Install it, e.g.:  apt-get install ffmpeg  /  npm i -D @ffmpeg-installer/ffmpeg" >&2
  exit 1
fi

COUNT=$(ls frames/*.png 2>/dev/null | wc -l)
if [ "$COUNT" -ne 14400 ]; then
  echo "Expected 14400 frames in frames/, found $COUNT. Run: node film/render.mjs" >&2
  exit 1
fi

"$FFMPEG" -y -framerate 24 -i frames/%05d.png \
  -c:v libx264 -crf 14 -pix_fmt yuv420p -r 24 \
  sands_and_iron_1080p_24fps.mp4

echo "Wrote sands_and_iron_1080p_24fps.mp4"
if command -v ffprobe >/dev/null 2>&1; then
  ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames -of default=noprint_wrappers=1 sands_and_iron_1080p_24fps.mp4
fi
