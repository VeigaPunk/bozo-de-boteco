// node tests/room.mjs: the room protocol, host and guests over in-memory channels.
import assert from 'node:assert/strict';
import * as R from '../src/room.js';
import * as L from '../src/logic.js';

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok  ' + name); };
const settle = () => new Promise(r => setTimeout(r, 0));
const lcg = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function world(settings = {}) {
  let t = 1000;
  const now = () => t;
  let n = 0;
  const host = R.createHost({ hostName: 'Ana', settings, now, random: lcg(11), token: () => 'secret-' + ++n });
  const join = (name, resume) => {
    const [h, g] = R.channelPair();
    const port = host.attach(h);
    h.onText = text => port.receive(text); h.onClose = () => port.drop();
    const guest = R.createGuest({ channel: g, name, resume, now });
    g.onText = text => guest.receive(text); g.onClose = () => guest.dropped();
    guest.start();
    return { guest, raw: g, hostSide: h };
  };
  return { host, join, now, advance: ms => { t += ms; } };
}

await test('room codes: typed, spaced, lower case, inside a link', () => {
  assert.deepEqual(R.parseRoomCode('abc234'), { code: 'ABC234' });
  assert.deepEqual(R.parseRoomCode(' ABC-234 '), { code: 'ABC234' });
  assert.deepEqual(R.parseRoomCode('https://veigapunk.github.io/bozo-de-boteco/?sala=xyz789'), { code: 'XYZ789' });
  assert.deepEqual(R.parseRoomCode('Vem jogar Bozó: https://x.test/?sala=QRS567 (sala QRS567)'), { code: 'QRS567' });
  assert.deepEqual(R.parseRoomCode(''), { error: 'empty' });
  assert.deepEqual(R.parseRoomCode('https://example.com/'), { error: 'link' });
  assert.deepEqual(R.parseRoomCode('ABC10O'), { error: 'format' });
});

await test('a guest joins the lobby and everyone sees the same people', async () => {
  const w = world();
  const { guest } = w.join('Bia');
  await settle();
  assert.equal(guest.status, 'lobby');
  assert.equal(guest.id, 'p1');
  assert.deepEqual(guest.room.people.map(p => [p.name, p.host, p.you]), [['Ana', true, false], ['Bia', false, true]]);
  assert.deepEqual(w.host.room().people.map(p => p.name), ['Ana', 'Bia']);
});

await test('the host starts a table and guests can only move their own seat on their turn', async () => {
  const w = world({ bots: 0, baixo: false });
  const { guest } = w.join('Bia');
  await settle();
  assert.equal(w.host.start(), true);
  await settle();
  assert.equal(guest.status, 'table');
  assert.deepEqual(guest.room.table.seats.map(s => s.name), ['Ana', 'Bia']);
  guest.act({ type: 'shake' });                         // not Bia's turn
  await settle();
  assert.equal(w.host.state.throws, 0);
  assert.equal(w.host.stats.refused, 1);
  assert.equal(w.host.act({ type: 'shake' }), true);
  await settle();
  assert.deepEqual(guest.room.table.dice, w.host.state.dice);
  assert.equal(w.host.act({ type: 'mark', box: 'general' }), true);
  await settle();
  assert.equal(guest.room.table.turn, 1);
  guest.act({ type: 'shake', player: 'p0', seat: 0 });   // extra fields never pass
  await settle();
  assert.equal(w.host.state.throws, 1);
  assert.equal(w.host.state.turn, 1);
});

await test('hostile and oversized guest messages are ignored', async () => {
  const w = world();
  const { guest, raw } = w.join('Bia');
  await settle();
  w.host.start();
  await settle();
  raw.send('not json');
  raw.send(JSON.stringify({ v: 1, t: 'act', a: { type: 'mark', box: '__proto__' } }));
  raw.send(JSON.stringify({ v: 1, t: 'start' }));
  raw.send(JSON.stringify({ v: 1, t: 'act', a: { type: 'hold', held: 'x'.repeat(5) } }));
  raw.send('x'.repeat(5000));
  await settle();
  assert.equal(w.host.state.seq, 0);
  assert.equal(guest.status, 'table');
  raw.send(JSON.stringify({ v: 99, t: 'ping' }));
  await settle();
  assert.equal(guest.status, 'refused');
  assert.equal(guest.reason, 'version');
});

await test('a flood is rate limited', async () => {
  const w = world();
  const { raw } = w.join('Bia');
  await settle();
  for (let i = 0; i < 100; i++) raw.send(JSON.stringify({ v: 1, t: 'ping' }));
  await settle();
  assert.ok(w.host.stats.dropped >= 75, 'dropped ' + w.host.stats.dropped);
});

