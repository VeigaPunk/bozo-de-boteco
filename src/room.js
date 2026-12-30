// Bozó room protocol: a host-authoritative room over an abstract string channel.
// No DOM and no transport in here, so the same code runs in the browser (over PeerJS, see net.js) and in Node
// (over in-memory channels, see tests/room.mjs).
//
// The host owns the table (logic.js), applies every action and sends everyone the table after each change.
// Nothing at a Bozó table is hidden: the first throw is only decided when the cup is lifted, on the host.
// Everything a guest sends is untrusted; everything a host sends is untrusted for the guest. Messages are
// JSON strings with `v` (protocol version) and `t` (type).
//
// A channel is `{ send(text), close() }`. The transport feeds a host connection through the port returned by
// `host.attach(channel)` (`port.receive(text)`, `port.drop()`), and a guest through `guest.receive(text)` and
// `guest.dropped()`.
import * as L from './logic.js';

export const PROTOCOL = 1;
export const MAX_PEOPLE = L.MAX_SEATS;
export const LIMITS = {
  guestBytes: 1024,      // largest message a host accepts from a guest
  hostBytes: 16384,      // largest message a guest accepts from a host
  burst: 20,             // per-connection token bucket: burst size ...
  perSecond: 8,          // ... and refill rate (messages per second)
  strikes: 200,          // rate-limited messages before the host drops the connection
  silenceMs: 12000,      // no message for this long: the other side is gone
  pingMs: 3000,          // keep-alive interval when nothing else was sent
  pendingPorts: 16,      // most connections allowed to sit without saying hello ...
  helloMs: 9000,         // ... and how long they have to say it
};

const GUEST_TYPES = new Set(['hello', 'name', 'act', 'ping', 'bye']);
const HOST_TYPES = new Set(['welcome', 'room', 'refuse', 'closed', 'ping']);
const REFUSALS = new Set(['full', 'version', 'replaced', 'closed']);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const str = (x, max) => (typeof x === 'string' && x.length <= max ? x : null);

export function cleanSettings(s, base = { bots: 0, baixo: true, generalWins: false }) {
  const o = isObj(s) ? s : {};
  return { bots: isInt(o.bots, 0, MAX_PEOPLE - 1) ? o.bots : base.bots, ...L.cleanOpts(o, base) };
}
// Computer players actually seated for `people` humans: the host's choice, kept within two to six seats.
export const botsFor = (people, wanted) => Math.max(Math.max(0, L.MIN_SEATS - people), Math.min(wanted, MAX_PEOPLE - people));

