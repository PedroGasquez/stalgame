import type { PlaceId } from '../village/map';
import alfineteAlegre from '../assets/retrato-alfinete-alegre.webp';
import alfineteFala from '../assets/retrato-alfinete-fala.webp';
import alfineteTriste from '../assets/retrato-alfinete-triste.webp';
import botaoAlegre from '../assets/retrato-botao-alegre.webp';
import botaoFala from '../assets/retrato-botao-fala.webp';
import bulimAlegre from '../assets/retrato-bulim-alegre.webp';
import bulimFala from '../assets/retrato-bulim-fala.webp';
import dedalAlegre from '../assets/retrato-dedal-alegre.webp';
import dedalFala from '../assets/retrato-dedal-fala.webp';
import dedalTriste from '../assets/retrato-dedal-triste.webp';
import fitaAlegre from '../assets/retrato-fita-alegre.webp';
import fitaFala from '../assets/retrato-fita-fala.webp';
import retrosAlegre from '../assets/retrato-retros-alegre.webp';
import retrosFala from '../assets/retrato-retros-fala.webp';
import retrosTriste from '../assets/retrato-retros-triste.webp';
import type { ResidentId } from './residentacts';

// The faces of the people of Vila Retalho for the window of the conversation, from the same models
// as in the square (scripts/bake/). They are cut at the chest: the lower edge of the picture must
// touch something.

/** triste is for who loses something: a forge that failed, a card that nobody wants. */
export type Mood = 'fala' | 'alegre' | 'triste';

const FACES: Record<ResidentId, { fala: string } & Partial<Record<Mood, string>>> = {
  dedal: { fala: dedalFala, alegre: dedalAlegre, triste: dedalTriste },
  alfinete: { fala: alfineteFala, alegre: alfineteAlegre, triste: alfineteTriste },
  retros: { fala: retrosFala, alegre: retrosAlegre, triste: retrosTriste },
  botao: { fala: botaoFala, alegre: botaoAlegre },
  fita: { fala: fitaFala, alegre: fitaAlegre },
  bulim: { fala: bulimFala, alegre: bulimAlegre },
};

/** The picture as HTML, or nothing for the board and the gate. Who has no such mood just talks. */
export function portrait(id: PlaceId, mood: Mood = 'fala'): string {
  const faces = FACES[id as ResidentId];
  return faces ? `<img class="portrait" src="${faces[mood] ?? faces.fala}" width="200" height="200" alt="" draggable="false">` : '';
}

/** Fetches them all, so that none arrives after its window. Kept until the page closes. */
const fetched: HTMLImageElement[] = [];
export function loadPortraits(): void {
  if (fetched.length) return;
  for (const src of Object.values(FACES).flatMap((faces) => Object.values(faces))) {
    const picture = new Image();
    picture.src = src;
    fetched.push(picture);
  }
}
