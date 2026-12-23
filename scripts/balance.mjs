// Plays whole matches with the auto-player and prints how each class did.
// Usage: npm run balance                  the three classes, seeds 1 to 40
//        npm run balance -- 41 80         other seeds
//        npm run balance -- 1 20 mago     one class, with a line for each match
//        npm run balance -- 1 20 cartas=bulim,relojim     starting with cards equipped
//        taskset -c 0,1 npm run balance          on two cores only
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const CLASSES = { espadachim: 'Espadachim', mago: 'Mago', arqueiro: 'Arqueiro' };
/** Goals of the design. */
const WINS = [20, 60];
const CLASS_TEN = [90, 180];
/** Of the matches that meet the Rei: share that beats him, and seconds of a won fight. */
const KING_WINS = [40, 80];
const KING_FIGHT = [30, 80];

if (isMainThread) await main();
else {
  const { playMatch } = await import(workerData);
  parentPort.on('message', ({ seed, classId, cards }) => parentPort.postMessage(playMatch(seed, classId, cards)));
}

async function main() {
  const all = process.argv.slice(2);
  const cards = all.find((arg) => arg.startsWith('cartas='))?.slice(7).split(',') ?? [];
  const args = all.filter((arg) => !arg.startsWith('cartas='));
  const only = args.find((arg) => Number.isNaN(Number(arg)));
  const [first = 1, last = first + 39] = args.filter((arg) => arg !== only).map(Number);
  if (!Number.isInteger(first) || !Number.isInteger(last) || last < first || (only && !(only in CLASSES))) {
    console.error(`Uso: npm run balance -- [primeira semente] [última semente] [${Object.keys(CLASSES).join(' | ')}]`);
    process.exit(1);
  }
  const started = performance.now();
  const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const classes = only ? [only] : Object.keys(CLASSES);
  const matches = seeds.flatMap((seed) => classes.map((classId) => ({ seed, classId, cards })));
  const results = await playAll(matches, await bundle());
  if (only) printMatches(results.sort((a, b) => a.seed - b.seed));
  printSummary(classes, results);
  const found = results.reduce((sum, r) => sum + r.cardsFound, 0);
  console.log(`\nCartas pegas por partida: ${(found / results.length).toFixed(2)}${cards.length ? `, começando com ${cards.join(' e ')}` : ''}`);
  console.log(`\n${matches.length} partidas, sementes ${first} a ${last}, em ${((performance.now() - started) / 1000).toFixed(1)} s`);
}

/** The auto-player and the simulation as one module, in a URL the workers can import. */
async function bundle() {
  const { build } = await import('vite');
  const { output } = await build({
    configFile: false,
    logLevel: 'error',
    build: {
      ssr: fileURLToPath(new URL('./autoplayer.ts', import.meta.url)),
      write: false,
      rollupOptions: { output: { format: 'es' } },
    },
  });
  return `data:text/javascript;charset=utf-8,${encodeURIComponent(output[0].code)}`;
}

/** Hands one match at a time to each worker, at most one worker per core. */
function playAll(matches, url) {
  const waiting = [...matches];
  const results = [];
  const count = Math.min(availableParallelism(), matches.length);
  const play = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: url });
      const next = () => {
        if (waiting.length) worker.postMessage(waiting.shift());
        else resolve(worker.terminate());
      };
      worker.on('message', (result) => {
        results.push(result);
        next();
      });
      worker.on('error', reject);
      next();
    });
  return Promise.all(Array.from({ length: count }, play)).then(() => results);
}

function row(cells) {
  console.log(cells.map((cell, i) => (i ? String(cell).padStart(16) : String(cell).padEnd(11))).join(''));
}

