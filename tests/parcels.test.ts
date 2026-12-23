import { describe, expect, it } from 'vitest';
import { hitEnemy } from '../src/sim/combat';
import { ARENA_RADIUS, DROPS, ITEMS, KING, PARCELS } from '../src/sim/data';
import { dropItem, spawnDrops, updateDrops } from '../src/sim/drops';
import { spawnEnemy } from '../src/sim/enemies';
import { choose, gainXp, baseXpToNext } from '../src/sim/progression';
import type { Drop, HordeKind, ItemId, World } from '../src/sim/types';
import { createWorld as newMatch, step } from '../src/sim/world';

/** A match on an empty field: the tests put their own creatures. */
function createWorld(seed: number): World {
  const w = newMatch(seed);
  w.enemies.length = 0;
  return w;
}

const DT = 1 / 60;
const still = { move: { x: 0, z: 0 }, cast: [false, false] as [boolean, boolean] };
const parcels = (w: World): Drop[] => w.drops.filter((d) => d.kind === 'embrulho');

function kill(w: World, kind: HordeKind = 'bulim', x = 10, z = 0): void {
  spawnDrops(w, spawnEnemy(w, kind, { x, z }));
  w.enemies.length = 0;
}

/** Kills `rate` creatures a second for `seconds` and returns when each parcel fell. */
function horde(w: World, seconds: number, rate = 3, kind: HordeKind = 'bulim'): number[] {
  const at: number[] = [];
  for (let i = 1; i <= seconds * rate; i++) {
    w.time = i / rate;
    const before = w.parcels.fallen;
    kill(w, kind);
    if (w.parcels.fallen > before) at.push(w.time);
    w.drops.length = 0;
  }
  return at;
}

/** Puts a parcel under the hero and takes it. */
function take(w: World, bonus = 0): void {
  w.drops.push({ id: -99, kind: 'embrulho', value: bonus, pos: { ...w.player.pos }, pulled: false });
  updateDrops(w, DT);
}

const offered = (w: World) => w.pending[0].map((c) => c.id.slice('item:'.length) as ItemId);

describe('embrulhos que caem', () => {
  it('o primeiro cai até 2:30, há um intervalo mínimo e são no máximo 5 da horda', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const at = horde(createWorld(seed), 600);
      expect(at[0]).toBeGreaterThanOrEqual(PARCELS.first.from);
      expect(at[0]).toBeLessThanOrEqual(150);
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(PARCELS.gap.from);
      // With the one of the Rei, 4 to 6 in a match.
      expect(at.length).toBeGreaterThanOrEqual(4);
      expect(at.length).toBeLessThanOrEqual(PARCELS.max);
    }
  });

  it('sem sorte, o que está devido cai mesmo assim', () => {
    const w = createWorld(1);
    w.time = PARCELS.first.by;
    w.parcels.state = 1;
    kill(w);
    expect(parcels(w)).toHaveLength(1);
  });

  it('Relojim solta mais que Bulim', () => {
    const first = (kind: HordeKind) =>
      Array.from({ length: 200 }, (_, seed) => horde(createWorld(seed), 140, 1, kind)[0]).reduce((a, b) => a + b);
    expect(first('relojim')).toBeLessThan(first('bulim'));
  });

  it('cai dentro da arena, avisa e não muda o que os outros sorteios dão', () => {
    const w = createWorld(3);
    const other = createWorld(3);
    other.parcels.fallen = PARCELS.max;
    w.time = other.time = 200;
    for (const match of [w, other]) kill(match, 'bulim', ARENA_RADIUS, 0);
    expect(parcels(w)).toHaveLength(1);
    expect(Math.hypot(parcels(w)[0].pos.x, parcels(w)[0].pos.z)).toBeLessThanOrEqual(ARENA_RADIUS);
    expect(w.events).toContainEqual({ type: 'parcelDrop', pos: parcels(w)[0].pos });
    expect(w.drops.filter((d) => d.kind !== 'embrulho')).toEqual(other.drops);
    expect([w.nextId, w.rng()]).toEqual([other.nextId, other.rng()]);
  });

  it('nunca é puxado e só é pego de perto, depois de cair', () => {
    const w = createWorld(1);
    w.time = 200;
    kill(w, 'bulim', 2.5, 0);
    w.drops = parcels(w);
    for (let i = 0; i < 60; i++) updateDrops(w, DT);
    expect(w.drops).toMatchObject([{ kind: 'embrulho', pos: { x: 2.5, z: 0 }, pulled: false }]);
    w.player.pos = { x: 1.6, z: 0 };
    updateDrops(w, DT);
    expect(parcels(w)).toEqual([]);
    expect(w.events).toContainEqual({ type: 'parcelOpened', pos: { x: 2.5, z: 0 } });
    expect(w.status).toBe('choosing');
  });

  it('com o chão cheio não some, nem tira o lugar de outro item', () => {
    const w = createWorld(1);
    w.time = 200;
    kill(w, 'bulim', 20, 0);
    w.drops = parcels(w);
    for (let i = 0; i < DROPS.maxOnGround; i++) dropItem(w, 'xp', 1, { x: 30, z: 0 });
    expect(w.player.baseXp).toBe(0);
    for (let i = 0; i < 300; i++) dropItem(w, 'xp', 1, { x: 30, z: 0 });
    expect(parcels(w)).toHaveLength(1);
  });

  it('o Rei sempre dá um, melhor', () => {
    const w = createWorld(1);
    w.kingStage = 'derrotado';
    w.kingReward = { pos: { x: 10, z: 0 }, left: DT };
    w.time = KING.arriveAt + 30;
    step(w, still, DT);
    expect(parcels(w)).toMatchObject([{ value: PARCELS.reiBonus }]);
    w.drops = parcels(w);
    w.player.pos = { ...w.drops[0].pos };
    for (let i = 0; i < 60 && w.status === 'playing'; i++) step(w, still, DT);
    expect(w.pendingKinds).toEqual(['item']);
    expect(w.pending[0].map((c) => c.level)).toEqual([2, 2, 2]);
  });

  it('partida terminada não muda', () => {
    const w = createWorld(1);
    w.status = 'won';
    take(w);
    expect([w.pending, w.status]).toEqual([[], 'won']);
  });
});

