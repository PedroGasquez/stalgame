// Photographs the characters and writes their sprite sheets: a WebP and a JSON each.
// Usage: npm run sprites -- <folder of the models> [characters]
// The folder has aprendiz-animado.glb and bulim-pintado.glb, which stay out of the repository;
// the Novelo, the Relojim, the Rei, the outfits and the people of the village (moradores, and their
// portraits, retratos) are made in code, in bake/. Without names, everybody.
//   --out <folder>  default: src/assets
// How to read a sheet is described at the top of bake/layout.mjs, and what is in each one in
// bake/recipes.mjs.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const USAGE = 'Uso: npm run sprites -- <pasta dos modelos> [personagens] [--out <pasta>]';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: 'src/assets' } } });
const [models, ...asked] = positionals;
if (!models) {
  console.error(USAGE);
  process.exit(1);
}

/** Playwright is not a dependency of the game: a global installation will do. */
function loadPlaywright() {
  for (const base of [import.meta.url, path.join(process.execPath, '../../lib/node_modules/x.js')]) {
    try {
      return createRequire(base)('playwright');
    } catch {
      // Try the next place.
    }
  }
  throw new Error('Playwright não encontrado. Instale com: npm install -g playwright && playwright install chromium');
}

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'mpa',
  // The modules of the bake are plain and never change while it runs.
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  plugins: [
    {
      name: 'models',
      configureServer({ middlewares }) {
        middlewares.use('/models', async (request, response) => {
          try {
            response.end(await readFile(path.join(path.resolve(models), path.basename(request.url))));
          } catch {
            response.statusCode = 404;
            response.end();
          }
        });
      },
    },
  ],
});
await server.listen();

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  const open = async () => {
    await page.goto(`${server.resolvedUrls.local[0]}scripts/bake/page.html`);
    await page.waitForFunction('window.characters');
  };
  await open();
  const known = await page.evaluate('window.characters');
  const unknown = asked.filter((name) => !known.includes(name));
  if (unknown.length) throw new Error(`Não conheço: ${unknown.join(', ')}. Os personagens são: ${known.join(', ')}.`);
  await mkdir(path.resolve(root, values.out), { recursive: true });
  for (const name of asked.length ? asked : known) {
    await open(); // each character starts with clean memory
    await page.evaluate((who) => window.bake(who), name);
    for (let made; (made = await page.evaluate(() => window.nextSheet())); ) {
      const { file, sheet, width, height, webp } = made;
      const bytes = Buffer.from(webp, 'base64');
      const target = path.resolve(root, values.out, file);
      await writeFile(`${target}.webp`, bytes);
      if (sheet) await writeFile(`${target}.json`, `${JSON.stringify(sheet)}\n`);
      const about = sheet ? `${sheet.frames} quadros, ${sheet.unitsPerFrame} unidades por quadro, ` : '';
      console.log(`${file}: ${about}${width}x${height}, ${Math.round(bytes.length / 1024)} KB`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
