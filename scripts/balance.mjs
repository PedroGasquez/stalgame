// Plays whole matches with the auto-player and prints how they went.
// Usage: npm run balance            seeds 1 to 20
//        npm run balance -- 21 40   any other range
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

if (isMainThread) await main();
else {
  const { playMatch } = await import(workerData);
  parentPort.on('message', (seed) => parentPort.postMessage(playMatch(seed)));
}

async function main() {
  const [first = 1, last = first + 19] = process.argv.slice(2).map(Number);
  if (!Number.isInteger(first) || !Number.isInteger(last) || last < first) {
    console.error('Uso: npm run balance -- [primeira semente] [última semente]');
    process.exit(1);
  }
  const started = performance.now();
  const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const results = await playAll(seeds, await bundle());
  print(results.sort((a, b) => a.seed - b.seed));
  console.log(`\n${seeds.length} partidas em ${((performance.now() - started) / 1000).toFixed(1)} s`);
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

/** Hands one seed at a time to each worker, at most one worker per core. */
function playAll(seeds, url) {
  const waiting = [...seeds];
  const results = [];
  const count = Math.min(availableParallelism(), seeds.length);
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

function print(results) {
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const row = (cells) => console.log(cells.map((c, i) => String(c).padStart(11)).join(' '));
  row(['semente', 'tempo', 'base', 'base 5 em', 'mortes', 'maior golpe', 'resultado']);
  for (const r of results) {
    const five = r.levelFiveAt === null ? '-' : `${Math.round(r.levelFiveAt)} s`;
    row([r.seed, clock(r.time), r.baseLevel, five, r.kills, r.maxHit, r.won ? 'vitória' : 'derrota']);
  }

  const fives = results.map((r) => r.levelFiveAt);
  const inTime = fives.filter((t) => t !== null && t >= 60 && t <= 120).length;
  const long = results.filter((r) => r.time > 480);
  const strong = long.filter((r) => r.maxHit > 1000).length;
  const wins = results.filter((r) => r.won).length;
  const share = Math.round((wins / results.length) * 100);
  console.log(`\nBase 5 entre 60 e 120 s: ${inTime} de ${results.length}`);
  console.log(`Maior golpe acima de 1000, em partidas de mais de 8 min: ${strong} de ${long.length}`);
  console.log(`Vitórias: ${wins} de ${results.length} (${share}%; meta de 20% a 60%)`);
}
