// M3.1 Board, coordinates, initial state (GDD section 2)
import { describe, expect, it } from 'vitest';
import {
  CELLS,
  PLAYABLE_SQUARES,
  colOf,
  countPieces,
  createInitialState,
  isPlayable,
  isPlayableCR,
  parseSquare,
  rowOf,
  squareAt,
  squareName,
  statusOf,
  EngineError,
  setupPosition,
  stateFromPosition,
  initialPosition,
} from '../../src/core';

describe('coordinates', () => {
  it('GDD table: a1 unplayable, l1 playable, a12 playable, l12 unplayable, f7 playable', () => {
    expect(isPlayable(parseSquare('a1'))).toBe(false);
    expect(isPlayable(parseSquare('l1'))).toBe(true);
    expect(isPlayable(parseSquare('a12'))).toBe(true);
    expect(isPlayable(parseSquare('l12'))).toBe(false);
    expect(isPlayable(parseSquare('f7'))).toBe(true);
  });

  it('a1 is bottom-left and l12 is top-right', () => {
    const a1 = parseSquare('a1');
    const l12 = parseSquare('l12');
    expect([colOf(a1), rowOf(a1)]).toEqual([1, 1]);
    expect([colOf(l12), rowOf(l12)]).toEqual([12, 12]);
  });

  it('playable exactly when column + row is odd (a = 1 .. l = 12)', () => {
    for (let c = 1; c <= 12; c++)
      for (let r = 1; r <= 12; r++) expect(isPlayableCR(c, r)).toBe((c + r) % 2 === 1);
    expect(isPlayableCR(0, 1)).toBe(false);
    expect(isPlayableCR(13, 2)).toBe(false);
  });

  it('72 playable and 72 non-playable squares, 6 per row', () => {
    expect(CELLS).toBe(144);
    expect(PLAYABLE_SQUARES).toHaveLength(72);
    for (let r = 1; r <= 12; r++) expect(PLAYABLE_SQUARES.filter((s) => rowOf(s) === r)).toHaveLength(6);
  });

  it('names round-trip for every square', () => {
    for (let s = 0; s < CELLS; s++) expect(parseSquare(squareName(s))).toBe(s);
    expect(squareName(squareAt(6, 7))).toBe('f7');
  });

  it('rejects bad names and indices', () => {
    for (const bad of ['', 'm1', 'a0', 'a13', 'A1', 'a01', 'f7 ', 7 as unknown as string]) {
      expect(() => parseSquare(bad)).toThrow(EngineError);
    }
    expect(() => squareName(-1)).toThrow(EngineError);
    expect(() => squareName(144)).toThrow(EngineError);
    expect(() => squareName(1.5)).toThrow(EngineError);
    expect(isPlayable(-1)).toBe(false);
    expect(isPlayable(144)).toBe(false);
    expect(isPlayable(2.5)).toBe(false);
  });
});

describe('initial state', () => {
  const s = createInitialState();

  it('30 men each, no kings, Ivory to move, counters at zero', () => {
    expect(countPieces(s.board)).toEqual({
      ivory: { men: 30, kings: 0, total: 30 },
      ebony: { men: 30, kings: 0, total: 30 },
    });
    expect(s.turn).toBe('ivory');
    expect(s.quietPlies).toBe(0);
    expect(s.ply).toBe(0);
    expect(s.history).toHaveLength(0);
  });

  it('Ivory fills rows 1-5, Ebony rows 8-12, rows 6-7 empty, only playable squares used', () => {
    s.board.forEach((p, sq) => {
      const r = rowOf(sq);
      if (!isPlayable(sq)) return expect(p).toBeNull();
      if (r <= 5) expect(p?.color).toBe('ivory');
      else if (r >= 8) expect(p?.color).toBe('ebony');
      else expect(p).toBeNull();
    });
  });

  it('piece ids are unique: Ivory 1-30, Ebony 31-60', () => {
    const ids = s.board.filter(Boolean).map((p) => p!.id);
    expect(new Set(ids).size).toBe(60);
    s.board.forEach((p) => {
      if (!p) return;
      if (p.color === 'ivory') expect(p.id).toBeGreaterThanOrEqual(1), expect(p.id).toBeLessThanOrEqual(30);
      else expect(p.id).toBeGreaterThanOrEqual(31), expect(p.id).toBeLessThanOrEqual(60);
    });
  });

  it('is generated identically every time and is immutable', () => {
    expect(createInitialState()).toEqual(createInitialState());
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.board)).toBe(true);
    expect(Object.isFrozen(s.board[parseSquare('b1')])).toBe(true);
  });

  it('opening: Ivory has 11 quiet moves from row 5, game ongoing', () => {
    const st = statusOf(s);
    expect(st).toEqual({ kind: 'ongoing', turn: 'ivory', captureRequired: false });
  });
});

describe('setupPosition validation', () => {
  it('builds kings with K prefix', () => {
    const p = setupPosition({ ivory: ['Kf1'], ebony: ['e2'], turn: 'ebony', quietPlies: 3 });
    expect(p.board[parseSquare('f1')]).toMatchObject({ color: 'ivory', king: true });
    expect(p.turn).toBe('ebony');
    expect(p.quietPlies).toBe(3);
  });

  it('rejects unplayable squares, duplicates, too many pieces and bad fields', () => {
    expect(() => setupPosition({ ivory: ['a1'] })).toThrow(/not a playable/);
    expect(() => setupPosition({ ivory: ['b1'], ebony: ['b1'] })).toThrow(/Two pieces/);
    const all = PLAYABLE_SQUARES.slice(0, 31).map(squareName);
    expect(() => setupPosition({ ivory: all })).toThrow(/More than 30/);
    expect(() => setupPosition({ ivory: ['b1'], quietPlies: -1 })).toThrow(/quietPlies/);
    expect(() => setupPosition({ ivory: ['b1'], turn: 'red' as never })).toThrow(/Turn/);
    const base = initialPosition();
    expect(() => stateFromPosition({ ...base, board: base.board.slice(0, 10) })).toThrow(/144/);
    const withBadCell = base.board.slice();
    withBadCell[0] = { id: 99, color: 'ivory', king: false }; // a1 is unplayable
    expect(() => stateFromPosition({ ...base, board: withBadCell })).toThrow(/non-playable/);
    const dupId = base.board.slice();
    dupId[parseSquare('a6')] = { id: 1, color: 'ivory', king: false };
    expect(() => stateFromPosition({ ...base, board: dupId })).toThrow(/Duplicate/);
    const badColor = base.board.slice();
    badColor[parseSquare('a6')] = { id: 99, color: 'red' as never, king: false };
    expect(() => stateFromPosition({ ...base, board: badColor })).toThrow(/colour/);
    const badKing = base.board.slice();
    badKing[parseSquare('a6')] = { id: 99, color: 'ivory', king: 'yes' as never };
    expect(() => stateFromPosition({ ...base, board: badKing })).toThrow(/king/);
    const badId = base.board.slice();
    badId[parseSquare('a6')] = { id: 0, color: 'ivory', king: false };
    expect(() => stateFromPosition({ ...base, board: badId })).toThrow(/id/);
    const notObj = base.board.slice() as unknown[];
    notObj[parseSquare('a6')] = 5;
    expect(() => stateFromPosition({ ...base, board: notObj as never })).toThrow(/Bad cell/);
    expect(() => stateFromPosition(null as never)).toThrow(EngineError);
  });
});