await test('the room is full at six people', async () => {
  const w = world();
  const guests = [];
  for (let i = 0; i < 6; i++) guests.push(w.join('G' + i).guest);
  await settle();
  assert.deepEqual(guests.map(g => g.status), ['lobby', 'lobby', 'lobby', 'lobby', 'lobby', 'refused']);
  assert.equal(guests[5].reason, 'full');
});

await test('computer players fill the seats and the house plays for someone who left', async () => {
  const w = world({ bots: 2, baixo: true });
  const a = w.join('Bia');
  await settle();
  w.host.start();
  await settle();
  assert.deepEqual(w.host.state.seats.map(s => s.kind), ['human', 'human', 'bot', 'bot']);
  assert.equal(w.host.auto(), false, 'the host is a person: no automatic move');
  a.raw.close();
  await settle();
  assert.equal(w.host.state.seats[1].away, true);
  // Ana plays her turn, then the house plays Bia and both computer players until it is Ana again.
  w.host.act({ type: 'shake' }); w.host.act({ type: 'lift' }); w.host.act({ type: 'mark', box: 'as' });
  let steps = 0;
  while (w.host.auto()) assert.ok(++steps < 200);
  assert.equal(w.host.state.turn, 0);
  assert.equal(L.filledOf(w.host.state.seats[1].card), 1);
  // Bia comes back with her secret and gets her seat again.
  const again = w.join('Bia', a.guest.secret);
  await settle();
  assert.equal(again.guest.id, a.guest.id);
  assert.equal(w.host.state.seats[1].away, false);
  assert.equal(again.guest.status, 'table');
});

await test('a whole table played over the wire ends with the same result on both sides', async () => {
  const w = world({ bots: 1, baixo: true });
  const { guest } = w.join('Bia');
  await settle();
  w.host.start();
  await settle();
  const random = lcg(5);
  let steps = 0;
  while (w.host.state.phase === 'play') {
    const s = w.host.state, seat = s.seats[s.turn];
    if (seat.kind === 'bot') assert.equal(w.host.auto(), true);
    else if (seat.id === 'p0') assert.equal(w.host.act(L.botAction(s, random)), true);
    else { guest.act(L.botAction(guest.room.table, random)); }
    w.advance(300);
    await settle();
    assert.ok(++steps < 3000);
  }
  assert.deepEqual(guest.room.table, w.host.state);
  assert.equal(guest.room.table.phase, 'over');
  assert.equal(w.host.start(), true, 'a new table can start once this one is over');
  await settle();
  assert.equal(guest.room.table.seats[0].name, 'Bia', 'another person opens the next table');
});

await test('silence ends the connection on both sides', async () => {
  const w = world();
  const { guest } = w.join('Bia');
  await settle();
  w.advance(R.LIMITS.silenceMs + 1);
  w.host.pump();
  guest.pulse();
  await settle();
  assert.equal(guest.status, 'closed');
  assert.deepEqual(w.host.room().people.map(p => p.name), ['Ana']);
});

await test('unauthenticated connections are capped and dropped on a deadline despite pings', async () => {
  const w = world();
  const extra = [];
  let pings = 0, closed = 0;
  for (let i = 0; i < R.LIMITS.pendingPorts + 5; i++) {
    const ch = { send(text) { if (JSON.parse(text).t === 'ping') pings++; }, close() { closed++; } };
    extra.push(w.host.attach(ch));
  }
  assert.equal(closed, 5, 'connections above the pending cap are refused and closed');
  for (let round = 0; round < 2; round++) {
    w.advance(3500);
    for (const p of extra) p.receive(JSON.stringify({ v: 1, t: 'ping' }));
    w.host.pump();
  }
  assert.equal(pings, 0, 'no keep-alive pings are sent to connections that never said hello');
  w.advance(R.LIMITS.helloMs - 2 * 3500 + 1);
  w.host.pump();
  assert.equal(closed, R.LIMITS.pendingPorts + 5, 'pending connections expire by bornAt even when they keep sending pings');
});

await test('the host can return from a finished table to the lobby and start again', async () => {
  const w = world({ bots: 1, baixo: false });
  const { guest } = w.join('Bia');
  await settle();
  assert.equal(w.host.start(), true);
  await settle();
  assert.equal(guest.status, 'table');
  assert.equal(w.host.toLobby(), true);
  await settle();
  assert.equal(guest.status, 'lobby');
  assert.equal(guest.room.table, null);
  assert.deepEqual(guest.room.settings.bots, 1);
  assert.equal(w.host.start(), true);
  await settle();
  assert.equal(guest.status, 'table');
  assert.ok(guest.room.table.seats.length >= 2);
});

await test('closing the room tells the guests', async () => {
  const w = world();
  const { guest } = w.join('Bia');
  await settle();
  w.host.close();
  await settle();
  assert.equal(guest.status, 'closed');
  assert.equal(guest.reason, 'host-left');
});

console.log(passed + ' passed');
