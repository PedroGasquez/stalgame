// Plays the built game in a real browser, on a PC screen and on a phone screen.
// Usage: npm run smoke   (or, with dist/ up to date: node scripts/smoke.mjs)
// Screenshots go to SMOKE_OUT, or to .smoke/ in the project.
// SMOKE_ONLY runs some parts only, so that several runs can share the work. The parts are pc,
// celular, vila-pc, vila-celular, itens-pc, itens-celular, baralho-pc, baralho-celular, fiapo-pc,
// fiapo-celular, normal, imagens, audio and fps, separated by commas.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { CARDS, CASTING, CLASSES, FORGE, ITEMS, KING, LEVELING, PUPPET, SCRAP, SLOT_PRICES } from '../src/sim/data.ts';
import { ECHO_NAMES, ITEM_NAMES, KING_NAME, PUPPET_NAME } from '../src/sim/names.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = path.resolve(process.env.SMOKE_OUT || path.join(root, '.smoke'));

/** Longest wait for anything to happen, in milliseconds. Software rendering is slow. */
const PATIENCE = Number(process.env.SMOKE_PATIENCE) || 15_000;
const PICTURES = /\.(png|webp)$/;
const HERO_SHEET = /(?:heroi|aprendiz|espadachim|mago|arqueiro)-(parado|correr|atacar)-[^/]*\.(?:png|webp)$/;
/** Cards ignore clicks for this long after appearing (GUARD_MS in hud.ts), with some slack. */
const CARD_GUARD = 400;

/** classes: the ones each device plays, in one match each. */
const DEVICES = [
  { name: 'pc', crowd: 300, classes: ['espadachim', 'arqueiro'], context: { viewport: { width: 1280, height: 720 } } },
  {
    name: 'celular',
    crowd: 150,
    classes: ['mago'],
    context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  },
];

/** XP that takes a hero from the first class level to another. */
const xpToClassLevel = (level) =>
  Array.from({ length: level - 1 }, (_, i) => Math.round(LEVELING.classXp * LEVELING.classGrowth ** i)).reduce((a, b) => a + b, 0);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

/**
 * Runs in the page before the game. Headless browsers never hide a tab, so this does
 * what they would: no frames while hidden, and the ones asked for arrive on return.
 */
function installPageControls() {
  let hidden = false;
  let frozen = false;
  const held = [];
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => (frozen ? held.push(callback) : request(callback));
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
  /** Holds the picture still, without the page noticing. */
  window.__congelar = (value) => {
    frozen = value;
    if (!frozen) for (const callback of held.splice(0)) request(callback);
  };
  window.__esconder = (value) => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
    window.__congelar(value);
  };
}

/**
 * Runs in the page before the game. Notes in __folhasDesenhadas every hero sheet that a draw
 * call really used, not only those that arrived.
 */
function watchHeroSheets(pattern) {
  const sheet = new RegExp(pattern);
  const names = new WeakMap();
  const drawn = (window.__folhasDesenhadas = new Set());
  const gl = WebGL2RenderingContext.prototype;
  for (const method of ['texImage2D', 'texSubImage2D']) {
    const original = gl[method];
    gl[method] = function (...args) {
      const name = args.at(-1)?.src?.match(sheet)?.[1];
      if (name) names.set(this.getParameter(this.TEXTURE_BINDING_2D), name);
      return original.apply(this, args);
    };
  }
  const draw = gl.drawElementsInstanced;
  gl.drawElementsInstanced = function (...args) {
    const name = names.get(this.getParameter(this.TEXTURE_BINDING_2D));
    if (name) drawn.add(name);
    return draw.apply(this, args);
  };
}

/** Pixels of the next frame, read before the browser takes them. Runs in the page. */
function readNextFrame() {
  return new Promise((resolve) =>
    requestAnimationFrame(() => {
      const canvas = document.querySelector('#game');
      const gl = canvas.getContext('webgl2');
      const { width, height } = canvas;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let translucent = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 255) translucent++;
      // How much of the middle, where the hero is, changed since the last call.
      const side = Math.round(height / 9);
      const left = Math.round((width - side) / 2);
      const bottom = Math.round((height - side) / 2);
      const middle = [];
      for (let y = bottom; y < bottom + side; y++) {
        middle.push(...pixels.subarray((y * width + left) * 4, (y * width + left + side) * 4));
      }
      const before = window.__meioAntes;
      window.__meioAntes = middle;
      const changed = before ? middle.filter((value, i) => Math.abs(value - before[i]) > 40).length / middle.length : 0;
      resolve({ translucent, changed });
    }),
  );
}

/** Opens a page and collects everything that goes wrong in it. */
async function openPage(browser, url, device, blocked) {
  const context = await browser.newContext(device.context);
  const page = await context.newPage();
  page.setDefaultTimeout(PATIENCE);
  const errors = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(`${message.text()} ${message.location().url}`.trim()));
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  if (blocked) await page.route(blocked, (route) => route.abort());
  await page.addInitScript(installPageControls);
  await page.addInitScript(watchHeroSheets, HERO_SHEET.source);
  // Several pages building their worlds at once take a while to load.
  await page.goto(url, { timeout: 4 * PATIENCE });
  return { context, page, errors };
}

