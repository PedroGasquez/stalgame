import { describe, expect, it, vi } from 'vitest';
import { CHORDS, createMusic, KING_BAR, KING_CHORDS, LAYER_AT, layersFor, notesBetween, SCORES, VILLAGE_CHORDS, UNPITCHED, type Theme } from '../src/music';

const scores = Object.entries(SCORES);

describe('as músicas', () => {
  it.each(scores)('%s não sai do tom', (_, { key, layers }) => {
    const outside = layers.flat().filter((n) => !UNPITCHED.includes(n.voice) && !key.includes(n.midi % 12));
    expect(outside).toEqual([]);
  });

  it.each(scores)('%s cabe no seu compasso de volta', (_, { beats, layers }) => {
    for (const note of layers.flat()) {
      expect(note.at).toBeGreaterThanOrEqual(0);
      expect(note.at + note.beats).toBeLessThanOrEqual(beats);
    }
  });

  it('o laço recomeça sem buraco nem nota repetida', () => {
    const { field } = SCORES;
    const whole = notesBetween(field, 0, 2 * field.beats);
    const pieces = [];
    for (let from = 0; from < 2 * field.beats; from += 0.37) {
      pieces.push(...notesBetween(field, from, Math.min(from + 0.37, 2 * field.beats)));
    }
    expect(pieces).toHaveLength(whole.length);
    expect(whole.filter((n) => n.beat === field.beats).length).toBe(whole.filter((n) => n.beat === 0).length);
  });

  it('uma vinheta não repete', () => {
    expect(notesBetween(SCORES.victory, 8, 100)).toEqual([]);
  });

  it('as camadas do campo entram conforme a horda cresce, e não piscam na beirada', () => {
    expect(LAYER_AT.map((mark) => layersFor(mark, 0))).toEqual([0, 1, 2, 3]);
    expect(layersFor(LAYER_AT[2] - 1, 2)).toBe(2);
    expect(layersFor(5, 3)).toBe(0);
  });
});

describe('o tema do Rei', () => {
  const { king } = SCORES;
  const notes = king.layers[0];
  const melody = notes.filter((n) => n.voice === 'reed').sort((a, b) => a.at - b.at);
  const chordAt = (at: number) => CHORDS[KING_CHORDS[Math.floor(at / KING_BAR)]].map((midi) => midi % 12);
  const inChord = (n: { at: number; midi: number }) => chordAt(n.at).includes(n.midi % 12);
  /** The dance limps: seven halves of a beat, felt as 2 + 2 + 3. */
  const strong = (at: number) => [0, 1, 2].includes(at % KING_BAR);

  it('manca: compassos de 7 meios tempos, um acorde em cada', () => {
    expect(KING_BAR).toBe(3.5);
    expect(king.beats).toBe(KING_CHORDS.length * KING_BAR);
    expect(king.loop).toBe(true);
  });

  it('nos tempos fortes a melodia e o baixo ficam no acorde', () => {
    const low = notes.filter((n) => n.voice === 'bass');
    expect([...melody, ...low].filter((n) => strong(n.at) && !inChord(n))).toEqual([]);
    expect(melody.filter((n) => strong(n.at)).length).toBeGreaterThan(KING_CHORDS.length * 2);
  });

  it('nota de fora do acorde é de passagem: curta e a um passo da vizinha', () => {
    melody.forEach((n, i) => {
      if (inChord(n)) return;
      const next = melody[(i + 1) % melody.length];
      expect(n.beats).toBeLessThanOrEqual(0.5);
      expect(Math.abs(next.midi - n.midi)).toBeLessThanOrEqual(3);
    });
  });

  it('os acompanhamentos tocam notas do acorde', () => {
    expect(notes.filter((n) => ['pluck', 'pad'].includes(n.voice) && !inChord(n))).toEqual([]);
  });

  it('o motivo das três batidas volta', () => {
    const rhythm = (bar: number) =>
      melody.filter((n) => Math.floor(n.at / KING_BAR) === bar).map((n) => [n.at - bar * KING_BAR, n.midi]);
    const knocked = KING_CHORDS.map((_, bar) => rhythm(bar)).filter(
      (bar) => bar.length >= 4 && [0, 0.5, 1].every((at, i) => bar[i][0] === at && bar[i][1] === bar[0][1]),
    );
    expect(knocked.length).toBeGreaterThanOrEqual(5);
  });

  it('o laço não salta: a última nota leva à primeira', () => {
    expect(Math.abs(melody.at(-1)!.midi - melody[0].midi)).toBeLessThanOrEqual(2);
  });

  it('toca ao chegar, e o campo volta depois dele', () => {
    const { ctx, starts } = fakeContext();
    const music = createMusic(() => ctx as unknown as AudioContext, () => 0.5);
    music.setOptions(true, 60, false, 70);
    for (const theme of ['field', 'king', 'field'] as const) {
      const before = starts.length;
      music.update({ theme, creatures: 0, paused: false, water: 0 });
      music.tick();
      ctx.currentTime += 1;
      music.tick();
      expect(starts.length).toBeGreaterThan(before);
    }
    music.stop();
  });
});

