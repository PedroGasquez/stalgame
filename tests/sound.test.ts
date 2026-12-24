import { describe, expect, it, vi } from 'vitest';
import { KING, PUPPET } from '../src/sim/data';
import type { KingMove } from '../src/sim/types';
import { createSound, createVoices, MAX_VOICES, PUPPET_TICKS, soundOf, SOUNDS, stepTune, type Kit, type SoundName } from '../src/sound';
import { knocks } from '../src/view/knocks';

const names = Object.keys(SOUNDS) as SoundName[];
const lesser = names.filter((name) => !SOUNDS[name].important);
const start = () => () => {};

describe('limite de sons', () => {
  it('uma multidão de golpes no mesmo instante vira um som só', () => {
    const voices = createVoices();
    const played = Array.from({ length: 300 }, () => voices.play('golpe', 1, start)).filter(Boolean);
    expect(played).toHaveLength(1);
  });

  it('o mesmo som não passa do máximo ao mesmo tempo', () => {
    const voices = createVoices();
    const { gap, max, length } = SOUNDS.item;
    expect(gap * max).toBeLessThan(length);
    for (let i = 0; i < 20; i++) voices.play('item', i * gap * 1.01, start);
    expect(voices.count).toBeLessThanOrEqual(max);
  });

  it('o total nunca passa do limite, e um som importante toma o lugar de um menor', () => {
    const voices = createVoices();
    const stopped = vi.fn();
    let now = 0;
    // Different sounds at nearly the same moment, until there is no room.
    for (const name of [...lesser, ...lesser]) {
      voices.play(name, (now += name === 'item' ? 0.08 : 0.001), () => stopped);
    }
    for (const name of names) {
      voices.play(name, (now += 0.001), () => stopped);
      expect(voices.count).toBeLessThanOrEqual(MAX_VOICES);
    }
    expect(stopped).toHaveBeenCalled();
    expect(voices.play('carta', now + 1, start)).toBe(true);
  });

  it('depois que termina, há lugar de novo', () => {
    const voices = createVoices();
    voices.play('pocao', 0, start);
    expect(voices.play('pocao', 0.3, start)).toBe(false);
    expect(voices.play('pocao', SOUNDS.pocao.length + 0.01, start)).toBe(true);
  });
});

describe('os sons do Rei', () => {
  const pos = { x: 0, z: 0 };
  const moved = (move: KingMove) => soundOf({ type: 'kingMove', move, pos, dir: pos, time: 1 });

  it('cada momento da luta tem o seu, e andar não faz barulho', () => {
    const heard = [
      soundOf({ type: 'kingArrived', pos }),
      ...(['mira', 'investe', 'tonto', 'cabides', 'invoca', 'furia'] as const).map(moved),
      soundOf({ type: 'hangerFell', pos, radius: 1 }),
      soundOf({ type: 'kingDefeated', pos }),
    ];
    expect(heard).not.toContain(undefined);
    expect(new Set(heard).size).toBe(heard.length);
    expect(moved('anda')).toBeUndefined();
  });

  it('as batidas do aviso seguem o relógio da partida, juntas com o tremor', () => {
    const ctx = fakeContext();
    let started = 0;
    const node = ctx.createOscillator;
    ctx.createOscillator = () => ({ ...node(), start: () => void started++ });
    const sound = createSound(() => ctx as unknown as AudioContext);
    sound.unlock();
    const total = KING.arriveAt - KING.warnAt;
    const marks = knocks(total);
    const heardAt: number[] = [];
    for (let elapsed = 0; elapsed < total; elapsed += 1 / 60) {
      const before = started;
      ctx.currentTime = elapsed; // the match clock and the audio clock together
      sound.warning(total - elapsed);
      sound.warning(total - elapsed); // a second step in the same frame says it once
      if (started > before) heardAt.push(elapsed);
    }
    expect(heardAt).toHaveLength(marks.length);
    heardAt.forEach((at, i) => expect(Math.abs(at - marks[i])).toBeLessThan(0.05));
    // Out of the warning, the next match starts from the first knock again.
    sound.warning(null);
    const before = started;
    ctx.currentTime = total + 5;
    sound.warning(total);
    expect(started).toBeGreaterThan(before);
  });

  it('os avisos nunca são deixados de fora, mesmo na maior confusão', () => {
    for (const name of ['reiAviso', moved('mira')!, moved('cabides')!] as const) {
      const voices = createVoices();
      let now = 0;
      for (const other of [...lesser, ...lesser]) voices.play(other, (now += 0.08), start);
      expect(SOUNDS[name].important).toBe(true);
      expect(voices.play(name, now + 0.001, start)).toBe(true);
    }
  });

  it.each(names)('%s acaba no tempo que diz', (name) => {
    let end = 0;
    const note = (at: number, length: number) => void (end = Math.max(end, at + length));
    const sketch: Kit = {
      tone: ({ at = 0, attack = 0.004, decay }) => note(at, attack + decay),
      noise: ({ at = 0, attack = 0.004, decay }) => note(at, attack + decay),
      bell: (_, at, decay) => note(at, decay),
      wood: (_, at, __, decay = 0.12) => note(at, decay),
    };
    SOUNDS[name].play(sketch, 0);
    expect(end).toBeLessThanOrEqual(SOUNDS[name].length);
  });
});