async function play(browser, url, device) {
  const checks = [];
  const check = (what, ok, detail = '') => checks.push({ what, ok: Boolean(ok), detail });
  const { context, page, errors } = await openPage(browser, `${url}?teste&titulo`, device);
  const touch = device.context.hasTouch === true;
  const shot = (name) => page.screenshot({ path: path.join(out, `${device.name}-${name}.png`) });
  const read = (get) => page.evaluate(`(({ world, world: { player } }) => ${get})(window.__jogo)`);
  /** A picture of a moment that would be gone before the screenshot is ready. */
  const shotOfFrozen = async (name) => {
    await page.evaluate(() => window.__congelar(true));
    await shot(name);
    await page.evaluate(() => window.__congelar(false));
  };
  /**
   * Taps or clicks the middle of an element, whatever is on top of it. Playwright's own
   * click waits for several still frames first, which takes seconds without a GPU.
   */
  const press = async (selector) => {
    const [x, y] = await page.evaluate((s) => {
      const element = document.querySelector(s);
      // The middle, so that a button fixed at the edge of the window does not cover it.
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    }, selector);
    await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  };

  /** Waits for a screen and for the guard against early clicks. */
  const screen = async (name) => {
    await page.waitForSelector(`.overlay[data-screen="${name}"]:not([hidden])`);
    await sleep(CARD_GUARD);
  };
  /** Presses a button of the screen that is up. */
  const go = async (selector, next) => {
    await press(selector);
    if (next) await screen(next);
    else await page.waitForSelector('.overlay', { state: 'hidden' });
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('stalgame.save') ?? '{}'));
  /** The album as it is, also with the phone lying down. */
  const shotOfAlbum = async (name) => {
    await shot(name);
    if (!touch) return;
    const { width, height } = device.context.viewport;
    await page.setViewportSize({ width: height, height: width });
    await shot(`${name}-deitado`);
    await page.setViewportSize({ width, height });
  };

  try {
    /** Calls the Rei and takes the fight to its end. Jumps the waits of the match, not its rules. */
    const fightKing = async (classId) => {
      await page.evaluate((id) => {
        window.__jogo.callKing(id);
        Object.assign(window.__jogo.world.player, { hp: 9000, maxHp: 9000, baseXp: -1e9, classXp: -1e9 });
      }, classId);
      await page.waitForFunction(() => window.__jogo.world.kingStage === 'aviso');
      await page.waitForFunction(() => document.querySelector('.announce').textContent.includes('está chegando'));
      await shot('14-rei-aviso');
      await page.evaluate((at) => void (window.__jogo.world.time = at), KING.arriveAt - 0.3);
      await page.waitForSelector('.king-bar:not([hidden])');
      const bar = await page.textContent('.king-bar');
      check('o Rei chega, e a barra dele aparece', bar.includes(KING_NAME) && (await read("world.enemies.some((e) => e.kind === 'rei')")), bar.trim());
      // Near enough for him and his marks to be on the screen, also on a phone.
      await page.evaluate(() => {
        const { world } = window.__jogo;
        const king = world.enemies.find((e) => e.kind === 'rei');
        const north = king.pos.z > 0 ? -1 : 1;
        world.player.pos = { x: king.pos.x, z: king.pos.z + north * 6 };
      });
      await shot('15-rei');

      /**
       * Holds the picture on the first frame where the page says so. His moves are drawn by lot and last
       * long on a machine without a GPU, so every other one ends at once.
       */
      const holdWhen = async (condition) => {
        await page.waitForFunction(`(() => {
          const { world } = window.__jogo;
          if (world.king && world.king.move !== 'mira') world.king.left = 0;
          if (!(${condition})) return false;
          window.__congelar(true);
          return true;
        })()`);
      };
      // The lane of the charge on the ground, once it has been drawn.
      await holdWhen("world.king?.move === 'mira' && world.king.left < world.king.time / 2 && window.__jogo.dangers() > 0");
      await shot('16-rei-investida');
      const marks = await page.evaluate(() => window.__jogo.dangers());
      check('a investida é avisada no chão antes de sair', (await read('world.king.move')) === 'mira' && marks > 0, `${marks} marcas`);
      await page.evaluate(() => window.__congelar(false));
      await page.waitForSelector('.king-bar.dizzy');
      await page.evaluate(() => window.__congelar(true));
      await shot('17-rei-tonto');
      check('depois da investida ele fica tonto, e a barra diz', (await page.textContent('.king-state')) === 'Tonto!');

      // The last blow: the hero close enough to reach him, too far to take what falls.
      await page.evaluate(() => {
        const { world } = window.__jogo;
        const king = world.enemies.find((e) => e.kind === 'rei');
        king.hp = 1;
        world.enemies = [king];
        // Towards the middle of the arena, so never outside it.
        const out = Math.hypot(king.pos.x, king.pos.z);
        const [ux, uz] = out > 1 ? [-king.pos.x / out, -king.pos.z / out] : [0, 1];
        world.player.pos = { x: king.pos.x + ux * 2.8, z: king.pos.z + uz * 2.8 };
        window.__congelar(false);
      });
      await page.waitForFunction(() => window.__jogo.world.kingStage === 'derrotado');
      await page.waitForSelector('.king-bar', { state: 'hidden' });
      const after = await read('world.time');
      await page.waitForFunction((time) => window.__jogo.world.time > time + 1.4, after); // the doors burst
      await shotOfFrozen('18-rei-derrotado');
      check('o Rei cai, a barra some e uma carta fica no chão', await read("world.drops.some((d) => d.kind === 'carta')"));
    };

    await screen('title');
    await shot('0-titulo');
    check('a tela inicial aparece, com o mundo parado no tempo', (await read('world.time')) < 0.1);
    await go('[data-action="album"]', 'album');
    check('o álbum abre com todas as cartas por achar', (await page.locator('.tile.missing').count()) === Object.keys(CARDS).length);
    await shotOfAlbum('0-album-vazio');
    await go('[data-action="back"]', 'title');
    await go('[data-action="play"]');
    await page.waitForFunction(() => window.__jogo?.world.time > 0);
    await page.waitForFunction(() => window.__jogo.sprites.heroi.current);
    check('as folhas do herói carregam', true);
    await shot('1-inicio');

    // Walking, with the keyboard or with a finger on the left half of the screen.
    const from = await read('player.pos.x');
    const walk = () => page.waitForFunction((x) => window.__jogo.world.player.pos.x - x > 1, from);
    if (touch) {
      const client = await context.newCDPSession(page);
      const finger = (type, x) =>
        client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 640 }] });
      await finger('touchStart', 100);
      await finger('touchMove', 160);
      await walk();
      await shot('2-andando');
      await finger('touchEnd');
    } else {
      await page.keyboard.down('KeyD');
      await walk();
      await page.keyboard.up('KeyD');
    }
    await sleep(300); // time for the last step
    const stopped = await read('player.pos.x');
    await sleep(300);
    check('o herói anda para a direita e para ao soltar', (await read('player.pos.x')) === stopped);

    // A kill, and a number drawn on the canvas that holds nothing else. With a lot of life, because the
    // creatures that come first can be the strong ones.
    await page.evaluate(() => Object.assign(window.__jogo.world.player, { hp: 9000, maxHp: 9000 }));
    await page.evaluate(() => window.__jogo.spawn(12));
    await page.waitForFunction(() => {
      if (window.__jogo.world.stats.kills < 1) return false;
      const canvas = document.querySelector('canvas.numbers');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const visible = data.some((value, i) => i % 4 === 3 && value > 200);
      if (visible) window.__congelar(true); // before it fades
      return visible;
    });
    await shotOfFrozen('3-combate');
    check('uma criatura morre e aparece um número', true, `${await read('world.stats.kills')} mortes`);

    // A card and some sucata under the hero, picked up like any other.
    const life = await read('player.maxHp');
    await page.evaluate(() => {
      const { world } = window.__jogo;
      const item = (kind, value, card) => world.drops.push({ id: world.nextId++, kind, value, card, pos: { ...world.player.pos }, pulled: false });
      item('carta', 0, 'bulim');
      item('sucata', 5);
    });
    // Read and held still in the same frame: the card and the notices leave on their own, sooner
    // than a slow machine takes to answer.
    const found = await page.waitForFunction(() => {
      if (!document.querySelector('.found-card.show')) return null;
      window.__congelar(true);
      return {
        notices: [...document.querySelectorAll('.notices li')].map((line) => line.textContent),
        equipped: document.querySelectorAll('.status .equip-slot.filled').length,
        portrait: !!document.querySelector('.status .avatar svg'),
      };
    });
    const shown = await found.jsonValue();
    await shot('3b-carta');
    check(
      'a janela de status mostra o retrato e a carta encaixada, e o que foi pego vira aviso curto',
      shown.portrait && shown.equipped === 1 && shown.notices.some((line) => line.includes('Sucata')),
      JSON.stringify(shown),
    );
    const kept = await saved();
    check(
      'a carta achada aparece, encaixa e é guardada na hora, com a sucata',
      kept.album?.bulim >= 1 && kept.equipped.includes('bulim') && kept.sucata >= 5 && (await read('player.maxHp')) >= life + CARDS.bulim.effect.maxHp,
      JSON.stringify(kept),
    );
    await press('.found-close');
    await page.evaluate(() => window.__congelar(false));
    await page.waitForSelector('.found-card.show', { state: 'detached' });
    check('a carta achada some quando dispensada', true);

    /** Puts XP under the hero, who picks it up like any other. */
    const giveXp = (value) =>
      page.evaluate((amount) => {
        const { world } = window.__jogo;
        const pos = { ...world.player.pos };
        world.drops.push({ id: world.nextId++, kind: 'xp', pos, value: amount, pulled: false });
      }, value);
    const waitForCards = async () => {
      await page.waitForSelector('.overlay[data-screen="cards"]:not([hidden]) [data-card]');
      await sleep(CARD_GUARD);
    };

    /** Picks a card, with its number or with a tap, and waits until it is gone. */
    const pick = async (index) => {
      const cards = await page.evaluateHandle(() => window.__jogo.world.pending[0]);
      const shown = await page.$(`.overlay[data-screen="cards"] [data-card="${index}"]`);
      if (touch) await press(`[data-card="${index}"]`);
      else await page.keyboard.press(`Digit${index + 1}`);
      await page.waitForFunction((before) => window.__jogo.world.pending[0] !== before, cards);
      // Until the screen is drawn again, the next cards are not there to be picked.
      await page.waitForFunction((button) => !button.isConnected, shown);
    };

    // The third card of the Aprendiz is always Vigor: one more point and more life.
    await page.evaluate(() => void (window.__jogo.world.player.classXp = -1e9)); // base levels only
    await giveXp(await read('25 - player.baseXp'));
    await waitForCards();
    await shot('4-cartas');
    await pick(2);
    check('a escolha de nível funciona', (await read('player.stats.vigor')) === 2 && (await read('player.maxHp')) > 9000, 'Vigor 1 -> 2');

    /** Gives the XP that a class level asks for and answers the cards, the first of each but the class. */
    const reachClassLevel = async (level, classId) => {
      const have = await read('player.classLevel');
      await giveXp(xpToClassLevel(level) - xpToClassLevel(have));
      await waitForCards();
      // What is collected later must not bring new cards.
      await page.evaluate(() => Object.assign(window.__jogo.world.player, { baseXp: -1e9, classXp: -1e9 }));
      let cards = 0;
      for (; (await read('world.status')) === 'choosing'; cards++) {
        await waitForCards();
        const ids = await read('world.pending[0].map(({ id }) => id).join()');
        if (ids.startsWith('class:')) await shot(`5-classes-${classId}`);
        await pick(Math.max(0, ids.split(',').indexOf(`class:${classId}`)));
        if (ids.startsWith('class:')) await watchClassChange(classId);
      }
      return cards;
    };

    /** The scene holds the match and the cards, and a key or a touch ends it without doing anything else. */
    const watchClassChange = async (classId) => {
      await page.waitForSelector('#hud.celebrating', { state: 'attached' });
      const time = await read('world.time');
      const hidden = await page.isHidden('.overlay');
      await shotOfFrozen(`5b-troca-${classId}`);
      const offered = await read('world.pending[0].map(({ id }) => id).join()');
      if (touch) await page.touchscreen.tap(60, 400);
      else await page.keyboard.press('Digit1');
      await page.waitForSelector('#hud.celebrating', { state: 'detached' });
      check(
        `a cena da troca para ${classId} segura o jogo e pula sem escolher carta`,
        hidden && (await read('world.time')) === time && (await read('world.pending[0].map(({ id }) => id).join()')) === offered,
      );
    };

    /** From the first class level to both button skills of a class, and uses them. */
    const playClass = async (classId) => {
      const [first, second] = CLASSES[classId].buttons;
      // Class levels only, and enough life for the whole match.
      // A level short of the change, not nine: each choice on the way costs seconds without a GPU.
      const jump = (level) => page.evaluate((to) => void Object.assign(window.__jogo.world.player, { classLevel: to, classXp: 0 }), level);
      await page.evaluate(() => Object.assign(window.__jogo.world.player, { hp: 9000, maxHp: 9000, baseXp: -1e9 }));
      await jump(LEVELING.changeAtClassLevel - 2);
      const cards = await reachClassLevel(LEVELING.changeAtClassLevel, classId);
      const changed = await read(`player.classId === '${classId}' && '${first}' in player.skills && !('${second}' in player.skills)`);
      check(`no nível de classe 10 o herói vira ${classId}`, changed, `${cards} escolhas`);
      await jump(LEVELING.secondButtonAtClassLevel - 1);
      await reachClassLevel(LEVELING.secondButtonAtClassLevel, classId);

      await page.evaluate(() => window.__jogo.spawn(60));
      const reach = (skill) => page.waitForFunction((id) => window.__jogo.world.player.cooldowns[id] > 0, skill);
      await sleep(400); // the closest ones arrive
      for (const [slot, skill] of [first, second].entries()) {
        const ready = await page.waitForSelector(`[data-cast="${slot}"].ready`, { state: 'attached' });
        // Notes the preparation, which lasts too little to be asked about afterwards.
        await page.evaluate((id) => {
          window.__preparou = false;
          const watch = () => {
            if (window.__jogo.world.player.casting?.skill === id) {
              window.__preparou = true;
              window.__congelar(true);
            } else requestAnimationFrame(watch);
          };
          if (id) requestAnimationFrame(watch);
        }, CASTING.time[skill] > 0 ? skill : '');
        if (touch) await press(`[data-cast="${slot}"]`);
        else await page.keyboard.press(['KeyQ', 'KeyE'][slot]);
        if (CASTING.time[skill] > 0) {
          await page.waitForFunction(() => window.__preparou);
          await shot(`6-preparo-${skill}`);
          await page.evaluate(() => window.__congelar(false));
        }
        await reach(skill);
        await page.waitForFunction((button) => !button.classList.contains('ready'), ready);
      }
      await sleep(300);
      await shotOfFrozen(`6-${classId}`);
      check(`os dois botões do ${classId} soltam as skills`, true, `${first}, ${second}`);
    };
    await playClass(device.classes[0]);

    // Hiding the tab for a while: nothing moves, and only the player resumes.
    const before = await page.evaluate(() => {
      window.__esconder(true);
      return window.__jogo.world.time;
    });
    await sleep(800);
    const hidden = await read('world.time');
    await page.evaluate(() => window.__esconder(false));
    await sleep(600);
    const back = await read('world.time');
    check('o tempo não anda nem salta com a aba oculta', hidden === before && back === before, `${before.toFixed(2)} s -> ${back.toFixed(2)} s`);
    const paused = await page.isVisible('.overlay[data-screen="pause"]');
    check('ao voltar, o jogo continua pausado', paused);
    await shot('7-pausa');

    // Paused, nothing else moves: what changes in the middle of the screen is the hero.
    await page.evaluate(readNextFrame);
    const still = await page.evaluate(readNextFrame);
    await page.evaluate(() => void (window.__jogo.sprites.heroi.enabled = false));
    const asShape = await page.evaluate(readNextFrame);
    await page.evaluate(() => void (window.__jogo.sprites.heroi.enabled = true));
    const percent = (value) => `${(value * 100).toFixed(1)}%`;
    check('o herói na tela muda entre sprite e forma', still.changed === 0 && asShape.changed > 0.02, `${percent(still.changed)} -> ${percent(asShape.changed)}`);
    const sheets = await page.evaluate(() => [...window.__folhasDesenhadas].sort().join(', '));
    check('o herói é desenhado com as três folhas', sheets === 'atacar, correr, parado', sheets);

    const resumedAt = performance.now();
    await press('[data-action="resume"]');
    await page.waitForFunction((time) => window.__jogo.world.time > time, before);
    const gained = (await read('world.time')) - before;
    const real = (performance.now() - resumedAt) / 1000;
    check('Continuar retoma sem cobrar o tempo parado', gained <= real + 0.1, `+${gained.toFixed(2)} s`);

    const crowd = await read('world.enemies.length');
    await press('.test-panel button');
    await page.waitForFunction((n) => window.__jogo.world.enemies.length > n + 100, crowd);
    await page.waitForFunction(() => /^[1-9]\d* fps, \d+ criaturas$/.test(document.querySelector('.test-panel output').textContent));
    check('o botão de teste põe mais criaturas e o fps aparece', true, await page.textContent('.test-panel output'));
    await shot('8-teste');
    const bulim = '.test-panel button:nth-of-type(3)';
    await page.waitForFunction(() => window.__jogo.sprites.bulim.current);
    const { translucent } = await page.evaluate(readNextFrame);
    check('nenhum ponto da tela fica transparente com as sprites', translucent === 0, `${translucent} pontos`);
    const labels = [await page.textContent(bulim)];
    await shotOfFrozen('9-bulim-sprite');
    await press(bulim);
    await page.waitForFunction(() => !window.__jogo.sprites.bulim.current);
    labels.push(await page.textContent(bulim));
    check('o Bulim começa em sprite e o botão volta para a forma', labels.join() === 'Bulim: sprite,Bulim: forma', labels.join(', '));

    // The other classes of this device, each in a match of its own.
    for (const classId of device.classes.slice(1)) {
      await page.evaluate(() => void (window.__jogo.world.player.hp = 0));
      await page.waitForSelector('.overlay[data-screen="lost"]:not([hidden])');
      await sleep(CARD_GUARD);
      await press('[data-action="restart"]');
      await page.waitForFunction(() => window.__jogo.world.status === 'playing' && window.__jogo.world.player.classId === 'aprendiz');
      check('Jogar de novo começa com um Aprendiz', true);
      await playClass(classId);
    }

    // The end of a match, the album from there, and everything still there after closing the page.
    await page.evaluate(() => void (window.__jogo.world.player.hp = 0));
    await screen('lost');
    await shot('10-fim');
    await go('[data-action="album"]', 'album');
    const tile = '[data-tile="bulim"]';
    await shotOfAlbum('11-album');
    await go(`${tile} [data-remove]`, 'album');
    const removed = !(await saved()).equipped.includes('bulim');
    await go(`${tile} [data-equip]`, 'album');
    check('no álbum dá para tirar e encaixar', removed && (await saved()).equipped.includes('bulim'));
    await go('[data-action="back"]', 'lost');
    const keptBefore = await saved();
    await page.reload();
    await screen('title');
    const note = await page.textContent('.panel .note');
    await go('[data-action="play"]');
    await page.waitForFunction(() => window.__jogo?.world.time > 0);
    check(
      'depois de recarregar, a carta segue encaixada e a sucata continua',
      JSON.stringify(await saved()) === JSON.stringify(keptBefore) && (await read("player.cards.includes('bulim')")) && note.includes(String(keptBefore.sucata)),
      note.trim(),
    );

    // The Rei, in this match that counts for the ranking.
    await fightKing(device.classes[0]);

    // A match that ends goes to the ranking, which the title opens too.
    await page.evaluate(() => void (window.__jogo.world.player.hp = 0));
    await screen('lost');
    const beaten = await page.textContent('.panel .king-end');
    const crowned = await page.locator('.ranking tr.new .crown').count();
    check('o fim conta que o Rei caiu, e a linha ganha a coroa', beaten.includes(KING_NAME) && crowned === 1, beaten);
    const marked = await page.locator('.ranking tr.new').count();
    await shot('12-fim-ranking');
    check('no fim a linha da partida aparece em destaque no ranking', marked === 1 && (await saved()).runs.length >= 1);
    const runs = (await saved()).runs.length;
    await page.reload();
    await screen('title');
    await go('[data-action="ranking"]', 'ranking');
    const lines = await page.locator('.ranking tbody tr').count();
    await shot('13-ranking');
    if (touch) {
      const { width, height } = device.context.viewport;
      await page.setViewportSize({ width: height, height: width });
      await shot('13-ranking-deitado');
      await page.setViewportSize({ width, height });
    }
    check('o ranking abre pelo título, com o que ficou guardado', lines === Math.min(10, runs), `${lines} linhas`);
    check('a coroa continua no ranking depois de recarregar', (await page.locator('.ranking .crown[aria-label="Derrotou o Rei"]').count()) === 1);
    await go('[data-action="back"]', 'title');
  } catch (error) {
    check('roteiro completo', false, String(error.message).split('\n')[0]);
    await shot('erro').catch(() => {});
  }
  check('nenhum erro no console', errors.length === 0, errors.join(' | '));
  await context.close();
  return checks;
}

