// Plays the real game for the camera. Every tap below is a click on the game's own buttons; only the dice are
// arranged (the game's `?palco` switch lets the stage queue the faces of the next throws).
// capture.mjs steps the page's clock frame by frame, so this file only ever waits with setTimeout.

const q = new URLSearchParams(location.search);
const lang = q.get('lang') === 'en' ? 'en' : 'pt';
const layout = ['wide', 'vertical', 'card'].includes(q.get('layout')) ? q.get('layout') : 'wide';
document.body.dataset.layout = layout;
document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';

const frame = document.getElementById('game');
const el = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const WORDS = {
  pt: {
    c0: ['O jogo de dados do boteco', 'agora no seu celular'],
    c1: ['Chacoalha o copo', 'e vira na mesa'],
    c2: ['Três lances', 'segura os bons, joga o resto de novo'],
    c3: ['General!', 'cinco iguais: 50 pontos na cartela'],
    c4: ['De boca', 'saiu direto do copo? vale mais 5'],
    c5: ['Pede baixo', 'e valem os números de baixo dos dados'],
    c6: ['Chama a galera', 'na mesma mesa ou cada um no seu celular'],
    endLine: 'O jogo de dados do boteco', endGet: 'Grátis · sem cadastro · Android',
    card: ['O jogo de dados do boteco, no celular', 'Contra a casa, na mesma mesa ou em sala com os amigos. Grátis, sem cadastro.'],
    you: 'Você', people: ['Ana', 'Bia', 'Caio', 'Duda', 'Edu'],
  },
  en: {
    c0: ['The dice game of Brazilian bars', 'now on your phone'],
    c1: ['Shake the cup', 'and slam it on the table'],
    c2: ['Three throws', 'keep the good dice, throw the rest again'],
    c3: ['General!', 'five of a kind: 50 points on your card'],
    c4: ['De boca', 'straight from the cup? 5 more points'],
    c5: ['Call the bottom', 'and the faces underneath count instead'],
    c6: ['Bring your friends', 'one phone around the table, or a room by link'],
    endLine: 'The dice game of Brazilian bars', endGet: 'Free · no sign-up · Android',
    card: ['The dice game of Brazilian bars, on your phone', 'Against the house, around one table or in a room with friends. Free, no sign-up.'],
    you: 'You', people: ['Ana', 'Bia', 'Caio', 'Duda', 'Edu'],
  },
}[lang];

// When each scene begins, in milliseconds from the start. The narration is cut into sentences and each one is
// laid on its scene (see mix.sh), so both languages share one timeline.
export const CUES = { c0: 0, solo: 3200, start: 4200, c1: 5500, c2: 8000, c3: 14600, c4: 19500, c5: 23500, c6: 29800, end: 35600 };

let game, doc, t0 = 0;
const now = () => performance.now() - t0;
const until = async ms => { const wait = ms - now(); if (wait > 0) await sleep(wait); };
const idle = async () => { await sleep(40); while (game.busy()) await sleep(40); };

function say(key) {
  const [big, small] = WORDS[key];
  for (const [node, text] of [[el('caption'), big], [el('sub'), small]]) {
    node.textContent = text;
    node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
  }
}

async function tap(selector) {
  const target = doc.querySelector(selector);
  if (!target) throw new Error('nothing to tap: ' + selector);
  const r = target.getBoundingClientRect(), touch = el('touch');
  touch.style.left = r.left + r.width / 2 + 'px';
  touch.style.top = r.top + r.height / 2 + 'px';
  touch.classList.remove('on'); void touch.offsetWidth; touch.classList.add('on');
  await sleep(130);
  target.click();
}

async function show() {
  t0 = performance.now();
  say('c0');
  await until(CUES.solo); await tap('#go-solo');
  await until(CUES.start); await tap('#setup-start');

  // First turn: three fives, then four, then the General.
  await until(CUES.c1); say('c1');
  game.rig([5, 5, 2, 3, 5]);
  await sleep(200); await tap('#cup');
  await idle(); await sleep(350); await tap('#act-main');
  await idle();
  await until(CUES.c2); say('c2');
  await sleep(200);
  await tap('.die[data-i="0"]'); await sleep(260); await tap('.die[data-i="1"]'); await sleep(260); await tap('.die[data-i="4"]');
  game.rig([5, 1]);
  await until(CUES.c2 + 1800); await tap('#act-alt');
  await idle(); await until(CUES.c2 + 4300); await tap('.die[data-i="2"]');
  game.rig([5]);
  await until(CUES.c2 + 5000); await tap('#act-alt');
  await until(CUES.c3); say('c3');
  await idle(); await until(CUES.c3 + 1900); await tap('.box[data-box="general"]');
  await sleep(650); await tap('#act-main');

  // The house: a Seguida straight from the cup. The first queued number answers "ask for the bottom?" (no).
  game.rig([6, 1, 2, 3, 4, 5]);
  await until(CUES.c4); say('c4');
  await sleep(1200);
  while (!doc.querySelector('#act-main:not([hidden])') || game.busy()) await sleep(60);

  // Second turn: call the bottom. Ones on top are sixes underneath.
  await until(CUES.c5); say('c5');
  game.rig([1, 1, 1, 2, 6]);
  await until(CUES.c5 + 500); await tap('#cup');
  await idle(); await until(CUES.c5 + 2300); await tap('#act-alt');
  await idle(); await until(CUES.c5 + 4200); await tap('.box[data-box="sena"]');
  await sleep(650); await tap('#act-main');

  // A room filling up.
  await until(CUES.c6); say('c6');
  const person = (name, i) => ({ id: 'p' + i, name, host: i === 0, connected: true, seated: false, you: i === 0 });
  const settings = { bots: 0, baixo: true, generalWins: false };
  for (const n of [2, 3, 4, 5]) {
    game.lobby('BZ7K4Q', WORDS.people.slice(0, n).map(person), settings);
    await sleep(1250);
  }

  await until(CUES.end);
  el('end-line').textContent = WORDS.endLine;
  el('end-get').textContent = WORDS.endGet;
  el('end').classList.add('on');
}

async function card() {
  el('caption').textContent = WORDS.card[0];
  el('sub').textContent = WORDS.card[1];
  game.rig([6, 6, 6, 6, 6]);
  game.start('solo', [{ id: 'a', name: WORDS.you, kind: 'human' }, { id: 'b', name: 'Seu Zé', kind: 'bot' }], { baixo: false });
  // A card half filled, then a General de boca on the table, picked and ready to write.
  const s = game.state();
  Object.assign(s.seats[0].card, { as: 3, terno: 9, quina: 20, fu: 20, seguida: 35, sena: 24 });
  Object.assign(s.seats[1].card, { duque: 6, quadra: 12, quina: 15, fu: 25, quadrada: 40, as: 0 });
  doc.querySelector('#cup').click();
  await sleep(2600);
  game.pick('general');
}

frame.addEventListener('load', async () => {
  await document.fonts.ready;
  await frame.contentDocument.fonts.ready;
  game = frame.contentWindow.__bozo; doc = frame.contentDocument;
  // Signals capture.mjs that the stage is ready; it calls start() once its clock is in control.
  globalThis.stage = { start: () => (layout === 'card' ? card() : show()), sounds: () => game.sounds, t0: () => t0, offset: () => frame.contentWindow.performance.now() - performance.now() };
});
frame.src = `../../index.html?palco=1&lang=${lang}`;
