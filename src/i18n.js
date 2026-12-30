// Every word the player reads, in Brazilian Portuguese and English. The names of the boxes and of the
// combinations stay in Portuguese in both: they are the game's own words.

export const BOX_NAMES = {
  as: 'Ás', duque: 'Duque', terno: 'Terno', quadra: 'Quadra', quina: 'Quina', sena: 'Sena',
  fu: 'Fu', seguida: 'Seguida', quadrada: 'Quadrada', general: 'General',
};

const pt = {
  tagline: 'Cinco dados, um copo de couro e a cartela. O jogo de dados do boteco.',
  resume: 'Continuar a partida',
  playSolo: 'Jogar contra a casa',
  playMesa: 'Na mesma mesa',
  createRoom: 'Criar sala',
  joinRoom: 'Entrar numa sala',
  howTo: 'Como se joga',
  getApp: 'App Android',
  soundOn: 'Som ligado', soundOff: 'Som desligado',
  langBtn: 'English',
  affTitle: 'Apoie o Bozó de Boteco',
  affNote: 'Crie sua conta no Open Design por este link. É link de afiliado: o autor do jogo ganha comissão.',
  setupSolo: 'Contra a casa', setupMesa: 'Na mesma mesa',
  mesaHint: 'Um celular só, passando de mão em mão.',
  addPlayer: '+ Mais um na mesa',
  person: 'Pessoa', house: 'Casa',
  remove: 'Tirar {name} da mesa',
  seatName: 'Nome do jogador {n}',
  player: 'Jogador {n}', me: 'Você',
  fewerBots: 'Um a menos da casa', moreBots: 'Mais um da casa',
  back: 'Voltar', close: 'Fechar', cup: 'Copo', table: 'Mesa',
  die: 'Dado {n}', dieShows: 'Dado {n}: {v}', boxScratched: 'riscada',
  tableRules: 'Regras da mesa',
  optBaixo: 'Pedir baixo',
  optBaixoHint: 'No primeiro lance, antes de levantar o copo, dá para pedir os números de baixo dos dados.',
  optGeneral: 'General de boca ganha a partida',
  optGeneralHint: 'Cinco iguais no primeiro lance e acabou: quem fez leva a mesa.',
  optBots: 'Jogadores da casa',
  start: 'Começar', needPerson: 'Falta uma pessoa na mesa',
  yourName: 'Seu nome', roomCode: 'Código da sala',
  joinTitle: 'Entrar numa sala', hostTitle: 'Criar sala',
  joinGo: 'Entrar', hostGo: 'Abrir a sala',
  opening: 'Abrindo a sala…', joining: 'Entrando…',
  openInApp: 'Abrir no app',
  room: 'Sala', share: 'Convidar', copyLink: 'Copiar link', copied: 'Copiado!', copyFail: 'Não deu para copiar',
  roomHint: 'Mande o link ou dite o código. Cabem seis na mesa.',
  atTheTable: 'Na mesa',
  you: 'você', hostTag: 'dono', awayTag: 'saiu', watching: 'assistindo',
  startTable: 'Começar a partida',
  waitHost: 'Esperando {name} começar…',
  needTwo: 'Chame alguém ou ponha um jogador da casa.',
  inviteText: 'Vem jogar Bozó comigo: {link} (sala {code})',
  errEmpty: 'Digite o código da sala.',
  errLink: 'Esse link não tem código de sala.',
  errFormat: 'O código tem seis letras e números, como ABC234.',
  errLibrary: 'A parte de conexão não carregou. Recarregue e tente de novo.',
  errSignalHost: 'Não deu para abrir a sala: o servidor que junta os jogadores não respondeu. Confira a internet e tente de novo.',
  errSignal: 'Não deu para falar com o servidor que junta os jogadores. Confira a internet e tente de novo.',
  errNoRoom: 'Não tem sala aberta com esse código. Quem criou pode ter fechado, ou o link veio incompleto.',
  errUnreachable: 'Não deu para conectar com o dono da sala. Algumas redes bloqueiam conexão direta entre celulares. Tente outra rede, ou joguem na mesma mesa.',
  errFull: 'A sala está cheia: já são seis.',
  errVersion: 'Essa sala usa outra versão do jogo. Atualizem os dois lados.',
  errReplaced: 'Você entrou nessa sala por outra aba ou aparelho.',
  endHostLeft: 'O dono da sala saiu', endHostLeftText: 'A mesa fechou. Valeu pelo jogo!',
  endLost: 'A conexão caiu', endLostText: 'Não deu mais para falar com a sala. Confira a internet e entre de novo pelo mesmo link.',
  backToMenu: 'Voltar ao início',
  round: 'Rodada {n} de 10',
  scores: 'Placar', total: 'Total',
  cardOf: 'Cartela de {name}', cardYours: 'Sua cartela',
  turnOf: 'Vez de {name}', turnYours: 'Sua vez',
  passTo: 'Passe o celular para {name}',
  throwN: 'Lance {n} de 3',
  hintShake: 'Toque no copo para chacoalhar',
  hintCup: 'Levante o copo. Ou peça baixo antes de ver.',
  hintCupNoBaixo: 'Levante o copo',
  hintHold: 'Toque nos dados para segurar, ou marque uma casa',
  hintMark: 'Acabaram os lances. Marque ou risque uma casa.',
  thinking: '{name} está jogando…',
  waitingFor: 'Esperando {name}…',
  spectatingNext: 'Assistindo · você entra na próxima partida',
  shake: 'Chacoalhar',
  lift: 'Levantar o copo',
  askBaixo: 'Pedir baixo',
  again: 'Jogar de novo',
  againN: 'Jogar {n} de novo',
  pickBox: 'Escolha uma casa',
  markBox: 'Marcar {pts} em {box}',
  scratchBox: 'Riscar {box}',
  held: 'seguro',
  deBoca: 'de boca',
  bocaBanner: 'DE BOCA! +5',
  baixoBanner: 'POR BAIXO',
  scratched: '{name} riscou {box}',
  marked: '{name}: {pts} em {box}',
  menu: 'Menu', rules: 'Como se joga', leaveTable: 'Sair da mesa', leaveRoom: 'Sair da sala', closeRoom: 'Fechar a sala',
  leaveAsk: 'Sair mesmo?', leaveSolo: 'A partida fica guardada: dá para continuar depois.', leaveHost: 'Você é o dono da sala: se sair, a mesa fecha para todo mundo.', leaveGuest: 'A casa joga no seu lugar até você voltar pelo mesmo link.',
  stay: 'Ficar', leave: 'Sair',
  finalScore: 'Fim de jogo',
  wins: '{name} ganhou!', youWin: 'Você ganhou!', tie: 'Deu empate!',
  suddenWin: 'General de boca: acabou o jogo!',
  quipLoser: '{name} paga a próxima rodada.',
  quipTie: 'Ninguém paga: racha a conta.',
  quipSolo: 'A casa agradece a preferência.',
  playAgain: 'Jogar outra', backToRoom: 'Voltar para a sala',
  seeCards: 'Ver cartelas', shareResult: 'Compartilhar',
  shareText: '{line} no Bozó de Boteco 🎲 {scores}. Joga também: {link}',
  shareWon: 'Ganhei com {pts} pontos', sharePlayed: 'Fiz {pts} pontos',
  pts: 'pts',
  version: 'versão {v}',
  rulesBody: `
<p>Bozó se joga com <b>cinco dados</b> e um <b>copo</b>. Cada um tem uma cartela com dez casas. Ganha quem somar mais pontos quando todas as cartelas estiverem cheias.</p>
<h3>Sua vez</h3>
<ol>
<li>Chacoalhe o copo e vire na mesa. São até <b>três lances</b>.</li>
<li>Depois de cada lance, toque nos dados que quer <b>segurar</b> e jogue os outros de novo. Ou pare quando quiser.</li>
<li>Marque o resultado em <b>uma casa livre</b> da cartela. Se não servir para nada, <b>risque</b> uma casa: ela vale zero e não volta.</li>
</ol>
<h3>As casas</h3>
<table>
<tr><th>Ás, Duque, Terno, Quadra, Quina, Sena</th><td>soma dos dados com aquele número (três 5 na Quina = 15)</td></tr>
<tr><th>Fu</th><td>trinca e par · 20</td></tr>
<tr><th>Seguida</th><td>1-2-3-4-5 ou 2-3-4-5-6 · 30</td></tr>
<tr><th>Quadrada</th><td>quatro iguais · 40</td></tr>
<tr><th>General</th><td>cinco iguais · 50</td></tr>
</table>
<h3>De boca</h3>
<p>Fu, Seguida, Quadrada ou General feitos <b>no primeiro lance</b>, direto do copo, valem <b>5 pontos a mais</b>. Se a mesa combinar antes, quem marca um General de boca ganha a partida na hora.</p>
<h3>Pedir baixo</h3>
<p>No primeiro lance, <b>antes de levantar o copo</b>, você pode pedir baixo: valem os números da face de baixo dos dados (o 6 vira 1, o 5 vira 2, o 4 vira 3, e o contrário também). Pediu, não tem volta. É tradição de boteco e dá para desligar nas regras da mesa.</p>
<h3>Com os amigos</h3>
<p><b>Na mesma mesa:</b> um celular só, passando de mão em mão. <b>Sala:</b> quem cria manda o link ou dita o código, e cada um joga no seu celular. A conexão é direta entre os aparelhos. Se alguém sair no meio, a casa joga no lugar até a pessoa voltar.</p>`,
};

