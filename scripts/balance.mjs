// Plays whole matches with the auto-player and prints how each class did.
// Usage: npm run balance                  the three classes, seeds 1 to 40
//        npm run balance -- 41 80         other seeds
//        npm run balance -- 1 20 mago     one class, with a line for each match
//        npm run balance -- 1 20 cartas=bulim,relojim     starting with cards equipped
//        npm run balance -- 1 20 itens=luvasDeForno:2,meiasGrossas  starting with items, and no parcels
//        npm run balance -- 1 20 embrulhos=nao   the parcels are left on the ground
//        npm run balance -- 1 20 armas=4 espacos=4 cartas=bulim,bulim,relojim,rei   with gear of the village
//        taskset -c 0,1 npm run balance          on two cores only
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const CLASSES = { espadachim: 'Espadachim', mago: 'Mago', arqueiro: 'Arqueiro' };
/** Goals of the design. */
/** Share of wins, by the level of the weapons. */
const WINS = { 0: [20, 30], 4: [45, 55], 10: [0, 90] };
const CLASS_TEN = [90, 180];
/** Of the matches that meet the Rei: share that beats him, and seconds of a won fight. */
const KING_WINS = [40, 80];
const KING_FIGHT = [30, 80];

if (isMainThread) await main();
else {
  const { playMatch } = await import(workerData);
  parentPort.on('message', ({ seed, classId, cards, gear, options }) =>
    parentPort.postMessage(playMatch(seed, classId, cards, gear, options)),
  );
}

async function main() {
  const all = process.argv.slice(2);
  const cards = all.find((arg) => arg.startsWith('cartas='))?.slice(7).split(',') ?? [];
  const option = (name) => all.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
  const level = Number(option('armas') ?? 0);
  const slots = Number(option('espacos') ?? Math.max(2, cards.length));
  const gear = { slots, weapons: { espadachim: level, mago: level, arqueiro: level } };
  // id or id:level, level 1 when absent. With items given, no parcel is taken unless embrulhos=sim.
  const items = (option('itens')?.split(',') ?? []).map((text) => {
    const [id, level = 1] = text.split(':');
    return { id, level: Number(level) };
  });
  const parcels = (option('embrulhos') ?? (items.length ? 'nao' : 'sim')) === 'sim';
  const options = { parcels, items };
  const args = all.filter((arg) => !arg.includes('='));
  const only = args.find((arg) => Number.isNaN(Number(arg)));
  const [first = 1, last = first + 39] = args.filter((arg) => arg !== only).map(Number);
  if (!Number.isInteger(first) || !Number.isInteger(last) || last < first || (only && !(only in CLASSES))) {
    console.error(`Uso: npm run balance -- [primeira semente] [última semente] [${Object.keys(CLASSES).join(' | ')}]`);
    process.exit(1);
  }
  const started = performance.now();
  const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const classes = only ? [only] : Object.keys(CLASSES);
  const matches = seeds.flatMap((seed) => classes.map((classId) => ({ seed, classId, cards, gear, options })));
  const results = await playAll(matches, await bundle());
  if (only) printMatches(results.sort((a, b) => a.seed - b.seed));
  printSummary(classes, results, WINS[level]);
  printGains(classes, results);
  const found = results.reduce((sum, r) => sum + r.cardsFound, 0);
  console.log(`\nCartas pegas por partida: ${(found / results.length).toFixed(2)}${cards.length ? `, começando com ${cards.join(', ')}` : ''}`);
  console.log(`Armas +${level}, ${slots} espaços de carta`);
  printParcels(results, parcels, items);
  console.log(`\n${matches.length} partidas, sementes ${first} a ${last}, em ${((performance.now() - started) / 1000).toFixed(1)} s`);
}

