// The sounds of the table, made in the browser: no audio files. Dice rattling in leather, the cup hitting
// the table, a pen on paper, a few plucked notes when something good happens.

let ctx = null, master = null, enabled = true, noise = null;

function ready() {
  if (!enabled) return false;
  try {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx.state !== 'closed';
  } catch { return false; }
}

export function setSound(on) { enabled = !!on; if (!on && ctx && ctx.state === 'running') ctx.suspend(); }
// Browsers only start audio after a touch: call this from the first one.
export function unlock() { ready(); }

function burst(at, dur, freq, q, gain, type = 'bandpass') {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.loopStart = Math.random() * 0.5;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(master);
  src.start(at, src.loopStart); src.stop(at + dur + 0.02);
}

function tone(at, dur, freq, gain, type = 'triangle', slideTo = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master);
  o.start(at); o.stop(at + dur + 0.02);
}

const sounds = {
  // Dice knocking around inside the cup for `ms`.
  rattle(ms = 550) {
    const t0 = ctx.currentTime, n = Math.round(ms / 38);
    for (let i = 0; i < n; i++) {
      const at = t0 + (i * ms) / n / 1000 + Math.random() * 0.012;
      burst(at, 0.035 + Math.random() * 0.03, 1700 + Math.random() * 2600, 5, 0.22 + Math.random() * 0.2);
      if (i % 3 === 0) tone(at, 0.05, 150 + Math.random() * 60, 0.12, 'sine');
    }
  },
  // The cup comes down on the table.
  slam() {
    const t0 = ctx.currentTime;
    tone(t0, 0.16, 140, 0.9, 'sine', 48);
    burst(t0, 0.07, 900, 0.8, 0.5, 'lowpass');
    for (let i = 0; i < 4; i++) burst(t0 + 0.03 + i * 0.022, 0.03, 2400 + Math.random() * 1500, 6, 0.16);
  },
  lift() { const t0 = ctx.currentTime; burst(t0, 0.12, 700, 1.2, 0.12, 'highpass'); for (let i = 0; i < 3; i++) burst(t0 + 0.05 + i * 0.03, 0.025, 3000 + Math.random() * 1500, 7, 0.1); },
  hold() { tone(ctx.currentTime, 0.05, 620, 0.16, 'square'); },
  release() { tone(ctx.currentTime, 0.05, 440, 0.13, 'square'); },
  tap() { burst(ctx.currentTime, 0.03, 2200, 3, 0.12); },
  // A ballpoint pen on paper.
  write() { const t0 = ctx.currentTime; for (let i = 0; i < 3; i++) burst(t0 + i * 0.07, 0.06, 4200 + i * 500, 2.5, 0.11); },
  scratch() { const t0 = ctx.currentTime; burst(t0, 0.13, 3300, 1.6, 0.16); burst(t0 + 0.16, 0.13, 2900, 1.6, 0.16); },
  // A cavaquinho-like pluck.
  pluck(freq, at = 0, gain = 0.22) {
    const t0 = ctx.currentTime + at;
    tone(t0, 0.32, freq, gain, 'triangle');
    tone(t0, 0.18, freq * 2, gain * 0.35, 'square');
  },
  combo() { [523.25, 659.25, 783.99].forEach((f, i) => sounds.pluck(f, i * 0.085)); },
  boca() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => sounds.pluck(f, i * 0.075, 0.26)); },
  general() { [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => sounds.pluck(f, i * 0.09, 0.28)); },
  turn() { sounds.pluck(440, 0, 0.12); },
  win() { [523.25, 659.25, 783.99, 659.25, 783.99, 1046.5].forEach((f, i) => sounds.pluck(f, i * 0.13, 0.26)); },
  lose() { [392, 349.23, 293.66].forEach((f, i) => sounds.pluck(f, i * 0.16, 0.2)); },
};

// The showcase stage listens here to know when each sound would play.
let listener = null;
export function onPlay(fn) { listener = fn; }

export function play(name, ...args) {
  if (listener) listener(name, ...args);
  if (!ready() || ctx.state !== 'running') return;
  try { sounds[name]?.(...args); } catch { /* sound is never worth an error */ }
}

// A short buzz on phones that have one.
export function buzz(pattern) { if (enabled) { try { navigator.vibrate?.(pattern); } catch { /* not allowed */ } } }
