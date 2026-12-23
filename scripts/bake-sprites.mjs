// Photographs a GLB model in 8 directions and writes a sprite sheet: a PNG and a JSON.
// Usage: npm run sprites -- <model.glb> <name> [options]
//   --clip <animation>      plays an animation of the model; without it the model moves in code
//   --from, --to <seconds>  only this part of the clip, with both ends in the sheet. For one
//                           turn of a loop that repeats inside the clip, end a frame before it
//                           starts over
//   --motion walk|idle      movement made in code (default: walk). With --clip, idle holds the
//                           pose the clip has at --from and breathes
//   --yaw <degrees>         turns the model, counter-clockwise from above, until it faces +z
//   --height <units>        height of the model in the game, as it stands in the file
//   --frames <n>            columns of the sheet (default: 6)
//   --units-per-frame <n>   fixed scale. Sheets of one character must all have the same
//   --straighten <joint>:<degrees>  with --clip, leans the body above the joint back
//   --joint <name>          prints where a joint is in each frame, in game units
//   --petrol                paints the saturated blues of the texture in the game's petrol blue
//   --out <folder>          default: src/assets
// How to read a sheet is described at the top of bake/layout.mjs.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { cell, DIRECTIONS, FRAME, FRAMES } from './bake/layout.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const USAGE =
  'Uso: npm run sprites -- <modelo.glb> <nome> [--clip <animação>] [--from <s>] [--to <s>] [--motion walk|idle]\n' +
  '       [--yaw <graus>] [--height <unidades>] [--frames <n>] [--units-per-frame <n>] [--petrol]\n' +
  '       [--straighten <articulação>:<graus>] [--joint <articulação>] [--out <pasta>]';

function readOptions(args) {
  // parseArgs takes "--yaw -90" for two options.
  const joined = args.reduce((list, arg) => {
    if (/^-[\d.]/.test(arg) && /^--[\w-]+$/.test(list.at(-1) ?? '')) list.push(`${list.pop()}=${arg}`);
    else list.push(arg);
    return list;
  }, []);
  const text = { type: 'string' };
  let parsed;
  try {
    parsed = parseArgs({
      args: joined,
      allowPositionals: true,
      options: {
        clip: text, from: text, to: text, motion: text, yaw: text, height: text, frames: text,
        'units-per-frame': text, petrol: { type: 'boolean' }, out: text, straighten: text, joint: text,
      },
    });
  } catch (error) {
    throw new Error(`${error.message}\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  const [model, name] = positionals;
  if (positionals.length !== 2) throw new Error(USAGE);
  if (!/^[\w-]+$/.test(name)) throw new Error(`O nome "${name}" só pode ter letras sem acento, números, - e _.`);

  const number = (option, valid = () => true, rule = 'um número') => {
    if (values[option] === undefined) return undefined;
    const value = Number(values[option]);
    if (!values[option].trim() || !Number.isFinite(value) || !valid(value)) {
      throw new Error(`--${option} precisa ser ${rule}, e não "${values[option]}".`);
    }
    return value;
  };
  const positive = (option) => number(option, (value) => value > 0, 'um número maior que zero');
  const { clip, motion = clip === undefined ? 'walk' : undefined } = values;
  if (motion !== undefined && !['walk', 'idle'].includes(motion)) throw new Error('--motion é walk ou idle.');
  if (clip !== undefined && motion === 'walk') throw new Error('Com --clip, --motion só pode ser idle.');
  if (clip === undefined && (values.from ?? values.to) !== undefined) throw new Error('--from e --to precisam de --clip.');
  if (motion === 'idle' && values.to !== undefined) throw new Error('--motion idle usa uma pose só: use --from sem --to.');
  const [, joint, degrees] = values.straighten?.match(/^(\w+):(-?[\d.]+)$/) ?? [];
  if (values.straighten !== undefined && (!Number.isFinite(Number(degrees)) || clip === undefined)) {
    throw new Error('--straighten é <articulação>:<graus>, e precisa de --clip.');
  }
  return {
    model: path.resolve(model),
    name,
    out: path.resolve(values.out ?? path.join(root, 'src/assets')),
    // What the page needs.
    bake: {
      clip,
      motion,
      from: number('from'),
      to: number('to'),
      yaw: number('yaw') ?? 0,
      height: positive('height'),
      frames: number('frames', (n) => Number.isInteger(n) && n >= 1 && n <= 32, 'um inteiro de 1 a 32') ?? FRAMES,
      unitsPerFrame: positive('units-per-frame'),
      petrol: values.petrol ?? false,
      straighten: joint && { joint, degrees: Number(degrees) },
      joint: values.joint,
    },
  };
}

async function readModel(file) {
  const bytes = await readFile(file).catch((error) => {
    throw new Error(error.code === 'ENOENT' ? `O arquivo ${file} não existe.` : error.message);
  });
  if (bytes.toString('latin1', 0, 4) !== 'glTF') throw new Error(`${file} não é um GLB.`);
  return bytes;
}

function loadPlaywright() {
  try {
    return createRequire(import.meta.url)('playwright');
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    throw new Error(
      'O Playwright não está instalado. Instale fora do projeto com:\n' +
        '  npm install --global playwright && playwright install chromium\n' +
        'Se ainda assim ele não for encontrado, rode com NODE_PATH="$(npm root -g)".',
    );
  }
}

/** Runs the page that does the work, and returns the sheet and its pixels. */
async function bake(model, options) {
  const { chromium } = loadPlaywright();
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'mpa',
    optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch();
    const page = await browser.newPage();
    const problems = [];
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    page.on('pageerror', (error) => problems.push(String(error)));
    await page.route('**/model.glb', (route) => route.fulfill({ body: model, contentType: 'model/gltf-binary' }));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/bake/page.html`);
    const ready = await page.evaluate(() => 'bake' in window);
    const result = ready ? await page.evaluate((o) => window.bake(o), options) : {};
    if (result.error) throw new Error(result.error);
    // A texture that does not load, for example, only shows up in the console.
    if (problems.length || !ready) throw new Error(`A página falhou:\n${problems.join('\n')}`);
    return result;
  } finally {
    await browser?.close();
    await server.close();
  }
}

/**
 * RGBA bytes as a PNG. A canvas would do it, but it forgets the colour of transparent pixels,
 * which the sheet needs to have no halo.
 */
function encodePng(width, height, pixels) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8); // 8 bits, RGBA
  // Each line starts with its filter: 1 stores the difference to the pixel on the left.
  const line = width * 4;
  const lines = Buffer.alloc((line + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = y * (line + 1);
    lines[start] = 1;
    for (let i = 0; i < line; i++) lines[start + 1 + i] = pixels[y * line + i] - (i < 4 ? 0 : pixels[y * line + i - 4]);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', deflateSync(lines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  const { model, name, out, bake: options } = readOptions(process.argv.slice(2));
  const { sheet, pixels, notes } = await bake(await readModel(model), options);
  const width = cell(0, sheet.frames - 1, sheet.frames).x + FRAME;
  const height = DIRECTIONS * FRAME;
  await mkdir(out, { recursive: true });
  const file = path.join(out, name);
  await writeFile(`${file}.png`, encodePng(width, height, Buffer.from(pixels, 'base64')));
  await writeFile(`${file}.json`, `${JSON.stringify(sheet, null, 2)}\n`);
  for (const note of notes) console.log(note);
  console.log(`${file}.png (${width}x${height}) e .json, com ${sheet.unitsPerFrame} unidades por quadro.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
