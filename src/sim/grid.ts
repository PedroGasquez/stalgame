import type { Enemy, Vec } from './types';

const CELL = 2;

const cellOf = (v: number) => Math.floor(v / CELL);
/** Unique while cell coordinates stay within ±32768. */
const keyOf = (cx: number, cz: number) => cx * 65536 + cz;

/** Spatial hash for neighbour search. Positions are read at rebuild time. */
export class Grid {
  private cells = new Map<number, Enemy[]>();

  rebuild(items: Enemy[]): void {
    this.cells.clear();
    for (const item of items) {
      const key = keyOf(cellOf(item.pos.x), cellOf(item.pos.z));
      const cell = this.cells.get(key);
      if (cell) cell.push(item);
      else this.cells.set(key, [item]);
    }
  }

  /** Items whose centre is within r of p. */
  query(p: Vec, r: number): Enemy[] {
    const found: Enemy[] = [];
    for (let cx = cellOf(p.x - r); cx <= cellOf(p.x + r); cx++) {
      for (let cz = cellOf(p.z - r); cz <= cellOf(p.z + r); cz++) {
        for (const item of this.cells.get(keyOf(cx, cz)) ?? []) {
          const dx = item.pos.x - p.x;
          const dz = item.pos.z - p.z;
          if (dx * dx + dz * dz <= r * r) found.push(item);
        }
      }
    }
    return found;
  }
}