/** What the village starts with: enough to buy one of everything, and a first visit. */
const VILLAGE_SAVE = {
  version: 3,
  sucata: 2000,
  retalhos: 20,
  album: { bulim: 3, noveloDourado: 2 },
  equipped: [],
  weapons: { espadachim: 0, mago: 6, arqueiro: 0 },
  visits: 0,
};

/** From the title into the village: walk, talk, spend, reload, and out by the gate. */
async function village(browser, url, device) {
  const checks = [];
  const check = (what, ok, detail = '') => checks.push({ what, ok: Boolean(ok), detail });
  const { context, page, errors } = await openPage(browser, `${url}?teste&titulo`, device);
  const touch = device.context.hasTouch === true;
  const shot = (name) => page.screenshot({ path: path.join(out, `${device.name}-vila-${name}.png`) });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('stalgame.save') ?? '{}'));
  const tap = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  /** Waits for the guard against early clicks, then presses the middle of an element. */
  const press = async (selector) => {
    await page.waitForSelector(selector);
    await sleep(CARD_GUARD);
    const [x, y] = await page.evaluate((s) => {
      const element = document.querySelector(s);
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    }, selector);
    await tap(x, y);
  };
  const open = (name) => page.waitForSelector(`.v-layer[data-window="${name}"]:not([hidden])`);
  const closed = () => page.waitForSelector('.v-layer', { state: 'hidden' });
  /** Behind the curtain the places are traded: it is over when the curtain is gone too. */
  const arrive = async (screen) => {
    await page.waitForFunction((name) => window.__jogo?.screen === name, screen);
    await page.waitForFunction(() => !document.querySelector('.v-curtain.closed'));
    await sleep(CARD_GUARD);
  };
  const enter = async () => {
    await press('.overlay[data-screen="title"] [data-action="village"]');
    await arrive('village');
  };
  /** Beside someone, without the walk, then talking until the window of their service. */
  const serve = async (id, name) => {
    await page.evaluate((who) => window.__jogo.stand(who), id);
    await page.waitForFunction((who) => window.__jogo.village.near === who, id);
    await press('.v-talk');
    await open('conversa');
    const lines = [await page.textContent('.v-line')];
    while ((await page.locator('.v-actions [data-action="next"]').count()) > 0) {
      await press('.v-actions [data-action="next"]');
      lines.push(await page.textContent('.v-line'));
    }
    await shot(`conversa-${id}`);
    await press('.v-actions [data-action="serve"]');
    await open(name);
    return lines;
  };
  const roll = (value) => page.evaluate((n) => void (window.__jogo.roll = n), value);

  try {
    await page.evaluate((data) => localStorage.setItem('stalgame.save', JSON.stringify(data)), VILLAGE_SAVE);
    await page.reload();
    await page.waitForSelector('.overlay[data-screen="title"]');
    await enter();
    await shot('1-praca');
    const time = await page.evaluate(() => window.__jogo.world.time);
    await sleep(500);
    check(
      'o título leva à vila, e a partida fica parada',
      (await page.evaluate(() => window.__jogo.world.time)) === time && (await saved()).visits === 1,
    );

    // A touch on someone far walks the hero there and starts the talk.
    const spot = await page.waitForFunction(() => {
      const found = [];
      for (let y = 0; y < window.innerHeight; y += 8) {
        for (let x = 0; x < window.innerWidth; x += 8) if (window.__jogo.at(x, y) === 'fita') found.push([x, y]);
      }
      return found.length ? found[Math.floor(found.length / 2)] : null;
    }, null, { polling: 500 }).then((handle) => handle.jsonValue(), () => null);
    const from = await page.evaluate(() => ({ ...window.__jogo.village.pos }));
    if (spot) await tap(...spot);
    await open('conversa');
    const to = await page.evaluate(() => window.__jogo.village.pos);
    await shot('2-conversa');
    check(
      'tocar em quem está longe leva o herói até lá e abre a conversa',
      spot && Math.hypot(to.x - from.x, to.z - from.z) > 3 && (await page.textContent('.v-title')) === 'Vó Fita',
      await page.textContent('.v-line'),
    );
    await press('.v-close');
    await closed();

    const intro = await serve('dedal', 'forja');
    check('na primeira visita o Mestre Dedal explica a forja', intro.length >= 2, intro.join(' / '));
    await shot('3-forja');
    await roll(0);
    await press('.v-blow');
    await page.waitForSelector('.v-layer.striking');
    const spent = await saved();
    check(
      'a martelada já está guardada quando a cena começa',
      spent.weapons.espadachim === 1 && spent.sucata === VILLAGE_SAVE.sucata - FORGE.sucata[0],
    );
    await shot('4-martelando');
    if (touch) await page.touchscreen.tap(20, 200);
    else await page.keyboard.press('KeyQ');
    await page.waitForSelector('.v-outcome.success');
    await shot('5-sucesso');
    check('um toque ou tecla pula as marteladas, e o sucesso é contado', true, (await page.textContent('.v-outcome')).trim());
    await press('[data-action="again"]');
    await press('[data-class="mago"]');
    await roll(0.99);
    await shot('6-risco');
    const risk = await page.textContent('.v-risk');
    await press('.v-blow');
    await page.waitForSelector('.v-outcome.failure');
    await shot('7-falha');
    check('a falha avisada tira um nível, e não a arma', risk.includes('+5') && (await saved()).weapons.mago === 5, risk);
    await press('[data-action="again"]');
    await press('.v-close');
    await closed();

    await serve('alfinete', 'atelie');
    await press('[data-action="sew"]');
    await page.waitForFunction(() => document.querySelectorAll('.v-place.sewn').length === 3);
    await shot('8-atelie');
    check('Dona Alfinete costura o terceiro lugar', (await saved()).slots === 3);
    await press('.v-close');
    await closed();

    await serve('retros', 'banca');
    await shot('9-banca');
    const before = (await saved()).retalhos;
    await press('.v-all');
    await press('[data-action="confirm"]');
    await page.waitForSelector('.v-cards', { state: 'detached' });
    const traded = await saved();
    check(
      'Seu Retrós troca as cartas que sobram, depois de confirmar',
      traded.retalhos === before + 2 * SCRAP.common + SCRAP.golden && traded.album.bulim === 1 && traded.album.noveloDourado === 1,
      `${before} -> ${traded.retalhos} retalhos`,
    );
    await press('.v-close');
    await closed();

    const kept = await saved();
    await page.reload();
    await page.waitForSelector('.overlay[data-screen="title"]');
    await enter();
    const purse = await page.textContent('.v-purse');
    check(
      'depois de recarregar está tudo lá',
      kept.slots === 3 && kept.weapons.espadachim === 1 && kept.weapons.mago === 5 && purse.includes(String(kept.retalhos)) &&
        kept.sucata < VILLAGE_SAVE.sucata - SLOT_PRICES[0].sucata,
      purse.replace(/\s+/g, ' ').trim(),
    );

    await page.evaluate(() => window.__jogo.stand('portao'));
    await press('.v-talk');
    await arrive('match');
    await page.waitForFunction(() => window.__jogo.world.time > 0);
    await page.evaluate(() => void (window.__jogo.world.player.classId = 'espadachim'));
    await page.waitForSelector('.weapon-level:not([hidden])');
    await shot('10-partida');
    check(
      'o portão começa a partida, com a arma melhorada e três lugares',
      (await page.textContent('.weapon-level')) === '+1' && (await page.locator('.status .equip-slot').count()) === 3,
    );

    await page.evaluate(() => void (window.__jogo.world.player.hp = 0));
    await press('.overlay[data-screen="lost"] [data-action="village"]');
    await arrive('village');
    await press('.v-menu-button');
    await open('menu');
    await shot('11-menu');
    await press('[data-action="title"]');
    await arrive('match');
    await page.waitForSelector('.overlay[data-screen="title"]');
    check('do fim se volta à vila, e o menu da vila leva ao título', true);
  } catch (error) {
    check('roteiro completo', false, String(error.message).split('\n')[0]);
    await shot('erro').catch(() => {});
  }
  check('nenhum erro no console', errors.length === 0, errors.join(' | '));
  await context.close();
  return checks;
}