describe('a escolha do item', () => {
  it('são 3 itens diferentes, ao menos um dos especiais, e escolher põe no lugar', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const w = createWorld(seed);
      take(w);
      expect(w.pendingKinds).toEqual(['item']);
      const ids = offered(w);
      expect(new Set(ids).size).toBe(3);
      expect(ids.some((id) => Object.keys(ITEMS[id].levels[0]).some((k) => ['lupa', 'recharge', 'magnet', 'trail', 'needle'].includes(k)))).toBe(true);
      expect(w.pending[0].every((c) => c.kind === 'item' && c.level === 1 && !c.replaces)).toBe(true);
      choose(w, 1);
      expect(w.player.items[ITEMS[ids[1]].place]).toEqual({ id: ids[1], level: 1 });
      expect(w.events).toEqual([{ type: 'itemEquipped', id: ids[1], level: 1 }]);
      expect(w.status).toBe('playing');
    }
  });

  it('a carta diz o que sai, e há sempre uma opção que não troca nada', () => {
    let replaced = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const w = createWorld(seed);
      w.player.items = {
        cabeca: { id: 'chapeuDeDedal', level: 3 },
        corpo: { id: 'coleteAcolchoado', level: 3 },
        maos: { id: 'luvasDeForno', level: 3 },
        pes: { id: 'botasDeFeltro', level: 3 },
        amuleto: { id: 'botaoDaSorte', level: 2 },
      };
      take(w);
      expect(w.pending[0].some((c) => c.id === 'item:botaoDaSorte' || !c.replaces)).toBe(true);
      for (const c of w.pending[0]) {
        expect(['item:chapeuDeDedal', 'item:coleteAcolchoado', 'item:luvasDeForno', 'item:botasDeFeltro']).not.toContain(c.id);
        if (c.id === 'item:botaoDaSorte') expect(c).toMatchObject({ level: 3 });
        else {
          replaced++;
          expect(c.replaces).toEqual(w.player.items[ITEMS[c.id.slice(5) as ItemId].place]);
        }
      }
      expect(w.pending[0].map((c) => c.id)).toContain('item:botaoDaSorte');
    }
    expect(replaced).toBeGreaterThan(0);
  });

  it('com menos de 3 itens para oferecer, completa com atributos', () => {
    // It cannot happen with the 15 items (5 places at most are at the top), so most are taken out here.
    const all = { ...ITEMS };
    const table = ITEMS as Partial<typeof ITEMS>;
    for (const id of Object.keys(all) as ItemId[]) if (id !== 'dedeiras') delete table[id];
    try {
      const w = createWorld(1);
      take(w);
      expect(w.pending[0].map((c) => c.kind).sort()).toEqual(['item', 'stat', 'stat']);
      expect(new Set(w.pending[0].map((c) => c.id)).size).toBe(3);
    } finally {
      Object.assign(ITEMS, all);
    }
  });

  it('entra na mesma fila dos níveis, sem se perder, e é refeita na sua vez', () => {
    const w = createWorld(5);
    gainXp(w, baseXpToNext(1));
    const waiting = w.pending.length;
    take(w, 1);
    take(w, 0);
    expect(w.pendingKinds.slice(waiting)).toEqual(['item', 'item']);
    while (w.pending.length && w.pendingKinds[0] !== 'item') choose(w, 0);
    expect(w.pending[0].map((c) => c.level)).toEqual([2, 2, 2]);
    const first = offered(w)[0];
    choose(w, 0);
    // Made again with what was just taken: the same one comes as an improvement or not at all.
    for (const c of w.pending[0]) if (c.id === `item:${first}`) expect(c.level).toBe(3);
    expect(w.pending[0].map((c) => c.level).filter((l) => l !== 3)).toEqual(
      w.pending[0].filter((c) => c.id !== `item:${first}`).map(() => 1),
    );
    choose(w, 0);
    expect([w.pending, w.parcelBonus, w.status]).toEqual([[], [], 'playing']);
  });

  it('um embrulho pego junto com a morte do herói não muda uma partida terminada', () => {
    const w = createWorld(1);
    w.status = 'lost';
    take(w);
    expect(w.parcelBonus).toEqual([]);
  });

  it('o inimigo morto de verdade também solta', () => {
    const w = createWorld(1);
    w.time = PARCELS.first.by;
    hitEnemy(w, spawnEnemy(w, 'bulim', { x: 10, z: 0 }), 100, 'forca');
    expect(parcels(w)).toHaveLength(1);
  });
});
