// M3.5 Apply, undo, game status (GDD 3.6, 3.7, 5 Undo/Restart)
import { describe, expect, it } from 'vitest';
import {
  applyMove,
  canUndo,
  countPieces,
  createInitialState,
  EngineError,
  isGameOver,
  isLegalMove,
  legalMoves,
  legalMovesFrom,
  positionString,
  statusOf,
  undo,
} from '../../src/core';
import { keys, pieceAt, play, pos, sq } from './helpers';

describe('applyMove', () => {
  it('returns a new state and never mutates the old one', () => {
    const s0 = createInitialState();
    const snap = JSON.stringify(s0);
    const s1 = play(s0, 'b5-c6');
    expect(JSON.stringify(s0)).toBe(snap);
    expect(s1).not.toBe(s0);
    expect(s1.turn).toBe('ebony');
    expect(s1.ply).toBe(1);
    expect(Object.isFrozen(s1)).toBe(true);
    expect(Object.isFrozen(s1.board)).toBe(true);
    expect(pieceAt(s1, 'c6')?.id).toBe(pieceAt(s0, 'b5')?.id);
  });

  it('rejects illegal and malformed moves with ILLEGAL_MOVE', () => {
    const s = createInitialState();
    expect(() => applyMove(s, { path: [sq('b5'), sq('b7')], captures: [] })).toThrow(EngineError);
    expect(() => applyMove(s, { path: [sq('a8'), sq('b7')], captures: [] })).toThrow(/Illegal/);
    expect(() => applyMove(s, { path: [999 as never], captures: [] })).toThrow(/Illegal move: \?/);
    expect(() => applyMove(s, null as never)).toThrow();
    expect(isLegalMove(s, null as never)).toBe(false);
    expect(isLegalMove(s, { path: 'x' as never, captures: [] })).toBe(false);
    expect(isLegalMove(s, { path: [sq('b5'), sq('c6')], captures: [] })).toBe(true);
    // right path, wrong captures
    const c = pos({ ivory: ['e4'], ebony: ['f5', 'a12'] });
    expect(isLegalMove(c, { path: [sq('e4'), sq('g6')], captures: [] })).toBe(false);
    expect(isLegalMove(c, { path: [sq('e4'), sq('g6')], captures: [sq('f5')] })).toBe(true);
  });

  it('a quiet move cannot be played while a capture is available (compulsory)', () => {
    const c = pos({ ivory: ['e4', 'b1'], ebony: ['f5', 'a12'] });
    expect(() => applyMove(c, { path: [sq('b1'), sq('a2')], captures: [] })).toThrow(EngineError);
  });
});

describe('win detection', () => {
  it('win immediately after a capture (elimination)', () => {
    const after = play(pos({ ivory: ['e4'], ebony: ['f5'] }), 'e4xg6');
    expect(statusOf(after)).toEqual({ kind: 'win', winner: 'ivory', reason: 'elimination' });
    expect(isGameOver(after)).toBe(true);
  });

  it('win by blockade after a move', () => {
    // Ebony man a2 can only go to b1; Ivory man c2 -> b... use king e4 -> b1 to block it.
    const s = pos({ ivory: ['Ke4', 'k2'], ebony: ['a2'] });
    const after = play(s, 'e4-b1');
    expect(statusOf(after)).toEqual({ kind: 'win', winner: 'ivory', reason: 'blockade' });
  });

  it('blockade at the start of a turn (no legal moves) is a loss for the side to move', () => {
    const s = pos({ ivory: ['b1'], ebony: ['a2', 'c2', 'd3'] });
    expect(statusOf(s)).toEqual({ kind: 'win', winner: 'ebony', reason: 'blockade' });
    expect(legalMoves(s)).toEqual([]);
  });

  it('no pieces for the side not to move (custom position) is also elimination', () => {
    expect(statusOf(pos({ ivory: ['b1'], ebony: [] }))).toEqual({
      kind: 'win',
      winner: 'ivory',
      reason: 'elimination',
    });
  });
});

