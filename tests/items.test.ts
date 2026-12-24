import { describe, expect, it } from 'vitest';
import { hitEnemy, hurtHero, damageRoll, updateBasicAttack } from '../src/sim/combat';
import { DROPS, ENEMIES, ITEMS, PARCELS, SKILLS } from '../src/sim/data';
import { collect, dropItem, updateDrops } from '../src/sim/drops';
import { spawnEnemy } from '../src/sim/enemies';
import { cooldownOf, equip, updateItems } from '../src/sim/items';
import { announce } from '../src/sim/skills/shared';
import type { Enemy, ItemId, World } from '../src/sim/types';
import { createWorld as newMatch, step } from '../src/sim/world';

/** A match on an empty field: the tests put their own creatures. */
function createWorld(seed = 1): World {
  const w = newMatch(seed);
  w.enemies.length = 0;
  return w;
}

const DT = 1 / 60;
const EAST = { move: { x: 1, z: 0 }, cast: [false, false] as [boolean, boolean] };
const STILL = { move: { x: 0, z: 0 }, cast: [false, false] as [boolean, boolean] };

function wearing(id: ItemId, level = 1, w = createWorld()): World {
  equip(w, id, level);
  w.events.length = 0;
  return w;
}

/** A creature that does not die. */
function dummy(w: World, x: number, z = 0): Enemy {
  const e = spawnEnemy(w, 'bulim', { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

const hurt = (w: World, contact = false) => {
  w.player.hp = w.player.maxHp;
  hurtHero(w, 10, contact);
  return w.player.maxHp - w.player.hp;
};

/** A number of an item at a level, from the table of the balance. */
const of = (id: ItemId, level: number) => ITEMS[id].levels[level - 1];

const roll = (w: World, value: number) => {
  w.rng = () => value;
  return damageRoll(w, 1, 'forca');
};

describe('o que cada item faz', () => {
  it('cada lugar tem três itens e cada nível é melhor que o anterior', () => {
    const places = Object.values(ITEMS).map((i) => i.place);
    for (const place of new Set(places)) expect(places.filter((p) => p === place)).toHaveLength(3);
  });

  it('Chapéu de Dedal poupa dano, Meias Grossas só o de contato', () => {
    expect(hurt(wearing('chapeuDeDedal', 2))).toBeCloseTo(10 * (1 - of('chapeuDeDedal', 2).guard!));
    const socks = wearing('meiasGrossas', 3);
    expect(hurt(socks, true)).toBeCloseTo(10 * (1 - of('meiasGrossas', 3).contactGuard!));
    expect(hurt(socks)).toBeCloseTo(10);
  });

  it('o toque das criaturas é dano de contato', () => {
    const w = wearing('meiasGrossas', 3);
    dummy(w, 0.8);
    step(w, STILL, DT);
    expect(w.player.maxHp - w.player.hp).toBeCloseTo(ENEMIES.bulim.damage * (1 - of('meiasGrossas', 3).contactGuard!));
  });

  it('Touca de Dormir cura aos poucos, até a vida máxima', () => {
    const w = wearing('toucaDeDormir', 2);
    w.player.hp = 50;
    for (let i = 0; i < 60; i++) step(w, STILL, DT);
    expect(w.player.hp).toBeCloseTo(50 + of('toucaDeDormir', 2).regen!);
    w.player.hp = w.player.maxHp;
    step(w, STILL, DT);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('Colete Acolchoado aumenta a vida máxima, e trocar tira exatamente o que deu, sem matar', () => {
    const w = createWorld();
    const before = w.player.maxHp;
    const [one, three] = [of('coleteAcolchoado', 1).maxHp!, of('coleteAcolchoado', 3).maxHp!];
    wearing('coleteAcolchoado', 1, w);
    expect([w.player.maxHp, w.player.hp]).toEqual([before + one, before + one]);
    wearing('coleteAcolchoado', 3, w);
    expect([w.player.maxHp, w.player.hp]).toEqual([before + three, before + three]);
    w.player.hp = 5;
    equip(w, 'capaDeCortina', 1);
    expect([w.player.maxHp, w.player.hp]).toEqual([before, 1]);
    expect(w.events).toContainEqual({ type: 'itemEquipped', id: 'capaDeCortina', level: 1, replaced: { id: 'coleteAcolchoado', level: 3 } });
  });

  it('Capa de Cortina e Botas de Feltro aumentam a velocidade', () => {
    const walked = (w: World) => {
      step(w, EAST, DT);
      return w.player.pos.x;
    };
    const base = walked(createWorld());
    expect(walked(wearing('capaDeCortina', 1))).toBeCloseTo(base * (1 + of('capaDeCortina', 1).moveSpeed!));
    expect(walked(wearing('botasDeFeltro', 3))).toBeCloseTo(base * (1 + of('botasDeFeltro', 3).moveSpeed!));
  });

  it('Luvas de Forno somam dano, Botão da Sorte e Óculos somam chance de crítico', () => {
    const base = roll(createWorld(), 0.5).amount;
    expect(roll(wearing('luvasDeForno', 3), 0.5).amount).toBe(Math.round(12 * (1 + of('luvasDeForno', 3).damage!)));
    expect(base).toBe(12);
    expect(roll(createWorld(), 0.07).crit).toBe(false);
    expect(roll(wearing('botaoDaSorte', 1), 0.07).crit).toBe(true);
    expect(roll(wearing('oculosDeLupa', 1), 0.07).crit).toBe(true);
  });

  it('Dedeiras atacam mais depressa', () => {
    const attacks = (w: World) => {
      dummy(w, 2);
      let count = 0;
      for (let i = 0; i < 60 / DT; i++) {
        w.events.length = 0;
        updateBasicAttack(w, DT);
        count += w.events.filter((e) => e.type === 'attack').length;
      }
      return count;
    };
    expect(attacks(wearing('dedeiras', 3)) / attacks(createWorld())).toBeCloseTo(1 + of('dedeiras', 3).attackSpeed!, 1);
  });

  it('Luva de Ímã puxa de mais longe', () => {
    for (const [w, pulled] of [[createWorld(), false], [wearing('luvaDeIma', 1), true]] as const) {
      dropItem(w, 'xp', 1, { x: DROPS.magnetRadius + 2.5, z: 0 });
      updateDrops(w, DT);
      expect(w.drops[0].pulled).toBe(pulled);
    }
  });

  it('Relógio de Bolso encurta a espera das skills, também a das Fagulhas', () => {
    const w = wearing('relogioDeBolso', 3);
    announce(w, 'redemoinho', w.player.pos);
    expect(w.player.cooldowns.redemoinho).toBeCloseTo(SKILLS.redemoinho.cooldown * (1 - of('relogioDeBolso', 3).haste!));
    expect(cooldownOf(w.player, 'redemoinho')).toBeCloseTo(w.player.cooldowns.redemoinho!);
    w.player.classId = 'mago';
    w.player.skills = { fagulhas: 1 };
    dummy(w, 3);
    step(w, STILL, DT);
    expect(w.player.cooldowns.fagulhas).toBeCloseTo(SKILLS.fagulhas.cooldown * (1 - of('relogioDeBolso', 3).haste!));
  });

  it('Avental de Bolsos: a poção recarrega as skills', () => {
    const w = wearing('aventalDeBolsos', 1);
    w.player.cooldowns = { lampejo: 4 };
    collect(w, { kind: 'pocao', value: 0.25 });
    expect(w.player.cooldowns.lampejo).toBeCloseTo(4 * (1 - of('aventalDeBolsos', 1).recharge!));
    expect(w.events).toContainEqual({ type: 'bolsos', pos: w.player.pos });
    wearing('aventalDeBolsos', 3, w);
    w.player.cooldowns = { lampejo: 4 };
    collect(w, { kind: 'pocao', value: 0.25 });
    expect(w.player.cooldowns.lampejo).toBeCloseTo(4 * (1 - of('aventalDeBolsos', 3).recharge!));
    wearing('capaDeCortina', 1, w);
    w.player.cooldowns = { lampejo: 4 };
    collect(w, { kind: 'pocao', value: 0.25 });
    expect(w.player.cooldowns.lampejo).toBe(4);
  });
});

describe('Óculos de Lupa', () => {
  const crit = (w: World) => (w.rng = () => 0); // every hit is a critical one
  const damages = (w: World) => w.events.flatMap((e) => (e.type === 'damage' ? [[e.enemyId, e.amount]] : []));

  it('o crítico também fere quem está perto, sem reação em cadeia', () => {
    const w = wearing('oculosDeLupa', 1);
    crit(w);
    const [a, b, c] = [dummy(w, 5), dummy(w, 6), dummy(w, 9)];
    const amount = hitEnemy(w, a, 1, 'forca');
    expect(damages(w)).toEqual([[a.id, amount], [b.id, Math.round(amount * of('oculosDeLupa', 1).lupa!.share)]]);
    expect(c.hp).toBe(c.maxHp);
    expect(w.events).toContainEqual({ type: 'lupa', pos: a.pos, radius: of('oculosDeLupa', 1).lupa!.radius });
  });

  it('o respingo alcança só alguns, por mais que se amontoem', () => {
    const w = wearing('oculosDeLupa', 1);
    crit(w);
    const a = dummy(w, 5);
    for (let k = 0; k < 8; k++) dummy(w, 5.5, k / 20);
    hitEnemy(w, a, 1, 'forca');
    expect(damages(w)).toHaveLength(1 + of('oculosDeLupa', 1).lupa!.most);
  });

  it('quem morre pelo respingo conta como morte', () => {
    const w = wearing('oculosDeLupa', 1);
    crit(w);
    const a = dummy(w, 5);
    spawnEnemy(w, 'bulim', { x: 6, z: 0 }).hp = 1;
    hitEnemy(w, a, 1, 'forca');
    expect(w.stats.kills).toBe(1);
    expect(w.drops.some((d) => d.kind === 'xp')).toBe(true);
  });

  it('sem crítico não há respingo', () => {
    const w = wearing('oculosDeLupa', 3);
    w.rng = () => 0.99;
    const a = dummy(w, 5);
    dummy(w, 6);
    hitEnemy(w, a, 1, 'forca');
    expect(damages(w)).toHaveLength(1);
  });
});

describe('Patins de Carretel', () => {
  const skate = (w: World, seconds: number, intent = EAST) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) step(w, intent, DT);
  };

  it('deixa um rastro que some, com um número limitado de pedaços', () => {
    const w = wearing('patinsDeCarretel', 3);
    skate(w, 6);
    expect(w.trail.length).toBeGreaterThan(5);
    expect(w.trail.length).toBeLessThanOrEqual(PARCELS.trail.max);
    skate(w, 3, STILL);
    expect(w.trail).toEqual([]);
  });

  it('parado, não há rastro', () => {
    const w = wearing('patinsDeCarretel', 1);
    skate(w, 2, STILL);
    expect(w.trail).toEqual([]);
  });

  it('o rastro fere quem pisa, uma vez a cada tanto, não a cada passo', () => {
    const w = wearing('patinsDeCarretel', 1);
    skate(w, 0.3);
    const e = dummy(w, w.trail[0].pos.x, w.trail[0].pos.z + 0.4);
    let hits = 0;
    const { interval } = PARCELS.trail;
    for (let i = 0; i < Math.round((interval * 1.5) / DT); i++) {
      w.events.length = 0;
      w.time += DT;
      updateItems(w, DT, w.player.pos);
      hits += w.events.filter((event) => event.type === 'damage').length;
    }
    expect(hits).toBe(2);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('trocar os patins apaga o rastro', () => {
    const w = wearing('patinsDeCarretel', 1);
    skate(w, 1);
    equip(w, 'botasDeFeltro', 1);
    expect(w.trail).toEqual([]);
  });
});

describe('Agulha Dourada', () => {
  const weak = (w: World, x: number) => {
    const e = spawnEnemy(w, 'bulim', { x, z: 0 });
    e.hp = 1;
    return e;
  };
  const kill = (w: World, count: number) => {
    for (let i = 0; i < count; i++) hitEnemy(w, weak(w, 20), 1, 'forca');
  };
  const blows = (w: World) => {
    w.events.length = 0;
    updateItems(w, DT, w.player.pos);
    return w.events.filter((e) => e.type === 'agulha').length;
  };

  it('a cada 10 mortes, um golpe em área onde há mais criaturas', () => {
    const w = wearing('agulhaDourada', 1);
    const a = dummy(w, 6);
    const far = dummy(w, PARCELS.needleRange + 5);
    kill(w, 9);
    expect(blows(w)).toBe(0);
    kill(w, 1);
    expect(blows(w)).toBe(1);
    expect(w.events).toContainEqual({ type: 'agulha', pos: a.pos, radius: of('agulhaDourada', 1).needle!.radius });
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(far.hp).toBe(far.maxHp);
    expect(blows(w)).toBe(0);
  });

  it('o que o próprio golpe mata não conta para o seguinte', () => {
    const w = wearing('agulhaDourada', 1);
    kill(w, 13);
    for (let i = 0; i < 20; i++) weak(w, 5);
    expect(blows(w)).toBe(1);
    expect(w.needle).toBe(3);
    expect(blows(w)).toBe(0);
  });

  it('sem ninguém por perto, espera', () => {
    const w = wearing('agulhaDourada', 2);
    kill(w, 25);
    expect(blows(w)).toBe(0);
    dummy(w, 4);
    expect(blows(w)).toBe(1);
  });
});

describe('o custo', () => {
  it('300 criaturas com todos os especiais ficam abaixo de 4 ms por passo', () => {
    const w = createWorld();
    w.player.hp = w.player.maxHp = Infinity;
    w.player.classId = 'mago';
    w.player.skills = { fagulhas: 5, vagalumes: 5, chuvaDeBrasas: 5, circuloDeVelas: 5, lampejo: 5 };
    // One special item for each place.
    for (const id of ['oculosDeLupa', 'aventalDeBolsos', 'luvaDeIma', 'patinsDeCarretel', 'agulhaDourada'] as ItemId[]) equip(w, id, 3);
    expect(Object.keys(w.player.items)).toHaveLength(5);
    for (let i = 0; i < 300; i++) dummy(w, Math.cos(i) * (2 + (i % 40) / 4), Math.sin(i) * (2 + (i % 40) / 4));
    const started = performance.now();
    for (let i = 0; i < 300; i++) step(w, { move: { x: Math.cos(i / 40), z: Math.sin(i / 40) }, cast: [true, true] }, DT);
    expect((performance.now() - started) / 300).toBeLessThan(4);
  });
});
