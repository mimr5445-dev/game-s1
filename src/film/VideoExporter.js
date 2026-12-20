// ── Frame-sequence exporter ────────────────────────────────────────────────
// Renders an arbitrary frame range through the deterministic renderer and
// yields PNG blobs one at a time (constant memory). The theatrical master
// is produced by scripts/render_frames.mjs + scripts/make_audio.py + FFmpeg
// (see README), which use this same render path at 1920×1080 / 24 fps.
export async function* exportFrameSequence(film, from, to, onProgress) {
  for (let f = from; f <= to; f++) {
    film.renderFrame(f);
    const blob = await new Promise(res => film.renderer.domElement.toBlob(res, 'image/png'));
    onProgress && onProgress(f, to - from + 1);
    yield { frame: f, blob };
    if (f % 12 === 0) await new Promise(r => setTimeout(r, 0)); // keep UI alive
  }
}
export const MASTER_SPEC = { width: 1920, height: 1080, fps: 24, frames: 7200, seconds: 300, codec: 'H.264 (libx264, CRF 18)', container: 'MP4' };