/**
 * A parcel falls, is picked up and one of its three items is put on; then another one, with every place
 * taken, says what it takes the place of. Short: the rest of the match is checked elsewhere.
 */
async function items(browser, url, device) {
  const checks = [];
  const check = (what, ok, detail = '') => checks.push({ what, ok: Boolean(ok), detail });
  const { context, page, errors } = await openPage(browser, `${url}?teste`, device);
  const touch = device.context.hasTouch === true;
  const shot = (name) => page.screenshot({ path: path.join(out, `${device.name}-itens-${name}.png`) });
  const press = async (selector) => {
    const [x, y] = await page.evaluate((s) => {
      const element = document.querySelector(s);
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    }, selector);
    await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  };
  const player = () => page.evaluate(() => window.__jogo.world.player);
  /** Drops a parcel, walks the hero onto it and waits for the choice. */
  const openParcel = async (name) => {
    await page.evaluate(() => window.__jogo.parcel());
    await page.waitForFunction(() => window.__jogo.world.drops.some((d) => d.kind === 'embrulho'));
    if (name) {
      // At the left edge, above the middle where the hero is, and short of the foot where the life of the Rei
      // goes. Measured and held in the same moment: it leaves by itself, and a slow frame is long.
      const note = await (await page.waitForFunction(() => {
        const element = document.querySelector('.notices .embrulho');
        if (!element) return false;
        window.__congelar(true);
        const box = element.getBoundingClientRect();
        return { right: box.right / window.innerWidth, bottom: box.bottom / window.innerHeight, wide: box.width, high: box.height };
      })).jsonValue();
      check(
        'o aviso do primeiro embrulho é pequeno e fica no canto',
        note.wide <= 300 && note.high <= 48 && note.bottom < 0.62 && (note.right < 0.45 || note.bottom < 0.4),
        JSON.stringify(note),
      );
      await shot(name);
      await page.evaluate(() => window.__congelar(false));
    }
    await page.evaluate(() => {
      const { world } = window.__jogo;
      world.player.pos = { ...world.drops.find((d) => d.kind === 'embrulho').pos };
    });
    await page.waitForSelector('.overlay.parcel:not([hidden])');
    await sleep(CARD_GUARD);
  };
  /** The three cards: whole inside the width of the screen, each with its drawing. */
  const offered = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.overlay.parcel .card.item')].map((card) => {
        const box = card.getBoundingClientRect();
        return {
          name: card.querySelector('strong').textContent,
          drawn: card.querySelector('.item-art svg') !== null,
          inside: box.left >= 0 && box.right <= window.innerWidth,
          trade: card.querySelector('.trade')?.textContent.trim() ?? '',
        };
      }),
    );
  /** Picks the first card and says which item it was. */
  const take = async () => {
    const { id, level } = await page.evaluate(() => {
      const [first] = window.__jogo.world.pending[0];
      return { id: first.id.split(':')[1], level: first.level };
    });
    await press('.overlay.parcel .card');
    await page.waitForSelector('.overlay', { state: 'hidden' });
    return { id, level };
  };
  const icons = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.worn-item')].map((icon) => {
        const box = icon.getBoundingClientRect();
        return { label: icon.getAttribute('aria-label'), seen: box.width > 8 && box.height > 8 && box.right <= window.innerWidth, bottom: box.bottom / window.innerHeight };
      }),
    );

  try {
    await page.waitForFunction(() => window.__jogo?.world.time > 0);
    // No level, so that only the parcels ask for a choice.
    await page.evaluate(() => Object.assign(window.__jogo.world.player, { hp: 1e5, maxHp: 1e5, baseXp: -1e9, classXp: -1e9 }));

    await openParcel('1-caiu');
    const first = await offered();
    check(
      'o embrulho cai, o herói o pega e abre a escolha de 3 itens desenhados, inteiros na tela',
      first.length === 3 && first.every((card) => card.drawn && card.inside),
      first.map((card) => card.name).join(', '),
    );
    await shot('2-escolha');
    const before = await player();
    const taken = await take();
    const after = await player();
    const { place, levels } = ITEMS[taken.id];
    const gained = levels[taken.level - 1].maxHp ?? 0;
    check(
      'o item escolhido fica no seu lugar e vale no mundo',
      after.items[place]?.id === taken.id && after.items[place].level === taken.level && after.maxHp - before.maxHp === gained,
      `${taken.id} nv. ${taken.level} em ${place}`,
    );
    const [icon, ...others] = await icons();
    check(
      'o ícone dele aparece na partida, longe do herói',
      icon?.seen && icon.bottom < 0.4 && !others.length && icon.label.startsWith(ITEM_NAMES[taken.id]),
      icon?.label,
    );
    await shot('3-icone');

    // Every place taken by an item at its last level: whatever comes takes the place of one.
    const worn = ['chapeuDeDedal', 'capaDeCortina', 'luvasDeForno', 'botasDeFeltro', 'botaoDaSorte'];
    await page.evaluate(
      (entries) => void (window.__jogo.world.player.items = Object.fromEntries(entries)),
      worn.map((id) => [ITEMS[id].place, { id, level: 3 }]),
    );
    await openParcel();
    const swaps = await offered();
    check(
      'um item que toma o lugar de outro diz qual sai',
      swaps.length === 3 && swaps.every((card) => /^Troca: .+ nv\. 3$/.test(card.trade)),
      swaps.map((card) => `${card.name} (${card.trade})`).join(', '),
    );
    await shot('4-troca');
    const swapped = await take();
    check('a troca é feita', (await player()).items[ITEMS[swapped.id].place].id === swapped.id);

    await press('.pause-button');
    await page.waitForSelector('.overlay[data-screen="pause"]:not([hidden])');
    await sleep(CARD_GUARD);
    const rows = await page.locator('.kit-row').allTextContents();
    check('a pausa mostra os 5 lugares com o que cada item faz', rows.length === 5 && rows.every((row) => !row.includes('Vazio')), rows.length);
    await page.evaluate(() => document.querySelector('.kit').scrollIntoView({ block: 'center' }));
    await shot('5-pausa');
  } catch (error) {
    check('roteiro completo', false, String(error.stack ?? error.message));
    await shot('erro').catch(() => {});
  }
  check('nenhum erro no console', errors.length === 0, errors.join(' | '));
  await context.close();
  return checks;
}