function printParcels(results, parcels, items) {
  if (items.length) console.log(`Começando com ${items.map((i) => `${i.id} nv. ${i.level}`).join(', ')}`);
  if (!parcels) return console.log('Sem embrulhos');
  const mean = (list, value) => (list.reduce((sum, r) => sum + value(r), 0) / Math.max(1, list.length)).toFixed(2);
  const won = results.filter((r) => r.won);
  const firsts = results.map((r) => r.firstParcelAt).filter((t) => t !== null).sort((a, b) => a - b);
  console.log(`Embrulhos por partida: ${mean(results, (r) => r.parcels)} caídos, ${mean(results, (r) => r.opened)} abertos`);
  if (won.length) {
    const counts = won.map((r) => r.parcels);
    console.log(`  nas vitórias: ${mean(won, (r) => r.parcels)} caídos (${Math.min(...counts)} a ${Math.max(...counts)}), ${mean(won, (r) => r.opened)} abertos`);
  }
  if (firsts.length) {
    console.log(`  o primeiro: ${[firsts[0], firsts[firsts.length >> 1], firsts.at(-1)].map(clock).join(' ')} (menor, do meio, maior); sem nenhum: ${results.length - firsts.length}`);
  }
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

/** No source should kill from more than half of the life in one blow. */
function printBlows(results) {
  const deaths = results.filter((r) => r.lastBlow);
  const big = deaths.filter((r) => r.lastBlow.share > 0.5);
  console.log(`\nDerrotas por um golpe só de mais de 50% da vida: ${big.length} de ${deaths.length}`);
  const sources = [...new Set(results.flatMap((r) => Object.keys(r.blows)))].sort();
  row(['fonte', 'maior golpe', 'derrotas', 'por golpe > 50%']);
  for (const source of sources) {
    row([
      source,
      `${Math.round(Math.max(...results.map((r) => r.blows[source] ?? 0)) * 100)}%`,
      deaths.filter((r) => r.lastBlow.source === source).length,
      big.filter((r) => r.lastBlow.source === source).length,
    ]);
  }
}

/** What a match leaves for the village: the economy is set by these. */
function printGains(classes, results) {
  console.log('\nO que cada partida rende:');
  row(['classe', 'sucata', 'vencendo', 'perdendo', 'cartas', 'douradas', 'do Rei']);
  for (const classId of classes) {
    const played = results.filter((r) => r.classId === classId);
    const mean = (list, value) => (list.length ? (list.reduce((sum, r) => sum + value(r), 0) / list.length).toFixed(2) : '-');
    row([
      CLASSES[classId],
      mean(played, (r) => r.sucata),
      mean(played.filter((r) => r.won), (r) => r.sucata),
      mean(played.filter((r) => !r.won), (r) => r.sucata),
      mean(played, (r) => r.found.length),
      mean(played, (r) => r.found.filter((card) => card.endsWith('Dourado')).length),
      mean(played, (r) => r.found.filter((card) => card === 'rei').length),
    ]);
  }
}

function printSummary(classes, results, wins) {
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
  console.log('\nDona Fiapo:');
  row(['classe', 'chegaram a ela', 'a derrotaram', 'luta vencida', 'duração do meio']);
  for (const classId of classes) {
    const played = results.filter((r) => r.classId === classId);
    const met = played.filter((r) => r.puppetMet);
    const beaten = met.filter((r) => r.puppetBeaten);
    const fights = beaten.map((r) => r.puppetFight).sort((a, b) => a - b);
    row([
      CLASSES[classId],
      `${met.length}/${played.length}`,
      `${beaten.length}/${met.length} (${met.length ? Math.round((beaten.length / met.length) * 100) : 0}%)`,
      fights.length ? [fights[0], fights.at(-1)].map((s) => Math.round(s)).join(' a ') + ' s' : '-',
      fights.length ? `${Math.round(fights[fights.length >> 1])} s` : '-',
    ]);
  }

  console.log('\nDerrotas (menor, do meio, maior):');
  for (const classId of classes) {
    const lost = results.filter((r) => r.classId === classId && !r.won).map((r) => r.time);
    console.log(`  ${CLASSES[classId]}: ${spread(lost)}; antes de 4:00: ${lost.filter((t) => t < 240).length} de ${lost.length}`);
  }

  printBlows(results);

  console.log('\nTempos: menor, do meio e maior. Metas:');
  console.log(`  derrota o Rei entre ${KING_WINS.join('% e ')}% das vezes que o encontra: ${beatenShares.every((s) => s >= KING_WINS[0] && s <= KING_WINS[1]) ? 'sim' : 'NÃO'}`);
  const fights = results.filter((r) => r.kingBeaten).map((r) => r.kingFight).sort((a, b) => a - b);
  const middle = fights[fights.length >> 1];
  const inRange = fights.filter((s) => s >= KING_FIGHT[0] && s <= KING_FIGHT[1]).length;
  console.log(`  luta vencida de ${KING_FIGHT.join(' a ')} s: ${inRange}/${fights.length}${fights.length ? `, a do meio com ${Math.round(middle)} s` : ''}`);
  if (wins) {
    console.log(`  vitórias entre ${wins.join('% e ')}% em cada classe: ${shares.every((s) => s >= wins[0] && s <= wins[1]) ? 'sim' : 'NÃO'}`);
  }
  if (classes.length > 1) {
    const gap = Math.max(...shares) - Math.min(...shares);
    console.log(`  no máximo 20 pontos entre as classes: ${gap <= 20 ? 'sim' : 'NÃO'} (${Math.round(gap)})`);
  }
}
