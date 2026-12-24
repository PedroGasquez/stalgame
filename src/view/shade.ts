import type * as THREE from 'three';

/** How dark each place of a square of land is, from 0 to 1, under what hides the sun. The middle of the square is 0, 0. */
export class Shade {
  readonly map: Float32Array;
  private readonly unit: number;

  /** size is the side of the square in units. */
  constructor(private readonly size: number, readonly texels: number) {
    this.map = new Float32Array(texels * texels);
    this.unit = texels / size;
  }

  private texelAt(value: number): number {
    return (value + this.size / 2) * this.unit - 0.5;
  }

  private darken(col: number, row: number, dark: number): void {
    if (col < 0 || row < 0 || col >= this.texels || row >= this.texels) return;
    const at = row * this.texels + col;
    this.map[at] = Math.max(this.map[at], dark);
  }

  /** x and z of its three corners, on the ground. */
  triangle(corners: number[], dark = 0.85): void {
    const [ax, ay, bx, by, cx, cy] = corners.map((value) => this.texelAt(value));
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) return;
    for (let row = Math.ceil(Math.min(ay, by, cy)); row <= Math.max(ay, by, cy); row++) {
      for (let col = Math.ceil(Math.min(ax, bx, cx)); col <= Math.max(ax, bx, cx); col++) {
        const u = ((col - ax) * (cy - ay) - (row - ay) * (cx - ax)) / area;
        const v = ((bx - ax) * (row - ay) - (by - ay) * (col - ax)) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) this.darken(col, row, dark);
      }
    }
  }

  round(x: number, z: number, rx: number, rz: number, dark: number): void {
    const [cx, cy, wide, high] = [this.texelAt(x), this.texelAt(z), rx * this.unit, rz * this.unit];
    for (let row = Math.ceil(cy - high); row <= cy + high; row++) {
      for (let col = Math.ceil(cx - wide); col <= cx + wide; col++) {
        const away = Math.hypot((col - cx) / wide, (row - cy) / high);
        this.darken(col, row, dark * Math.min(1, Math.max(0, (1 - away) * 3)));
      }
    }
  }

  /** The shadow of a crown falls away from the sun, as far as the crown is high. */
  crown(x: number, z: number, high: number, wide: number, sun: THREE.Vector3): void {
    const far = high / sun.y;
    this.round(x - sun.x * far, z - sun.z * far, wide * 1.15, wide, 1);
    this.round(x + 0.3, z - 0.15, wide * 0.6, wide * 0.36, 0.8);
  }

  /** With soft edges. */
  soft(col: number, row: number): number {
    const { map, texels } = this;
    const at = row * texels + col;
    const last = texels - 1;
    return (map[at] * 2 + map[col ? at - 1 : at] + map[col < last ? at + 1 : at] + map[row ? at - texels : at] + map[row < last ? at + texels : at]) / 6;
  }

  /** At a point of the land. */
  at(x: number, z: number): number {
    const last = this.texels - 1;
    const [col, row] = [x, z].map((value) => Math.min(last, Math.max(0, Math.round(this.texelAt(value)))));
    return this.soft(col, row);
  }
}