/** The page of a part of the torn deck: a match at once, a hero that cannot die, and what presses and measures. */
async function deck(browser, url, device, part) {
  const checks = [];
  const check = (what, ok, detail = '') => checks.push({ what, ok: Boolean(ok), detail });
  const { context, page, errors } = await openPage(browser, `${url}?teste`, device);
  // Longer than the rest: these wait for things that walk, leap and fall in the time of the match.
  page.setDefaultTimeout(3 * PATIENCE);
  const touch = device.context.hasTouch === true;
  const shot = (name) => page.screenshot({ path: path.join(out, `${device.name}-${part}-${name}.png`) });
  const press = async (selector) => {
    const [x, y] = await page.evaluate((s) => {
      const element = document.querySelector(s);
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    }, selector);
    await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  };
  /** Holds the picture on the first frame where the page says so. */
  const holdWhen = (condition) =>
    page.waitForFunction(`(() => { if (!(${condition})) return false; window.__congelar(true); return true; })()`);
  const go = () => page.evaluate(() => window.__congelar(false));
  /** Puts the hero on the first thing of this kind on the ground. */
  const stepOn = (kind) =>
    page.evaluate((k) => {
      const { world } = window.__jogo;
      world.player.pos = { ...world.drops.find((d) => d.kind === k).pos };
    }, kind);
  /**
   * The same picture at the four sizes of the design, standing and lying: what is new must be whole
   * on the screen, narrow or short, and at an edge, never over the middle where the hero is.
   */
  const atTheEdges = async (what, selector, widest) => {
    const home = device.context.viewport;
    const sizes = touch ? [home, { width: home.height, height: home.width }] : [home, { width: 900, height: 640 }];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await go();
      await sleep(400);
      await holdWhen(`window.innerWidth === ${size.width} && document.querySelector('${selector}')?.getBoundingClientRect().width > 0`);
      const seen = await page.evaluate((s) => {
        const b = document.querySelector(s).getBoundingClientRect();
        const { innerWidth: w, innerHeight: h } = window;
        const middle = b.left < w * 0.6 && b.right > w * 0.4 && b.top < h * 0.6 && b.bottom > h * 0.4;
        return { inside: b.left >= 0 && b.top >= 0 && b.right <= w && b.bottom <= h, middle, width: b.width, size: `${Math.round(b.width)}x${Math.round(b.height)}` };
      }, selector);
      check(`${what} fica inteiro na borda em ${size.width}x${size.height}`, seen.inside && !seen.middle && seen.width <= widest, seen.size);
      await shot(`${selector.slice(1)}-${size.width}x${size.height}`);
    }
    await page.setViewportSize(home);
    await go();
  };
  const run = async (script) => {
    try {
      await page.waitForFunction(() => window.__jogo?.world.time > 0);
      // No level, so that nothing asks for a choice, and only what the part calls.
      await page.evaluate(() => Object.assign(window.__jogo.world.player, { hp: 1e5, maxHp: 1e5, baseXp: -1e9, classXp: -1e9 }));
      await script();
    } catch (error) {
      check('roteiro completo', false, String(error.message).split('\n')[0]);
      await shot('erro').catch(() => {});
    }
    check('nenhum erro no console', errors.length === 0, errors.join(' | '));
    await context.close();
    return checks;
  };
  return { page, touch, check, shot, press, holdWhen, go, stepOn, atTheEdges, run };
}

