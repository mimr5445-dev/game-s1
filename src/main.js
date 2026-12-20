import './style.css';
import { createFilmRenderer } from './film/FrameRenderer.js';
import { TOTAL_FRAMES, FPS, WIDTH, HEIGHT } from './film/config.js';
import { PHASES, phaseAt } from './film/TimelineController.js';
import { SHOT_LIST } from './film/CameraDirector.js';
import { AudioSystem } from './film/AudioSystem.js';
import { exportFrameSequence, MASTER_SPEC } from './film/VideoExporter.js';

const $ = s => document.querySelector(s);
const canvas = document.createElement('canvas');
canvas.width = WIDTH; canvas.height = HEIGHT;
$('#stageCanvas').appendChild(canvas);
const film = createFilmRenderer(canvas);
const audio = new AudioSystem();
let frame = 0, playing = false, last = performance.now(), acc = 0, exporting = false;

function tc(f) { const s = Math.floor(f / FPS); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(f % FPS).padStart(2, '0')}`; }
function draw(f) {
  frame = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(f)));
  const shot = film.renderFrame(frame);
  $('#currentFrame').textContent = String(frame).padStart(4, '0');
  $('#timecode').textContent = tc(frame);
  $('#cameraName').textContent = shot.name;
  $('#shotLabel').textContent = `${phaseAt(frame).name} — ${shot.name}`;
  const pct = (frame / (TOTAL_FRAMES - 1)) * 100;
  $('#timelineProgress').style.width = pct + '%';
  $('#playhead').style.left = pct + '%';
  document.querySelectorAll('.phase').forEach((el, i) => el.classList.toggle('active', frame >= PHASES[i].from && frame <= PHASES[i].to));
  if (playing) audio.syncToFrame(frame);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!playing || exporting) { last = now; return; }
  acc += now - last; last = now;
  const step = 1000 / FPS;
  if (acc >= step) { acc %= step; draw((frame + 1) % TOTAL_FRAMES); }
}
requestAnimationFrame(loop);
function setPlaying(p) { playing = p; audio.ensure(); $('#playIcon').textContent = p ? '❚❚' : '▶'; $('#bigPlay').classList.toggle('hidden', p); }
$('#playBtn').addEventListener('click', () => setPlaying(!playing));
$('#bigPlay').addEventListener('click', () => setPlaying(true));
$('#restartBtn').addEventListener('click', () => { setPlaying(false); draw(0); });
$('#stopBtn').addEventListener('click', () => setPlaying(false));
const tl = $('#timeline');
function seek(e) { const r = tl.querySelector('.timeline-track').getBoundingClientRect(); const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); setPlaying(false); draw(ratio * (TOTAL_FRAMES - 1)); }
tl.addEventListener('pointerdown', e => { tl.setPointerCapture(e.pointerId); seek(e); });
tl.addEventListener('pointermove', e => { if (e.buttons) seek(e); });
tl.addEventListener('keydown', e => { if (e.key === 'ArrowRight') draw(frame + 1); if (e.key === 'ArrowLeft') draw(frame - 1); });
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => { setPlaying(false); draw(Number(b.dataset.jump)); }));
// Phase buttons generated in HTML carry data-jump too.
// Export a frame range as PNG sequence (deterministic, frame-by-frame).
$('#exportBtn').addEventListener('click', async () => {
  if (exporting) return;
  const from = Number($('#expFrom').value) || 0, to = Math.min(TOTAL_FRAMES - 1, Number($('#expTo').value) || TOTAL_FRAMES - 1);
  exporting = true; setPlaying(false); $('#exportOverlay').classList.remove('hidden'); $('#exportBtn').disabled = true;
  const old = frame;
  try {
    for await (const { frame: f, blob } of exportFrameSequence(film, from, to, (done, total) => { $('#exportProgress').textContent = `${done + 1} / ${total}`; })) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `frame_${String(f).padStart(4, '0')}.png`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  } finally { exporting = false; $('#exportOverlay').classList.add('hidden'); $('#exportBtn').disabled = false; draw(old); }
});
$('#specLine').textContent = `${MASTER_SPEC.width}×${MASTER_SPEC.height} · ${MASTER_SPEC.fps} FPS · ${MASTER_SPEC.frames} إطار · ${MASTER_SPEC.seconds} ثانية · ${MASTER_SPEC.codec}`;
draw(0);
// Headless-render contract used by scripts/render_frames.mjs (and tests):
window.__film = film;
window.__filmReady = true;
