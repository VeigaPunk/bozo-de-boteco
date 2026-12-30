// Bozó: the rules, the score card and the computer players. No DOM and no clock in here, so the same code runs
// in the browser, on the host of a room (src/room.js) and in Node (tests/logic.mjs).
//
// A table is a plain JSON object. `apply(state, seat, action, random)` returns the next table or null when the
// action is not allowed; nothing is ever mutated in place. `seat` is the index of the seat acting.
//
// The turn: up to three throws of five dice. After a throw the player may set dice aside and throw the rest
// again, then writes the result in one open box of the card. A box worth nothing is scratched (scores zero).
// The four combinations made on the very first throw are "de boca" and earn five more points.

export const NUMBERS = ['as', 'duque', 'terno', 'quadra', 'quina', 'sena'];
export const COMBOS = ['fu', 'seguida', 'quadrada', 'general'];
export const BOXES = [...NUMBERS, ...COMBOS];
// The card as it is drawn on paper at the bar: a noughts-and-crosses grid with General underneath.
export const GRID = [['as', 'fu', 'quadra'], ['duque', 'seguida', 'quina'], ['terno', 'quadrada', 'sena']];
export const COMBO_POINTS = { fu: 20, seguida: 30, quadrada: 40, general: 50 };
export const BOCA_BONUS = 5;
export const MAX_THROWS = 3;
export const MIN_SEATS = 2, MAX_SEATS = 6;
export const NAME_MAX = 14;

const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const counts = dice => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const d of dice) c[d]++; return c; };

// Which combination five dice make, strongest first, or null.
export function comboOf(dice) {
  const c = counts(dice);
  const most = Math.max(...c);
  if (most === 5) return 'general';
  if (most === 4) return 'quadrada';
  if (most === 3 && c.includes(2)) return 'fu';
  if (most === 1 && (c[1] === 0 || c[6] === 0)) return 'seguida';
  return null;
}

// Points for writing these dice in `box`. `boca` is true when they came from the first throw of the turn.
export function scoreBox(box, dice, boca = false) {
  const n = NUMBERS.indexOf(box);
  if (n >= 0) return dice.reduce((sum, d) => sum + (d === n + 1 ? d : 0), 0);
  const c = counts(dice);
  const most = Math.max(...c);
  let made = false;
  if (box === 'general') made = most === 5;
  else if (box === 'quadrada') made = most >= 4;
  else if (box === 'fu') made = most === 3 && c.includes(2);
  else if (box === 'seguida') made = most === 1 && (c[1] === 0 || c[6] === 0);
  return made ? COMBO_POINTS[box] + (boca ? BOCA_BONUS : 0) : 0;
}

export const totalOf = card => BOXES.reduce((sum, b) => sum + (card[b] ?? 0), 0);
export const filledOf = card => BOXES.reduce((n, b) => n + (card[b] === null ? 0 : 1), 0);
export const cleanName = (raw, fallback) => {
  if (typeof raw !== 'string') return fallback;
  const s = raw.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim().slice(0, NAME_MAX).trim();
  return s || fallback;
};
export const cleanOpts = (o, base = { baixo: true, generalWins: false }) => ({
  baixo: typeof o?.baixo === 'boolean' ? o.baixo : base.baixo,
  generalWins: typeof o?.generalWins === 'boolean' ? o.generalWins : base.generalWins,
});

const rollDie = random => 1 + Math.min(5, Math.floor(random() * 6));
const emptyCard = () => Object.fromEntries(BOXES.map(b => [b, null]));

// seats: [{ id, name, kind: 'human' | 'bot' }], two to six of them. The first seat starts.
export function setup(seats, opts) {
  if (!Array.isArray(seats) || seats.length < MIN_SEATS || seats.length > MAX_SEATS) throw new Error('2 to 6 seats');
  return {
    seats: seats.map((s, i) => ({
      id: String(s.id ?? 's' + i), name: cleanName(s.name, 'Jogador ' + (i + 1)),
      kind: s.kind === 'bot' ? 'bot' : 'human', away: false, card: emptyCard(),
    })),
    opts: cleanOpts(opts),
    phase: 'play',           // play | over
    turn: 0,
    throws: 0,               // throws made this turn (0 to 3)
    cup: false,              // true while the first throw sits under the cup, waiting to be lifted
    baixo: false,            // this turn's first throw was read from underneath
    dice: [0, 0, 0, 0, 0],   // 0: not thrown yet this turn
    held: [false, false, false, false, false],
    seq: 0,                  // grows with every accepted action
    last: null,              // what the last action did, for the screen: { type, seat, ... }
    winners: [],
  };
}

export const roundOf = state => Math.min(BOXES.length, Math.min(...state.seats.map(s => filledOf(s.card))) + 1);
export const isBoca = state => state.throws === 1;