// Room codes: six characters from an alphabet without look-alikes (no 0/O, 1/I/L). People type them, so
// parseRoomCode() accepts a bare code in any case with spaces or dashes, or any text carrying `sala=CODE`.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
// Returns { code } or { error }: 'empty' (nothing typed), 'link' (a link without a room code) or 'format'.
export function parseRoomCode(input) {
  const text = String(input ?? '').trim();
  if (!text) return { error: 'empty' };
  const m = /(?:^|[?&#\s])sala=([^&#\s]*)/i.exec(text);
  let raw = text;
  if (m) { try { raw = decodeURIComponent(m[1]); } catch { raw = m[1]; } }
  else if (/^[a-z][a-z0-9+.-]*:|[/?=]/i.test(text)) return { error: 'link' };
  const code = raw.toUpperCase().replace(/[\s-]+/g, '');
  return CODE_RE.test(code) ? { code } : { error: 'format' };
}

export function parseMessage(text, maxBytes) {
  if (typeof text !== 'string' || text.length > maxBytes) return null;
  let m;
  try { m = JSON.parse(text); } catch { return null; }
  return isObj(m) && typeof m.t === 'string' ? m : null;
}

// Only the four player actions, rebuilt from scratch: extra fields never pass.
export function cleanAction(a) {
  if (!isObj(a)) return null;
  switch (a.type) {
    case 'shake': return { type: 'shake' };
    case 'lift': return { type: 'lift', baixo: a.baixo === true };
    case 'hold': return Array.isArray(a.held) && a.held.length === 5 && a.held.every(h => typeof h === 'boolean') ? { type: 'hold', held: [...a.held] } : null;
    case 'mark': return L.BOXES.includes(a.box) ? { type: 'mark', box: a.box } : null;
    default: return null;
  }
}

function defaultToken() {
  const b = new Uint8Array(18);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

const BOT_NAMES = ['Seu Zé', 'Dona Cida', 'Tião', 'Bigode', 'Marreco'];
export const botName = i => BOT_NAMES[i % BOT_NAMES.length];

// ---------------------------------------------------------------- host

export function createHost({ hostName, settings, now, random = Math.random, token = defaultToken }) {
  let state = null, mode = 'lobby', games = 0, nextId = 1, closed = false;
  let opts = cleanSettings(settings);
  const self = { id: 'p0', name: L.cleanName(hostName, 'Anfitrião'), host: true, secret: null, port: null, connected: true };
  const members = [self];
  const ports = new Set();
  const host = { onChange: null, stats: { accepted: 0, refused: 0, dropped: 0 } };

  const seated = m => !!state && mode === 'table' && state.seats.some(s => s.kind === 'human' && s.id === m.id);
  const visible = m => m.connected || seated(m);
  const changed = () => { if (host.onChange) host.onChange(); };
  const msg = (t, body) => JSON.stringify(Object.assign({ v: PROTOCOL, t }, body));

  function roomFor(m) {
    return {
      mode, game: games, settings: { ...opts }, max: MAX_PEOPLE,
      people: members.filter(visible).map(x => ({ id: x.id, name: x.name, host: x.host, connected: x.connected, seated: seated(x), you: x === m })),
      table: mode === 'table' ? state : null,
    };
  }
  function sendTo(port, text) { port.lastSent = now(); try { port.channel.send(text); } catch { /* the drop handler cleans up */ } }
  function broadcast() {
    for (const port of ports) {
      if (!port.member) continue;
      const text = msg('room', roomFor(port.member));
      if (text !== port.lastRoom) { port.lastRoom = text; sendTo(port, text); }
    }
  }
  function refuse(port, reason) {
    sendTo(port, msg('refuse', { reason }));
    port.dead = true; ports.delete(port);
    try { port.channel.close(); } catch { /* already closed */ }
  }
  function presence(m, here) { if (seated(m)) state = L.setAway(state, m.id, !here); }

  function hello(port, m) {
    const resume = str(m.resume, 64);
    let member = resume ? members.find(x => !x.host && x.secret === resume) : null;
    if (member) {
      if (member.port && member.port !== port) { const old = member.port; member.port = null; old.member = null; refuse(old, 'replaced'); }
    } else {
      if (members.filter(visible).length >= MAX_PEOPLE) { refuse(port, 'full'); return; }
      member = { id: 'p' + nextId++, name: L.cleanName(m.name, 'Jogador ' + (members.length + 1)), host: false, secret: token(), port: null, connected: false };
      members.push(member);
    }
    member.port = port; member.connected = true; port.member = member;
    presence(member, true);
    sendTo(port, msg('welcome', { id: member.id, secret: member.secret }));
    broadcast(); changed();
  }

  function act(member, raw) {
    const a = cleanAction(raw);
    const seat = a && mode === 'table' && state ? state.seats.findIndex(s => s.kind === 'human' && s.id === member.id) : -1;
    const next = seat >= 0 ? L.apply(state, seat, a, random) : null;
    if (!next) { host.stats.refused++; return false; }
    state = next; host.stats.accepted++;
    broadcast(); changed();
    return true;
  }

  function receive(port, text) {
    if (port.dead || closed) return;
    const t = port.lastHeard = now();
    // Token bucket: refill, then spend one token per message; a flood is ignored and finally disconnected.
    port.tokens = Math.min(LIMITS.burst, port.tokens + ((t - port.refillAt) / 1000) * LIMITS.perSecond); port.refillAt = t;
    if (port.tokens < 1) { host.stats.dropped++; if (++port.strikes > LIMITS.strikes) drop(port); return; }
    port.tokens -= 1;
    const m = parseMessage(text, LIMITS.guestBytes);
    if (!m) { host.stats.dropped++; return; }
    if (m.v !== PROTOCOL) { refuse(port, 'version'); return; }
    if (!GUEST_TYPES.has(m.t)) { host.stats.dropped++; return; }
    if (m.t === 'hello') { if (!port.member) hello(port, m); return; }
    const member = port.member;
    if (!member) { host.stats.dropped++; return; }
    if (m.t === 'bye') { drop(port); return; }
    if (m.t === 'name') {
      const n = L.cleanName(m.name, member.name);
      if (n !== member.name && !seated(member)) { member.name = n; broadcast(); changed(); }
      return;
    }
    if (m.t === 'act') act(member, m.a);
  }

  function drop(port) {
    if (port.dead) return;
    port.dead = true; ports.delete(port);
    try { port.channel.close(); } catch { /* already closed */ }
    const m = port.member;
    if (m && m.port === port) {
      m.port = null; m.connected = false;
      presence(m, false);
      broadcast(); changed();
    }
  }

  // defineProperties, not Object.assign: the getters must stay live.
  Object.defineProperties(host, Object.getOwnPropertyDescriptors({
    get id() { return self.id; },
    get mode() { return mode; },
    get state() { return state; },
    get settings() { return { ...opts }; },
    get closed() { return closed; },
    attach(channel) {
      const t = now();
      const port = { channel, member: null, dead: closed, tokens: LIMITS.burst, refillAt: t, strikes: 0, bornAt: t, lastHeard: t, lastSent: t, lastRoom: '' };
      if (closed) { try { channel.send(msg('refuse', { reason: 'closed' })); channel.close(); } catch { /* ignore */ } }
      else if ([...ports].filter(p => !p.member).length >= LIMITS.pendingPorts) refuse(port, 'full');
      else ports.add(port);
      return { receive: text => receive(port, text), drop: () => drop(port) };
    },
    // Keeps connections alive and notices the ones that went silent. Call about once a second.
    pump() {
      if (closed) return;
      const t = now();
      for (const port of [...ports]) {
        // A connection that never said hello gets no keep-alives and only a short grace period, whatever it sends.
        if (!port.member) { if (t - port.bornAt > LIMITS.helloMs) drop(port); continue; }
        if (t - port.lastHeard > LIMITS.silenceMs) drop(port);
        else if (t - port.lastSent > LIMITS.pingMs) sendTo(port, msg('ping', {}));
      }
    },
    act: a => act(self, a),
    // Plays one step for the seat to move when it is a computer player or a person who left. Returns whether
    // a step was played; the caller paces these so people can follow the table.
    auto() {
      if (closed || mode !== 'table' || !state || state.phase !== 'play') return false;
      const seat = state.seats[state.turn];
      if (seat.kind !== 'bot' && !seat.away) return false;
      const next = L.apply(state, state.turn, L.botAction(state, random), random);
      if (!next) return false;
      state = next; broadcast(); changed();
      return true;
    },
    room: () => roomFor(self),
    setName(n) { if (!seated(self)) { self.name = L.cleanName(n, self.name); broadcast(); changed(); } },
    setSettings(s) { opts = cleanSettings(s, opts); broadcast(); changed(); },
    // Seats everyone connected (up to six) plus the computer players the host chose. Allowed from the lobby or
    // once the table is over. People take turns in the order they arrived.
    start() {
      if (closed || (mode === 'table' && state && state.phase !== 'over')) return false;
      const people = members.filter(m => m.connected).slice(0, MAX_PEOPLE);
      const bots = botsFor(people.length, opts.bots);
      const seats = people.map(m => ({ id: m.id, name: m.name, kind: 'human' }));
      for (let i = 0; i < bots; i++) seats.push({ id: 'bot' + i, name: botName(i), kind: 'bot' });
      // A different person opens each table.
      const first = games % seats.length;
      state = L.setup([...seats.slice(first), ...seats.slice(0, first)], opts);
      games++; mode = 'table';
      broadcast(); changed();
      return true;
    },
    toLobby() {
      if (closed || mode !== 'table') return false;
      mode = 'lobby'; state = null;
      broadcast(); changed();
      return true;
    },
    close() {
      if (closed) return;
      for (const port of [...ports]) { sendTo(port, msg('closed', {})); port.dead = true; try { port.channel.close(); } catch { /* ignore */ } }
      ports.clear(); closed = true; changed();
    },
  }));
  return host;
}

// ---------------------------------------------------------------- guest

export function sanitizeRoom(r) {
  if (!isObj(r) || !Array.isArray(r.people)) return null;
  const table = r.mode === 'table' ? L.sanitize(r.table) : null;
  return {
    mode: table ? 'table' : 'lobby',
    game: isInt(r.game, 0, 1e9) ? r.game : 0,
    settings: cleanSettings(r.settings),
    max: MAX_PEOPLE,
    people: r.people.slice(0, MAX_PEOPLE).filter(isObj).map(p => ({
      id: str(p.id, 40) ?? '', name: L.cleanName(p.name, '?'),
      host: p.host === true, connected: p.connected !== false, seated: p.seated === true, you: p.you === true,
    })),
    table,
  };
}

export function createGuest({ channel, name, resume, now }) {
  const guest = {
    onChange: null,
    status: 'joining',      // joining | lobby | table | refused | closed
    reason: null,           // refuse reason, or 'host-left' / 'lost' / 'left' once closed
    id: null, secret: null, room: null,
  };
  let lastHeard = now(), lastSent = now();
  const ended = () => guest.status === 'refused' || guest.status === 'closed';
  const out = (t, body) => { if (ended()) return; lastSent = now(); try { channel.send(JSON.stringify(Object.assign({ v: PROTOCOL, t }, body))); } catch { /* drop handler */ } };
  const changed = () => { if (guest.onChange) guest.onChange(); };
  const end = (status, reason) => {
    if (ended()) return;
    guest.status = status; guest.reason = reason;
    try { channel.close(); } catch { /* ignore */ }
    changed();
  };
  const placed = () => { if (!ended() && guest.id && guest.room) guest.status = guest.room.mode; };

  Object.assign(guest, {
    start() { out('hello', { name: L.cleanName(name, ''), resume: resume || undefined }); },
    receive(text) {
      if (ended()) return;
      lastHeard = now();
      const m = parseMessage(text, LIMITS.hostBytes);
      if (!m || m.v !== PROTOCOL || !HOST_TYPES.has(m.t)) return;
      switch (m.t) {
        case 'welcome': {
          const id = str(m.id, 40), secret = str(m.secret, 64);
          if (!id || !secret) return;
          guest.id = id; guest.secret = secret; placed(); break;
        }
        case 'room': {
          const r = sanitizeRoom(m);
          if (!r) return;
          guest.room = r; placed(); break;
        }
        case 'refuse': end('refused', REFUSALS.has(m.reason) ? m.reason : 'closed'); return;
        case 'closed': end('closed', 'host-left'); return;
        case 'ping': return;
      }
      changed();
    },
    dropped() { end('closed', guest.status === 'joining' ? 'lost' : 'host-left'); },
    pulse() {
      if (ended()) return;
      const t = now();
      if (t - lastHeard > LIMITS.silenceMs) { end('closed', 'host-left'); return; }
      if (t - lastSent > LIMITS.pingMs) out('ping', {});
    },
    act(a) { const c = cleanAction(a); if (!c) return false; out('act', { a: c }); return true; },
    setName(n) { out('name', { name: L.cleanName(n, '') }); },
    leave() { out('bye', {}); end('closed', 'left'); },
  });
  return guest;
}

// ---------------------------------------------------------------- in-memory channel pair (tests, loopback)

// Returns [a, b]; text sent on one side is delivered to the other side's `onText` through `deliver` (default:
// a microtask, so ordering is preserved and nothing re-enters synchronously).
export function channelPair(deliver = fn => queueMicrotask(fn)) {
  const mk = () => ({ onText: null, onClose: null, open: true, peer: null });
  const a = mk(), b = mk();
  a.peer = b; b.peer = a;
  const side = s => ({
    send(text) { if (!s.open) return; const p = s.peer; deliver(() => { if (p.open && p.onText) p.onText(text); }); },
    close() { if (!s.open) return; s.open = false; const p = s.peer; deliver(() => { if (p.open) { p.open = false; if (p.onClose) p.onClose(); } }); },
    set onText(f) { s.onText = f; }, set onClose(f) { s.onClose = f; },
  });
  return [side(a), side(b)];
}
