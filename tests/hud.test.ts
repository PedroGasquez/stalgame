// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSave } from '../src/save';
import { CARDS, CLASSES, ENEMIES, KING, SKILLS, STREAK } from '../src/sim/data';
import { SKILL_NAMES } from '../src/sim/names';
import { KING_NAME, PUPPET_NAME, STREAK_NAMES } from '../src/sim/names';
import { baseXpToNext, choose, choose as applyPick, classXpToNext, gainXp } from '../src/sim/progression';
import type { ClassId, SkillId, World } from '../src/sim/types';
import { spawnEnemy } from '../src/sim/enemies';
import { dropParcel } from '../src/sim/items';
import { createWorld, step } from '../src/sim/world';
import { describeCard, hintCard } from '../src/view/cardtext';
import { COUNT_TIME, createHud, OPENING_TIME } from '../src/view/hud';

const on = { choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn() };
let root: HTMLElement;
let hud: ReturnType<typeof createHud>;
let w: World;

const cards = () => [...root.querySelectorAll<HTMLButtonElement>('.card')];
const overlay = () => root.querySelector<HTMLElement>('.overlay')!;
/** Base levels only: the cards are the attributes of the Aprendiz. */
const gainBaseLevels = (levels: number) => {
  w.player.classXp = -1e6;
  for (let i = 0; i < levels; i++) gainXp(w, baseXpToNext(w.player.baseLevel) - w.player.baseXp);
};
/** Up to the choice of class. */
const reachClassChoice = () => {
  w.player.baseXp = -1e6;
  w.player.classLevel = 9;
  gainXp(w, classXpToNext(9));
  hud.update(w, false);
};
const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

// One HUD for the whole page, as in the game.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  root = document.createElement('div');
  document.body.append(root);
  hud = createHud(root, on);
});
afterAll(() => void vi.useRealTimers());

beforeEach(() => {
  w = createWorld(1);
  hud.update(w, false);
  vi.clearAllMocks();
});

