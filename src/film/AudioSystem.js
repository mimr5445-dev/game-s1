import { EXPLOSIONS, SHOTS } from './TimelineController.js';

// ── Procedural WebAudio design for the live preview ────────────────────────
// The final film's 5.1-style mix is rendered offline by scripts/make_audio.py
// from the SAME event schedule (EXPLOSIONS / SHOTS). This module mirrors it
// in-browser: filtered-noise blasts, oscillator blaster zaps, low score pad.
export class AudioSystem {
  constructor() { this.ctx = null; this.fired = new Set(); }
  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = .5; this.master.connect(this.ctx.destination);
    // Slow minor-key pad as an underscore.
    [110, 130.8, 164.8, 196].forEach((fr, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = fr;
      g.gain.value = .018; o.connect(g); g.connect(this.master); o.start();
    });
  }
  zap() {
    if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.exponentialRampToValueAtTime(140, c.currentTime + .09);
    g.gain.setValueAtTime(.06, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .1);
    o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + .11);
  }
  boom(p = 1) {
    if (!this.ctx) return; const c = this.ctx, len = c.sampleRate * .5, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = c.createBufferSource(); src.buffer = buf;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 300 + p * 500;
    const g = c.createGain(); g.gain.value = .5 * p;
    src.connect(flt); flt.connect(g); g.connect(this.master); src.start();
  }
  syncToFrame(f) { // fire one-shot sounds whose event frame we just crossed
    if (!this.ctx) return;
    for (const s of SHOTS) if (s.f === f) this.zap();
    for (const e of EXPLOSIONS) if (e.f === f) this.boom(e.p);
  }
}