describe('o tema da vila', () => {
  const { village } = SCORES;
  const notes = village.layers[0];
  const melody = notes.filter((n) => n.voice === 'flute' || n.voice === 'box').sort((a, b) => a.at - b.at);
  const chordAt = (at: number) => CHORDS[VILLAGE_CHORDS[Math.floor(at / 4)]].map((midi) => midi % 12);
  const inChord = (n: { at: number; midi: number }) => chordAt(n.at).includes(n.midi % 12);
  const strong = (at: number) => at % 2 === 0;

  it('é calmo, em compassos de 4 tempos com um acorde cada, e dá a volta', () => {
    expect(village.bpm).toBeLessThan(90);
    expect(village.beats).toBe(VILLAGE_CHORDS.length * 4);
    expect([village.loop, village.layers.length]).toEqual([true, 1]);
  });

  it('nos tempos fortes e nas notas longas a melodia está no acorde, e o baixo sempre', () => {
    expect(melody.filter((n) => (strong(n.at) || n.beats > 1.5) && !inChord(n))).toEqual([]);
    expect(notes.filter((n) => ['bass', 'pad', 'pluck'].includes(n.voice) && !inChord(n))).toEqual([]);
  });

  it('nota de fora do acorde passa: curta e a um passo da seguinte', () => {
    melody.forEach((n, i) => {
      if (inChord(n)) return;
      expect(n.beats).toBeLessThanOrEqual(1);
      expect(Math.abs(melody[(i + 1) % melody.length].midi - n.midi)).toBeLessThanOrEqual(2);
    });
  });

  it('o motivo, um salto de sexta que desce devagar, abre o tema e volta', () => {
    const bar = (i: number) => melody.filter((n) => Math.floor(n.at / 4) === i);
    const shape = (i: number) => bar(i).map((n) => `${n.at - i * 4}:${n.midi}`).join();
    expect(bar(0)[1].midi - bar(0)[0].midi).toBe(9);
    expect(VILLAGE_CHORDS.filter((_, i) => shape(i) === shape(0)).length).toBeGreaterThanOrEqual(3);
  });

  it('a melodia canta por cima dos acordes, sem saltos grandes', () => {
    const top = Math.max(...notes.filter((n) => ['pad', 'pluck', 'bass'].includes(n.voice)).map((n) => n.midi));
    expect(melody.reduce((sum, n) => sum + n.midi, 0) / melody.length).toBeGreaterThan(top);
    melody.forEach((n, i) => {
      expect(Math.abs(melody[(i + 1) % melody.length].midi - n.midi)).toBeLessThanOrEqual(9);
    });
  });

  it('entra e sai suave', () => {
    const { ctx } = fakeContext();
    const fades: [number, number][] = [];
    const gain = ctx.createGain;
    ctx.createGain = () => {
      const node = gain();
      node.gain.setTargetAtTime = vi.fn((value: number, _: number, time: number) => void fades.push([value, time]));
      return node;
    };
    const music = createMusic(() => ctx as unknown as AudioContext, () => 0.5);
    music.setOptions(true, 60, false, 70);
    music.update({ theme: 'village', creatures: 0, paused: false, water: 0 });
    music.tick();
    music.stop();
    expect(fades.some(([value, time]) => value === 1 && time >= 0.3)).toBe(true);
  });
});

/** A context that only notes the pitch of what is asked to start. */
function fakeContext() {
  const starts: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime: vi.fn() });
  const node = () => ({
    connect() {}, disconnect() {}, stop() {}, start: (at?: number) => void (at !== undefined && starts.push(at)),
    gain: param(), frequency: param(), Q: param(),
  });
  const ctx = {
    state: 'running', currentTime: 0, sampleRate: 100, destination: {},
    createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  return { ctx, starts };
}

describe('quem toca', () => {
  const setup = (theme: Theme) => {
    const { ctx, starts } = fakeContext();
    const music = createMusic(() => ctx as unknown as AudioContext, () => 0.5);
    const show = (next: Theme) => {
      music.update({ theme: next, creatures: 0, paused: false, water: 0 });
      music.tick();
      music.stop();
    };
    /** Runs the clock, and says how many sounds were written meanwhile. */
    const run = (seconds: number) => {
      const before = starts.length;
      for (let t = 0; t < seconds; t += 0.2) {
        ctx.currentTime += 0.2;
        music.tick();
      }
      return starts.length - before;
    };
    show(theme);
    return { ctx, music, show, run, starts };
  };

  it('escreve as notas um pouco à frente, no relógio do áudio', () => {
    const { ctx, run, starts } = setup('title');
    run(5);
    expect(Math.max(...starts)).toBeGreaterThan(ctx.currentTime);
    expect(Math.max(...starts)).toBeLessThan(ctx.currentTime + 4);
  });

  it('depois de uma travada não solta o passado de uma vez', () => {
    const { ctx, music, run, starts } = setup('field');
    run(2);
    ctx.currentTime += 30;
    const before = starts.length;
    music.tick();
    expect(starts.slice(before).filter((at) => at < ctx.currentTime - 0.1)).toEqual([]);
  });

  it('com a música desligada não escreve nota nenhuma', () => {
    const { music, run } = setup('silence');
    music.setOptions(false, 60, false, 70);
    const { show } = { show: (theme: Theme) => music.update({ theme, creatures: 0, paused: false, water: 0 }) };
    show('field');
    music.stop();
    expect(run(5)).toBe(0);
  });

  it('a vinheta do fim toca uma vez, mesmo passando pelo álbum', () => {
    const { music, show, run } = setup('field');
    music.setOptions(true, 60, false, 70); // without birds, to count only the music
    run(1);
    show('defeat');
    expect(run(8)).toBeGreaterThan(0);
    expect(run(8)).toBe(0);
    show('title');
    run(3);
    show('defeat');
    run(2);
    expect(run(8)).toBe(0);
  });
});
