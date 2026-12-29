// A Chromium player (the engine Android's WebView runs) that joins the iOS app's lobby through the real signalling server.
// Usage: node guest.mjs GAME_URL DIR. Reads DIR/app-room.txt (the app's code), writes DIR/guest-dealt.txt once it sits
// at the app's table, and stays seated until DIR/stop appears. Exit code 0 only when it was dealt in.
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [url, dir] = process.argv.slice(2);
const until = async (what, seconds, check) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise(r => setTimeout(r, 500))) {
    const v = await check();
    if (v) return v;
  }
  throw new Error(`timed out waiting for ${what}`);
};
const stopped = () => existsSync(join(dir, 'stop'));

const code = await until('app-room.txt', 2400, () => {
  if (stopped()) throw new Error('stopped before the app opened a lobby');
  return existsSync(join(dir, 'app-room.txt')) && readFileSync(join(dir, 'app-room.txt'), 'utf8').trim();
});
const browser = await chromium.launch({
  channel: 'chrome',
  // Offer real host addresses instead of mDNS names, so the simulator's WebKit can reach this player directly.
  args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'],
});
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 800 }, locale: 'en-US' });
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('console', m => console.log(`${m.type()}: ${m.text()}`));
  page.on('websocket', w => { console.log('socket:', w.url()); w.on('close', () => console.log('socket closed')); });
  await page.goto(`${url}?sala=${code}`);
  await page.fill('#join-name', 'ChromeGuest');
  await page.click('#join-go');
  await until('the lobby', 90, () => page.evaluate(() => window.__bozo.getRoom().kind === 'guest' && window.__bozo.getScreen() === 'lobby'));
  console.log(`joined ${code}`);
  await until('the table', 120, () => page.evaluate(() => window.__bozo.getScreen() === 'table'));
  console.log('at the table');
  await page.screenshot({ path: join(dir, 'guest-table.png') });
  writeFileSync(join(dir, 'guest-dealt.txt'), 'yes');
  await until('stop', 600, stopped).catch(() => {});
} catch (e) {
  for (const page of browser.contexts().flatMap(c => c.pages())) {
    console.log('the page read:', await page.evaluate(() => document.body.innerText).catch(String));
    await page.screenshot({ path: join(dir, 'guest-failed.png') }).catch(() => {});
  }
  throw e;
} finally { await browser.close(); }