// Every box the seat to move could write now, with its points.
export function optionsFor(state) {
  if (state.phase !== 'play' || state.cup || state.throws < 1) return {};
  const card = state.seats[state.turn].card, out = {};
  for (const b of BOXES) if (card[b] === null) out[b] = scoreBox(b, state.dice, isBoca(state));
  return out;
}

export function canAct(state, seat, action) { return apply(state, seat, action, () => 0) !== null; }

export function apply(state, seat, action, random) {
  if (!state || state.phase !== 'play' || seat !== state.turn || !action || typeof action.type !== 'string') return null;
  const next = extra => ({ ...state, seq: state.seq + 1, ...extra });
  switch (action.type) {
    case 'shake': {
      if (state.cup || state.throws >= MAX_THROWS) return null;
      if (state.throws === 0) {
        if (state.opts.baixo) return next({ cup: true, last: { type: 'shake', seat, first: true } });
        const dice = state.dice.map(() => rollDie(random));
        return next({ dice, throws: 1, held: state.held.map(() => false), last: { type: 'throw', seat, thrown: [0, 1, 2, 3, 4], baixo: false } });
      }
      const thrown = state.held.flatMap((h, i) => (h ? [] : [i]));
      if (!thrown.length) return null;
      const dice = state.dice.map((d, i) => (state.held[i] ? d : rollDie(random)));
      return next({ dice, throws: state.throws + 1, last: { type: 'throw', seat, thrown, baixo: false } });
    }
    case 'lift': {
      // The dice are only decided when the cup comes up, so nobody at the table can know them before.
      if (!state.cup) return null;
      const baixo = action.baixo === true;
      const dice = state.dice.map(() => { const d = rollDie(random); return baixo ? 7 - d : d; });
      return next({ dice, cup: false, baixo, throws: 1, held: state.held.map(() => false), last: { type: 'throw', seat, thrown: [0, 1, 2, 3, 4], baixo } });
    }
    case 'hold': {
      if (state.cup || state.throws < 1 || state.throws >= MAX_THROWS) return null;
      const h = action.held;
      if (!Array.isArray(h) || h.length !== 5 || h.some(x => typeof x !== 'boolean')) return null;
      if (h.every((x, i) => x === state.held[i])) return null;
      return next({ held: [...h], last: { type: 'hold', seat } });
    }
    case 'mark': {
      if (state.cup || state.throws < 1 || !BOXES.includes(action.box)) return null;
      const me = state.seats[seat];
      if (me.card[action.box] !== null) return null;
      const boca = isBoca(state);
      const points = scoreBox(action.box, state.dice, boca);
      const seats = state.seats.map((s, i) => (i === seat ? { ...s, card: { ...s.card, [action.box]: points } } : s));
      const last = { type: 'mark', seat, box: action.box, points, boca: boca && points > 0 && COMBOS.includes(action.box), dice: [...state.dice] };
      const sudden = state.opts.generalWins && action.box === 'general' && last.boca;
      const done = seats.every(s => filledOf(s.card) === BOXES.length);
      if (sudden || done) {
        const best = Math.max(...seats.map(s => totalOf(s.card)));
        const winners = sudden ? [seat] : seats.flatMap((s, i) => (totalOf(s.card) === best ? [i] : []));
        return next({ seats, phase: 'over', winners, last: { ...last, sudden }, held: state.held.map(() => false) });
      }
      let turn = seat;
      do { turn = (turn + 1) % seats.length; } while (filledOf(seats[turn].card) === BOXES.length);
      return next({ seats, turn, throws: 0, cup: false, baixo: false, dice: [0, 0, 0, 0, 0], held: state.held.map(() => false), last });
    }
    default: return null;
  }
}

// A human seat whose player left is played by the house until they come back.
export function setAway(state, id, away) {
  const i = state.seats.findIndex(s => s.id === id && s.kind === 'human');
  if (i < 0 || state.seats[i].away === away) return state;
  return { ...state, seq: state.seq + 1, seats: state.seats.map((s, k) => (k === i ? { ...s, away } : s)) };
}

// ---------------------------------------------------------------- computer players

// What a box is worth if it stays open: roughly the points a player expects from it later. Writing a result
// is judged by how far it beats this; scratching costs it.
const PAR = { as: 2.1, duque: 4.2, terno: 6.3, quadra: 8.4, quina: 10.5, sena: 12.7, fu: 7.5, seguida: 8, quadrada: 9, general: 2.3 };

function bestBox(card, dice, boca) {
  let best = null, bestGain = -Infinity;
  for (const b of BOXES) {
    if (card[b] !== null) continue;
    const pts = scoreBox(b, dice, boca);
    // Three of a number is the yardstick for a number box; do not burn a good box on a weak result.
    const gain = pts - PAR[b];
    if (gain > bestGain) { bestGain = gain; best = b; }
  }
  return { box: best, gain: bestGain };
}

