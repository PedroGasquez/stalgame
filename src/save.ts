import { CARD_SLOTS, CARDS, CLASSES, FORGE, MATCH_DURATION, MAX_CARD_SLOTS, SCRAP, SLOT_PRICES } from './sim/data';
import type { CardId, ClassId, Fighter } from './sim/types';

// What stays on the device between matches: the album, the equipped cards, the sucata, what was
// bought in the village and the ranking of times.

export const SAVE_KEY = 'stalgame.save';
/** 2 added the ranking, 3 the village. The older fields are read the same way. */
const VERSION = 3;
/** Lines of each ranking. */
export const RANK_SIZE = 10;

/** One finished match. date is in milliseconds since 1970. king: the Rei was beaten in it. */
export type Run = { classId: ClassId; time: number; kills: number; maxHit: number; date: number; king?: boolean };

/** Longest survival first; then the Rei beaten, then most kills, then the biggest blow. */
export const compareRuns = (a: Run, b: Run) =>
  b.time - a.time || Number(b.king ?? false) - Number(a.king ?? false) || b.kills - a.kills || b.maxHit - a.maxHit;

/** Where a run got: its place, 1 to RANK_SIZE, or 0 outside. */
export type Placing = { run: Run; overall: number; ofClass: number };

export type Save = {
  /** False when the browser refuses to keep anything: it all lasts until the page closes. */
  readonly persistent: boolean;
  readonly equipped: readonly CardId[];
  /** Total of every match. */
  readonly sucata: number;
  /** How many of this card were found. */
  count(card: CardId): number;
  /** Counts a card picked up. equipped: the match put it into a free slot. */
  found(card: CardId, equipped: boolean): void;
  /** Material of the village, from spare cards. */
  readonly retalhos: number;
  /** Places for cards. */
  readonly slots: number;
  /** Level of the weapon of each class. */
  readonly weapons: Readonly<Record<Fighter, number>>;
  /** Times the village was entered. */
  readonly visits: number;
  /**
   * One blow of the forge: chance and price go by the level before it, and the price is paid either
   * way. A failure takes one level, never below FORGE.safeLevel. Null, and nothing changes: it
   * cannot be paid or the weapon is at the top.
   */
  forge(classId: Fighter, roll?: () => number): { ok: boolean; level: number } | null;
  /** Sews one more card place. False: there is no more, or it cannot be paid. */
  sewSlot(): boolean;
  /** Copies that may be traded: never an equipped one, never the last. */
  spare(card: CardId): number;
  /** Trades up to count spare copies, and returns the retalhos received. */
  scrap(card: CardId, count: number): number;
  visit(): void;
  /** The same card may take more than one slot, one copy each. Does nothing without a free copy or slot. */
  equip(card: CardId): void;
  /** Frees one slot of this card. */
  unequip(card: CardId): void;
  addSucata(amount: number): void;
  /** The best runs, of every class or of one. */
  ranking(classId?: ClassId): Run[];
  /** Keeps a finished match, if it is among the best of its class. */
  addRun(run: Run): Placing;
};

type Data = {
  album: Partial<Record<CardId, number>>;
  equipped: CardId[];
  sucata: number;
  runs: Run[];
  retalhos: number;
  slots: number;
  weapons: Record<Fighter, number>;
  visits: number;
};

const isCard = (value: unknown): value is CardId => typeof value === 'string' && Object.hasOwn(CARDS, value);
const whole = (value: unknown) =>
  typeof value === 'number' && value > 0 && Number.isFinite(value) ? Math.floor(value) : 0;

const equippedCopies = ({ equipped }: Data, card: CardId) => equipped.filter((other) => other === card).length;

const canEquip = (data: Data, card: CardId) =>
  data.equipped.length < data.slots && equippedCopies(data, card) < (data.album[card] ?? 0);

const amount = (value: unknown) => typeof value === 'number' && value >= 0 && Number.isFinite(value);
const isRun = (run: Run) =>
  Object.hasOwn(CLASSES, run?.classId) && [run.time, run.kills, run.maxHit, run.date].every(amount);

/** The best of each class, which holds the best of all too. */
function best(runs: Run[]): Run[] {
  const kept: Partial<Record<ClassId, number>> = {};
  return [...runs].sort(compareRuns).filter(({ classId }) => (kept[classId] = (kept[classId] ?? 0) + 1) <= RANK_SIZE);
}

