// Films the showcase stage frame by frame.
//   node showcase/stage/capture.mjs <wide|vertical|card> <pt|en> <out-dir> [seconds]
// Serve the repository first (python3 -m http.server 4310) and have the playwright package installed
// (PLAYWRIGHT=/path/to/playwright/index.mjs when it is not resolvable from here).
// The page's clock is stepped 1/30 s at a time, and CSS animations are moved by the same step, so the frames
// do not depend on how fast this machine is. Writes frames/000001.jpg ... and sounds.json (which sound the
// game would have played, and when) into <out-dir>.
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const [layout = 'wide', lang = 'pt', out = 'out', seconds = '40'] = process.argv.slice(2);
const size = layout === 'vertical' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
const FPS = 30, frames = layout === 'card' ? 110 : Math.round(+seconds * FPS);
mkdirSync(out + '/frames', { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: lang === 'pt' ? 'pt-BR' : 'en-US' });
await context.clock.install({ time: new Date('2026-12-28T20:00:00-03:00') });
const page = await context.newPage();
page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${process.env.PORT || 4310}/showcase/stage/stage.html?layout=${layout}&lang=${lang}`);
await page.waitForFunction(() => !!globalThis.stage);
await page.clock.pauseAt(new Date('2026-12-28T20:00:05-03:00'));

// Moves every CSS animation and transition of a document by `dt` of the stage's own time.
const stepAnimations = dt => {
  const seen = (globalThis.__seen ||= new WeakMap());
  for (const a of document.getAnimations()) {
    if (a.playState === 'finished') continue;
    const t = seen.has(a) ? seen.get(a) + dt : dt / 2;
    seen.set(a, t);
    const end = a.effect?.getComputedTiming().endTime ?? Infinity;
    try { if (t >= end) a.finish(); else { a.pause(); a.currentTime = t; } } catch { /* an animation that cannot finish (endless) just keeps its time */ }
  }
};

await page.evaluate(() => { globalThis.stage.start().catch(e => { globalThis.stageError = String(e?.stack || e); }); });
let carried = 0;
for (let i = 1; i <= frames; i++) {
  const exact = 1000 / FPS + carried, dt = Math.round(exact);
  carried = exact - dt;
  await page.clock.runFor(dt);
  for (const f of page.frames()) await f.evaluate(stepAnimations, dt);
  if (layout !== 'card') await page.screenshot({ path: `${out}/frames/${String(i).padStart(6, '0')}.jpg`, type: 'jpeg', quality: 93 });
  if (i % 150 === 0) console.log(`${layout} ${lang}: ${i}/${frames}`);
}
const error = await page.evaluate(() => globalThis.stageError || null);
if (error) { console.error(error); process.exitCode = 1; }
if (layout === 'card') await page.screenshot({ path: `${out}/card.png`, type: 'png' });
else writeFileSync(out + '/sounds.json', JSON.stringify(await page.evaluate(() => ({ sounds: globalThis.stage.sounds(), t0: globalThis.stage.t0(), offset: globalThis.stage.offset() }))));
await browser.close();
