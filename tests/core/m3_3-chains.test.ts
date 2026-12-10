// M3.3 Capture chains and promotion timing (GDD 3.3, 3.5)
import { describe, expect, it } from 'vitest';
import { legalMoves, countPieces, chainOptions, previewChain, colOf, rowOf } from '../../src/core';
import { keys, pieceAt, play, pos, sq } from './helpers';

describe('capture chains (men)', () => {
  it('the same piece must continue capturing; the turn cannot stop mid-chain', () => {
    const s = pos({ ivory: ['c2'], ebony: ['d3', 'd5', 'a12'] });
    expect(keys(s)).toEqual(['c2xe4xc6']); // stopping at e4 is not a legal move
  });

  it('branching chains: every complete branch is legal (longest NOT required)', () => {
    // From e4 the man can take d5 (ends at c6) or f5 then f7 (longer).
    const s = pos({ ivory: ['c2'], ebony: ['d3', 'd5', 'f5', 'f7', 'a12'] });
    expect(keys(s)).toEqual(['c2xe4xc6', 'c2xe4xg6xe8']);
  });

  it('a shorter capture from another piece is allowed even when a longer chain exists', () => {
    const s = pos({ ivory: ['c2', 'k2'], ebony: ['d3', 'd5', 'j3', 'a12'] });
    expect(keys(s)).toEqual(['c2xe4xc6', 'k2xi4']);
  });

  it('direction may change between jumps (forward then backward)', () => {
    const s = pos({ ivory: ['c4'], ebony: ['d5', 'f5', 'a12'] });
    // c4 x d5 -> e6, then backward x f5 -> g4
    expect(keys(s)).toEqual(['c4xe6xg4']);
  });

  it('chain returning to its origin square (origin is free once the piece leaves)', () => {
    const s = pos({ ivory: ['e4'], ebony: ['d5', 'd7', 'f7', 'f5', 'a12'] });
    expect(keys(s)).toEqual(['e4xc6xe8xg6xe4', 'e4xg6xe8xc6xe4']);
    const after = play(s, 'e4xc6xe8xg6xe4');
    expect(pieceAt(after, 'e4')).toMatchObject({ color: 'ivory', king: false });
    expect(countPieces(after.board).ebony.total).toBe(1);
  });

  it('a captured piece cannot be captured again', () => {
    for (const m of legalMoves(pos({ ivory: ['e4'], ebony: ['d5', 'd7', 'f7', 'f5', 'a12'] }))) {
      expect(new Set(m.captures).size).toBe(m.captures.length);
    }
    // After c4 x d5 -> e6 the man cannot jump d5 back (it is still on the board but already taken).
    expect(keys(pos({ ivory: ['c4'], ebony: ['d5', 'a12'] }))).toEqual(['c4xe6']);
  });

  it('men can never land on a captured square (landings and victims lie on different sub-lattices)', () => {
    for (const m of legalMoves(pos({ ivory: ['e4'], ebony: ['d5', 'd7', 'f7', 'f5', 'd3', 'f3'] }))) {
      for (const landing of m.path.slice(1)) expect(m.captures).not.toContain(landing);
      for (const c of m.captures) expect((colOf(c) - colOf(m.path[0])) % 2).not.toBe(0);
    }
  });

  it('captured pieces stay during the chain and are removed together at the end', () => {
    const s = pos({ ivory: ['c2'], ebony: ['d3', 'd5', 'a12'] });
    const mid = previewChain(s, [sq('c2'), sq('e4')]);
    expect(mid.board[sq('d3')]).not.toBeNull(); // still on the board mid-chain
    expect(mid.board[sq('e4')]).toMatchObject({ color: 'ivory' });
    expect(mid.board[sq('c2')]).toBeNull();
    expect(mid.captured).toEqual([sq('d3')]);
    const after = play(s, 'c2xe4xc6');
    expect(after.board[sq('d3')]).toBeNull();
    expect(after.board[sq('d5')]).toBeNull();
    expect(after.history[0].removed.map((r) => r.square)).toEqual([sq('d3'), sq('d5')]);
  });
});

describe('promotion timing', () => {
  it('a man that ends its turn on the far row becomes a king (quiet move)', () => {
    const after = play(pos({ ivory: ['d11'], ebony: ['a10'] }), 'd11-c12');
    expect(pieceAt(after, 'c12')).toMatchObject({ king: true });
    expect(after.history[0].promoted).toBe(true);
  });

  it('a capture chain ending on the far row promotes', () => {
    const after = play(pos({ ivory: ['e10'], ebony: ['f11', 'a2'] }), 'e10xg12');
    expect(pieceAt(after, 'g12')).toMatchObject({ king: true });
  });

  it('Ebony promotes on row 1', () => {
    const after = play(pos({ ivory: ['l11'], ebony: ['c2'], turn: 'ebony' }), 'c2-b1');
    expect(pieceAt(after, 'b1')).toMatchObject({ color: 'ebony', king: true });
  });

  it('reaching the far row mid-chain does not promote; the chain finishes as a man', () => {
    // e10 x f11 -> g12 (far row), then backward x h11 -> i10. k8 is two squares away:
    // a king could take it from i10, a man cannot.
    const s = pos({ ivory: ['e10'], ebony: ['f11', 'h11', 'k8'] });
    expect(keys(s)).toEqual(['e10xg12xi10']);
    const after = play(s, 'e10xg12xi10');
    expect(pieceAt(after, 'i10')).toMatchObject({ color: 'ivory', king: false });
    expect(after.history[0].promoted).toBe(false);
    expect(rowOf(sq('g12'))).toBe(12);
  });

  it('chainOptions guides a chain step by step', () => {
    const s = pos({ ivory: ['c2'], ebony: ['d3', 'd5', 'f5', 'f7', 'a12'] });
    const a = chainOptions(s, [sq('c2')]);
    expect(a.next).toEqual([sq('e4')]);
    expect(a.complete).toBeNull();
    expect(a.mustContinue).toBe(false);
    const b = chainOptions(s, [sq('c2'), sq('e4')]);
    expect(b.next.slice().sort()).toEqual([sq('c6'), sq('g6')].sort());
    expect(b.mustContinue).toBe(true);
    expect(b.captured).toEqual([sq('d3')]);
    const c = chainOptions(s, [sq('c2'), sq('e4'), sq('c6')]);
    expect(c.complete?.captures).toEqual([sq('d3'), sq('d5')]);
    expect(c.next).toEqual([]);
    expect(c.mustContinue).toBe(false);
    expect(chainOptions(s, []).moves).toEqual([]);
    expect(chainOptions(s, [sq('a12')]).moves).toEqual([]);
    expect(previewChain(s, [sq('c2')]).captured).toEqual([]);
  });
});