/** Keeps of a stored text only what makes sense. */
function parse(text: string | null): Data {
  const data: Data = {
    album: {},
    equipped: [],
    sucata: 0,
    runs: [],
    retalhos: 0,
    slots: CARD_SLOTS,
    weapons: { espadachim: 0, mago: 0, arqueiro: 0 },
    visits: 0,
  };
  try {
    const saved = JSON.parse(text ?? '{}');
    for (const [card, count] of Object.entries(saved?.album ?? {})) {
      if (isCard(card) && whole(count)) data.album[card] = whole(count);
    }
    // Before the equipped cards, which are limited by it.
    data.slots = Math.min(MAX_CARD_SLOTS, Math.max(CARD_SLOTS, whole(saved?.slots)));
    if (Array.isArray(saved?.equipped)) {
      for (const card of saved.equipped as unknown[]) {
        if (isCard(card) && canEquip(data, card)) data.equipped.push(card);
      }
    }
    data.sucata = whole(saved?.sucata);
    data.retalhos = whole(saved?.retalhos);
    data.visits = whole(saved?.visits);
    for (const classId of Object.keys(data.weapons) as Fighter[]) {
      data.weapons[classId] = Math.min(FORGE.maxLevel, whole(saved?.weapons?.[classId]));
    }
    if (Array.isArray(saved?.runs)) {
      const runs = (saved.runs as Run[]).filter(isRun);
      // Anything but true is no crown.
      for (const run of runs) if (run.king !== true) delete run.king;
      data.runs = best(runs);
    }
  } catch {
    // A damaged save starts over.
  }
  return data;
}

/** storage is asked for inside a try: in a sandboxed page merely reading it throws. */
export function createSave(storage: () => Storage = () => window.localStorage): Save {
  let persistent = true;
  let data = parse(null);
  try {
    data = parse(storage().getItem(SAVE_KEY));
  } catch {
    persistent = false;
  }

  function write(): void {
    try {
      storage().setItem(SAVE_KEY, JSON.stringify({ version: VERSION, ...data }));
      persistent = true;
    } catch {
      persistent = false;
    }
  }
  // Finds out now whether it can write, so that the album can warn before anything is lost.
  if (persistent) write();

  const equip = (card: CardId) => {
    if (!canEquip(data, card)) return;
    data.equipped = [...data.equipped, card];
    write();
  };

  const ranking = (classId?: ClassId) =>
    data.runs.filter((run) => !classId || run.classId === classId).slice(0, RANK_SIZE);

  const spare = (card: CardId) => Math.max(0, (data.album[card] ?? 0) - Math.max(1, equippedCopies(data, card)));

  /** Takes a price, or nothing at all when there is not enough. The caller writes. */
  function pay(price: { sucata: number; retalhos: number }): boolean {
    if (data.sucata < price.sucata || data.retalhos < price.retalhos) return false;
    data.sucata -= price.sucata;
    data.retalhos -= price.retalhos;
    return true;
  }

  return {
    ranking,
    spare,
    get retalhos() {
      return data.retalhos;
    },
    get slots() {
      return data.slots;
    },
    get weapons() {
      return data.weapons;
    },
    get visits() {
      return data.visits;
    },
    forge(classId, roll = Math.random) {
      const from = data.weapons[classId];
      if (from >= FORGE.maxLevel || !pay({ sucata: FORGE.sucata[from], retalhos: FORGE.retalhos[from] })) return null;
      const ok = roll() < FORGE.chance[from];
      const level = ok ? from + 1 : Math.max(Math.min(from, FORGE.safeLevel), from - 1);
      data.weapons = { ...data.weapons, [classId]: level };
      write();
      return { ok, level };
    },
    sewSlot() {
      if (data.slots >= MAX_CARD_SLOTS || !pay(SLOT_PRICES[data.slots - CARD_SLOTS])) return false;
      data.slots++;
      write();
      return true;
    },
    scrap(card, count) {
      const traded = Math.min(whole(count), spare(card));
      if (!traded) return 0;
      const value = card === 'rei' || card === 'marionete' ? SCRAP[card] : CARDS[card].golden ? SCRAP.golden : SCRAP.common;
      data.album[card]! -= traded;
      data.retalhos += traded * value;
      write();
      return traded * value;
    },
    visit() {
      data.visits++;
      write();
    },
    addRun(run) {
      const kept = { ...run, time: Math.min(MATCH_DURATION, run.time) };
      data.runs = best([...data.runs, kept]);
      write();
      return { run: kept, overall: ranking().indexOf(kept) + 1, ofClass: ranking(kept.classId).indexOf(kept) + 1 };
    },
    get persistent() {
      return persistent;
    },
    get equipped() {
      return data.equipped;
    },
    get sucata() {
      return data.sucata;
    },
    count: (card) => data.album[card] ?? 0,
    found(card, equipped) {
      data.album[card] = (data.album[card] ?? 0) + 1;
      if (equipped) equip(card);
      write();
    },
    equip,
    unequip(card) {
      const slot = data.equipped.lastIndexOf(card);
      if (slot < 0) return;
      data.equipped = data.equipped.filter((_, i) => i !== slot);
      write();
    },
    addSucata(amount) {
      if (!whole(amount)) return;
      data.sucata += whole(amount);
      write();
    },
  };
}
