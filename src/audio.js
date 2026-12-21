// Chiptune bleeps via WebAudio. No assets, no dependencies.
// Guarded so importing this module never crashes in Node/tests.

export class AudioEngine {
  constructor() {
    this.audioCtx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.audioCtx) {
      try {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (AC) this.audioCtx = new AC();
      } catch (e) { /* audio is optional */ }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
  }

  beep(freq, dur = 0.08, type = 'square', vol = 0.08, slideTo = null, delay = 0) {
    if (this.muted || !this.audioCtx) return;
    const t = this.audioCtx.currentTime + delay;
    const o = this.audioCtx.createOscillator();
    const g = this.audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  jump()  { this.beep(280, 0.14, 'square', 0.07, 620); }
  shoot() { this.beep(500, 0.18, 'sawtooth', 0.06, 180); }
  bounce(){ this.beep(140, 0.06, 'square', 0.06, 90); }
  board() { this.beep(200, 0.06, 'square', 0.06, 130); }
  score() { [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.12, 'square', 0.09, null, i * 0.09)); }
  three() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.beep(f, 0.13, 'square', 0.09, null, i * 0.08)); }
  buzzer(){ this.beep(110, 0.7, 'sawtooth', 0.12, 90); }
  block() { this.beep(220, 0.12, 'square', 0.09, 70); }
  start() { [392, 523, 659, 784].forEach((f, i) => this.beep(f, 0.1, 'square', 0.08, null, i * 0.08)); }
}