const en = {
  tagline: 'Five dice, a leather cup and a score card. The dice game of Brazilian bars.',
  resume: 'Resume game',
  playSolo: 'Play against the house',
  playMesa: 'Play on one phone',
  createRoom: 'Create room',
  joinRoom: 'Join a room',
  howTo: 'How to play',
  getApp: 'Android app',
  soundOn: 'Sound on', soundOff: 'Sound off',
  langBtn: 'Português',
  affTitle: 'Support Bozó de Boteco',
  affNote: 'Create your Open Design account through this link. It is an affiliate link: the author earns a commission.',
  setupSolo: 'Against the house', setupMesa: 'On one phone',
  mesaHint: 'One phone, passed from hand to hand.',
  addPlayer: '+ One more at the table',
  person: 'Person', house: 'House',
  remove: 'Remove {name} from the table',
  seatName: 'Name of player {n}',
  player: 'Player {n}', me: 'You',
  fewerBots: 'One house player fewer', moreBots: 'One more house player',
  back: 'Back', close: 'Close', cup: 'Cup', table: 'Table',
  die: 'Die {n}', dieShows: 'Die {n}: {v}', boxScratched: 'scratched',
  tableRules: 'Table rules',
  optBaixo: 'Pedir baixo (call the bottom)',
  optBaixoHint: 'On the first throw, before lifting the cup, you may call for the numbers underneath the dice.',
  optGeneral: 'General de boca wins the game',
  optGeneralHint: 'Five of a kind on the first throw ends the game on the spot.',
  optBots: 'House players',
  start: 'Start', needPerson: 'Someone has to play',
  yourName: 'Your name', roomCode: 'Room code',
  joinTitle: 'Join a room', hostTitle: 'Create room',
  joinGo: 'Join', hostGo: 'Open the room',
  opening: 'Opening the room…', joining: 'Joining…',
  openInApp: 'Open in the app',
  room: 'Room', share: 'Invite', copyLink: 'Copy link', copied: 'Copied!', copyFail: 'Could not copy',
  roomHint: 'Send the link or read out the code. Up to six people.',
  atTheTable: 'At the table',
  you: 'you', hostTag: 'host', awayTag: 'away', watching: 'watching',
  startTable: 'Start the game',
  waitHost: 'Waiting for {name} to start…',
  needTwo: 'Invite someone or add a house player.',
  inviteText: 'Come play Bozó with me: {link} (room {code})',
  errEmpty: 'Type the room code.',
  errLink: 'That link has no room code.',
  errFormat: 'The code is six letters and digits, like ABC234.',
  errLibrary: 'The connection library did not load. Reload and try again.',
  errSignalHost: 'Could not open the room: the matchmaking server did not answer. Check your connection and try again.',
  errSignal: 'Could not reach the matchmaking server. Check your connection and try again.',
  errNoRoom: 'No room is open under this code. The host may have closed it, or the link is incomplete.',
  errUnreachable: 'Could not connect to the host. Some networks block direct connections between phones. Try another network, or play on one phone.',
  errFull: 'The room is full: six people already.',
  errVersion: 'This room runs another version of the game. Update both sides.',
  errReplaced: 'You joined this room from another tab or device.',
  endHostLeft: 'The host left', endHostLeftText: 'The table is closed. Thanks for playing!',
  endLost: 'The connection dropped', endLostText: 'The room could not be reached any more. Check your connection and join again with the same link.',
  backToMenu: 'Back to the menu',
  round: 'Round {n} of 10',
  scores: 'Scores', total: 'Total',
  cardOf: "{name}'s card", cardYours: 'Your card',
  turnOf: "{name}'s turn", turnYours: 'Your turn',
  passTo: 'Pass the phone to {name}',
  throwN: 'Throw {n} of 3',
  hintShake: 'Tap the cup to shake',
  hintCup: 'Lift the cup. Or call the bottom before you look.',
  hintCupNoBaixo: 'Lift the cup',
  hintHold: 'Tap dice to keep them, or mark a box',
  hintMark: 'No throws left. Mark or scratch a box.',
  thinking: '{name} is playing…',
  waitingFor: 'Waiting for {name}…',
  spectatingNext: 'Watching · you join the next game',
  shake: 'Shake',
  lift: 'Lift the cup',
  askBaixo: 'Call the bottom',
  again: 'Throw again',
  againN: 'Throw {n} again',
  pickBox: 'Pick a box',
  markBox: 'Mark {pts} in {box}',
  scratchBox: 'Scratch {box}',
  held: 'kept',
  deBoca: 'de boca',
  bocaBanner: 'DE BOCA! +5',
  baixoBanner: 'BOTTOM FACES',
  scratched: '{name} scratched {box}',
  marked: '{name}: {pts} in {box}',
  menu: 'Menu', rules: 'How to play', leaveTable: 'Leave the table', leaveRoom: 'Leave the room', closeRoom: 'Close the room',
  leaveAsk: 'Leave?', leaveSolo: 'Your game is saved: you can resume it later.', leaveHost: 'You are the host: if you leave, the table closes for everyone.', leaveGuest: 'The house plays your seat until you come back through the same link.',
  stay: 'Stay', leave: 'Leave',
  finalScore: 'Game over',
  wins: '{name} won!', youWin: 'You won!', tie: "It's a tie!",
  suddenWin: 'General de boca: the game is over!',
  quipLoser: '{name} buys the next round.',
  quipTie: 'Nobody pays: split the bill.',
  quipSolo: 'The house thanks you for your business.',
  playAgain: 'Play again', backToRoom: 'Back to the room',
  seeCards: 'See the cards', shareResult: 'Share',
  shareText: '{line} at Bozó de Boteco 🎲 {scores}. Play too: {link}',
  shareWon: 'I won with {pts} points', sharePlayed: 'I scored {pts} points',
  pts: 'pts',
  version: 'version {v}',
  rulesBody: `
<p>Bozó is played with <b>five dice</b> and a <b>cup</b>. Everyone has a card with ten boxes. When every card is full, the highest total wins.</p>
<h3>Your turn</h3>
<ol>
<li>Shake the cup and turn it onto the table. You get up to <b>three throws</b>.</li>
<li>After each throw, tap the dice you want to <b>keep</b> and throw the rest again. Or stop whenever you like.</li>
<li>Write the result in <b>one open box</b> of your card. If it fits nowhere, <b>scratch</b> a box: it scores zero and stays closed.</li>
</ol>
<h3>The boxes</h3>
<table>
<tr><th>Ás, Duque, Terno, Quadra, Quina, Sena</th><td>ones to sixes: the sum of the dice showing that number (three 5s in Quina = 15)</td></tr>
<tr><th>Fu</th><td>three of a kind and a pair · 20</td></tr>
<tr><th>Seguida</th><td>1-2-3-4-5 or 2-3-4-5-6 · 30</td></tr>
<tr><th>Quadrada</th><td>four of a kind · 40</td></tr>
<tr><th>General</th><td>five of a kind · 50</td></tr>
</table>
<h3>De boca</h3>
<p>A Fu, Seguida, Quadrada or General made <b>on the first throw</b>, straight from the cup, is worth <b>5 more points</b>. If the table agrees beforehand, whoever marks a General de boca wins the game on the spot.</p>
<h3>Pedir baixo</h3>
<p>On the first throw, <b>before lifting the cup</b>, you may call the bottom: the faces underneath the dice count instead (6 becomes 1, 5 becomes 2, 4 becomes 3, and the other way round). Once called, there is no going back. It is a bar tradition and can be switched off in the table rules.</p>
<h3>With friends</h3>
<p><b>On one phone:</b> one phone, passed from hand to hand. <b>Room:</b> whoever creates it sends the link or reads out the code, and everyone plays on their own phone. Phones connect to each other directly. If someone drops out, the house plays their seat until they are back.</p>`,
};

const TABLES = { pt, en };
let current = 'pt';

export const lang = () => current;
export function setLang(l) { current = l === 'en' ? 'en' : 'pt'; document.documentElement.lang = current === 'pt' ? 'pt-BR' : 'en'; }
export const defaultLang = () => (/^pt\b/i.test(navigator.language || 'pt') ? 'pt' : 'en');

// 2 -> "2º" in Portuguese, "2nd" in English.
export const ordinal = n => (current === 'pt' ? n + 'º' : n + (['th', 'st', 'nd', 'rd'][n] || 'th'));

// t('markBox', { pts: 15, box: 'Quina' }): the text in the current language with {holes} filled.
export function t(key, vars) {
  const text = TABLES[current][key] ?? pt[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : '')) : text;
}
