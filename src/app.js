// Bozó de Boteco: the screens. Rules live in logic.js, rooms in room.js and net.js, words in i18n.js.
import * as L from './logic.js';
import { t, setLang, lang, defaultLang, ordinal, BOX_NAMES } from './i18n.js';
import * as sfx from './audio.js';
import { createHost, createGuest, parseRoomCode, botsFor, botName, cleanSettings, MAX_PEOPLE } from './room.js';
import { hostRoom, joinRoom, inviteLink, roomsSupported } from './net.js';

const VERSION = '1.0.1';
const SITE = 'https://veigapunk.github.io/bozo-de-boteco/';
const PACKAGE = 'io.github.veigapunk.bozo';
const AFFILIATE = 'https://go.open-design.ai/?utm_source=affiliate&utm_medium=creator&utm_campaign=affiliate_evergreen&utm_content=aff_043&ref=88c238593f8e430784a0777a6ea27868';

const el = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// A clock that never runs backwards, so room timers and rate limits survive clock corrections.
const monoNow = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());
const nativeHost = globalThis.BozoHost && typeof globalThis.BozoHost.share === 'function' ? globalThis.BozoHost : null;
const params = new URLSearchParams(location.search);
const stage = params.has('palco');            // the showcase stage: dice can be set from outside, nothing is saved
const reduced = !stage && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// How long a movement takes. With reduced motion the cup and the dice change places at once; the pauses that
// give time to read (a result, a banner, the house's turn) are not paced and stay as they are.
const pace = ms => (reduced ? Math.min(ms, 60) : ms);

// ---------------------------------------------------------------- what is remembered on this device