// Average value of throwing the dice not held once more, over every outcome.
function expectedAfter(card, dice, held) {
  const free = held.flatMap((h, i) => (h ? [] : [i]));
  const d = [...dice];
  let sum = 0, n = 0;
  const walk = k => {
    if (k === free.length) { sum += bestBox(card, d, false).gain; n++; return; }
    for (let v = 1; v <= 6; v++) { d[free[k]] = v; walk(k + 1); }
  };
  walk(0);
  return sum / n;
}

// The action a careful player would take for the seat to move. `random` only decides the blind "baixo" call.
export function botAction(state, random = Math.random) {
  if (state.phase !== 'play') return null;
  if (state.cup) return { type: 'lift', baixo: random() < 0.15 };
  if (state.throws === 0) return { type: 'shake' };
  const card = state.seats[state.turn].card;
  const now = bestBox(card, state.dice, isBoca(state));
  if (state.throws >= MAX_THROWS) return { type: 'mark', box: now.box };
  let bestMask = null, bestEv = -Infinity;
  const seen = new Set();
  for (let mask = 0; mask < 31; mask++) {      // 31 would hold all five dice: nothing to throw
    const held = [0, 1, 2, 3, 4].map(i => !!(mask & (1 << i)));
    const key = state.dice.filter((_, i) => held[i]).sort().join('');
    if (seen.has(key)) continue;
    seen.add(key);
    const ev = expectedAfter(card, state.dice, held);
    if (ev > bestEv + 1e-9) { bestEv = ev; bestMask = held; }
  }
  // One more throw is left after the next one when throws === 1, so being patient is worth a little more then.
  const patience = state.throws === 1 ? 1.5 : 0;
  if (bestEv + patience <= now.gain) return { type: 'mark', box: now.box };
  if (bestMask.some((h, i) => h !== state.held[i])) return { type: 'hold', held: bestMask };
  return { type: 'shake' };
}

// ---------------------------------------------------------------- checking a table that came over the wire

// Rebuilds a table field by field; returns null when it cannot be one. Names stay plain strings.
export function sanitize(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.seats) || s.seats.length < MIN_SEATS || s.seats.length > MAX_SEATS) return null;
  const n = s.seats.length;
  const dice = Array.isArray(s.dice) && s.dice.length === 5 && s.dice.every(d => isInt(d, 0, 6)) ? [...s.dice] : [0, 0, 0, 0, 0];
  const held = Array.isArray(s.held) && s.held.length === 5 ? s.held.map(h => h === true) : [false, false, false, false, false];
  const seats = s.seats.map((x, i) => {
    const card = {};
    for (const b of BOXES) card[b] = isInt(x?.card?.[b], 0, 55) ? x.card[b] : null;
    return { id: typeof x?.id === 'string' ? x.id.slice(0, 40) : 's' + i, name: cleanName(x?.name, '?'), kind: x?.kind === 'bot' ? 'bot' : 'human', away: x?.away === true, card };
  });
  let last = null;
  const l = s.last;
  if (l && typeof l === 'object' && ['shake', 'throw', 'hold', 'mark'].includes(l.type) && isInt(l.seat, 0, n - 1)) {
    last = { type: l.type, seat: l.seat };
    if (l.type === 'shake') last.first = l.first === true;
    if (l.type === 'throw') { last.thrown = Array.isArray(l.thrown) ? l.thrown.filter(i => isInt(i, 0, 4)).slice(0, 5) : []; last.baixo = l.baixo === true; }
    if (l.type === 'mark' && BOXES.includes(l.box)) {
      last.box = l.box; last.points = isInt(l.points, 0, 55) ? l.points : 0; last.boca = l.boca === true; last.sudden = l.sudden === true;
      last.dice = Array.isArray(l.dice) && l.dice.length === 5 && l.dice.every(d => isInt(d, 1, 6)) ? [...l.dice] : null;
    }
  }
  const phase = s.phase === 'over' ? 'over' : 'play';
  let winners = Array.isArray(s.winners) ? s.winners.filter(i => isInt(i, 0, n - 1)).slice(0, n) : [];
  if (phase === 'over' && !winners.length) {
    const best = Math.max(...seats.map(x => totalOf(x.card)));
    winners = seats.flatMap((x, i) => (totalOf(x.card) === best ? [i] : []));
  }
  return {
    seats, opts: cleanOpts(s.opts), phase,
    turn: isInt(s.turn, 0, n - 1) ? s.turn : 0, throws: isInt(s.throws, 0, MAX_THROWS) ? s.throws : 0,
    cup: s.cup === true, baixo: s.baixo === true, dice, held,
    seq: isInt(s.seq, 0, 1e9) ? s.seq : 0, last,
    winners,
  };
}
