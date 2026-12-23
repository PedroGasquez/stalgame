import { describe, expect, it, vi } from 'vitest';
import { createMusic, LAYER_AT, layersFor, notesBetween, SCORES, UNPITCHED, type Theme } from '../src/music';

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