/** The new creatures and rewards: a row of Valetes, a champion, the streak, the golden magnet and a lucky parcel. */
async function baralho(browser, url, device) {
  const { page, check, shot, press, holdWhen, go, stepOn, atTheEdges, run } = await deck(browser, url, device, 'baralho');
  return run(async () => {
    await page.evaluate(() => window.__jogo.row());
    await holdWhen("window.__jogo.world.enemies.some((e) => e.kind === 'valete' && e.phase === 'mira')");
    await shot('1-valetes');
    check('a fileira de Valetes marcha e mira com a linha no chão', true);
    await go();

    await page.evaluate(() => window.__jogo.champion('lebre'));
    await holdWhen("window.__jogo.world.enemies.some((e) => e.champion)");
    check('uma Lebre coroada chega', true);
    await go();
    await holdWhen("window.__jogo.world.enemies.some((e) => e.kind === 'lebre' && e.phase === 'salta')");
    await shot('2-campeao-salta');
    await go();
    await page.evaluate(() => {
      const { world } = window.__jogo;
      const champion = world.enemies.find((e) => e.champion);
      champion.hp = 1;
      world.enemies = [champion];
      world.player.pos = { x: champion.pos.x - 1.5, z: champion.pos.z };
    });
    await page.waitForFunction(() => !window.__jogo.world.enemies.some((e) => e.champion));
    check('o campeão cai numa chuva de XP e sucata', await page.evaluate(() => window.__jogo.world.drops.length >= 4));

    // One short of the first step: the next to fall reaches it.
    await page.evaluate(() => {
      const { world } = window.__jogo;
      Object.assign(world.streak, { count: 24, tier: 0, left: 1e3 });
      window.__jogo.spawn(8);
      for (const e of world.enemies) Object.assign(e, { hp: 1, calm: false, pos: { x: world.player.pos.x + 1, z: world.player.pos.z } });
    });
    await holdWhen("document.querySelector('.streak:not([hidden]) span')?.textContent");
    const streak = await page.textContent('.streak');
    check('a sequência conta na borda, com o nome do degrau', streak.includes('×') && /[A-Za-z]/.test(streak), streak.trim());
    await shot('3-sequencia');
    await page.evaluate(() => void (window.__jogo.world.streak.left = 1e3));
    await atTheEdges('o contador da sequência', '.streak', 130);

    await page.evaluate(() => {
      const { world } = window.__jogo;
      world.enemies = [];
      for (let i = 0; i < 40; i++) {
        const angle = (i / 40) * Math.PI * 2;
        const pos = { x: world.player.pos.x + Math.cos(angle) * 7, z: world.player.pos.z + Math.sin(angle) * 7 };
        world.drops.push({ id: world.nextId++, kind: 'xp', value: 1, pos, pulled: false });
      }
      window.__jogo.magnet();
    });
    await page.waitForFunction(() => window.__jogo.world.drops.some((d) => d.kind === 'imaDourado'));
    await shot('4-ima');
    await stepOn('imaDourado');
    await holdWhen("document.querySelector('.notices .ima')");
    await shot('5-ima-puxa');
    check('o ímã dourado puxa o XP do campo e avisa na borda', true);
    await go();
    await page.waitForFunction(() => !window.__jogo.world.drops.some((d) => d.kind === 'xp' && !d.pulled));

    // The bow lasts less than a slow machine takes to answer: the page itself notes that it shook.
    await page.evaluate(() => {
      new MutationObserver(() => {
        if (document.querySelector('.panel.opening')) window.__tremeu = true;
      }).observe(document.querySelector('#hud'), { subtree: true, attributes: true, attributeFilter: ['class'] });
      window.__jogo.lucky(2);
    });
    await page.waitForFunction(() => window.__jogo.world.drops.some((d) => d.kind === 'embrulho'));
    await shot('6-fita');
    await stepOn('embrulho');
    await page.waitForSelector('.overlay.lucky:not([hidden])');
    check('o embrulho de sorte treme antes de abrir', await page.evaluate(() => window.__tremeu === true));
    await press('.overlay .panel h2'); // a tap anywhere skips the wait
    await page.waitForSelector('.panel:not(.opening)');
    await sleep(CARD_GUARD);
    await shot('7-sorte');
    const offered = await page.locator('.overlay.lucky .card').count();
    await press('.overlay.lucky .card');
    await page.waitForFunction(() => document.querySelectorAll('.overlay.lucky .card').length === 2);
    await sleep(CARD_GUARD);
    await press('.overlay.lucky .card');
    await page.waitForSelector('.overlay', { state: 'hidden' });
    const worn = await page.locator('.worn-item').count();
    check('levam-se 2 dos 3 itens, um de cada vez', offered === 3 && worn === 2, `${offered} oferecidos, ${worn} vestidos`);
  });
}

