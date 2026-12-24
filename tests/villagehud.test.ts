// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSave, SAVE_KEY, type Save } from '../src/save';
import { FORGE, SCRAP, SLOT_PRICES } from '../src/sim/data';
import { createVillageHud } from '../src/view/villagehud';
import { PLACES, type PlaceId } from '../src/village/map';
import { createVillage, stepVillage } from '../src/village/village';
import { BLOWS, FORGE_TIME } from '../src/view/villagestate';

beforeAll(() => void vi.useFakeTimers({ toFake: ['performance'] }));
afterAll(() => void vi.useRealTimers());

const place = (id: PlaceId) => PLACES.find((p) => p.id === id)!;

function setup(data: Record<string, unknown> = {}, roll = 0) {
  localStorage.setItem(SAVE_KEY, JSON.stringify({ visits: 3, ...data }));
  const save: Save = createSave();
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const on = { play: vi.fn(), title: vi.fn(), open: vi.fn(), walk: vi.fn(), stop: vi.fn(), sound: vi.fn() };
  const hud = createVillageHud(root, save, on, { random: () => 0, roll: () => roll });
  hud.enter(null);
  const q = <T extends HTMLElement = HTMLButtonElement>(s: string) => root.querySelector<T>(s)!;
  let village = createVillage();
  const stand = (id: PlaceId) => {
    village = createVillage(place(id).pos);
    hud.update(village, 0);
  };
  /** Clicks once the guard against early clicks is over. */
  const click = (s: string) => {
    vi.advanceTimersByTime(310);
    q(s).click();
  };
  const key = (code: string, more: KeyboardEventInit = {}) => {
    vi.advanceTimersByTime(310);
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, ...more }));
  };
  const window_ = () => (q('.v-layer').hidden ? 'none' : q('.v-layer').dataset.window);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) hud.update(village, 0.05);
  };
  /** Talks to them and goes on to their service. */
  const serve = (id: PlaceId) => {
    stand(id);
    click('.v-talk');
    while (window_() === 'conversa') click('.v-actions .v-main');
  };
  return { hud, save, on, q, root, stand, click, key, window_, run, serve, village: () => village };
}

/** The HUDs of earlier tests must not answer to the keys. */
let last: ReturnType<typeof setup> | undefined;
const fresh = (...args: Parameters<typeof setup>) => {
  last?.hud.leave();
  return (last = setup(...args));
};
beforeEach(() => localStorage.clear());

describe('perto de alguém', () => {
  it('mostra o nome e o botão, com o verbo de cada lugar', () => {
    const t = fresh();
    expect(t.q<HTMLElement>('.v-prompt').hidden).toBe(true);
    t.stand('dedal');
    expect([t.q<HTMLElement>('.v-name').textContent, t.q('.v-talk').firstChild!.textContent]).toEqual(['Mestre Dedal', 'Falar']);
    t.stand('portao');
    expect(t.q('.v-talk').firstChild!.textContent).toBe('Partir');
  });

  it.each(['KeyE', 'Enter', 'Space'])('%s abre a conversa, e Esc a fecha', (code) => {
    const t = fresh();
    t.stand('botao');
    t.key(code);
    expect([t.window_(), t.hud.busy(), t.hud.state().talking]).toEqual(['conversa', true, 'botao']);
    expect(t.q('.v-title').textContent).toBe('Botão');
    expect(t.q('.v-face img')).not.toBeNull();
    expect(t.q('.v-line').textContent!.length).toBeGreaterThan(5);
    t.key('Escape');
    expect([t.window_(), t.hud.busy(), t.hud.state().talking]).toEqual(['none', false, null]);
  });

  it('o leitor de tela ouve quem fala e a fala', () => {
    const t = fresh();
    t.stand('botao');
    t.key('KeyE');
    expect(t.q('[role="status"]').textContent).toBe(`Botão: ${t.q('.v-line').textContent}`);
    expect(t.on.sound).toHaveBeenCalledWith('fala', expect.any(Number));
  });

  it('o foco entra na janela e volta para o botão', () => {
    const t = fresh();
    t.stand('botao');
    t.q('.v-talk').focus();
    t.click('.v-talk');
    expect(t.q('.v-layer').contains(document.activeElement)).toBe(true);
    t.key('Escape');
    expect(document.activeElement).toBe(t.q('.v-talk'));
  });

  it('tocar em quem está longe manda o herói até lá, e a conversa abre ao chegar', () => {
    const t = fresh();
    const village = t.village();
    t.hud.tap('fita', village);
    expect(t.on.walk).toHaveBeenCalledWith(place('fita').pos);
    village.path = [place('fita').pos];
    t.hud.update(village, 0.05);
    expect(t.window_()).toBe('none');
    village.near = 'fita';
    t.hud.update(village, 0.05);
    expect(t.window_()).toBe('conversa');
    expect(t.on.stop).toHaveBeenCalled();
  });

  it('quem desiste no meio do caminho não abre conversa depois', () => {
    const t = fresh();
    const village = t.village();
    t.hud.tap('fita', village);
    stepVillage(village, { x: -1, z: 0 }, 0.05);
    t.hud.update(village, 0.05);
    village.near = 'fita';
    t.hud.update(village, 0.05);
    expect(t.window_()).toBe('none');
  });

  it('o Portão começa a partida com um toque, e o Mural abre o ranking', () => {
    const t = fresh();
    t.stand('portao');
    t.click('.v-talk');
    expect(t.on.play).toHaveBeenCalledOnce();
    t.stand('mural');
    t.click('.v-talk');
    expect(t.on.open).toHaveBeenCalledWith('ranking', expect.any(Function));
  });

  it('Esc sem janela abre o menu, com continuar, tela inicial e opções', () => {
    const t = fresh();
    t.key('Escape');
    expect(t.window_()).toBe('menu');
    t.click('[data-action="options"]');
    expect(t.on.open).toHaveBeenCalledWith('options', expect.any(Function));
    t.on.open.mock.calls[0][1]();
    t.click('[data-action="title"]');
    expect(t.on.title).toHaveBeenCalledOnce();
    t.click('.v-menu-button');
    t.click('[data-action="close"]');
    expect(t.window_()).toBe('none');
  });
});

