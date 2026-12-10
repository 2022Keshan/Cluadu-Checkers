/**
 * Picks a short, seeded random game (played entirely by the engine) that contains a capture
 * chain of 2+ jumps, a promotion and a decisive result, and writes it as a list of square
 * paths for the Playwright run to tap through. Run: npm run e2e:gen
 */
/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import {
  applyMove,
  createInitialState,
  legalMoves,
  moveKey,
  serialize,
  setupPosition,
  squareName,
  stateFromPosition,
  statusOf,
} from '../src/core';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

it('generate scripted game', () => {
  let best: { seed: number; moves: string[][]; keys: string[]; result: string } | null = null;
  for (let seed = 1; seed < 4000; seed++) {
    const R = rng(seed);
    let s = createInitialState();
    const moves: string[][] = [];
    const keys: string[] = [];
    let chain = false;
    let promo = false;
    while (statusOf(s).kind === 'ongoing' && moves.length < 400) {
      const legal = legalMoves(s);
      // Prefer captures of the largest size half of the time so games end sooner.
      const m = legal[Math.floor(R() * legal.length)];
      if (m.captures.length >= 2) chain = true;
      s = applyMove(s, m);
      if (s.history[s.history.length - 1].promoted) promo = true;
      moves.push(m.path.map(squareName));
      keys.push(moveKey(m));
    }
    const st = statusOf(s);
    if (st.kind === 'win' && chain && promo && (!best || moves.length < best.moves.length)) {
      best = { seed, moves, keys, result: `${st.winner} wins by ${st.reason}` };
    }
  }
  if (!best) throw new Error('no game found');
  // A kings-only draw scenario: Ivory king a2 takes the last man (b3); both sides keep kings.
  const drawStart = stateFromPosition(setupPosition({ ivory: ['Ka2', 'Kk2'], ebony: ['b3', 'Kl11'] }));
  writeFileSync(
    'e2e/scripted-game.json',
    JSON.stringify({ ...best, drawSave: serialize(drawStart), drawMove: ['a2', 'c4'] }, null, 1),
  );
  console.log(`seed ${best.seed}: ${best.moves.length} plies, ${best.result}`);
});