describe('cartões de escolha', () => {
  it('ignora clique e tecla logo depois de aparecer', () => {
    gainBaseLevels(1);
    hud.update(w, false);
    expect(cards()).toHaveLength(4);
    cards()[2].click();
    press('Digit3');
    expect(on.choose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(310);
    cards()[2].click();
    expect(on.choose.mock.calls).toEqual([[2]]);
  });

  it('um toque duplo escolhe uma vez só, mesmo antes do próximo quadro', () => {
    gainBaseLevels(2); // another choice is waiting behind the first
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    cards()[2].click();
    cards()[2].click();
    press('Digit4');
    expect(on.choose.mock.calls).toEqual([[2]]);
    // The next cards can be picked as usual once they have been seen.
    choose(w, 2);
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    press('Digit4');
    expect(on.choose.mock.calls).toEqual([[2], [3]]);
  });

  it('protege de novo quando chegam outros cartões', () => {
    gainBaseLevels(2);
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    choose(w, 0);
    hud.update(w, false);
    expect(cards()).toHaveLength(4);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
  });

  it('vitória com escolhas pendentes mostra o fim, não os cartões', () => {
    gainBaseLevels(1);
    w.status = 'won';
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    expect(cards()).toHaveLength(0);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
    expect(overlay().textContent).toContain('Jogar de novo');
  });

  it('com o jogo pausado os números não escolhem', () => {
    gainBaseLevels(1);
    hud.update(w, true);
    vi.advanceTimersByTime(310);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
    expect(overlay().textContent).toContain('Continuar');
  });
});

describe('escolha da classe', () => {
  const paths = () => [...root.querySelectorAll<HTMLButtonElement>('.path')];

  it('mostra as três classes com as skills de botão pelo nome', () => {
    reachClassChoice();
    expect(paths().map((card) => card.querySelector('strong')!.textContent)).toEqual(['Espadachim', 'Mago', 'Arqueiro']);
    (['espadachim', 'mago', 'arqueiro'] as const).forEach((classId, i) => {
      for (const skill of CLASSES[classId].buttons) expect(paths()[i].textContent).toContain(SKILL_NAMES[skill]);
    });
  });

  it('diz o que acontece com os pontos de Força em cada classe', () => {
    w.player.stats.forca = 5;
    reachClassChoice();
    const points = paths().map((card) => card.querySelector('.points')!.textContent);
    expect(points).toEqual([
      'Mantém 4 pontos de Força',
      '4 pontos de Força viram Mente',
      '4 pontos de Força viram Agilidade',
    ]);
  });

  it('com um ponto só, fala no singular', () => {
    w.player.stats.forca = 2;
    reachClassChoice();
    expect(paths()[1].querySelector('.points')!.textContent).toBe('1 ponto de Força vira Mente');
  });

  it.each([1, 2, 3])('a tecla %i escolhe a classe daquele cartão', (digit) => {
    reachClassChoice();
    vi.advanceTimersByTime(310);
    press(`Digit${digit}`);
    expect(on.choose.mock.calls).toEqual([[digit - 1]]);
  });

  it('em seguida anuncia a classe e oferece as duas automáticas, com texto', () => {
    reachClassChoice();
    choose(w, 0);
    hud.update(w, false);
    expect(overlay().textContent).toContain('Agora você é Espadachim!');
    expect(cards()).toHaveLength(2);
    for (const card of cards()) expect(card.querySelector('span')!.textContent).not.toBe('');
  });
});

describe('textos dos cartões', () => {
  const textOf = (id: string, kind: 'stat' | 'skill' | 'upgrade') => {
    w.pending = [[{ id, kind, label: id }]];
    w.pendingKinds = ['classLevel'];
    w.status = 'choosing';
    hud.update(w, false);
    return cards()[0].querySelector('span')!.textContent;
  };

  it.each(Object.keys(SKILLS) as SkillId[])('a melhoria de %s tem descrição em todos os níveis', (skill) => {
    for (let level = 1; level < 5; level++) {
      w.player.skills[skill] = level;
      const about = textOf(`upgrade:${skill}`, 'upgrade');
      expect(about).toMatch(/\d/);
      expect(about).not.toMatch(/NaN|undefined/);
    }
  });

  it('toda skill automática diz o que faz ao ser aprendida', () => {
    for (const { autos } of Object.values(CLASSES)) {
      for (const skill of autos) expect(textOf(`skill:${skill}`, 'skill')).toMatch(/\d/);
    }
  });

  it('a melhoria conta o ganho sobre o nível atual', () => {
    const { mult, multPerLevel } = SKILLS.pancada;
    w.player.skills.pancada = 3;
    const gain = Math.round((multPerLevel / (mult + multPerLevel * 2)) * 100);
    expect(textOf('upgrade:pancada', 'upgrade')).toContain(`+${gain}% de dano`);
  });

  it.each([
    ['aprendiz', 'forca'],
    ['espadachim', 'forca'],
    ['mago', 'mente'],
    ['arqueiro', 'agilidade'],
  ] as const)('para %s, %s é o atributo que bate mais forte', (classId, stat) => {
    w.player.classId = classId;
    expect(textOf(`stat:${stat}`, 'stat')).toMatch(/mais forte/i);
    if (stat !== 'agilidade') expect(textOf('stat:agilidade', 'stat')).not.toMatch(/forte/);
  });
});

describe('toque nos cartões', () => {
  const focusAfterLevelUp = (coarse: boolean) => {
    vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
    gainBaseLevels(1);
    hud.update(w, false);
    vi.unstubAllGlobals();
    return document.activeElement;
  };

  it('no toque o foco vai para o painel, sem cartão pré-selecionado', () => {
    expect(focusAfterLevelUp(true)).toBe(root.querySelector('.panel'));
  });

  it('no teclado o foco vai para o primeiro cartão', () => {
    expect(focusAfterLevelUp(false)).toBe(cards()[0]);
  });
});

describe('skills e opções', () => {
  const button = (slot: number) => root.querySelector<HTMLElement>(`[data-cast="${slot}"]`)!;
  const become = (classId: ClassId, ...known: SkillId[]) => {
    w.player.classId = classId;
    for (const skill of known) w.player.skills[skill] = 1;
    hud.update(w, false);
  };

  it('o Aprendiz vê os dois botões trancados, com o nível de classe de cada um', () => {
    expect([0, 1].map((slot) => button(slot).classList.contains('locked'))).toEqual([true, true]);
    expect([0, 1].map((slot) => button(slot).querySelector('.needs')!.textContent)).toEqual(['Classe 10', 'Classe 15']);
    expect(button(0).querySelector('.name')!.textContent).toBe('');
  });

  it.each(['espadachim', 'mago', 'arqueiro'] as const)('os botões seguem a classe %s', (classId) => {
    const [first, second] = CLASSES[classId].buttons;
    become(classId, first);
    expect([0, 1].map((slot) => button(slot).querySelector('.name')!.textContent)).toEqual([
      SKILL_NAMES[first],
      SKILL_NAMES[second],
    ]);
    expect(button(0).classList.contains('ready')).toBe(true);
    expect(button(1).classList.contains('locked')).toBe(true);
    expect(root.querySelector('.toast')!.textContent).toBe(`Nova skill: ${SKILL_NAMES[first]}`);
  });

  it('o botão mostra recarregando, com os segundos', () => {
    become('mago', 'chuvaDeBrasas');
    w.player.cooldowns.chuvaDeBrasas = 7.2;
    hud.update(w, false);
    expect(button(0).classList.contains('cooling')).toBe(true);
    expect(button(0).querySelector('b')!.textContent).toBe('8');
  });

  it.each([
    ['espadachim', 'muralha'],
    ['arqueiro', 'ventoAFavor'],
  ] as const)('com %s, o botão de %s conta o tempo do efeito e só depois a recarga', (classId, skill) => {
    become(classId, skill);
    w.player.cooldowns[skill] = 15.5;
    w.buffs[skill] = 3.4;
    hud.update(w, false);
    expect(button(1).classList.contains('active')).toBe(true);
    expect(button(1).querySelector('b')!.textContent).toBe('4');
    w.buffs[skill] = 0;
    hud.update(w, false);
    expect(button(1).classList.contains('cooling')).toBe(true);
    expect(button(1).querySelector('b')!.textContent).toBe('16');
  });

  it('uma partida nova volta a trancar os botões, sem aviso de skill', () => {
    become('arqueiro', 'tempestadeDeFlechas');
    hud.update(createWorld(2), false);
    expect(button(0).classList.contains('locked')).toBe(true);
    expect(root.querySelector('.toast')!.classList.contains('show')).toBe(false);
  });

  it('as opções valem mesmo sem armazenamento', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    hud.update(w, true);
    root.querySelector<HTMLInputElement>('input[name="fewerNumbers"]')!.click();
    expect(on.options).toHaveBeenLastCalledWith(expect.objectContaining({ fewerNumbers: true }));
    blocked.mockRestore();
  });
});