describe('a forja', () => {
  const rich = { sucata: 5000, retalhos: 50 };
  const strike = (t: ReturnType<typeof setup>) => t.run(FORGE_TIME.martela + 0.1);

  it('antes da martelada mostra níveis, dano, preço, o que há, chance e o que a falha faz', () => {
    const t = fresh({ ...rich, weapons: { espadachim: 6 } });
    t.serve('dedal');
    const text = t.q('.v-window').textContent!;
    for (const part of ['Espada de Alfaiate', '+6', '+7', '+30%', '+35%', `${FORGE.sucata[6]} de sucata`, `${FORGE.retalhos[6]} retalhos`,
      '5.000 de sucata', `${FORGE.chance[6] * 100}%`, 'volta para +5']) expect(text).toContain(part);
    // The stylesheet paints the odds with these.
    expect(t.q('.v-chance').style.getPropertyValue('--chance')).toBe(`${FORGE.chance[6] * 100}%`);
    expect(t.q('.v-window').dataset.who).toBe('dedal');
  });

  it('troca de classe, e até o +4 diz que não falha', () => {
    const t = fresh(rich);
    t.serve('dedal');
    t.click('[data-class="arqueiro"]');
    expect(t.q('.v-weapon').textContent).toContain('Arco de Varal');
    expect(t.q('.v-chance').textContent).toContain('Não falha');
    expect(t.hud.state().classId).toBe('arqueiro');
  });

  it('diz o que falta, e não deixa martelar', () => {
    const t = fresh({ sucata: 20 });
    t.serve('dedal');
    expect(t.q('.v-missing').textContent).toBe(`Faltam ${FORGE.sucata[0] - 20} de sucata.`);
    expect(t.q('.v-blow').disabled).toBe(true);
  });

  it('salva na hora, bate três vezes, espera e conta o sucesso uma vez', () => {
    const t = fresh(rich, 0);
    t.serve('dedal');
    t.click('.v-blow');
    expect(t.save.weapons.espadachim).toBe(1);
    expect(t.hud.state().forge).toMatchObject({ act: 'martela', progress: 0, weapon: 'espadachim' });
    t.on.sound.mockClear();
    t.run(FORGE_TIME.martela * BLOWS[2] + 0.06);
    expect(t.on.sound.mock.calls.map(([name]) => name)).toEqual(['martelo', 'martelo', 'martelo']);
    expect(t.q('.v-outcome')).toBeNull();
    t.run(FORGE_TIME.martela);
    expect(t.q('.v-outcome').className).toContain('success');
    expect(t.q('[role="status"]').textContent).toContain('+1');
    expect(t.on.sound.mock.calls.filter(([name]) => name === 'sucesso')).toHaveLength(1);
    t.click('.v-actions .v-main');
    expect([t.window_(), t.hud.state().forge]).toEqual(['forja', null]);
  });

  it('na falha diz o nível que ficou', () => {
    const t = fresh({ ...rich, weapons: { espadachim: 6 } }, 0.99);
    t.serve('dedal');
    t.click('.v-blow');
    strike(t);
    expect(t.q('.v-outcome').className).toContain('failure');
    expect(t.q('.v-outcome').textContent).toContain('+5');
    expect(t.save.weapons.espadachim).toBe(5);
  });

  it('um toque duplo gasta uma vez só', () => {
    const t = fresh(rich);
    t.serve('dedal');
    vi.advanceTimersByTime(310);
    const blow = t.q('.v-blow');
    blow.click();
    blow.click();
    expect(t.save.sucata).toBe(rich.sucata - FORGE.sucata[0]);
  });

  it.each(['tecla', 'toque'])('uma %s pula as marteladas e não faz mais nada', (how) => {
    const t = fresh(rich);
    t.serve('dedal');
    t.click('.v-blow');
    if (how === 'tecla') t.key('KeyQ');
    else window.dispatchEvent(new Event('pointerdown'));
    expect(t.q('.v-outcome')).not.toBeNull();
    t.q('.v-actions .v-main').click(); // the click of the same touch
    expect(t.q('.v-outcome')).not.toBeNull();
    expect(t.save.weapons.espadachim).toBe(1);
  });
});