const store = {
  get(key, fallback) { try { const v = localStorage.getItem('bozo.' + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { if (stage) return; try { localStorage.setItem('bozo.' + key, JSON.stringify(value)); } catch { /* private mode: nothing is kept */ } },
  del(key) { if (stage) return; try { localStorage.removeItem('bozo.' + key); } catch { /* same */ } },
};
const prefs = Object.assign({ sound: true, lang: null, name: '', opts: { baixo: true, generalWins: false }, bots: 1 }, store.get('prefs', {}));
const savePrefs = () => store.set('prefs', prefs);
setLang(params.get('lang') || prefs.lang || defaultLang());
sfx.setSound(prefs.sound);

// Dice for the showcase stage: faces queued from outside are dealt before the real random source.
const rigged = [];
const random = () => (rigged.length ? (rigged.shift() - 1) / 6 + 0.01 : Math.random());

// ---------------------------------------------------------------- the app's own state

const app = {
  screen: 'title',
  session: null,      // { kind: 'solo' | 'mesa' | 'host' | 'guest', ... } while a table or room is live
  setup: null,        // the table being set up on this phone
  viewSeat: null,     // whose card is on screen; null follows the turn
  pick: null,         // the box chosen but not yet confirmed
  sheet: null,
  joinMode: 'join',
};
let shown = null;     // the table as it is drawn now
let busy = false;     // an animation is running: no input
let fresh = null;     // the box just written, for its animation
const queue = [];
let draining = false, autoTimer = 0, bannerTimer = 0, toastTimer = 0;
// Grows whenever the table on screen is replaced or left. An animation that started before stops at its next
// pause instead of drawing the old table over the new one.
let epoch = 0;
const STALE = Symbol('stale');
const step = async ms => { const mine = epoch; await sleep(ms); if (mine !== epoch) throw STALE; };
let roomTry = 0;      // each attempt to open or join a room; leaving the screen abandons the one in flight
let pending = null;   // a guest's action on its way to the host: { at, timer }
let heldSent = null;  // the holds a guest last asked for, until the host's table shows them

// ---------------------------------------------------------------- small pieces of the page

function show(screen) {
  const active = document.activeElement, from = active?.closest('.screen');
  app.screen = screen;
  el('app').dataset.screen = screen;
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== screen;
  if (from && from.id !== screen) {
    const h = el(screen).querySelector('h2, h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  if (screen === 'title') paintTitle();
}

// Rebuilds a list without losing keyboard focus on a control inside it.
function setHtml(box, html) {
  const active = document.activeElement;
  const attr = box.contains(active) && ['data-bots', 'data-opt', 'data-kind', 'data-remove', 'data-i'].find(k => active.hasAttribute(k));
  box.innerHTML = html;
  if (attr) box.querySelector(`[${attr}="${active.getAttribute(attr)}"]`)?.focus({ preventScroll: true });
}

function toast(text, ms = 1800) {
  const box = el('toast');
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('on'), ms);
}

function banner(text, kind = '', ms = 1400) {
  const box = el('banner');
  box.textContent = text;
  box.className = 'banner on ' + kind;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { box.className = 'banner'; }, ms);
}

// Forgets the table on screen and whatever was moving on it.
function clearTable() {
  epoch++;
  queue.length = 0; shown = null; busy = false; draining = false; fresh = null;
  app.viewSeat = null; app.pick = null;
  clearTimeout(autoTimer); clearTimeout(bannerTimer);
  if (pending) clearTimeout(pending.timer);
  pending = null; heldSent = null;
  el('banner').className = 'banner';
  el('card').classList.remove('swap-out', 'swap-in');
  el('mesa').classList.remove('thud');
  for (const d of document.querySelectorAll('#dice .die')) d.classList.remove('flip');
}

let sheetOpener = null;   // what had the focus when a sheet opened: it gets it back
function openSheet(name, title, html, wire) {
  if (!app.sheet) sheetOpener = document.activeElement;
  for (const s of document.querySelectorAll('.screen')) s.inert = true;
  app.sheet = name;
  el('sheet-h').textContent = title;
  el('sheet-body').innerHTML = html;
  el('sheet').hidden = false;
  el('sheet').dataset.sheet = name;
  if (wire) wire(el('sheet-body'));
  el('sheet-close').focus({ preventScroll: true });
}
function closeSheet() {
  app.sheet = null; el('sheet').hidden = true; el('sheet-body').innerHTML = '';
  for (const s of document.querySelectorAll('.screen')) s.inert = false;
  if (sheetOpener?.isConnected && !sheetOpener.closest('[hidden]')) sheetOpener.focus({ preventScroll: true });
  sheetOpener = null;
}

function applyWords() {
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
  for (const node of document.querySelectorAll('[data-t-label]')) node.setAttribute('aria-label', t(node.dataset.tLabel));
  el('tg-lang').textContent = t('langBtn');
  el('tg-sound').textContent = t(prefs.sound ? 'soundOn' : 'soundOff');
  el('tg-sound').setAttribute('aria-pressed', String(prefs.sound));
  el('version').textContent = t('version', { v: nativeHost?.version?.() || VERSION });
  for (const a of [el('aff-title'), el('aff-over')]) a.href = AFFILIATE;
}

async function shareText(text, button) {
  if (nativeHost) { nativeHost.share(text); return; }
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  await copyText(text, button);
}
async function copyText(text, button) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.setAttribute('readonly', ''); ta.className = 'offscreen';
    document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { /* no clipboard at all */ }
    ta.remove();
  }
  if (ok && button) {
    // The label comes back once, however many times the button was tapped meanwhile.
    button.dataset.label ??= button.textContent;
    button.textContent = t('copied');
    clearTimeout(button.restore);
    button.restore = setTimeout(() => { button.textContent = button.dataset.label; delete button.dataset.label; }, 1400);
  }
  else toast(t(ok ? 'copied' : 'copyFail'));
}

// ---------------------------------------------------------------- title

function paintTitle() {
  const saved = store.get('table', null);
  const ok = !!(saved && L.sanitize(saved.state)?.phase === 'play');
  el('go-resume').hidden = !ok;
  if (ok) el('go-resume').textContent = t('resume');
  el('room-entry').hidden = !roomsSupported();
  el('get-app').hidden = !!nativeHost;
}

// ---------------------------------------------------------------- setting up a table on this phone

function openSetup(mode) {
  const me = prefs.name || t('me');
  app.setup = mode === 'solo'
    ? { mode, seats: [{ name: me, kind: 'human' }, ...Array.from({ length: Math.max(1, Math.min(5, prefs.bots)) }, (_, i) => ({ name: botName(i), kind: 'bot' }))], opts: { ...prefs.opts } }
    : { mode, seats: (store.get('mesa', null) || [1, 2].map(n => ({ name: t('player', { n }), kind: 'human' }))).slice(0, L.MAX_SEATS), opts: { ...prefs.opts } };
  paintSetup();
  show('setup');
}

function optsHtml(opts, { bots = null, locked = false, minBots = 0, maxBots = MAX_PEOPLE - 1 } = {}) {
  const dis = locked ? ' disabled' : '';
  const row = (key, title, hint) => `<label class="opt"><input type="checkbox" data-opt="${key}"${opts[key] ? ' checked' : ''}${dis}><span><b>${esc(title)}</b><small>${esc(hint)}</small></span></label>`;
  const stepper = bots === null ? '' : `<div class="opt stepper"><span><b>${esc(t('optBots'))}</b></span><div><button class="step" data-bots="-1" aria-label="${esc(t('fewerBots'))}"${dis || (bots <= minBots ? ' disabled' : '')}>−</button><output aria-live="polite">${bots}</output><button class="step" data-bots="1" aria-label="${esc(t('moreBots'))}"${dis || (bots >= maxBots ? ' disabled' : '')}>+</button></div></div>`;
  return stepper + row('baixo', t('optBaixo'), t('optBaixoHint')) + row('generalWins', t('optGeneral'), t('optGeneralHint'));
}

function paintSetup() {
  const s = app.setup;
  el('setup-h').textContent = t(s.mode === 'solo' ? 'setupSolo' : 'setupMesa');
  setHtml(el('setup-seats'), s.seats.map((x, i) => `
    <li class="${x.kind}">
      <span class="n">${i + 1}</span>
      <input data-i="${i}" maxlength="${L.NAME_MAX}" value="${esc(x.name)}" aria-label="${esc(t('seatName', { n: i + 1 }))}" autocomplete="off" enterkeyhint="done">
      <button class="kind" data-kind="${i}">${esc(t(x.kind === 'bot' ? 'house' : 'person'))}</button>
      <button class="icon remove" data-remove="${i}" aria-label="${esc(t('remove', { name: x.name || i + 1 }))}"${s.seats.length <= L.MIN_SEATS ? ' disabled' : ''}></button>
    </li>`).join(''));
  el('setup-add').hidden = s.seats.length >= L.MAX_SEATS;
  setHtml(el('setup-opts'), optsHtml(s.opts));
  const anyone = s.seats.some(x => x.kind === 'human');
  el('setup-start').disabled = !anyone;
  el('setup-start').textContent = t(anyone ? 'start' : 'needPerson');
}

function startLocal() {
  const s = app.setup;
  const seats = s.seats.map((x, i) => ({ id: 's' + i, name: L.cleanName(x.name, (x.kind === 'bot' ? botName(i) : t('player', { n: i + 1 }))), kind: x.kind }));
  prefs.opts = { ...s.opts };
  if (s.mode === 'solo') { prefs.name = seats[0].kind === 'human' ? seats[0].name : prefs.name; prefs.bots = seats.filter(x => x.kind === 'bot').length; }
  else store.set('mesa', s.seats.map(x => ({ name: x.name, kind: x.kind })));
  savePrefs();
  beginLocal(s.mode, L.setup(seats, s.opts));
}

function beginLocal(kind, state) {
  const session = {
    kind, state,
    controls: i => session.state.seats[i]?.kind === 'human',
    act(a) {
      const next = L.apply(session.state, session.state.turn, a, random);
      if (!next) return false;
      session.state = next; session.save(); push(next);
      return true;
    },
    auto() {
      const s = session.state;
      if (s.phase !== 'play' || s.seats[s.turn].kind !== 'bot') return false;
      return session.act(L.botAction(s, random));
    },
    save() { if (session.state.phase === 'play') store.set('table', { kind, state: session.state }); else store.del('table'); },
    again() { beginLocal(kind, L.setup(rotate(session.state.seats).map(x => ({ id: x.id, name: x.name, kind: x.kind })), session.state.opts)); },
    leave() { /* the table stays saved */ },
  };
  enter(session, state);
  session.save();
}
const rotate = list => [...list.slice(1), list[0]];

// Puts a table on screen from scratch (a new table, a resumed one, a room's first view).
function enter(session, state) {
  app.session = session;
  clearTable();
  show(state.phase === 'over' ? 'over' : 'table');
  shown = state;
  if (state.phase === 'over') paintOver(); else { paint(); settle(); }
}

// ---------------------------------------------------------------- rooms

const guestKey = code => 'seat.' + code;

async function openRoom() {
  const name = L.cleanName(el('join-name').value, lang() === 'pt' ? 'Anfitrião' : 'Host');
  prefs.name = name; savePrefs();
  const note = el('join-note'), go = el('join-go');
  const mine = ++roomTry;
  go.disabled = true; note.classList.add('busy'); note.textContent = t('opening');
  const host = createHost({ hostName: name, settings: { bots: 0, ...prefs.opts }, now: monoNow, random });
  try {
    const net = await hostRoom({ attach: ch => host.attach(ch) });
    // Back was pressed while the room was opening: nobody is waiting for it any more.
    if (mine !== roomTry) { host.close(); net.close(); return; }
    const session = {
      kind: 'host', host, code: net.code, net,
      get state() { return host.state; },
      controls: i => host.state?.seats[i]?.id === host.id && host.state.seats[i].kind === 'human',
      act: a => host.act(a),
      auto: () => host.auto(),
      again: () => host.start(),
      leave() { clearInterval(session.pump); host.close(); net.close(); },
    };
    session.pump = setInterval(() => host.pump(), 1000);
    let game = 0;
    host.onChange = () => {
      if (app.session !== session) return;
      const room = host.room();
      if (room.mode === 'table') {
        if (room.game !== game) { game = room.game; enter(session, host.state); }
        else push(host.state);
      } else { game = room.game; if (app.screen !== 'lobby') closeSheet(); clearTable(); show('lobby'); paintLobby(); }
    };
    app.session = session;
    show('lobby'); paintLobby();
  } catch (e) {
    if (mine === roomTry) { note.classList.remove('busy'); note.textContent = failureText(e, 'host'); }
  } finally { if (mine === roomTry) go.disabled = false; }
}

async function enterRoom() {
  const parsed = parseRoomCode(el('join-code').value);
  const note = el('join-note'), go = el('join-go');
  if (parsed.error) { note.classList.remove('busy'); note.textContent = t({ empty: 'errEmpty', link: 'errLink', format: 'errFormat' }[parsed.error]); return; }
  const name = L.cleanName(el('join-name').value, lang() === 'pt' ? 'Visitante' : 'Guest');
  prefs.name = name; savePrefs();
  const mine = ++roomTry;
  go.disabled = true; note.classList.add('busy'); note.textContent = t('joining');
  try {
    let guest = null;
    const channel = await joinRoom({ code: parsed.code, onText: text => guest?.receive(text), onClose: () => guest?.dropped() });
    if (mine !== roomTry) { channel.close(); return; }
    guest = createGuest({ channel, name, resume: store.get(guestKey(parsed.code), null), now: monoNow });
    const session = {
      kind: 'guest', guest, code: parsed.code,
      get state() { return guest.room?.table || null; },
      controls: i => guest.room?.table?.seats[i]?.id === guest.id && guest.room.table.seats[i].kind === 'human',
      act: a => guest.act(a),
      auto: () => false,
      again: () => false,
      leave() { clearInterval(session.pulse); guest.leave(); },
    };
    session.pulse = setInterval(() => guest.pulse(), 1000);
    let game = -1;
    guest.onChange = () => {
      if (app.session !== session) return;
      if (guest.status === 'refused' || guest.status === 'closed') { clearInterval(session.pulse); roomEnded(guest); return; }
      if (guest.secret) store.set(guestKey(parsed.code), guest.secret);
      const room = guest.room;
      if (!room) return;
      if (room.mode === 'table') {
        if (room.game !== game || !shown) { game = room.game; enter(session, room.table); }
        else push(room.table);
      } else { game = room.game; if (app.screen !== 'lobby') closeSheet(); clearTable(); show('lobby'); paintLobby(); }
    };
    app.session = session;
    guest.start();
    // "Entrando…" stays, with the button off, until the host's first answer puts the room on screen.
  } catch (e) {
    if (mine === roomTry) { note.classList.remove('busy'); note.textContent = failureText(e, 'guest'); go.disabled = false; }
  }
}

// Abandons a room that is still being opened or joined (Back on the name screen).
function dropRoomTry() {
  roomTry++;
  const session = app.session;
  if (session && (app.screen === 'join' || app.screen === 'title')) { app.session = null; try { session.leave(); } catch { /* already gone */ } }
}

function failureText(e, role) {
  const code = e?.code || 'unreachable';
  if (code === 'library') return t('errLibrary');
  if (code === 'signalling') return t(role === 'host' ? 'errSignalHost' : 'errSignal');
  if (code === 'no-room') return t('errNoRoom');
  return t('errUnreachable');
}

function roomEnded(guest) {
  if (guest.reason === 'left') return;
  app.session = null; clearTable();
  const refused = { full: 'errFull', version: 'errVersion', replaced: 'errReplaced' }[guest.reason];
  const lost = guest.reason === 'lost';
  show('title');
  openSheet('ended', refused ? t('room') : t(lost ? 'endLost' : 'endHostLeft'),
    `<p>${esc(refused ? t(refused) : t(lost ? 'endLostText' : 'endHostLeftText'))}</p><div class="sheet-actions"><button class="btn primary" data-close>${esc(t('backToMenu'))}</button></div>`);
}

function paintLobby() {
  const s = app.session;
  if (!s || (s.kind !== 'host' && s.kind !== 'guest')) return;
  const room = s.kind === 'host' ? s.host.room() : s.guest.room;
  if (!room) return;
  const isHost = s.kind === 'host';
  el('lobby-code').textContent = s.code;
  const people = room.people.filter(p => p.connected).length, bots = botsFor(people, room.settings.bots);
  el('lobby-people').innerHTML = room.people.map(p => `
    <li class="human${p.connected ? '' : ' gone'}"><span class="n">${p.host ? '★' : '•'}</span><span class="who">${esc(p.name)}</span>
    <span class="tags">${p.you ? `<i>${esc(t('you'))}</i>` : ''}${p.host ? `<i>${esc(t('hostTag'))}</i>` : ''}${p.connected ? '' : `<i>${esc(t('awayTag'))}</i>`}</span></li>`).join('')
    + Array.from({ length: bots }, (_, i) => `<li class="bot"><span class="n">⚄</span><span class="who">${esc(botName(i))}</span><span class="tags"><i>${esc(t('house'))}</i></span></li>`).join('');
  setHtml(el('lobby-opts'), optsHtml(room.settings, { bots, minBots: botsFor(people, 0), maxBots: MAX_PEOPLE - people, locked: !isHost }));
  const hostName = room.people.find(p => p.host)?.name || '';
  const start = el('lobby-start');
  start.textContent = isHost ? t('startTable') : t('waitHost', { name: hostName });
  start.disabled = !isHost;
  el('lobby-note').textContent = '';
}

function openJoin(mode, code = '') {
  dropRoomTry();
  app.joinMode = mode;
  el('join-go').disabled = false;
  el('join-h').textContent = t(mode === 'host' ? 'hostTitle' : 'joinTitle');
  el('join-go').textContent = t(mode === 'host' ? 'hostGo' : 'joinGo');
  el('join-code-field').hidden = mode === 'host';
  el('join-name').value = prefs.name || '';
  el('join-code').value = code;
  el('join-note').classList.remove('busy');
  el('join-note').textContent = '';
  const ua = navigator.userAgent;
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const link = el('join-open-app');
  link.hidden = !(mode === 'join' && code && !nativeHost && (android || ios));
  link.onclick = null;
  if (!link.hidden) {
    link.href = android && /Chrome\/\d/.test(ua) && !/Firefox/i.test(ua)
      ? `intent://entrar?sala=${code}#Intent;scheme=bozo;package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(SITE + 'app/?sala=' + code + '#sem-app')};end`
      : 'bozo://entrar?sala=' + code;
    if (ios) {
      // Safari shows an "invalid address" alert when no app takes bozo://; come back to the invite either way.
      link.onclick = () => {
        let left = false;
        const gone = () => { left = true; };
        addEventListener('pagehide', gone, { once: true });
        addEventListener('blur', gone, { once: true });
        setTimeout(() => {
          removeEventListener('pagehide', gone);
          removeEventListener('blur', gone);
          if (!left && document.visibilityState === 'visible') location.replace('?sala=' + encodeURIComponent(code));
        }, 1600);
      };
    }
  }
  show('join');
  if (!prefs.name) el('join-name').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- the table: drawing a settled state

const myTurn = s => !!(app.session && s && s.phase === 'play' && app.session.controls(s.turn));
const mineCount = s => s.seats.filter((_, i) => app.session.controls(i)).length;
const seatLabel = (s, i) => (app.session.controls(i) && mineCount(s) === 1 ? t('turnYours') : t('turnOf', { name: s.seats[i].name }));

// A name in two parts, so that a tight seat can shorten "Jogador 2" to "Jog… 2" and keep the number.
function nameParts(name) {
  const m = /^(.*\S)(\s*\d{1,2})$/.exec(name);
  return m && m[1].length > 3 ? `<span class="nh">${esc(m[1])}</span><span class="nt">${esc(m[2])}</span>` : `<span class="nh">${esc(name)}</span>`;
}

function buildTable() {
  const box = b => `<button class="box" data-box="${b}"><span class="bn">${BOX_NAMES[b]}</span><span class="bv"></span><svg class="x" aria-hidden="true"><use href="#risco"/></svg><svg class="ring" aria-hidden="true"><use href="#circulo"/></svg><span class="tag"></span></button>`;
  el('grid').insertAdjacentHTML('beforeend', L.GRID.flat().map(box).join(''));
  el('general-row').innerHTML = box('general');
  el('dice').innerHTML = [0, 1, 2, 3, 4].map(i => `<button class="die in-cup" data-i="${i}" aria-label="${esc(t('die', { n: i + 1 }))}"><span class="face" aria-hidden="true">${'<i></i>'.repeat(9)}</span><span class="lock"></span></button>`).join('');
}

function paint() {
  const s = shown;
  if (!s || app.screen !== 'table') return;
  const turn = s.turn, view = app.viewSeat ?? turn;
  const mine = myTurn(s), live = mine && !busy && !pending;
  const spectating = app.session.kind === 'guest' && !s.seats.some(x => x.kind === 'human' && x.id === app.session.guest.id);
  el('round').textContent = t('round', { n: L.roundOf(s) });

  el('seats').innerHTML = s.seats.map((x, i) => `
    <li><button class="seat${i === turn ? ' on' : ''}${i === view ? ' viewing' : ''}${x.away ? ' away' : ''}${x.kind === 'bot' ? ' bot' : ''}" data-seat="${i}" aria-label="${esc(x.name + ': ' + L.totalOf(x.card))}"${i === turn ? ' aria-current="true"' : ''}>
      <span class="nm">${nameParts(x.name)}</span><b class="tot">${L.totalOf(x.card)}</b><span class="prog" data-n="${L.filledOf(x.card)}"><i></i></span>
    </button></li>`).join('');
  el('seats').dataset.count = s.seats.length;

  const seat = s.seats[view];
  const options = view === turn && live ? L.optionsFor(s) : {};
  if (app.pick && !(app.pick in options)) app.pick = null;
  el('card-whose').textContent = spectating ? t('watching') : app.session.controls(view) && mineCount(s) === 1 ? t('cardYours') : t('cardOf', { name: seat.name });
  el('card-total').textContent = L.totalOf(seat.card);
  el('card').classList.toggle('peek', view !== turn);
  for (const b of document.querySelectorAll('#card .box')) {
    const key = b.dataset.box, v = seat.card[key], open = v === null, offer = open && key in options;
    const pts = open ? (offer ? options[key] : null) : v;
    b.className = 'box' + (open ? ' open' : ' filled') + (v === 0 ? ' scratched' : '') + (offer ? ' offer' : '') + (offer && pts === 0 ? ' zero' : '')
      + (app.pick === key ? ' picked' : '') + (fresh === key && view === s.last?.seat ? ' fresh' : '')
      + (L.COMBOS.includes(key) && pts > 0 && pts % 10 === 5 ? ' boca' : '');
    b.querySelector('.bv').textContent = pts === null || v === 0 ? '' : String(pts);
    b.querySelector('.tag').textContent = b.classList.contains('boca') ? t('deBoca') : '';
    b.setAttribute('aria-label', BOX_NAMES[key] + (v === 0 ? ': ' + t('boxScratched') : pts !== null ? ': ' + pts : ''));
    b.setAttribute('aria-pressed', String(app.pick === key));
    b.disabled = !offer;
  }

  for (const d of document.querySelectorAll('#dice .die')) {
    const i = +d.dataset.i, v = s.dice[i];
    if (v) d.dataset.v = v;
    d.classList.toggle('in-cup', !v || s.cup);
    d.classList.toggle('held', !!v && s.held[i]);
    d.disabled = !(live && s.throws >= 1 && s.throws < L.MAX_THROWS && !s.cup);
    d.querySelector('.lock').textContent = t('held');
    d.setAttribute('aria-label', v && !s.cup ? t('dieShows', { n: i + 1, v }) : t('die', { n: i + 1 }));
    d.setAttribute('aria-pressed', String(!!v && s.held[i]));
  }
  const cup = el('cup');
  cup.className = 'cup ' + (s.cup ? 'down' : s.throws === 0 ? 'idle' : 'parked') + (live && (s.cup || s.throws === 0) ? ' call' : '');
  cup.disabled = !(live && (s.cup || s.throws === 0));

  const main = el('act-main'), alt = el('act-alt'), waiting = el('waiting');
  let status = '', m = null, a = null;
  if (fresh) {
    // The pen is on the paper: nothing to press until the turn has passed.
  } else if (mine) {
    if (s.cup) {
      status = t(s.opts.baixo ? 'hintCup' : 'hintCupNoBaixo');
      m = { label: t('lift'), run: () => act({ type: 'lift' }) };
      if (s.opts.baixo) a = { label: t('askBaixo'), run: () => act({ type: 'lift', baixo: true }) };
    } else if (s.throws === 0) {
      status = t('hintShake');
      m = { label: t('shake'), run: () => act({ type: 'shake' }) };
    } else {
      const free = s.held.filter(h => !h).length, more = s.throws < L.MAX_THROWS;
      status = t(more ? 'hintHold' : 'hintMark');
      if (more) a = { label: free === 5 ? t('again') : t('againN', { n: free }), run: () => act({ type: 'shake' }), off: free === 0 };
      const pick = app.pick, pts = pick ? options[pick] : 0;
      m = pick
        ? { label: pts > 0 ? t('markBox', { pts, box: BOX_NAMES[pick] }) : t('scratchBox', { box: BOX_NAMES[pick] }), run: () => act({ type: 'mark', box: pick }), red: pts === 0 }
        : { label: t('pickBox'), off: true };
    }
    if (mineCount(s) > 1) status = s.seats[turn].name + ': ' + status.charAt(0).toLowerCase() + status.slice(1);
  } else if (s.phase === 'play') {
    const x = s.seats[turn];
    status = t('turnOf', { name: x.name }) + (s.throws ? ' · ' + t('throwN', { n: s.throws }) : '');
  }
  if (spectating) status = t('spectatingNext');
  el('status').textContent = status;
  el('mesa').dataset.throws = s.cup ? 1 : s.throws;
  const set = (btn, spec) => {
    btn.hidden = !spec;
    if (!spec) return;
    btn.textContent = spec.label;
    btn.disabled = !!spec.off || busy || !!pending;
    btn.classList.toggle('red', !!spec.red);
    btn.onclick = spec.run || null;
  };
  set(main, m); set(alt, a);
  el('actions').classList.toggle('single', !!m && !a);
  waiting.hidden = spectating ? false : mine && !fresh;
  waiting.textContent = '';
  if (spectating) waiting.textContent = t('spectatingNext');
  else if (!mine && !fresh && s.phase === 'play') {
    const x = s.seats[turn];
    waiting.textContent = t(x.kind === 'bot' || x.away ? 'thinking' : 'waitingFor', { name: x.name });
  }
}

function act(action) {
  if (busy || pending || !app.session || !myTurn(shown)) return;
  sfx.unlock();
  if (action.type === 'mark') app.pick = null;
  if (app.session.kind !== 'guest') { app.session.act(action); return; }
  // A guest's table only changes when the host answers. Until then a second tap must not turn into a second
  // throw, and taps on two dice in a row must both count.
  if (!app.session.act(action)) return;
  if (action.type === 'hold') { heldSent = { turn: shown.turn, throws: shown.throws, held: [...action.held], at: monoNow() }; return; }
  pending = { timer: setTimeout(() => { pending = null; paint(); }, 2500) };
  paint();
}

// The holds to start from when a die is tapped: for a guest, the ones just asked for if the host has not answered yet.
function heldNow() {
  const h = heldSent;
  if (h && shown && h.turn === shown.turn && h.throws === shown.throws && monoNow() - h.at < 2000) return h.held;
  return shown.held;
}

// ---------------------------------------------------------------- the table: getting from one state to the next

function push(state) {
  if (!state) return;
  if (pending && state.last?.type !== 'hold') { clearTimeout(pending.timer); pending = null; }
  queue.push(state);
  if (!draining) drain();
}

async function drain() {
  const mine = epoch;
  draining = true;
  clearTimeout(autoTimer);
  while (queue.length) {
    const next = queue.shift();
    // Far behind (a phone that slept): catch up without the show.
    const quick = queue.length > 3 || !shown || app.screen !== 'table';
    try { await transition(shown, next, quick); } catch (e) { if (e !== STALE) console.error(e); }
    if (mine !== epoch) return;      // another table took the screen meanwhile: the flags are its own now
    shown = next;
    if (next.phase === 'over') { queue.length = 0; break; }
  }
  busy = false; draining = false;
  if (shown?.phase === 'over') {
    // Only once: a guest leaving after the end must not play the result again.
    if (app.screen !== 'over') { show('over'); paintOver(); }
    return;
  }
  paint();
  settle();
}

// Once the table is still: let the house play its seats.
function settle() {
  clearTimeout(autoTimer);
  const s = shown, session = app.session;
  if (!s || !session || s.phase !== 'play' || session.kind === 'guest') return;
  const seat = s.seats[s.turn];
  if (seat.kind !== 'bot' && !seat.away) return;
  const wait = stage ? 520 : s.cup ? 800 : s.throws === 0 ? 700 : s.throws >= 2 ? 1100 : 850;
  autoTimer = setTimeout(() => { if (app.session === session && !draining) session.auto(); }, wait);
}

const dieEls = () => [...document.querySelectorAll('#dice .die')];

// The cup rattles and comes down on the table. A CSS transition does not start from a pose that an animation
// was holding, so the last pose of the shake is first set as a plain style, and only then the cup is turned.
async function shakeCup(cup, ms) {
  cup.className = 'cup shaking';
  sfx.play('rattle', ms - 40);
  await step(pace(ms));
  cup.className = 'cup tipped';
  void cup.offsetWidth;
  cup.className = 'cup down';
  await step(pace(150));
  sfx.play('slam'); sfx.buzz(25);
  el('mesa').classList.add('thud');
  await step(pace(240));
  el('mesa').classList.remove('thud');
}

// True when the table really moved between two states. Someone dropping out of a room, or coming back, also
// makes a new state, with the last move still on it: that one must not be played again.
const moved = (a, b) => a.turn !== b.turn || a.throws !== b.throws || a.cup !== b.cup || a.phase !== b.phase
  || a.held.some((h, i) => h !== b.held[i]) || a.seats.some((x, i) => L.filledOf(x.card) !== L.filledOf(b.seats[i].card));

async function transition(prev, next, quick) {
  const last = next.last;
  if (quick || !prev || !last || next.seq <= prev.seq || !moved(prev, next)) return;
  busy = true;
  app.pick = null;
  // Someone looking at another card keeps it while the others throw; their own move or a new mark brings the
  // table back to the player of the turn.
  if (app.viewSeat !== null && (last.type === 'mark' || (last.type !== 'hold' && app.session.controls(last.seat)))) app.viewSeat = null;
  paint();
  const cup = el('cup'), dice = dieEls();
  const throwing = n => {
    const mine = app.session.controls(next.turn), name = next.seats[next.turn].name, text = t('throwN', { n });
    el('status').textContent = !mine ? t('turnOf', { name }) + ' · ' + text : mineCount(next) > 1 ? name + ': ' + text.charAt(0).toLowerCase() + text.slice(1) : text;
    el('mesa').dataset.throws = n;
  };

  if (last.type === 'shake') {
    throwing(1);
    await shakeCup(cup, 640);
    return;
  }

  if (last.type === 'throw') {
    throwing(next.throws);
    if (!prev.cup) {
      // Dice back into the cup, shake, and down on the table.
      for (const i of last.thrown) { dice[i].classList.add('in-cup'); dice[i].classList.remove('held'); }
      cup.className = 'cup gather';
      await step(pace(230));
      await shakeCup(cup, 600);
    }
    // The cup comes up.
    for (const i of last.thrown) dice[i].dataset.v = last.baixo ? 7 - next.dice[i] : next.dice[i];
    sfx.play('lift');
    void cup.offsetWidth;
    cup.className = 'cup parked';
    for (const i of last.thrown) dice[i].classList.remove('in-cup');
    el('mesa').dataset.throws = next.throws;
    await step(pace(480));
    if (last.baixo) {
      banner(t('baixoBanner'), 'baixo', 1500);
      await step(420);
      for (const i of last.thrown) dice[i].classList.add('flip');
      await step(pace(210));
      for (const i of last.thrown) dice[i].dataset.v = next.dice[i];
      sfx.play('tap');
      await step(pace(260));
      for (const i of last.thrown) dice[i].classList.remove('flip');
      await step(300);
    }
    const combo = L.comboOf(next.dice);
    const open = combo && next.seats[next.turn].card[combo] === null;
    if (combo && open) {
      const boca = L.isBoca(next);
      banner(BOX_NAMES[combo].toUpperCase() + '!' + (boca ? ' ' + t('bocaBanner') : ''), combo === 'general' ? 'big gold' : boca ? 'gold' : '', 1500);
      sfx.play(combo === 'general' ? 'general' : boca ? 'boca' : 'combo');
      sfx.buzz(combo === 'general' ? [40, 60, 40, 60, 120] : 40);
      await step(650);
    }
    return;
  }

  if (last.type === 'hold') {
    const more = next.held.filter(Boolean).length > prev.held.filter(Boolean).length;
    sfx.play(more ? 'hold' : 'release');
    // A person's own tap needs no pause; the house's choice is shown for a moment.
    if (!app.session.controls(next.turn)) { shown = next; paint(); await step(350); }
    return;
  }

  if (last.type === 'mark') {
    const seat = next.seats[last.seat];
    // Keep the dice and the card of the player who just wrote on screen while the pen moves.
    shown = { ...next, turn: last.seat, dice: prev.dice, held: prev.held, throws: prev.throws, cup: false, phase: 'play' };
    app.viewSeat = last.seat; fresh = last.box;
    paint();
    sfx.play(last.points ? 'write' : 'scratch');
    el('status').textContent = last.points
      ? t('marked', { name: seat.name, pts: last.points, box: BOX_NAMES[last.box] })
      : t('scratched', { name: seat.name, box: BOX_NAMES[last.box] });
    if (last.sudden) { banner(t('suddenWin'), 'big gold', 2200); sfx.play('general'); }
    await step(stage ? 1250 : 1050);
    fresh = null; app.viewSeat = null;
    if (next.phase === 'over') { await step(350); return; }
    // Next player: the card changes hands.
    const card = el('card');
    card.classList.add('swap-out');
    for (const d of dice) { d.classList.add('in-cup'); d.classList.remove('held'); }
    await step(pace(200));
    shown = next;
    paint();
    card.classList.remove('swap-out');
    card.classList.add('swap-in');
    sfx.play('turn');
    const passing = next.turn !== last.seat && app.session.controls(next.turn) && mineCount(next) > 1;
    if (passing) banner(t('passTo', { name: next.seats[next.turn].name }), 'pass', 1500);
    else if (app.session.controls(next.turn) && next.seats.length > 1 && next.turn !== last.seat) banner(seatLabel(next, next.turn), 'pass', 1100);
    await step(passing ? 900 : pace(300));
    card.classList.remove('swap-in');
  }
}

// ---------------------------------------------------------------- game over

function paintOver() {
  const s = shown, session = app.session;
  if (!s || !session) return;
  const order = s.seats.map((x, i) => ({ i, name: x.name, total: L.totalOf(x.card), win: s.winners.includes(i), mine: session.controls(i) && mineCount(s) === 1 }))
    .sort((a, b) => b.win - a.win || b.total - a.total);
  const iWon = order.some(x => x.win && x.mine);
  const tie = s.winners.length > 1;
  el('over-h').textContent = tie ? t('tie') : iWon ? t('youWin') : t('wins', { name: s.seats[s.winners[0]].name });
  const loser = order[order.length - 1];
  el('over-quip').textContent = s.last?.sudden ? t('suddenWin') : tie && s.winners.length === s.seats.length ? t('quipTie')
    : session.kind === 'solo' && !iWon ? t('quipSolo') : t('quipLoser', { name: loser.name });
  el('over-rank').dataset.count = order.length;
  el('over-rank').innerHTML = order.map((x, k) => `
    <li class="${x.win ? 'win' : ''}${x.mine ? ' mine' : ''}"><span class="pos">${x.win ? '★' : ordinal(k + 1)}</span><span class="who">${esc(x.name)}</span><b>${x.total}</b><small>${esc(t('pts'))}</small></li>`).join('');
  const again = el('over-again');
  const isGuest = session.kind === 'guest';
  again.textContent = isGuest ? t('waitHost', { name: session.guest.room?.people.find(p => p.host)?.name || '' }) : t('playAgain');
  again.disabled = isGuest;
  el('over-lobby').hidden = session.kind !== 'host';
  el('over-leave').textContent = t(session.kind === 'host' ? 'closeRoom' : session.kind === 'guest' ? 'leaveRoom' : 'backToMenu');
  sfx.play(iWon || session.kind === 'mesa' || tie ? 'win' : 'lose');
  if (session.kind === 'solo' || session.kind === 'mesa') store.del('table');
}

function resultText() {
  const s = shown, session = app.session;
  const mine = s.seats.map((x, i) => ({ x, i })).filter(({ i }) => session.controls(i));
  const me = mine.length === 1 ? mine[0] : null;
  const scores = s.seats.map(x => `${x.name} ${L.totalOf(x.card)}`).join(' · ');
  const line = me ? t(s.winners.includes(me.i) ? 'shareWon' : 'sharePlayed', { pts: L.totalOf(me.x.card) }) : t('finalScore');
  return t('shareText', { line, scores, link: SITE });
}

// ---------------------------------------------------------------- sheets

function placarHtml(s) {
  const cols = s.seats.map((x, i) => `<th scope="col" class="${i === s.turn && s.phase === 'play' ? 'on' : ''}"><span>${esc(x.name)}</span></th>`).join('');
  const rows = L.BOXES.map(b => `<tr><th scope="row">${BOX_NAMES[b]}</th>${s.seats.map(x => {
    const v = x.card[b];
    return `<td class="${v === 0 ? 'x' : ''}">${v === null ? '' : v === 0 ? '✕' : v}</td>`;
  }).join('')}</tr>`).join('');
  const totals = s.seats.map(x => `<td>${L.totalOf(x.card)}</td>`).join('');
  return `<div class="placar-wrap"><table class="placar" data-count="${s.seats.length}"><thead><tr><th></th>${cols}</tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">${esc(t('total'))}</th>${totals}</tr></tfoot></table></div>`;
}

function openMenu() {
  const k = app.session?.kind;
  openSheet('menu', t('menu'), `
    <div class="sheet-actions col">
      <button class="btn dark" data-do="rules">${esc(t('rules'))}</button>
      <button class="btn dark" data-do="sound">${esc(t(prefs.sound ? 'soundOn' : 'soundOff'))}</button>
      <button class="btn red" data-do="leave">${esc(t(k === 'host' ? 'closeRoom' : k === 'guest' ? 'leaveRoom' : 'leaveTable'))}</button>
    </div>`);
}

function askLeave() {
  const k = app.session?.kind;
  if (!k || shown?.phase === 'over' && (k === 'solo' || k === 'mesa')) { leave(); return; }
  openSheet('leave', t('leaveAsk'), `<p>${esc(t(k === 'host' ? 'leaveHost' : k === 'guest' ? 'leaveGuest' : 'leaveSolo'))}</p>
    <div class="sheet-actions"><button class="btn dark" data-close>${esc(t('stay'))}</button><button class="btn red" data-do="leave-now">${esc(t('leave'))}</button></div>`);
}

function leave() {
  const session = app.session;
  app.session = null;
  clearTable();
  try { session?.leave(); } catch { /* already gone */ }
  closeSheet();
  show('title');
}

function toggleSound() {
  prefs.sound = !prefs.sound; savePrefs();
  sfx.setSound(prefs.sound);
  if (prefs.sound) { sfx.unlock(); sfx.play('hold'); }
  applyWords();
}

// ---------------------------------------------------------------- Back (Esc, the Android button)

// Returns true when Back did something here; false lets the app go to the background.
function back() {
  if (app.sheet) { closeSheet(); return true; }
  switch (app.screen) {
    case 'join': dropRoomTry(); show('title'); return true;
    case 'setup': show('title'); return true;
    case 'lobby': askLeave(); return true;
    case 'table': openMenu(); return true;
    case 'over': askLeave(); return true;
    default: return false;
  }
}

// ---------------------------------------------------------------- wiring

function wire() {
  buildTable();
  applyWords();

  document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && back()) e.preventDefault(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('button, a.btn, a.chip');
    if (b && !b.disabled && !b.classList.contains('die') && !b.classList.contains('box') && b.id !== 'cup') sfx.play('tap');
    if (e.target.closest('[data-back]')) back();
  });

  el('go-solo').onclick = () => openSetup('solo');
  el('go-mesa').onclick = () => openSetup('mesa');
  el('go-host').onclick = () => openJoin('host');
  el('go-join').onclick = () => openJoin('join');
  el('go-rules').onclick = () => openSheet('rules', t('howTo'), t('rulesBody'));
  el('go-resume').onclick = () => {
    const saved = store.get('table', null), state = saved && L.sanitize(saved.state);
    if (state) beginLocal(saved.kind === 'mesa' ? 'mesa' : 'solo', state); else paintTitle();
  };
  el('tg-sound').onclick = toggleSound;
  el('tg-lang').onclick = () => { prefs.lang = lang() === 'pt' ? 'en' : 'pt'; savePrefs(); setLang(prefs.lang); applyWords(); paintTitle(); };

  el('setup-seats').addEventListener('input', e => { const i = e.target.dataset.i; if (i !== undefined) app.setup.seats[+i].name = e.target.value; });
  el('setup-seats').addEventListener('click', e => {
    const s = app.setup, k = e.target.closest('[data-kind]'), r = e.target.closest('[data-remove]');
    if (k) {
      const x = s.seats[+k.dataset.kind];
      x.kind = x.kind === 'bot' ? 'human' : 'bot';
      const botIdx = s.seats.filter(y => y.kind === 'bot').length - 1;
      if (x.kind === 'bot' && /^(Jogador|Player) \d$|^(Você|You)$/.test(x.name.trim())) x.name = botName(Math.max(0, botIdx));
      paintSetup();
    } else if (r && s.seats.length > L.MIN_SEATS) { s.seats.splice(+r.dataset.remove, 1); paintSetup(); }
  });
  el('setup-add').onclick = () => {
    const s = app.setup;
    if (s.seats.length >= L.MAX_SEATS) return;
    s.seats.push(s.mode === 'solo' ? { name: botName(s.seats.filter(x => x.kind === 'bot').length), kind: 'bot' } : { name: t('player', { n: s.seats.length + 1 }), kind: 'human' });
    paintSetup();
  };
  el('setup-opts').addEventListener('change', e => { const k = e.target.dataset.opt; if (k) app.setup.opts[k] = e.target.checked; });
  el('setup-start').onclick = startLocal;

  el('join-go').onclick = () => (app.joinMode === 'host' ? openRoom() : enterRoom());
  el('join-name').addEventListener('keydown', e => { if (e.key === 'Enter') (app.joinMode === 'host' ? el('join-go') : el('join-code')).focus(); });
  el('join-code').addEventListener('keydown', e => { if (e.key === 'Enter') el('join-go').click(); });
  for (const input of [el('join-code'), el('join-name')]) input.addEventListener('input', () => {
    if (!el('join-go').disabled) el('join-note').textContent = '';
  });

  const invite = () => t('inviteText', { link: inviteLink(app.session.code), code: app.session.code });
  el('lobby-share').onclick = e => shareText(invite(), e.currentTarget);
  el('lobby-copy').onclick = e => copyText(inviteLink(app.session.code), e.currentTarget);
  el('lobby-opts').addEventListener('change', e => {
    const k = e.target.dataset.opt, s = app.session;
    if (k && s?.kind === 'host') { s.host.setSettings({ ...s.host.settings, [k]: e.target.checked }); prefs.opts = L.cleanOpts(s.host.settings); savePrefs(); }
  });
  el('lobby-opts').addEventListener('click', e => {
    const b = e.target.closest('[data-bots]'), s = app.session;
    if (!b || b.disabled || s?.kind !== 'host') return;
    const people = s.host.room().people.filter(p => p.connected).length;
    const bots = botsFor(people, s.host.settings.bots);
    s.host.setSettings({ ...s.host.settings, bots: Math.max(botsFor(people, 0), Math.min(MAX_PEOPLE - people, bots + +b.dataset.bots)) });
  });
  el('lobby-start').onclick = () => { if (app.session?.kind === 'host') app.session.host.start(); };

  el('menu-btn').onclick = openMenu;
  el('placar-btn').onclick = () => { if (shown) openSheet('placar', t('scores'), placarHtml(shown)); };
  el('seats').addEventListener('click', e => {
    const b = e.target.closest('[data-seat]');
    if (!b || busy || !shown) return;
    const i = +b.dataset.seat;
    app.viewSeat = i === shown.turn ? null : app.viewSeat === i ? null : i;
    app.pick = null;
    paint();
  });
  el('card').addEventListener('click', e => {
    const b = e.target.closest('.box');
    if (!b || b.disabled || busy) return;
    app.pick = app.pick === b.dataset.box ? null : b.dataset.box;
    sfx.play('tap');
    paint();
  });
  el('dice').addEventListener('click', e => {
    const d = e.target.closest('.die');
    if (!d || d.disabled || busy || !shown) return;
    const held = [...heldNow()];
    held[+d.dataset.i] = !held[+d.dataset.i];
    act({ type: 'hold', held });
  });
  el('cup').onclick = () => { if (shown?.cup) act({ type: 'lift' }); else act({ type: 'shake' }); };

  el('over-again').onclick = () => app.session?.again();
  el('over-lobby').onclick = () => { if (app.session?.kind === 'host') app.session.host.toLobby(); };
  el('over-cards').onclick = () => { if (shown) openSheet('placar', t('scores'), placarHtml(shown)); };
  el('over-share').onclick = e => shareText(resultText(), e.currentTarget);
  el('over-leave').onclick = () => (app.session?.kind === 'host' || app.session?.kind === 'guest' ? askLeave() : leave());

  el('sheet-close').onclick = closeSheet;
  el('sheet').addEventListener('click', e => {
    if (e.target === el('sheet') || e.target.closest('[data-close]')) { closeSheet(); return; }
    const d = e.target.closest('[data-do]')?.dataset.do;
    if (d === 'rules') openSheet('rules', t('howTo'), t('rulesBody'));
    else if (d === 'sound') { toggleSound(); openMenu(); }
    else if (d === 'leave') askLeave();
    else if (d === 'leave-now') leave();
  });

  // What the Android app and the showcase stage talk to.
  globalThis.__bozo = {
    back,
    getRoom: () => (app.session?.kind === 'host' || app.session?.kind === 'guest' ? { kind: app.session.kind, code: app.session.code } : { kind: 'solo', code: '' }),
    getScreen: () => app.screen,
  };
  if (stage) Object.assign(globalThis.__bozo, {
    rig: faces => rigged.push(...faces),
    state: () => shown, busy: () => busy || draining,
    start: (kind, seats, opts) => beginLocal(kind, L.setup(seats, opts)),
    act, pick: box => { app.pick = box; paint(); }, show, openSheet, t, sounds: [],
    // A room's lobby drawn from given people, without a network.
    lobby(code, people, settings) {
      app.session = { kind: 'host', code, host: { room: () => ({ mode: 'lobby', game: 0, settings, max: MAX_PEOPLE, people }), settings }, controls: () => false, auto: () => false, leave() {} };
      clearTable(); show('lobby'); paintLobby();
    },
  });
  if (stage) sfx.onPlay((name, ...args) => globalThis.__bozo.sounds.push([name, Math.round(performance.now()), ...args]));

  show('title');
  const invited = params.get('sala');
  if (invited !== null && roomsSupported()) {
    const parsed = parseRoomCode(invited);
    openJoin('join', parsed.code || '');
    if (parsed.error) el('join-note').textContent = t('errFormat');
  }
}

wire();