describe('tela inicial, álbum e carta achada', () => {
  // New handlers for each page: the HUDs of earlier tests still listen to the keys.
  const handlers = () => ({ choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn(), play: vi.fn() });
  let on: ReturnType<typeof handlers>;
  let page: HTMLElement;
  let screen: ReturnType<typeof createHud>;
  let save: ReturnType<typeof createSave>;
  const q = (selector: string) => page.querySelector<HTMLButtonElement>(selector)!;
  const tile = (card: string) => q(`[data-tile="${card}"]`);
  const shown = () => q('.overlay').hidden ? 'none' : q('.overlay').dataset.screen;
  /** Clicks once the guard against early clicks is over. */
  const click = (selector: string) => {
    vi.advanceTimersByTime(310);
    q(selector).click();
  };
  const frame = (celebrating = false) => screen.update(w, false, celebrating);

  beforeEach(() => {
    localStorage.clear();
    on = handlers();
    page = document.createElement('div');
    document.body.replaceChildren(page);
    save = createSave();
    screen = createHud(page, on, save);
  });

  it('começa na tela inicial e só Jogar entra na partida', () => {
    screen.title();
    frame();
    expect([shown(), screen.inMenu()]).toEqual(['title', true]);
    press('Escape');
    expect(on.pause).not.toHaveBeenCalled();
    click('[data-action="play"]');
    frame();
    expect([shown(), screen.inMenu(), on.play.mock.calls.length]).toEqual(['none', false, 1]);
  });

  it('o álbum mostra as que faltam em silhueta, com pista', () => {
    save.found('bulim', false);
    screen.title();
    frame();
    click('[data-action="album"]');
    expect(shown()).toBe('album');
    expect(page.querySelectorAll('.tile')).toHaveLength(14);
    expect(tile('bulim').textContent).toContain('+30 de vida máxima');
    expect(tile('bulim').textContent).toContain('×1');
    expect(tile('relojim').className).toContain('missing');
    expect(tile('relojim').textContent).toContain('depois de 3 min');
    expect(tile('relojim').querySelector('button')).toBeNull();
  });

  it('encaixa e tira, guardando, com o foco na mesma carta', () => {
    save.found('bulim', false);
    screen.title();
    frame();
    click('[data-action="album"]');
    click('[data-equip="bulim"]');
    expect(createSave().equipped).toEqual(['bulim']);
    expect(document.activeElement).toBe(q('[data-tile="bulim"] [data-remove]'));
    expect(q('.announce').textContent).toBe('Carta Bulim encaixada');
    click('.slot.filled');
    expect(createSave().equipped).toEqual([]);
  });

  it('com os dois espaços cheios não deixa encaixar outra', () => {
    for (const card of ['bulim', 'novelo', 'relojim'] as const) save.found(card, false);
    save.equip('bulim');
    save.equip('novelo');
    screen.title();
    frame();
    click('[data-action="album"]');
    expect(q('[data-equip="relojim"]').disabled).toBe(true);
  });

  it('Esc e Voltar saem do álbum para de onde se veio', () => {
    screen.title();
    frame();
    click('[data-action="album"]');
    press('Escape');
    expect(shown()).toBe('title');
    click('[data-action="play"]');
    w.status = 'lost';
    frame();
    click('[data-action="album"]');
    expect(shown()).toBe('album');
    click('[data-action="back"]');
    expect(shown()).toBe('lost');
    click('[data-action="restart"]');
    expect(on.restart).toHaveBeenCalledOnce();
  });

  it('avisa quando o navegador não guarda nada', () => {
    const blocked = createSave(() => {
      throw new Error('blocked');
    });
    const other = document.createElement('div');
    const hud = createHud(other, on, blocked);
    hud.title();
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    other.querySelector<HTMLButtonElement>('[data-action="album"]')!.click();
    expect(other.querySelector('.warning')!.textContent).toContain('até a página ser fechada');
  });

  it('a carta achada aparece por um instante, sem abrir tela', () => {
    frame();
    screen.found('bulim', true);
    frame();
    expect(q('.found-card').classList.contains('show')).toBe(true);
    expect(q('.found-card').textContent).toContain('Encaixada');
    expect(shown()).toBe('none');
    vi.advanceTimersByTime(1000);
    frame();
    expect(q('.found-card').classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(2000);
    frame();
    expect(q('.found-card').classList.contains('show')).toBe(false);
  });

  it('a carta achada pode ser dispensada, e a próxima espera a vez', () => {
    frame();
    screen.found('bulim', false);
    screen.found('novelo', false);
    frame();
    q('.found-close').click();
    frame();
    expect(q('.found-card').textContent).toContain('Carta Novelo');
    press('Escape');
    frame();
    expect(q('.found-card').classList.contains('show')).toBe(false);
    expect(on.pause).not.toHaveBeenCalled();
  });

  it('o tempo da carta não corre enquanto outra tela a cobre', () => {
    frame();
    screen.found('bulim', false);
    frame();
    screen.update(w, true);
    vi.advanceTimersByTime(5000);
    screen.update(w, true);
    frame();
    expect(q('.found-card').classList.contains('show')).toBe(true);
  });

  it('durante a cena da classe os cartões esperam, e depois têm a guarda', () => {
    gainBaseLevels(1);
    frame(true);
    vi.advanceTimersByTime(2000);
    press('Digit1');
    expect([shown(), on.choose.mock.calls.length]).toEqual(['none', 0]);
    expect(page.classList.contains('celebrating')).toBe(true);
    frame(false);
    press('Digit1');
    expect([shown(), on.choose.mock.calls.length]).toEqual(['cards', 0]);
  });

  it('as opções de som ficam guardadas', () => {
    screen.update(w, true);
    const volume = q('input[name="volume"]') as unknown as HTMLInputElement;
    volume.value = '30';
    volume.dispatchEvent(new Event('input', { bubbles: true }));
    q('input[name="sound"]').click();
    expect(on.options).toHaveBeenLastCalledWith(expect.objectContaining({ sound: false, volume: 30 }));
    const again = createHud(document.createElement('div'), on, save);
    expect(again).toBeDefined();
    expect(on.options).toHaveBeenLastCalledWith(expect.objectContaining({ sound: false, volume: 30 }));
  });
});

describe('ranking, janela de status e avisos', () => {
  const handlers = () => ({ choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn(), play: vi.fn() });
  let page: HTMLElement;
  let screen: ReturnType<typeof createHud>;
  let save: ReturnType<typeof createSave>;
  const q = (selector: string) => page.querySelector<HTMLElement>(selector)!;
  const click = (selector: string) => {
    vi.advanceTimersByTime(310);
    q(selector).click();
  };
  const run = (time: number) => ({ classId: 'mago' as const, time, kills: 1287, maxHit: 90, date: Date.UTC(2026, 11, 23, 12) });

  beforeEach(() => {
    localStorage.clear();
    page = document.createElement('div');
    document.body.replaceChildren(page);
    save = createSave();
    screen = createHud(page, handlers(), save);
  });

  it('o ranking abre pelo título, separa por classe e volta', () => {
    save.addRun(run(125));
    screen.title();
    screen.update(w, false);
    click('[data-action="ranking"]');
    expect(q('.ranking tbody').textContent).toContain('2:05');
    expect(q('.ranking tbody').textContent).toContain('1.287');
    click('[data-tab="arqueiro"]');
    expect(q('.panel .empty').textContent).toContain('Nenhuma partida');
    expect(q('[data-tab="arqueiro"]').getAttribute('aria-pressed')).toBe('true');
    click('[data-action="back"]');
    expect(q('.overlay').dataset.screen).toBe('title');
  });

  it('no fim destaca a linha nova e avisa o recorde', () => {
    screen.update(w, false);
    save.addRun(run(100));
    screen.result(save.addRun(run(200)));
    w.status = 'lost';
    screen.update(w, false);
    expect(q('.record').textContent).toBe('Novo recorde!');
    expect(q('tr.new .pos').textContent).toBe('1');
  });

  it('uma partida fora dos 10 aparece embaixo, sem posição', () => {
    screen.update(w, false);
    for (let i = 0; i < 10; i++) save.addRun(run(100 + i));
    screen.result(save.addRun(run(5)));
    w.status = 'lost';
    screen.update(w, false);
    expect(page.querySelectorAll('.ranking tbody tr')).toHaveLength(11);
    expect(q('tr.new.out .pos').textContent).toBe('–');
    expect(page.querySelector('.record')).toBeNull();
  });

  it('a janela mostra classe, porcentagens e cartas encaixadas', () => {
    w.player.baseXp = baseXpToNext(1) / 2;
    w.player.cards = ['bulim'];
    screen.update(w, false);
    expect(q('.class-name').textContent).toBe('Aprendiz');
    expect(q('.base em').textContent).toBe('50%');
    expect(page.querySelectorAll('.equip-slot.filled')).toHaveLength(1);
    expect(page.querySelectorAll('.equip-slot.empty')).toHaveLength(1);
  });

  it('avisos do mesmo tipo somam, e somem sozinhos', () => {
    screen.update(w, false);
    screen.events([{ type: 'pickup', kind: 'sucata', value: 2 }, { type: 'pickup', kind: 'xp', value: 9 }]);
    screen.events([{ type: 'pickup', kind: 'sucata', value: 3 }]);
    expect([...page.querySelectorAll('.notices li')].map((li) => li.textContent!.trim())).toEqual(['+5 Sucata']);
    vi.advanceTimersByTime(3000);
    screen.update(w, false);
    expect(page.querySelectorAll('.notices li')).toHaveLength(0);
  });

  it('o botão do título cala sons e música de uma vez', () => {
    screen.title();
    screen.update(w, false);
    click('.mute');
    expect(q('.mute').textContent).toBe('Som desligado');
    expect(JSON.parse(localStorage.getItem('stalgame.options')!)).toMatchObject({ sound: false, music: false });
  });
});

describe('o Rei na tela', () => {
  let page: HTMLElement;
  let screen: ReturnType<typeof createHud>;
  let save: ReturnType<typeof createSave>;
  const q = (selector: string) => page.querySelector<HTMLElement>(selector)!;
  const bar = () => q('.king-bar');
  const frame = () => screen.update(w, false);
  const run = (over: object = {}) => ({ classId: 'mago' as const, time: 600, kills: 9, maxHit: 9, date: 0, ...over });

  /** The fight, by hand: the rules belong to the sim. */
  const fight = (hp: number = ENEMIES.rei.hp) => {
    w.kingStage = 'luta';
    w.enemies.push({ id: 900, kind: 'rei', pos: { x: 3, z: 0 }, hp, maxHp: ENEMIES.rei.hp, timer: 0, contactTimer: 0, calm: false,
      champion: false, phase: 'anda', left: 0, time: 0, aim: { x: 0, z: 0 }, from: { x: 0, z: 0 }, row: 0, struck: false, bound: 0,
    });
    w.king = {
      enemyId: 900, move: 'anda', left: 1, time: 1, dir: { x: 0, z: 1 }, from: { x: 3, z: 0 }, rage: false,
      length: 15, last: null, charges: 0, struck: false, toThrow: 0, throwTimer: 0,
    };
  };

  beforeEach(() => {
    localStorage.clear();
    page = document.createElement('div');
    document.body.replaceChildren(page);
    save = createSave();
    screen = createHud(page, { choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn() }, save);
  });

  it('a barra aparece com o Rei, com a vida e a marca da metade, e some quando ele cai', () => {
    frame();
    expect(bar().hidden).toBe(true);
    w.kingStage = 'aviso';
    frame();
    expect(bar().hidden).toBe(true);
    fight(ENEMIES.rei.hp * 0.75);
    frame();
    expect(bar().hidden).toBe(false);
    expect(page.classList.contains('king-fight')).toBe(true);
    expect(bar().textContent).toContain(KING_NAME);
    expect(bar().style.getPropertyValue('--share')).toBe('0.75');
    expect(bar().style.getPropertyValue('--half')).toBe(String(KING.rage.at));
    expect(q('.king-life').getAttribute('aria-valuenow')).toBe('75');
    expect(q('.king-face svg')).toBeTruthy();
    w.kingStage = 'derrotado';
    w.king = null;
    w.enemies = [];
    frame();
    expect(bar().hidden).toBe(true);
    expect(page.classList.contains('king-fight')).toBe(false);
  });

  it('a barra diz quando ele está em fúria e quando está tonto', () => {
    fight();
    frame();
    expect([bar().className, q('.king-state').textContent]).toEqual(['king-bar', '']);
    w.king!.move = 'tonto';
    frame();
    expect([bar().classList.contains('dizzy'), q('.king-state').textContent]).toEqual([true, 'Tonto!']);
    w.king!.move = 'anda';
    w.king!.rage = true;
    frame();
    expect([bar().classList.contains('dizzy'), bar().classList.contains('rage'), q('.king-state').textContent]).toEqual([false, true, 'Em fúria']);
    screen.update(createWorld(2), false);
    expect([bar().hidden, bar().className]).toEqual([true, 'king-bar']);
  });

  it('o leitor de tela ouve o aviso, a chegada e a derrota uma vez cada', async () => {
    frame();
    const told: string[] = [];
    const watch = new MutationObserver((changes) => {
      for (const { target } of changes) if (target.textContent) told.push(target.textContent);
    });
    for (const live of page.querySelectorAll('[role="status"], [role="log"]')) watch.observe(live, { childList: true });
    screen.events([{ type: 'kingWarning', pos: { x: 9, z: 0 }, time: 10 }]);
    frame();
    frame();
    await Promise.resolve();
    screen.events([{ type: 'kingArrived', pos: { x: 9, z: 0 } }]);
    fight();
    frame();
    frame();
    await Promise.resolve();
    screen.events([{ type: 'kingDefeated', pos: { x: 9, z: 0 } }]);
    frame();
    await Promise.resolve();
    watch.disconnect();
    expect(told).toEqual([`O ${KING_NAME} está chegando`, `O ${KING_NAME} chegou`, 'Rei derrotado!']);
  });

  it.each([
    ['won', 'derrotado', `Você derrotou o ${KING_NAME}!`],
    ['lost', 'derrotado', `Você derrotou o ${KING_NAME}!`],
    ['won', 'luta', 'O Rei voltou para o sótão.'],
    ['lost', 'luta', null],
    ['lost', 'aviso', null],
    ['lost', 'esperando', null],
  ] as const)('no fim (%s, Rei %s) a frase é a certa', (status, stage, phrase) => {
    frame();
    w.status = status;
    w.kingStage = stage;
    frame();
    expect(page.querySelector('.king-end')?.textContent ?? null).toBe(phrase);
    if (!phrase) expect(q('.panel').textContent).not.toMatch(/Rei|para o sótão/);
  });

  it('a coroa do ranking tem texto para o leitor de tela', () => {
    save.addRun(run({ king: true }));
    save.addRun(run({ time: 100 }));
    screen.title();
    frame();
    vi.advanceTimersByTime(310);
    q('[data-action="ranking"]').click();
    const crowns = [...page.querySelectorAll('.ranking tbody tr')].map((row) => row.querySelector('.crown')?.getAttribute('aria-label') ?? null);
    expect(crowns).toEqual(['Derrotou o Rei', null]);
    expect(q('.crown').getAttribute('role')).toBe('img');
  });

  it('o álbum conta 14 cartas, e a do Rei diz onde procurar', () => {
    screen.title();
    frame();
    vi.advanceTimersByTime(310);
    q('[data-action="album"]').click();
    expect(q('.tally').textContent).toContain('0 de 14');
    const tile = q('[data-tile="rei"]');
    expect(tile.classList.contains('golden')).toBe(true);
    expect(tile.querySelector('.effect')!.textContent).toBe(`Às vezes cai do ${KING_NAME}, que chega aos 8 min.`);
    expect(describeCard('rei')).toBe('Recebe 12% menos dano');
  });
});

describe('texto das cartas', () => {
  it('diz de quantas em quantas mortes vem a vida, e "do dobro"', () => {
    const { lifeOnKill } = CARDS.bulimDourado.effect;
    const every = lifeOnKill! < 1 ? String(1 / lifeOnKill!) : 'cada criatura';
    expect(describeCard('bulimDourado')).toContain(every);
    expect(describeCard('relojimDourado')).toBe('O golpe crítico vale o triplo em vez do dobro');
  });
});

describe('a vila e o jogo', () => {
  const handlers = () => ({ choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), play: vi.fn(), village: vi.fn() });
  let on: ReturnType<typeof handlers>;
  let page: HTMLElement;
  let screen: ReturnType<typeof createHud>;
  let save: ReturnType<typeof createSave>;
  const q = <T extends HTMLElement = HTMLButtonElement>(selector: string) => page.querySelector<T>(selector)!;
  const shown = () => (q('.overlay').hidden ? 'none' : q('.overlay').dataset.screen);
  const click = (selector: string) => {
    vi.advanceTimersByTime(310);
    q(selector).click();
  };
  const build = (data: Record<string, unknown> = {}) => {
    localStorage.clear();
    localStorage.setItem('stalgame.save', JSON.stringify(data));
    on = handlers();
    page = document.createElement('div');
    document.body.replaceChildren(page);
    save = createSave();
    screen = createHud(page, on, save);
  };

  it('o título leva à vila', () => {
    build();
    screen.title();
    screen.update(w, false);
    click('[data-action="village"]');
    expect(on.village).toHaveBeenCalledOnce();
  });

  it('o fim da partida leva de volta à vila, e Jogar de novo segue direto', () => {
    build();
    w.status = 'lost';
    screen.update(w, false);
    click('[data-action="village"]');
    expect(on.village).toHaveBeenCalledOnce();
    expect(on.restart).not.toHaveBeenCalled();
  });

  it('na vila a tela fica livre, e Esc não pausa a partida', () => {
    build();
    screen.title();
    screen.update(w, false);
    screen.enterVillage();
    expect([shown(), page.classList.contains('in-village'), screen.inMenu()]).toEqual(['none', true, false]);
    press('Escape');
    expect(on.pause).not.toHaveBeenCalled();
    screen.leaveVillage();
    expect(page.classList.contains('in-village')).toBe(false);
  });

  it.each(['album', 'ranking', 'options'] as const)('%s abre por cima da vila e volta com o botão ou Esc', (name) => {
    build();
    screen.update(w, false);
    screen.enterVillage();
    const closed = vi.fn();
    screen.open(name, closed);
    expect(shown()).toBe(name);
    click('[data-action="back"]');
    expect([shown(), closed.mock.calls.length]).toEqual(['none', 1]);
    screen.open(name, closed);
    vi.advanceTimersByTime(310);
    press('Escape');
    expect([shown(), closed.mock.calls.length]).toEqual(['none', 2]);
    expect(on.pause).not.toHaveBeenCalled();
  });

  it('o álbum mostra os lugares costurados, e os outros trancados', () => {
    build({ slots: 3, album: { bulim: 3 }, equipped: ['bulim', 'bulim'] });
    screen.title();
    screen.update(w, false);
    click('[data-action="album"]');
    expect(page.querySelectorAll('.slot')).toHaveLength(4);
    expect(page.querySelectorAll('.slot.locked')).toHaveLength(1);
    click('[data-tile="bulim"] [data-equip]');
    expect(save.equipped).toHaveLength(3);
  });

  it('o título mostra os retalhos guardados, se houver', () => {
    build({ retalhos: 7, sucata: 12 });
    screen.title();
    screen.update(w, false);
    expect(q('.note').textContent).toBe('Sucata guardada: 12 · Retalhos: 7');
  });

  it('na partida o nome ganha o nível da arma, e a janela e a pausa mostram 4 lugares', () => {
    build();
    const armed = createWorld(1, ['bulim'], { slots: 4, weapons: { espadachim: 7, mago: 0, arqueiro: 0 } });
    screen.update(armed, false);
    expect(q<HTMLElement>('.weapon-level').hidden).toBe(true);
    armed.player.classId = 'espadachim';
    screen.update(armed, false);
    expect(q<HTMLElement>('.weapon-level').textContent).toBe('+7');
    expect(page.querySelectorAll('.status .equip-slot')).toHaveLength(4);
    screen.update(armed, true);
    expect(page.querySelectorAll('.panel .equip-slot')).toHaveLength(4);
  });
});

