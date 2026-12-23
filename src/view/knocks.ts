// The moments of the arrival and of the defeat of the Rei that are seen and heard at once: the
// screen trembles in scene.ts exactly when sound.ts plays them. Seconds of the match.

/** Three knocks on wood when the warning starts, and three more just before a fall that takes this long. */
export function knocks(time: number): number[] {
  const first = [0, 0.45, 0.9];
  const last = [1.5, 1.05, 0.6].map((left) => time - left);
  return time > 4 ? [...first, ...last] : first;
}

/** From his defeat until the doors burst and the clothes fly out. The same as KING_END * KING_BEAT.fim in king.ts. */
export const KING_BURST = 0.84;
