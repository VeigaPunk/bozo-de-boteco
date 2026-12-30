// node tests/logic.mjs: the rules, the card and the computer players.
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ' + name); };
// A random source that returns the given die faces in order, then repeats the last one.
const faces = (...f) => { let i = 0; return () => (f[Math.min(i++, f.length - 1)] - 1) / 6 + 0.01; };
const lcg = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const two = opts => L.setup([{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bia' }], opts);

test('number boxes add only their own face', () => {
  assert.equal(L.scoreBox('as', [1, 1, 3, 4, 1]), 3);
  assert.equal(L.scoreBox('quina', [5, 5, 5, 2, 1]), 15);
  assert.equal(L.scoreBox('sena', [1, 2, 3, 4, 5]), 0);
  assert.equal(L.scoreBox('sena', [6, 6, 6, 6, 6], true), 30, 'no boca bonus on number boxes');
});

test('combinations and their fixed points', () => {
  assert.equal(L.scoreBox('fu', [2, 2, 2, 5, 5]), 20);
  assert.equal(L.scoreBox('fu', [2, 2, 2, 2, 2]), 0, 'five of a kind is not a fu');
  assert.equal(L.scoreBox('fu', [2, 2, 2, 5, 6]), 0);
  assert.equal(L.scoreBox('seguida', [3, 1, 2, 5, 4]), 30);
  assert.equal(L.scoreBox('seguida', [6, 5, 4, 3, 2]), 30);
  assert.equal(L.scoreBox('seguida', [1, 2, 3, 4, 6]), 0);
  assert.equal(L.scoreBox('quadrada', [4, 4, 1, 4, 4]), 40);
  assert.equal(L.scoreBox('quadrada', [4, 4, 4, 4, 4]), 40, 'five of a kind holds four');
  assert.equal(L.scoreBox('general', [3, 3, 3, 3, 3]), 50);
  assert.equal(L.scoreBox('general', [3, 3, 3, 3, 1]), 0);
});

test('de boca adds five to combinations only', () => {
  assert.equal(L.scoreBox('fu', [2, 2, 2, 5, 5], true), 25);
  assert.equal(L.scoreBox('seguida', [1, 2, 3, 4, 5], true), 35);
  assert.equal(L.scoreBox('quadrada', [6, 6, 6, 6, 1], true), 45);
  assert.equal(L.scoreBox('general', [6, 6, 6, 6, 6], true), 55);
  assert.equal(L.scoreBox('general', [6, 6, 6, 6, 5], true), 0);
});

test('comboOf names the strongest combination', () => {
  assert.equal(L.comboOf([1, 1, 1, 1, 1]), 'general');
  assert.equal(L.comboOf([1, 1, 1, 1, 2]), 'quadrada');
  assert.equal(L.comboOf([1, 1, 1, 2, 2]), 'fu');
  assert.equal(L.comboOf([2, 3, 4, 5, 6]), 'seguida');
  assert.equal(L.comboOf([1, 2, 3, 4, 6]), null);
});

test('a turn with the cup: shake, lift, hold, throw, mark', () => {
  let s = two({ baixo: true });
  assert.equal(L.apply(s, 1, { type: 'shake' }, faces(1)), null, 'not your turn');
  assert.equal(L.apply(s, 0, { type: 'mark', box: 'as' }, faces(1)), null, 'nothing thrown yet');
  s = L.apply(s, 0, { type: 'shake' }, faces(1));
  assert.equal(s.cup, true);
  assert.deepEqual(s.dice, [0, 0, 0, 0, 0], 'dice are not decided under the cup');
  assert.equal(L.apply(s, 0, { type: 'shake' }, faces(1)), null);
  s = L.apply(s, 0, { type: 'lift' }, faces(6, 6, 2, 3, 4));
  assert.deepEqual(s.dice, [6, 6, 2, 3, 4]);
  assert.equal(s.throws, 1);
  s = L.apply(s, 0, { type: 'hold', held: [true, true, false, false, false] }, faces(1));
  s = L.apply(s, 0, { type: 'shake' }, faces(6, 1, 1));
  assert.deepEqual(s.dice, [6, 6, 6, 1, 1]);
  assert.deepEqual(s.last.thrown, [2, 3, 4]);
  assert.equal(L.optionsFor(s).fu, 20, 'second throw: no boca');
  s = L.apply(s, 0, { type: 'mark', box: 'fu' }, faces(1));
  assert.equal(s.seats[0].card.fu, 20);
  assert.equal(s.turn, 1);
  assert.equal(s.throws, 0);
  assert.equal(L.apply(s, 1, { type: 'hold', held: [true, false, false, false, false] }, faces(1)), null, 'no holding before a throw');
});

test('pedir baixo reads the faces underneath', () => {
  let s = two({ baixo: true });
  s = L.apply(s, 0, { type: 'shake' }, faces(1));
  s = L.apply(s, 0, { type: 'lift', baixo: true }, faces(1, 1, 1, 1, 2));
  assert.deepEqual(s.dice, [6, 6, 6, 6, 5]);
  assert.equal(s.baixo, true);
  assert.equal(L.optionsFor(s).quadrada, 45, 'baixo keeps the boca bonus');
});

test('without the baixo rule the first shake throws at once', () => {
  let s = two({ baixo: false });
  s = L.apply(s, 0, { type: 'shake' }, faces(1, 2, 3, 4, 5));
  assert.equal(s.cup, false);
  assert.deepEqual(s.dice, [1, 2, 3, 4, 5]);
  assert.equal(L.optionsFor(s).seguida, 35);
  assert.equal(L.apply(s, 0, { type: 'lift' }, faces(1)), null);
});

test('three throws at most, and a throw needs a free die', () => {
  let s = two({ baixo: false });
  s = L.apply(s, 0, { type: 'shake' }, faces(1));
  assert.equal(L.apply(L.apply(s, 0, { type: 'hold', held: [true, true, true, true, true] }, faces(1)), 0, { type: 'shake' }, faces(1)), null);
  s = L.apply(s, 0, { type: 'shake' }, faces(2));
  s = L.apply(s, 0, { type: 'shake' }, faces(3));
  assert.equal(s.throws, 3);
  assert.equal(L.apply(s, 0, { type: 'shake' }, faces(1)), null);
  assert.equal(L.apply(s, 0, { type: 'hold', held: [true, false, false, false, false] }, faces(1)), null, 'no holding after the last throw');
});

test('scratching scores zero and closes the box', () => {
  let s = two({ baixo: false });
  s = L.apply(s, 0, { type: 'shake' }, faces(1, 2, 3, 4, 6));
  s = L.apply(s, 0, { type: 'mark', box: 'general' }, faces(1));
  assert.equal(s.seats[0].card.general, 0);
  assert.equal(s.last.points, 0);
  s = L.apply(s, 1, { type: 'shake' }, faces(1));
  s = L.apply(s, 1, { type: 'mark', box: 'as' }, faces(1));
  s = L.apply(s, 0, { type: 'shake' }, faces(6));
  assert.equal(L.apply(s, 0, { type: 'mark', box: 'general' }, faces(1)), null, 'a scratched box stays closed');
});

test('a whole table: ten boxes each, highest total wins', () => {
  const random = lcg(7);
  let s = L.setup([{ id: 'a', name: 'Ana', kind: 'bot' }, { id: 'b', name: 'Bia', kind: 'bot' }, { id: 'c', name: 'Caio', kind: 'bot' }], { baixo: true });
  let steps = 0;
  while (s.phase === 'play') {
    const a = L.botAction(s, random);
    const n = L.apply(s, s.turn, a, random);
    assert.ok(n, 'the computer player chose an allowed action: ' + JSON.stringify(a));
    assert.equal(n.seq, s.seq + 1);
    s = n;
    assert.ok(++steps < 2000);
  }
  for (const seat of s.seats) assert.equal(L.filledOf(seat.card), 10);
  const totals = s.seats.map(x => L.totalOf(x.card));
  const best = Math.max(...totals);
  assert.deepEqual(s.winners, totals.flatMap((t, i) => (t === best ? [i] : [])));
  assert.equal(L.roundOf(s), 10);
});

test('general de boca ends the table when that rule is on', () => {
  let s = two({ baixo: false, generalWins: true });
  s = L.apply(s, 0, { type: 'shake' }, faces(4, 4, 4, 4, 4));
  s = L.apply(s, 0, { type: 'mark', box: 'general' }, faces(1));
  assert.equal(s.phase, 'over');
  assert.deepEqual(s.winners, [0]);
  assert.equal(s.last.sudden, true);
  let t = two({ baixo: false, generalWins: false });
  t = L.apply(t, 0, { type: 'shake' }, faces(4, 4, 4, 4, 4));
  t = L.apply(t, 0, { type: 'mark', box: 'general' }, faces(1));
  assert.equal(t.phase, 'play');
  assert.equal(t.seats[0].card.general, 55);
});

test('the computer players score like someone who knows the game', () => {
  const random = lcg(2026);
  let sum = 0, games = 0;
  for (let g = 0; g < 40; g++) {
    let s = L.setup([{ id: 'a', kind: 'bot' }, { id: 'b', kind: 'bot' }], { baixo: false });
    while (s.phase === 'play') s = L.apply(s, s.turn, L.botAction(s, random), random);
    for (const seat of s.seats) { sum += L.totalOf(seat.card); games++; }
  }
  const mean = sum / games;
  console.log('    mean total of a computer player: ' + mean.toFixed(1));
  assert.ok(mean > 95, 'mean ' + mean);
});

test('a table from the wire is rebuilt and hostile fields are dropped', () => {
  let s = two({ baixo: false });
  s = L.apply(s, 0, { type: 'shake' }, faces(1, 2, 3, 4, 5));
  assert.deepEqual(L.sanitize(JSON.parse(JSON.stringify(s))), s);
  const bad = JSON.parse(JSON.stringify(s));
  bad.turn = 9; bad.dice = [9, 9, 9, 9, 9]; bad.seats[0].card.as = 9999; bad.seats[0].name = 'x'.repeat(200); bad.extra = '<script>';
  const c = L.sanitize(bad);
  assert.equal(c.turn, 0); assert.deepEqual(c.dice, [0, 0, 0, 0, 0]); assert.equal(c.seats[0].card.as, null);
  assert.equal(c.seats[0].name.length, L.NAME_MAX); assert.equal(c.extra, undefined);
  assert.equal(L.sanitize({ seats: [] }), null);
  assert.equal(L.sanitize(null), null);
});

test('an over table from the wire without winners gets the top scorers', () => {
  const s = { ...two({}), phase: 'over', winners: [] };
  s.seats[0].card = { ...s.seats[0].card, as: 12 };
  s.seats[1].card = { ...s.seats[1].card, sena: 12 };
  const c = L.sanitize(s);
  assert.equal(c.phase, 'over');
  assert.deepEqual(c.winners, [0, 1]);
  s.seats[1].card.sena = 18;
  s.winners = [99];
  assert.deepEqual(L.sanitize(s).winners, [1]);
});

test('a player who left is played by the house', () => {
  let s = two({});
  s = L.setAway(s, 'b', true);
  assert.equal(s.seats[1].away, true);
  assert.equal(L.setAway(s, 'b', true), s);
  assert.equal(L.setAway(s, 'nobody', true), s);
});

console.log(passed + ' passed');
