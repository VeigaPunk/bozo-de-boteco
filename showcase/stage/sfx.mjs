// Renders the game's own sounds for a filmed take into a WAV file: the same synth the app uses (src/audio.js),
// run in an offline audio context at the moments capture.mjs logged.
//   node showcase/stage/sfx.mjs <take-dir>/sounds.json <out.wav> [seconds]
import { readFileSync, writeFileSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const [log, out, seconds = '40'] = process.argv.slice(2);
const { sounds, t0, offset } = JSON.parse(readFileSync(log, 'utf8'));
const cues = sounds.map(([name, at, ...args]) => ({ name, at: (at - offset - t0) / 1000, args })).filter(c => c.at >= 0 && c.at < +seconds - 0.2);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${process.env.PORT || 4310}/showcase/stage/blank.html`);
const b64 = await page.evaluate(async ({ cues, seconds }) => {
  const RATE = 48000;
  let made = null;
  // The synth asks for an AudioContext and only plays while it is "running": give it the offline one.
  globalThis.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, RATE * seconds, RATE); made = this; }
    get state() { return 'running'; }
  };
  const sfx = await import('/src/audio.js');
  sfx.unlock();
  const slots = new Map();   // one suspend per render quantum
  for (const c of cues) { const k = Math.max(1, Math.round(c.at * RATE / 128)); slots.set(k, [...(slots.get(k) || []), c]); }
  for (const [k, list] of slots) made.suspend(k * 128 / RATE).then(() => { for (const c of list) sfx.play(c.name, ...c.args); made.resume(); });
  const buf = await made.startRendering();
  const L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const bytes = new Uint8Array(pcm.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}, { cues, seconds: +seconds });
await browser.close();

const pcm = Buffer.from(b64, 'base64'), head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(48000, 24); head.writeUInt32LE(48000 * 4, 28);
head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
writeFileSync(out, Buffer.concat([head, pcm]));
console.log(`${cues.length} sounds -> ${out}`);