describe('o ateliê', () => {
  it('costura o terceiro lugar, uma vez por toque', () => {
    const price = SLOT_PRICES[0];
    const t = fresh(price);
    t.serve('alfinete');
    expect(t.root.querySelectorAll('.v-place.sewn')).toHaveLength(2);
    t.click('[data-action="sew"]');
    expect([t.save.slots, t.save.sucata]).toEqual([3, 0]);
    expect(t.root.querySelectorAll('.v-place.sewn')).toHaveLength(3);
    expect(t.on.sound).toHaveBeenCalledWith('costura');
    expect(t.q('.v-missing').textContent).toContain(`${SLOT_PRICES[1].sucata.toLocaleString('pt-BR')} de sucata`);
    expect(t.q('[data-action="sew"]').disabled).toBe(true);
  });

  it('abre o álbum e volta para o ateliê', () => {
    const t = fresh();
    t.serve('alfinete');
    t.click('[data-action="album"]');
    expect(t.on.open).toHaveBeenCalledWith('album', expect.any(Function));
    t.on.open.mock.calls[0][1]();
    expect(t.window_()).toBe('atelie');
  });
});

describe('a banca', () => {
  const data = { album: { bulim: 4, noveloDourado: 2, relojim: 1 }, equipped: ['bulim', 'bulim'] };
  const total = 2 * SCRAP.common + SCRAP.golden;

  it('só oferece o que sobra: nem as encaixadas, nem a última', () => {
    const t = fresh(data);
    t.serve('retros');
    expect([...t.root.querySelectorAll('.v-card')].map((li) => li.getAttribute('data-card'))).toEqual(['bulim', 'noveloDourado']);
    expect(t.q('[data-card="bulim"] .v-count').textContent).toContain('2');
  });

  it('troca uma', () => {
    const t = fresh(data);
    t.serve('retros');
    t.click('[data-card="bulim"] .v-one');
    expect([t.save.count('bulim'), t.save.retalhos]).toEqual([3, SCRAP.common]);
    expect(t.on.sound).toHaveBeenCalledWith('troca');
  });

  it('para trocar todas mostra o total e pede a confirmação', () => {
    const t = fresh(data);
    t.serve('retros');
    expect(t.q('.v-total').textContent).toContain(`${total} retalhos`);
    t.click('.v-all');
    expect(t.save.retalhos).toBe(0);
    expect(t.q('.v-window').textContent).toContain(`${total} retalhos`);
    t.click('[data-action="confirm"]');
    expect([t.save.retalhos, t.save.count('bulim'), t.save.count('noveloDourado'), t.save.count('relojim')]).toEqual([total, 2, 1, 1]);
    expect(t.q('.v-window').textContent).toContain('Nenhuma carta sobrando');
  });
});
