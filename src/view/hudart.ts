import type { ClassId } from '../sim/types';

// Drawings of the interface during the match and in the ranking, as SVG text.

const INK = '#45220f';

const COLOURS: Record<ClassId, { hat: string; scarf: string }> = {
  aprendiz: { hat: '#1f8a92', scarf: '#b8324a' },
  espadachim: { hat: '#e4edf0', scarf: '#f1e7cd' },
  mago: { hat: '#f6dc8e', scarf: '#e9b23c' },
  arqueiro: { hat: '#c9572f', scarf: '#d4572a' },
};

/** The head of a class, on a square. */
export function classFace(classId: ClassId): string {
  const { hat, scarf } = COLOURS[classId];
  return `<svg class="class-face" viewBox="0 0 100 100" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
    <path d="M22 50h56v14c0 14-12 22-28 22S22 78 22 64z" fill="#f4c393"/><path d="M16 50C16 24 32 14 50 14s34 10 34 36z" fill="${hat}"/>
    <path d="M20 78c16 10 44 10 60 0l4 20H16z" fill="${scarf}"/></g>
    <ellipse cx="39" cy="63" rx="4" ry="5.5" fill="#2a1420"/><ellipse cx="61" cy="63" rx="4" ry="5.5" fill="#2a1420"/></svg>`;
}

/** The hero of a class, for the choice of the path. */
export const classPortrait = classFace;

/** What a short notice is about. */
export function noticeIcon(kind: string): string {
  return `<svg class="notice-icon" viewBox="0 0 36 36" data-kind="${kind}" aria-hidden="true"><path d="M18 3l13 7.500v15L18 33 5 25.500v-15zm0 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" fill="#eaa92c" stroke="${INK}" stroke-width="2.4" fill-rule="evenodd"/></svg>`;
}