function clock(s) {
  return s === null ? '-' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function printMatches(results) {
  row(['semente', 'tempo', 'base', 'classe', 'classe 10 em', 'classe 15 em', 'mortes', 'maior golpe', 'resultado']);
  for (const r of results) {
    const { seed, time, baseLevel, classLevel, classTenAt, classFifteenAt, kills, maxHit, won } = r;
    row([seed, clock(time), baseLevel, classLevel, clock(classTenAt), clock(classFifteenAt), kills, maxHit, won ? 'vitória' : 'derrota']);
  }
  console.log();
}

function printSummary(classes, results) {
  /** Smallest, middle and largest of the matches that got there. */
  const spread = (times) => {
    const known = times.filter((t) => t !== null).sort((a, b) => a - b);
    return known.length ? [known[0], known[known.length >> 1], known.at(-1)].map(clock).join(' ') : '-';
  };
  row(['classe', 'vitórias', 'tempo médio', 'classe 10 em', `${CLASS_TEN.join('-')} s`, 'classe 15 em', 'maior golpe']);
  const shares = classes.map((classId) => {
    const played = results.filter((r) => r.classId === classId);
    const wins = played.filter((r) => r.won).length;
    const share = (wins / played.length) * 100;
    const tens = played.map((r) => r.classTenAt).filter((t) => t !== null);
    const inTime = tens.filter((t) => t >= CLASS_TEN[0] && t <= CLASS_TEN[1]).length;
    row([
      CLASSES[classId],
      `${wins}/${played.length} (${Math.round(share)}%)`,
      clock(played.reduce((sum, r) => sum + r.time, 0) / played.length),
      spread(played.map((r) => r.classTenAt)),
      `${inTime}/${tens.length}`,
      spread(played.map((r) => r.classFifteenAt)),
      Math.max(...played.map((r) => r.maxHit)),
    ]);
    return share;
  });
  console.log('\nRei Guarda-Roupa:');
  row(['classe', 'chegaram a ele', 'o derrotaram', 'luta vencida', 'duração do meio']);
  const beatenShares = classes.map((classId) => {
    const met = results.filter((r) => r.classId === classId && r.kingMet);
    const beaten = met.filter((r) => r.kingBeaten);
    const share = met.length ? (beaten.length / met.length) * 100 : 0;
    const fights = beaten.map((r) => r.kingFight).sort((a, b) => a - b);
    const all = results.filter((r) => r.classId === classId).length;
    row([
      CLASSES[classId],
      `${met.length}/${all}`,
      `${beaten.length}/${met.length} (${Math.round(share)}%)`,
      fights.length ? [fights[0], fights.at(-1)].map((s) => Math.round(s)).join(' a ') + ' s' : '-',
      fights.length ? `${Math.round(fights[fights.length >> 1])} s` : '-',
    ]);
    return share;
  });
  console.log('\nTempos: menor, do meio e maior. Metas:');
  console.log(`  derrota o Rei entre ${KING_WINS.join('% e ')}% das vezes que o encontra: ${beatenShares.every((s) => s >= KING_WINS[0] && s <= KING_WINS[1]) ? 'sim' : 'NÃO'}`);
  const fights = results.filter((r) => r.kingBeaten).map((r) => r.kingFight).sort((a, b) => a - b);
  const middle = fights[fights.length >> 1];
  const inRange = fights.filter((s) => s >= KING_FIGHT[0] && s <= KING_FIGHT[1]).length;
  console.log(`  luta vencida de ${KING_FIGHT.join(' a ')} s: ${inRange}/${fights.length}${fights.length ? `, a do meio com ${Math.round(middle)} s` : ''}`);
  console.log(`  vitórias entre ${WINS.join('% e ')}% em cada classe: ${shares.every((s) => s >= WINS[0] && s <= WINS[1]) ? 'sim' : 'NÃO'}`);
  if (classes.length > 1) {
    const gap = Math.max(...shares) - Math.min(...shares);
    console.log(`  no máximo 20 pontos entre as classes: ${gap <= 20 ? 'sim' : 'NÃO'} (${Math.round(gap)})`);
  }
}
