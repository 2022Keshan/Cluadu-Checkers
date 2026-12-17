import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, isLegalMove, legalMoves, setupPosition, stateFromPosition, statusOf, moveKey } from '../../src/core';
import { BOT_LEVELS, chooseMove, playOn, type BotLevel } from '../../src/ai/bot';
import { rng } from '../core/helpers';

async function match(ivory: BotLevel, ebony: BotLevel, seed: number, timeMs: number) {
  let s = createInitialState();
  const random = rng(seed);
  for (let i = 0; i < 400 && statusOf(s).kind === 'ongoing'; i++) {
    const m = await chooseMove(s, s.turn === 'ivory' ? ivory : ebony, { random, timeMs });
    expect(m && isLegalMove(s, m)).toBe(true);
    s = applyMove(s, m!);
  }
  return statusOf(s);
}

describe('bot', () => {
  it('playOn matches engine.applyMove over whole random games', () => {
    const random = rng(5);
    for (let g = 0; g < 30; g++) {
      let s = createInitialState();
      while (statusOf(s).kind === 'ongoing') {
        const ms = legalMoves(s);
        const m = ms[Math.floor(random() * ms.length)];
        const light = playOn(s, m);
        s = applyMove(s, m);
        expect(light.board).toEqual(s.board);
        expect([light.turn, light.quietPlies]).toEqual([s.turn, s.quietPlies]);
      }
    }
  });

  it('takes a winning capture', async () => {
    const s = stateFromPosition(setupPosition({ ivory: ['b5', 'h1'], ebony: ['c6'], turn: 'ivory' }));
    for (const level of BOT_LEVELS) {
      const m = await chooseMove(s, level);
      expect(moveKey(m!)).toBe('b5xd7');
    }
  });

  it('medium and hard do not give a man away for nothing', async () => {
    // f5-e6 or f5-g6 walks into a capture by e8/g8 side men; b1 has safe moves.
    const s = stateFromPosition(setupPosition({ ivory: ['f5', 'b1'], ebony: ['e8', 'g8', 'k12'], turn: 'ivory' }));
    for (const level of ['medium', 'hard'] as const) {
      const m = await chooseMove(s, level, { random: rng(2), timeMs: 400 });
      const after = applyMove(s, m!);
      expect(legalMoves(after).some((x) => x.captures.length > 0)).toBe(false);
    }
  });

  it('returns null when aborted or when there is no move', async () => {
    const c = new AbortController();
    const p = chooseMove(createInitialState(), 'hard', { signal: c.signal, timeMs: 2000 });
    c.abort();
    expect(await p).toBeNull();
    const none = setupPosition({ ivory: [], ebony: ['c12'], turn: 'ivory' });
    expect(await chooseMove(none, 'hard')).toBeNull();
  });

  it('keeps to its time limit', async () => {
    const t = Date.now();
    await chooseMove(createInitialState(), 'hard', { timeMs: 500 });
    expect(Date.now() - t).toBeLessThan(900);
  });

  it('levels are in the right order of strength', async () => {
    const score = async (strong: BotLevel, weak: BotLevel, n: number, ms: number) => {
      let pts = 0;
      for (let g = 0; g < n; g++) {
        const asIvory = g % 2 === 0;
        const st = await match(asIvory ? strong : weak, asIvory ? weak : strong, 100 + g, ms);
        pts += st.kind === 'win' ? (st.winner === (asIvory ? 'ivory' : 'ebony') ? 1 : 0) : 0.5;
      }
      return pts / n;
    };
    const me = await score('medium', 'easy', 10, 60);
    const hm = await score('hard', 'medium', 8, 60);
    console.log('medium v easy', me, 'hard v medium', hm);
    expect(me).toBeGreaterThanOrEqual(0.8);
    expect(hm).toBeGreaterThan(0.5);
  }, 600_000);
});
