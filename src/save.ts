import { CARD_SLOTS, CARDS } from './sim/data';
import type { CardId } from './sim/types';

// What stays on the device between matches: the album, the equipped cards and the sucata.

export const SAVE_KEY = 'stalgame.save';
const VERSION = 1;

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
  /** Does nothing for a card never found, already equipped, or with both slots taken. */
  equip(card: CardId): void;
  unequip(card: CardId): void;
  addSucata(amount: number): void;
};

type Data = { album: Partial<Record<CardId, number>>; equipped: CardId[]; sucata: number };

const isCard = (value: unknown): value is CardId => typeof value === 'string' && Object.hasOwn(CARDS, value);
const whole = (value: unknown) =>
  typeof value === 'number' && value > 0 && Number.isFinite(value) ? Math.floor(value) : 0;

/** Keeps of a stored text only what makes sense. */
function parse(text: string | null): Data {
  const data: Data = { album: {}, equipped: [], sucata: 0 };
  try {
    const saved = JSON.parse(text ?? '{}');
    for (const [card, count] of Object.entries(saved?.album ?? {})) {
      if (isCard(card) && whole(count)) data.album[card] = whole(count);
    }
    if (Array.isArray(saved?.equipped)) {
      const known = (saved.equipped as unknown[]).filter((card): card is CardId => isCard(card) && !!data.album[card]);
      data.equipped = [...new Set(known)].slice(0, CARD_SLOTS);
    }
    data.sucata = whole(saved?.sucata);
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
    if (!data.album[card] || data.equipped.includes(card) || data.equipped.length >= CARD_SLOTS) return;
    data.equipped = [...data.equipped, card];
    write();
  };

  return {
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
      data.equipped = data.equipped.filter((other) => other !== card);
      write();
    },
    addSucata(amount) {
      if (!whole(amount)) return;
      data.sucata += whole(amount);
      write();
    },
  };
}
