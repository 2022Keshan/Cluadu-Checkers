import {
  applyMove,
  legalMoves,
  moveKey,
  parseSquare,
  setupPosition,
  stateFromPosition,
  type GameState,
  type SetupSpec,
} from '../../src/core';

export const sq = parseSquare;

/** Build a GameState from a compact spec, e.g. { ivory: ['e4', 'Kf1'], ebony: ['f5'] }. */
export const pos = (spec: SetupSpec): GameState => stateFromPosition(setupPosition(spec));

/** Sorted move keys of every legal move. */
export const keys = (state: GameState): string[] => legalMoves(state).map(moveKey).sort();

/** Play a move given by its key. */
export function play(state: GameState, key: string): GameState {
  const move = legalMoves(state).find((m) => moveKey(m) === key);
  if (!move) throw new Error(`Move ${key} not legal; legal: ${keys(state).join(' ')}`);
  return applyMove(state, move);
}

export const pieceAt = (state: GameState, name: string) => state.board[sq(name)];

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