describe('draw detection', () => {
  it('kings-only draw: immediate when neither side has men', () => {
    expect(statusOf(pos({ ivory: ['Kb1'], ebony: ['Ka12', 'Kl11'] }))).toEqual({ kind: 'draw', reason: 'kings-only' });
    const s = pos({ ivory: ['Ka2'], ebony: ['b3', 'Kl11'] });
    const after = play(s, 'a2xc4');
    expect(statusOf(after)).toEqual({ kind: 'draw', reason: 'kings-only' });
  });

  it('fifty-ply rule: 50 consecutive plies without a capture or a man move', () => {
    let s = pos({ ivory: ['Kb1', 'a2'], ebony: ['Ka12', 'l11'] });
    // shuffle kings only
    const ivoryPath = ['b1-c2', 'c2-b1'];
    const ebonyPath = ['a12-b11', 'b11-a12'];
    for (let i = 0; i < 50; i++) {
      expect(statusOf(s).kind).toBe('ongoing');
      s = play(s, i % 2 === 0 ? ivoryPath[(i / 2) % 2] : ebonyPath[((i - 1) / 2) % 2]);
      expect(s.quietPlies).toBe(i + 1);
    }
    expect(statusOf(s)).toEqual({ kind: 'draw', reason: 'fifty-ply' });
    expect(legalMoves(s)).toEqual([]);
  });

  it('a man move resets the counter; a capture resets the counter', () => {
    const s = pos({ ivory: ['Kb1', 'a2'], ebony: ['Ka12', 'l11'], quietPlies: 40 });
    expect(play(s, 'a2-b3').quietPlies).toBe(0);
    expect(play(s, 'b1-c2').quietPlies).toBe(41);
    const c = pos({ ivory: ['Kb1'], ebony: ['Kc2', 'l11'], quietPlies: 40, turn: 'ivory' });
    const afterCap = play(c, 'b1xd3');
    expect(afterCap.quietPlies).toBe(0);
  });
});

describe('victory precedence over draws', () => {
  it('elimination beats kings-only when both are true at once', () => {
    const after = play(pos({ ivory: ['Ka2'], ebony: ['b3'] }), 'a2xc4');
    expect(countPieces(after.board).ivory.men + countPieces(after.board).ebony.men).toBe(0);
    expect(statusOf(after)).toEqual({ kind: 'win', winner: 'ivory', reason: 'elimination' });
  });

  it('blockade beats the fifty-ply rule when both are true at once', () => {
    const s = pos({ ivory: ['Ke4', 'k2'], ebony: ['a2'], quietPlies: 49 });
    const after = play(s, 'e4-b1');
    expect(after.quietPlies).toBe(50);
    expect(statusOf(after)).toEqual({ kind: 'win', winner: 'ivory', reason: 'blockade' });
  });

  it('blockade beats kings-only when both are true at once', () => {
    // Ebony king on a12 hemmed in: b11 occupied by Ivory king with c10 occupied behind it.
    const s = pos({ ivory: ['Kb11', 'Kc10'], ebony: ['Ka12'], turn: 'ebony' });
    expect(statusOf(s)).toEqual({ kind: 'win', winner: 'ivory', reason: 'blockade' });
  });
});

describe('game over protection', () => {
  it('no legal moves and applyMove throws GAME_OVER after the game ends', () => {
    const after = play(pos({ ivory: ['e4', 'k2'], ebony: ['f5'] }), 'e4xg6');
    expect(legalMoves(after)).toEqual([]);
    expect(legalMovesFrom(after, sq('k2'))).toEqual([]);
    expect(isLegalMove(after, { path: [sq('k2'), sq('j3')], captures: [] })).toBe(false);
    try {
      applyMove(after, { path: [sq('k2'), sq('j3')], captures: [] });
      expect.unreachable();
    } catch (e) {
      expect((e as EngineError).code).toBe('GAME_OVER');
    }
  });
});

describe('undo', () => {
  it('undo right after a capture restores the captured pieces exactly', () => {
    const s = pos({ ivory: ['c2'], ebony: ['d3', 'd5', 'a12'] });
    const after = play(s, 'c2xe4xc6');
    const back = undo(after);
    expect(back).toBe(s);
    expect(positionString(back.board)).toBe(positionString(s.board));
    expect(back.turn).toBe('ivory');
  });

  it('undo after promotion restores the man', () => {
    const s = pos({ ivory: ['e10'], ebony: ['f11', 'a2'] });
    const back = undo(play(s, 'e10xg12'));
    expect(pieceAt(back, 'e10')).toMatchObject({ king: false });
    expect(pieceAt(back, 'f11')).not.toBeNull();
  });

  it('consecutive undos walk back to the start and restore counters', () => {
    let s = createInitialState();
    const states = [s];
    for (const k of ['b5-c6', 'c8-d7', 'c6-b7']) {
      s = play(s, k);
      states.push(s);
    }
    // b7 now attacked: Ebony must capture
    expect(keys(s).every((k) => k.includes('x'))).toBe(true);
    s = play(s, keys(s)[0]);
    states.push(s);
    for (let i = states.length - 2; i >= 0; i--) {
      s = undo(s);
      expect(s).toBe(states[i]);
      expect(s.ply).toBe(i);
    }
    expect(canUndo(s)).toBe(false);
    expect(() => undo(s)).toThrow(EngineError);
  });

  it('undo also works from a finished game', () => {
    const s = pos({ ivory: ['e4'], ebony: ['f5'] });
    const over = play(s, 'e4xg6');
    expect(statusOf(undo(over)).kind).toBe('ongoing');
  });
});