/** Enough of an AudioContext to draw the sounds on. */
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 100,
    destination: {},
    resume: vi.fn(async () => void (ctx.state = 'running')),
    suspend: vi.fn(async () => void (ctx.state = 'suspended')),
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createDynamicsCompressor: node,
    createBufferSource: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  };
  return ctx;
}

describe('quando há som', () => {
  const setup = () => {
    const ctx = fakeContext();
    const sound = createSound(() => ctx as unknown as AudioContext);
    return { ctx, sound };
  };

  it('só depois de um toque ou tecla', () => {
    const { sound } = setup();
    expect(sound.play('nivel')).toBe(false);
    sound.unlock();
    expect(sound.play('nivel')).toBe(true);
  });

  it('nada toca com a aba oculta, e volta quando ela volta', () => {
    const { ctx, sound } = setup();
    sound.unlock();
    sound.setHidden(true);
    expect(ctx.suspend).toHaveBeenCalled();
    expect(sound.play('nivel')).toBe(false);
    sound.setHidden(false);
    expect(sound.play('nivel')).toBe(true);
  });

  it('desligado nas opções não toca', () => {
    const { sound } = setup();
    sound.setOptions(false, 70);
    sound.unlock();
    expect(sound.play('carta')).toBe(false);
    sound.setOptions(true, 70);
    expect(sound.play('carta')).toBe(true);
  });

  it('sem áudio no navegador o jogo segue', () => {
    const sound = createSound(() => {
      throw new Error('no audio');
    });
    expect(() => sound.unlock()).not.toThrow();
    expect(sound.play('golpe')).toBe(false);
  });

  it('todo som se desenha sem erro', () => {
    const { ctx, sound } = setup();
    sound.unlock();
    for (const name of names) {
      ctx.currentTime += 10;
      expect(sound.play(name)).toBe(true);
    }
  });
});