/** Dona Fiapo from the warning to the end screen. */
async function fiapo(browser, url, device) {
  const { page, check, shot, press, holdWhen, go, atTheEdges, run } = await deck(browser, url, device, 'fiapo');
  return run(async () => {
    await page.evaluate(() => {
      window.__jogo.callPuppet('mago');
      Object.assign(window.__jogo.world.player, { hp: 9000, maxHp: 9000, baseXp: -1e9, classXp: -1e9 });
      // Her blows take a share of the life, whatever its size: a hero who stands still needs more of it.
      window.__alive = setInterval(() => void (window.__jogo.world.player.hp = 9000), 20);
    });
    await page.waitForFunction(() => window.__jogo.world.puppetStage === 'aviso');
    await page.waitForFunction(() => document.querySelector('.announce').textContent.includes('está chegando'));
    await shot('1-aviso');
    await page.evaluate((at) => void (window.__jogo.world.time = at), PUPPET.arriveAt - 0.3);
    await page.waitForSelector('.king-bar.puppet:not([hidden])');
    const bar = await page.textContent('.king-bar');
    check('Dona Fiapo desce, e a linha dela aparece no pé da tela', bar.includes(PUPPET_NAME), bar.trim());
    await page.evaluate(() => {
      const { world } = window.__jogo;
      const her = world.enemies.find((e) => e.kind === 'marionete');
      world.player.pos = { x: her.pos.x, z: her.pos.z + (her.pos.z > 0 ? -5 : 5) };
    });
    await shot('2-marionete');
    await atTheEdges('a linha de vida dela', '.king-bar', 440);

    // Her attacks are drawn by lot: the others end at once.
    const until = (move, more = 'true') =>
      holdWhen(`(() => {
        const { puppet } = window.__jogo.world;
        if (puppet && !['${move}', 'fios', 'sobe'].includes(puppet.move)) puppet.left = 0;
        return puppet?.move === '${move}' && ${more};
      })()`);
    await until('fios', 'window.__jogo.world.puppet.left < window.__jogo.world.puppet.time / 2');
    await shot('3-fios');
    check('os fios são marcados no chão antes de cortar', await page.evaluate(() => window.__jogo.world.puppet.threads.length >= 4));
    await go();
    await page.evaluate(() => void (window.__jogo.world.puppet.last = 'fios'));
    await until('sobe');
    await shot('4-puxada');
    await go();
    await page.waitForSelector('.king-bar.dizzy');
    await holdWhen('true');
    await shot('5-tonta');
    check('depois de cair ela fica tonta, e a linha diz', (await page.textContent('.king-state')) === 'Tonta!');
    await go();

    // The last blow: close enough to reach her, too far to take what falls.
    await page.evaluate(() => {
      const { world } = window.__jogo;
      const her = world.enemies.find((e) => e.kind === 'marionete');
      her.hp = 1;
      world.enemies = [her];
      const away = Math.hypot(her.pos.x, her.pos.z);
      const [ux, uz] = away > 1 ? [-her.pos.x / away, -her.pos.z / away] : [0, 1];
      world.player.pos = { x: her.pos.x + ux * 3, z: her.pos.z + uz * 3 };
    });
    await page.waitForFunction(() => window.__jogo.world.puppetStage === 'derrotada');
    await page.waitForSelector('.king-bar', { state: 'hidden' });
    await page.waitForFunction(() => !window.__jogo.world.puppetReward);
    await shot('6-derrotada');
    check('vencida, a linha some e o prêmio cai', await page.evaluate(() => window.__jogo.world.drops.some((d) => d.kind === 'sucata')));
    // Beaten, she comes back small, without the line at the foot of the screen.
    await page.evaluate(() => void (window.__jogo.world.returns.fiapoDesfiada = window.__jogo.world.time));
    await page.waitForFunction((name) => document.querySelector('.announce').textContent.includes(`${name} voltou`), ECHO_NAMES.fiapoDesfiada);
    await holdWhen("window.__jogo.world.enemies.some((e) => e.kind === 'fiapoDesfiada' && e.phase === 'salta')");
    await shot('6-de-volta');
    check('depois ela volta menor, e sem a linha de chefe', await page.evaluate(() => document.querySelector('.king-bar').hidden));
    await go();

    await page.evaluate(() => {
      clearInterval(window.__alive);
      window.__jogo.world.player.hp = 0;
    });
    await page.waitForSelector('.overlay[data-screen="lost"]:not([hidden])');
    await sleep(CARD_GUARD);
    await press('.overlay .panel h2'); // skips the count, if it is still running
    await page.waitForSelector('.panel:not(.counting)');
    const [time, shown] = await page.evaluate(() => [window.__jogo.world.time, document.querySelector('.panel dd').textContent]);
    const whole = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    check('o fim conta que Dona Fiapo caiu, com os números inteiros', shown === whole && (await page.textContent('.panel .king-end')).includes(PUPPET_NAME), shown);
    await shot('7-fim');
  });
}

/** Without ?teste the page must not expose the match nor show the test panel. */
async function checkNormalPage(browser, url) {
  const { context, page, errors } = await openPage(browser, url, DEVICES[0]);
  await page.waitForSelector('.overlay[data-screen="title"]');
  await sleep(CARD_GUARD);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => Number(document.querySelector('.clock strong')?.textContent.split(':')[1]) >= 1);
  const exposed = await page.evaluate(() => '__jogo' in window || document.querySelector('.test-panel') !== null);
  await context.close();
  return [{ what: 'sem ?teste o jogo começa no título, joga com Enter e não expõe nada', ok: !exposed && !errors.length, detail: errors.join(' | ') }];
}