describe('o baralho rasgado na tela', () => {
  let page: HTMLElement;
  let screen: ReturnType<typeof createHud>;
  let save: ReturnType<typeof createSave>;
  const chosen = vi.fn();
  const q = <T extends HTMLElement = HTMLElement>(selector: string) => page.querySelector<T>(selector)!;
  const frame = () => screen.update(w, false);
  const pos = { x: 0, z: 0 };
  const key = (code: string) => {
    const event = new KeyboardEvent('keydown', { code, cancelable: true });
    window.dispatchEvent(event);
    return event;
  };
  const run = (over: object = {}) => ({ classId: 'mago' as const, time: 100, kills: 40, maxHit: 90, date: 0, ...over });

  beforeEach(() => {
    localStorage.clear();
    chosen.mockClear();
    page = document.createElement('div');
    document.body.replaceChildren(page);
    save = createSave();
    screen = createHud(page, { choose: chosen, restart: vi.fn(), pause: vi.fn(), options: vi.fn() }, save);
  });

  it('a linha no pé da tela mostra Dona Fiapo, com nome, vida e humor, e volta a ser do Rei', () => {
    w.puppetStage = 'luta';
    const body = spawnEnemy(w, 'marionete', { x: 3, z: 0 });
    body.hp = body.maxHp / 4;
    w.puppet = {
      enemyId: body.id, move: 'tonta', left: 1, time: 1, dir: pos, from: pos, target: pos,
      threads: [], rage: false, last: null, again: 0, bound: [], boundLeft: 0,
    };
    frame();
    const bar = q('.king-bar');
    expect([bar.hidden, bar.classList.contains('puppet'), bar.classList.contains('dizzy')]).toEqual([false, true, true]);
    expect(bar.textContent).toContain(PUPPET_NAME);
    expect(bar.textContent).toContain('Tonta!');
    expect(bar.style.getPropertyValue('--share')).toBe('0.25');
    expect(bar.querySelector('.king-face svg')).not.toBeNull();

    w.puppetStage = 'derrotada';
    w.puppet = null;
    frame();
    expect(bar.hidden).toBe(true);
    w.kingStage = 'luta';
    const king = spawnEnemy(w, 'rei', { x: 3, z: 0 });
    w.king = {
      enemyId: king.id, move: 'anda', left: 1, time: 1, dir: pos, from: pos, rage: false,
      length: 15, last: null, charges: 0, struck: false, toThrow: 0, throwTimer: 0,
    };
    frame();
    expect(bar.classList.contains('puppet')).toBe(false);
    expect(bar.textContent).toContain(KING_NAME);
    expect(bar.style.getPropertyValue('--share')).toBe('1');
  });

  it('a sequência aparece na borda a partir de 5, com o nome do degrau, e some quando acaba', () => {
    const streak = () => q('.streak');
    Object.assign(w.streak, { count: 4, tier: 0, left: STREAK.window });
    frame();
    expect(streak().hidden).toBe(true);
    Object.assign(w.streak, { count: 26, tier: 1, left: STREAK.window / 2 });
    screen.events([{ type: 'streakUp', tier: 1, count: 25, pos }]);
    frame();
    expect(streak().hidden).toBe(false);
    expect(streak().querySelector('b')!.textContent).toBe('×26');
    expect(streak().querySelector('span')!.textContent).toBe(STREAK_NAMES[0]);
    expect(streak().classList.contains('step')).toBe(true);
    expect(streak().style.getPropertyValue('--left')).toBe('0.5');
    Object.assign(w.streak, { count: 0, tier: 0, left: 0 });
    frame();
    expect(streak().hidden).toBe(true);
  });

  /** A lucky parcel on the screen, as the sim leaves it when it is opened. */
  const lucky = () => {
    const at = { ...w.player.pos };
    dropParcel(w, at, 0, -1, 2);
    w.drops.at(-1)!.wait = 0;
    step(w, { move: pos, cast: [false, false] }, 1 / 60);
    expect(w.status).toBe('choosing');
    frame();
  };

  it('o embrulho de sorte treme antes de abrir, e um toque só pula a espera', () => {
    lucky();
    expect(q('#panel-title').textContent).toBe('Embrulho de sorte!');
    expect(q('.panel').textContent).toContain('leve 2 dos 3');
    expect(q('.panel .bow')).not.toBeNull();
    expect(q('.panel').classList.contains('opening')).toBe(true);
    vi.advanceTimersByTime(400);
    q('.card').click(); // still shut
    q('.overlay').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    expect(q('.panel').classList.contains('opening')).toBe(false);
    q('.card').click(); // the same tap: too soon
    expect(chosen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(310);
    q('.card').click();
    expect(chosen.mock.calls).toEqual([[0]]);
    // The second pick does not shake again.
    applyPick(w, 0);
    frame();
    expect(q('.panel').textContent).toContain('leve mais 1');
    expect(q('.panel').classList.contains('opening')).toBe(false);
    expect(page.querySelectorAll('.card')).toHaveLength(2);
  });

  it('sem toque nenhum ele abre sozinho, e uma tecla também pula', () => {
    lucky();
    vi.advanceTimersByTime(OPENING_TIME);
    frame();
    expect(q('.panel').classList.contains('opening')).toBe(false);
  });

  const end = () => {
    frame();
    w.status = 'lost';
    Object.assign(w, { time: 200 });
    Object.assign(w.stats, { kills: 300, maxHit: 50 });
    save.addRun(run());
    screen.result(save.addRun(run({ time: 200, kills: 300, maxHit: 50, date: 1 })));
    frame();
  };
  const numbers = () => [...page.querySelectorAll('.panel dd[data-count]')].map((dd) => dd.textContent);

  it('no fim os números contam para cima, com os recordes batidos marcados', () => {
    end();
    expect(numbers()).toEqual(['0:00', '0', '0']);
    vi.advanceTimersByTime(COUNT_TIME / 2);
    frame();
    expect(numbers()[1]).not.toBe('0');
    expect(numbers()[1]).not.toBe('300');
    vi.advanceTimersByTime(COUNT_TIME);
    frame();
    expect(numbers()).toEqual(['3:20', '300', '50']);
    const beaten = [...page.querySelectorAll('.panel dl .beaten dt')].map((dt) => dt.textContent);
    expect(beaten).toEqual(['Tempo', 'Mortes']);
  });

  it('uma tecla pula a contagem sem apertar o botão que tem o foco', () => {
    end();
    expect(key('Enter').defaultPrevented).toBe(true);
    expect(numbers()).toEqual(['3:20', '300', '50']);
    expect(key('Enter').defaultPrevented).toBe(false);
  });

  it('o fim conta que Dona Fiapo caiu', () => {
    w.puppetStage = 'derrotada';
    end();
    expect(q('.king-end').textContent).toContain(PUPPET_NAME);
  });

  it('avisa do ímã dourado e da fita dourada em linhas curtas na borda', () => {
    frame();
    screen.events([{ type: 'magnetGold', pos, pulled: 30 }, { type: 'luckyParcel', pos, takes: 2 }]);
    const lines = [...page.querySelectorAll('.notices li')].map((li) => [li.className, li.textContent]);
    expect(lines).toEqual([['embrulho', 'Fita dourada! Embrulho de sorte'], ['ima', 'Ímã dourado!']]);
  });

  it('a carta da Lebre diz "de uma"', () => {
    expect(hintCard('lebre')).toBe('Às vezes cai de uma Lebre Remendada, que aparece depois de 2,5 min.');
  });
});