describe('o som de cada acontecimento', () => {
  const pos = { x: 0, z: 0 };

  it('tem som para o que a partida conta', () => {
    expect([
      soundOf({ type: 'attack', classId: 'mago', pos, targets: [pos] }),
      soundOf({ type: 'damage', enemyId: 1, pos, amount: 1, crit: true }),
      soundOf({ type: 'pickup', kind: 'xp', value: 1 }),
      soundOf({ type: 'cardDrop', card: 'bulim', pos }),
      soundOf({ type: 'cardFound', card: 'bulim', equipped: true }),
      soundOf({ type: 'levelUp', track: 'base' }),
      soundOf({ type: 'classChange', classId: 'mago', pos }),
      soundOf({ type: 'castStart', skill: 'pancada', pos, time: 0.35 }),
      soundOf({ type: 'cast', skill: 'muralha', pos }),
      soundOf({ type: 'playerHit', amount: 1 }),
    ]).toEqual(['golpe', 'critico', 'item', 'cartaCaiu', 'carta', 'nivel', 'classe', 'conjura', 'muralha', 'dano']);
  });

  it('skills automáticas e golpes comuns não fazem som próprio', () => {
    expect(soundOf({ type: 'cast', skill: 'lampejo', pos })).toBeUndefined();
    expect(soundOf({ type: 'damage', enemyId: 1, pos, amount: 1, crit: false })).toBeUndefined();
  });
});

describe('os sons da vila', () => {
  const village: SoundName[] = ['martelo', 'sucesso', 'falha', 'costura', 'troca', 'fala', 'portao'];

  it('cada um existe e é curto, e o murmúrio é o mais baixo e breve', () => {
    for (const name of village) expect(SOUNDS[name].length).toBeLessThanOrEqual(1.8);
    expect(SOUNDS.fala.length).toBeLessThanOrEqual(0.4);
    expect(SOUNDS.fala.max).toBe(1);
  });

  it('o resultado da forja nunca fica de fora', () => {
    expect([SOUNDS.sucesso.important, SOUNDS.falha.important]).toEqual([true, true]);
  });

  it('cada morador fala no seu tom', () => {
    const ctx = fakeContext();
    const heard: number[] = [];
    const node = ctx.createOscillator;
    ctx.createOscillator = () => {
      const osc = node();
      osc.frequency.setValueAtTime = ((value: number) => void heard.push(value)) as unknown as () => void;
      return osc;
    };
    const sound = createSound(() => ctx as unknown as AudioContext);
    sound.unlock();
    sound.play('fala', 1);
    const plain = heard.splice(0);
    ctx.currentTime += 1;
    sound.play('fala', 1.5);
    expect(heard).toEqual(plain.map((freq) => freq * 1.5));
    expect(Math.max(...plain)).toBeLessThan(400);
  });
});

describe('os sons dos itens', () => {
  const pos = { x: 0, z: 0 };
  const effects = ['lupa', 'agulha', 'bolsos'] as const;

  it('o embrulho cair, abrir e vestir têm cada um o seu, e nenhum é o da carta', () => {
    const heard = [
      soundOf({ type: 'parcelDrop', pos }),
      soundOf({ type: 'parcelOpened', pos }),
      soundOf({ type: 'itemEquipped', id: 'chapeuDeDedal', level: 1 }),
    ];
    expect(heard).toEqual(['embrulhoCaiu', 'embrulhoAberto', 'vestir']);
    for (const name of ['embrulhoCaiu', 'embrulhoAberto', 'vestir'] as const) expect(SOUNDS[name].important).toBe(true);
  });

  it('o embrulho que cai é ouvido no meio da multidão', () => {
    const voices = createVoices();
    let now = 0;
    for (const name of [...lesser, ...lesser]) voices.play(name, (now += 0.001), start);
    expect(voices.play('embrulhoCaiu', now + 0.001, start)).toBe(true);
  });

  it('os efeitos especiais são discretos: um por vez, espaçados e nunca no lugar de outro', () => {
    expect([
      soundOf({ type: 'lupa', pos, radius: 2 }),
      soundOf({ type: 'agulha', pos, radius: 3 }),
      soundOf({ type: 'bolsos', pos }),
    ]).toEqual([...effects]);
    for (const name of effects) {
      expect(SOUNDS[name]).toMatchObject({ max: 1 });
      expect(SOUNDS[name].important).toBeFalsy();
      expect(SOUNDS[name].gap).toBeGreaterThanOrEqual(0.5);
      expect(SOUNDS[name].length).toBeLessThanOrEqual(0.6);
    }
  });
});