/** Without the pictures the match goes on with the shapes, and only the browser complains. */
async function checkBlockedPictures(browser, url) {
  const { context, page, errors } = await openPage(browser, `${url}?teste`, DEVICES[0], PICTURES);
  await page.waitForFunction(() => window.__jogo?.world.time > 0);
  await page.evaluate(() => window.__jogo.spawn(30));
  const refused = () => new Set(errors.map((error) => error.match(/([\w-]+)-[^/-]{8}\.(png|webp)/)?.[1]).filter(Boolean));
  for (const end = performance.now() + PATIENCE; refused().size < 4 && performance.now() < end; ) await sleep(50);
  const time = await page.evaluate(() => window.__jogo.world.time);
  await page.waitForFunction((before) => window.__jogo.world.time > before + 1, time);
  const buttons = (await page.locator('.test-panel button').allTextContents()).slice(1, 3).join(', ');
  await page.screenshot({ path: path.join(out, 'pc-10-sem-imagens.png') });
  await context.close();
  const others = errors.filter((error) => !/\.(png|webp)\b/.test(error));
  return [
    { what: 'as imagens foram bloqueadas', ok: refused().size >= 4, detail: [...refused()].join(', ') },
    {
      what: 'o jogo segue com as formas, e o painel diz por quê',
      ok: buttons.split(', ').every((label) => label.endsWith('forma (sprite falhou)')),
      detail: buttons,
    },
    { what: 'o jogo não registra nenhum erro', ok: !others.length, detail: others.join(' | ') },
  ];
}

/** Draws every sound and theme without playing them, since nobody can listen here. */
async function checkAudio(browser, url) {
  const { context, page, errors } = await openPage(browser, `${url}?teste&titulo`, DEVICES[0]);
  await page.waitForFunction(() => window.__jogo);
  const measures = await page.evaluate(() => window.__jogo.measureSounds(100));
  const music = await page.evaluate(() => window.__jogo.measureMusic(100));
  await context.close();
  return { sounds: checkSounds(measures, errors), music: checkMusic(music, measures, errors) };
}

/** How loud and long each sound is. */
function checkSounds(measures, errors) {
  const single = measures.filter(({ name }) => name !== 'todos');
  const all = measures.find(({ name }) => name === 'todos');
  const list = (items) => items.map(({ name, peak, seconds }) => `${name} ${peak.toFixed(2)}/${seconds.toFixed(2)}s`).join(', ');
  const wrong = single.filter(({ peak, seconds, length }) => peak < 0.02 || peak > 0.9 || seconds > length + 0.1);
  return [
    { what: 'cada som se ouve, sem estourar e no tempo previsto (pico/duração)', ok: !wrong.length, detail: list(wrong.length ? wrong : single) },
    { what: 'todos juntos, no volume máximo, não estouram', ok: all.peak < 0.99, detail: `pico ${all.peak.toFixed(2)}` },
    { what: 'nenhum erro ao desenhar os sons', ok: !errors.length, detail: errors.join(' | ') },
  ];
}

/** How loud each theme is with every layer, and how its loop closes. */
function checkMusic(music, effects, errors) {
  const level = effects.find(({ name }) => name === 'nivel').peak;
  const loops = music.filter(({ seam }) => seam);
  const numbers = music.map(({ name, peak, rms }) => `${name} pico ${peak.toFixed(2)} média ${rms.toFixed(3)}`).join(', ');
  return [
    { what: `a música fica abaixo dos efeitos (subir de nível: pico ${level.toFixed(2)})`, ok: music.every(({ peak }) => peak > 0.03 && peak < level), detail: numbers },
    {
      what: 'os laços fecham sem buraco nem estalo',
      ok: loops.length === 5 && loops.every(({ seam, jump }) => seam.every((rms) => rms > 0.005) && jump[0] <= jump[1] * 1.2),
      detail: loops.map(({ name, seam, jump }) => `${name} ${seam.map((v) => v.toFixed(3)).join('/')} salto ${jump.map((v) => v.toFixed(3)).join('/')}`).join(', '),
    },
    { what: 'nenhum erro ao desenhar a música', ok: !errors.length, detail: errors.join(' | ') },
  ];
}

/** Average fps over a few seconds of combat with the given number of creatures. */
async function measureFps(browser, url, device) {
  const { context, page } = await openPage(browser, `${url}?teste`, device);
  await page.waitForFunction(() => window.__jogo?.world.time > 0);
  await page.evaluate(() => {
    const { player } = window.__jogo.world;
    Object.assign(player, { hp: 1e9, maxHp: 1e9, baseXp: -1e9, classXp: -1e9 }); // never dies nor levels up
  });
  const samples = [];
  for (let second = 0; second < 4; second++) {
    // Replaces the dead, so the crowd keeps its size.
    await page.evaluate((n) => window.__jogo.spawn(n - window.__jogo.world.enemies.length), device.crowd);
    await sleep(1000);
    if (second >= 2) samples.push(await page.evaluate(() => window.__jogo.fps()));
  }
  await context.close();
  return samples.reduce((sum, fps) => sum + fps, 0) / samples.length;
}

async function main() {
  const started = performance.now();
  const { chromium } = loadPlaywright();
  if (!existsSync(path.join(root, 'dist/index.html'))) {
    throw new Error('Falta o build. Rode "npm run smoke", que gera o build antes do teste.');
  }
  await mkdir(out, { recursive: true });

  const server = await preview({ root, logLevel: 'error', preview: { host: '127.0.0.1', port: 0, open: false } });
  let browser;
  let failures = 0;
  try {
    const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
    browser = await chromium.launch();
    const report = (title, checks) => {
      console.log(`\n${title}`);
      for (const { what, ok, detail } of checks) {
        if (!ok) failures++;
        console.log(`  ${ok ? 'ok    ' : 'FALHOU'} ${what}${detail ? ` (${detail})` : ''}`);
      }
    };
    const only = process.env.SMOKE_ONLY?.split(',').map((part) => part.trim());
    const wanted = (part) => !only || only.includes(part);
    const size = ({ context: { viewport } }) => `${viewport.width}x${viewport.height}`;
    // The two devices play at the same time, then the village and the items on both, and then the short checks.
    for (const [prefix, script] of [['', play], ['vila-', village], ['itens-', items], ['baralho-', baralho], ['fiapo-', fiapo]]) {
      const devices = DEVICES.filter(({ name }) => wanted(prefix + name));
      const done = await Promise.all(devices.map((device) => script(browser, url, device)));
      devices.forEach((device, i) => report(`${prefix}${device.name} ${size(device)}`, done[i]));
    }
    // A part that stops is a failure of its own, and the ones after it still run.
    const tried = async (part, check) => {
      if (!wanted(part)) return null;
      try {
        return await check(browser, url);
      } catch (error) {
        report(part, [{ what: 'roteiro completo', ok: false, detail: String(error.stack ?? error.message) }]);
        return null;
      }
    };
    // The page without pictures runs alone: beside the audio it does not get enough of the machine.
    const [normal, audio] = await Promise.all([tried('normal', checkNormalPage), tried('audio', checkAudio)]);
    const blocked = await tried('imagens', checkBlockedPictures);
    if (normal) report('página normal', normal);
    if (blocked) report('imagens bloqueadas', blocked);
    if (audio) {
      report('sons, desenhados fora de tempo real', audio.sounds);
      report('música, desenhada fora de tempo real', audio.music);
    }

    // One at a time, so that one page does not slow the other down.
    if (wanted('fps')) {
      console.log('\nfps (só referência: aqui pode não haver placa de vídeo; meça no aparelho real)');
      for (const device of DEVICES) {
        const fps = await measureFps(browser, url, device);
        console.log(`  ${device.name}: ${fps.toFixed(1)} fps com ${device.crowd} criaturas`);
      }
    }
  } finally {
    await browser?.close();
    await server.close();
  }
  console.log(`\nCapturas em ${out}`);
  console.log(`${failures ? `${failures} falha(s)` : 'Tudo certo'} em ${((performance.now() - started) / 1000).toFixed(0)} s`);
  return failures ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    // The whole stack: a wait that ran out says nothing without its line.
    console.error(error.stack ?? error.message);
    process.exit(1);
  },
);