describe('os sons do baralho e da marionete', () => {
  const pos = { x: 0, z: 0 };

  it('cada criatura nova avisa e cai com o seu som, e a marionete tem um para cada momento', () => {
    const aimed = { enemyId: 1, pos, dir: pos, from: pos, radius: 1, time: 1, length: 1, width: 1, row: 1 };
    const heard = [
      soundOf({ type: 'lanceAim', ...aimed }),
      soundOf({ type: 'lanceDash', ...aimed }),
      soundOf({ type: 'leapAim', ...aimed }),
      soundOf({ type: 'leapLand', ...aimed }),
      soundOf({ type: 'puddle', id: 1, pos, radius: 1, time: 1 }),
      ...(['valete', 'lebre', 'sopeira'] as const).map((kind) => soundOf({ type: 'kill', kind, pos })),
      soundOf({ type: 'championSpawn', enemyId: 1, kind: 'bulim', pos }),
      soundOf({ type: 'championDown', kind: 'bulim', pos }),
      soundOf({ type: 'puppetArrive', pos }),
      soundOf({ type: 'puppetThreads', phase: 'aim', lines: [], time: 1 }),
      soundOf({ type: 'puppetThreads', phase: 'cut', lines: [], time: 1 }),
      soundOf({ type: 'puppetLift', pos, target: pos, radius: 1, time: 1 }),
      soundOf({ type: 'puppetFall', pos, radius: 1 }),
      soundOf({ type: 'puppetBind', pos, ids: [1], targets: [pos], time: 1 }),
      soundOf({ type: 'puppetDizzy', pos, time: 1 }),
      soundOf({ type: 'puppetRage', pos, time: 1 }),
      soundOf({ type: 'puppetDefeated', pos }),
      soundOf({ type: 'puppetLeaves', pos }),
      soundOf({ type: 'streakUp', tier: 1, count: 25, pos }),
      soundOf({ type: 'streakEnd', tier: 1, count: 30 }),
      soundOf({ type: 'magnetGold', pos, pulled: 3 }),
      soundOf({ type: 'luckyParcel', pos, takes: 2 }),
      soundOf({ type: 'levelPush', pos, radius: 5, time: 0.4 }),
    ];
    expect(heard).not.toContain(undefined);
    expect(new Set(heard).size).toBe(heard.length);
    // The old creatures fall as before, and a streak that reached no step ends in silence.
    expect(soundOf({ type: 'kill', kind: 'bulim', pos })).toBeUndefined();
    expect(soundOf({ type: 'streakEnd', tier: 0, count: 4 })).toBeUndefined();
  });

  it('uma fileira de Valetes que mira junta soa uma vez', () => {
    const voices = createVoices();
    expect(Array.from({ length: 5 }, () => voices.play('valeteMira', 1, start)).filter(Boolean)).toHaveLength(1);
  });

  it('a sequência sobe um tom a cada degrau', () => {
    expect(stepTune(1)).toBe(1);
    expect(stepTune(2)).toBeCloseTo(2 ** (2 / 12));
    expect(stepTune(5) / stepTune(4)).toBeCloseTo(2 ** (2 / 12));
  });

  it('o aviso de Dona Fiapo segue o relógio da partida', () => {
    const ctx = fakeContext();
    let started = 0;
    const node = ctx.createOscillator;
    ctx.createOscillator = () => ({ ...node(), start: () => void started++ });
    const sound = createSound(() => ctx as unknown as AudioContext);
    sound.unlock();
    const total = PUPPET.arriveAt - PUPPET.warnAt;
    let heard = 0;
    for (let elapsed = 0; elapsed < total; elapsed += 1 / 60) {
      const before = started;
      ctx.currentTime = elapsed;
      sound.warning(null, total - elapsed);
      if (started > before) heard++;
    }
    expect(PUPPET_TICKS.every((tick) => tick < total)).toBe(true);
    expect(heard).toBe(PUPPET_TICKS.length);
  });
});
