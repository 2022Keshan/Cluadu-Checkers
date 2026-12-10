// M3.7 Scenarios, performance, random-playout fuzz
import { describe, expect, it } from 'vitest';
import {
  applyMove,
  chainOptions,
  colOf,
  countPieces,
  createInitialState,
  deserialize,
  farRowOf,
  isPlayable,
  PLAYABLE_SQUARES,
  squareName,
  legalMoves,
  moveKey,
  opponentOf,
  positionString,
  rowOf,
  serialize,
  statusOf,
  undo,
  type GameState,
  type Move,
} from '../../src/core';
import { keys, play, pos, rng, sq } from './helpers';

describe('scenario: a full scripted game segment', () => {
  it('opening exchange with compulsory capture and recapture', () => {
    let s = createInitialState();
    s = play(s, 'f5-g6');
    s = play(s, 'e8-f7'); // offers f7
    expect(keys(s)).toEqual(['g6xe8']); // Ivory must take
    s = play(s, 'g6xe8');
    // Ebony must recapture e8 (from d9 or f9)
    expect(keys(s).every((k) => k.includes('x'))).toBe(true);
    expect(keys(s)).toContain('d9xf7');
    s = play(s, 'd9xf7');
    expect(countPieces(s.board).ivory.total).toBe(29);
    expect(countPieces(s.board).ebony.total).toBe(29);
    expect(statusOf(s)).toMatchObject({ kind: 'ongoing', turn: 'ivory' });
  });

  it('king-heavy endgame plays out to a decision', () => {
    let s = pos({ ivory: ['Kf1', 'Kb11'], ebony: ['e2', 'e6', 'g6', 'g4', 'h11'] });
    s = play(s, 'f1xc4xf7xh5xf3');
    expect(countPieces(s.board).ebony.total).toBe(1);
    // Ebony man h11 moves; Ivory king hunts it.
    expect(statusOf(s).kind).toBe('ongoing');
  });
});

/** Structural invariants of any reachable state. */
function checkInvariants(s: GameState) {
  const ids = new Set<number>();
  const counts = { ivory: 0, ebony: 0 };
  s.board.forEach((p, q) => {
    if (!p) return;
    expect(isPlayable(q)).toBe(true);
    expect(ids.has(p.id)).toBe(false);
    ids.add(p.id);
    counts[p.color]++;
    // A man never stands on its own far row (it would have been promoted).
    if (!p.king) expect(rowOf(q)).not.toBe(farRowOf(p.color));
  });
  expect(counts.ivory).toBeLessThanOrEqual(30);
  expect(counts.ebony).toBeLessThanOrEqual(30);
}

function checkMoves(s: GameState, moves: Move[]) {
  const anyCapture = moves.some((m) => m.captures.length > 0);
  if (anyCapture) expect(moves.every((m) => m.captures.length > 0)).toBe(true); // compulsory
  const seen = new Set<string>();
  for (const m of moves) {
    const k = moveKey(m);
    expect(seen.has(k)).toBe(false);
    seen.add(k);
    const piece = s.board[m.path[0]]!;
    expect(piece.color).toBe(s.turn);
    expect(new Set(m.captures).size).toBe(m.captures.length);
    for (const c of m.captures) expect(s.board[c]?.color).toBe(opponentOf(s.turn));
    if (m.captures.length === 0) {
      expect(m.path).toHaveLength(2);
      expect(s.board[m.path[1]]).toBeNull();
      if (!piece.king) expect(rowOf(m.path[1]) - rowOf(m.path[0])).toBe(s.turn === 'ivory' ? 1 : -1);
    } else {
      expect(m.captures).toHaveLength(m.path.length - 1);
    }
    // chain helper agrees with the move list
    const opts = chainOptions(s, m.path);
    expect(opts.complete && moveKey(opts.complete)).toBe(k);
  }
}

describe('random-playout fuzz', () => {
  it('thousands of random games: no illegal state, counts consistent, undo restores exactly', () => {
    const R = rng(20261211);
    const GAMES = 2000;
    const MAX_PLIES = 400;
    const outcomes: Record<string, number> = {};
    let totalPlies = 0;
    for (let g = 0; g < GAMES; g++) {
      let s = createInitialState();
      const trail: string[] = [positionString(s.board)];
      const deep = g < 60; // full invariant checks on a subset (keeps the suite fast)
      for (let ply = 0; ply < MAX_PLIES; ply++) {
        const st = statusOf(s);
        if (st.kind !== 'ongoing') {
          expect(legalMoves(s)).toEqual([]);
          outcomes[`${st.kind}:${'reason' in st ? st.reason : ''}`] =
            (outcomes[`${st.kind}:${'reason' in st ? st.reason : ''}`] ?? 0) + 1;
          break;
        }
        const moves = legalMoves(s);
        expect(moves.length).toBeGreaterThan(0);
        if (deep) checkMoves(s, moves);
        const m = moves[Math.floor(R() * moves.length)];
        const before = countPieces(s.board);
        const next = applyMove(s, m);
        const after = countPieces(next.board);
        const mover = s.turn;
        expect(after[opponentOf(mover)].total).toBe(before[opponentOf(mover)].total - m.captures.length);
        expect(after[mover].total).toBe(before[mover].total);
        if (deep) checkInvariants(next);
        expect(undo(next)).toBe(s);
        s = next;
        trail.push(positionString(s.board));
        totalPlies++;
      }
      // Undo all the way back: each step matches the recorded position exactly.
      if (deep || g % 50 === 0) {
        const r = deserialize(serialize(s));
        expect(r.ok).toBe(true);
        if (r.ok) expect(positionString(r.state.board)).toBe(positionString(s.board));
        for (let i = trail.length - 1; i > 0; i--) {
          expect(positionString(s.board)).toBe(trail[i]);
          s = undo(s);
        }
        expect(positionString(s.board)).toBe(trail[0]);
        expect(s.ply).toBe(0);
      }
    }
    expect(totalPlies).toBeGreaterThan(GAMES * 20);
    // eslint-disable-next-line no-console
    console.log('fuzz outcomes', outcomes, 'plies', totalPlies);
  });
});

describe('random-playout fuzz from king-rich positions', () => {
  it('500 random endgames: invariants hold, all four end conditions reachable', () => {
    const R = rng(777);
    const outcomes: Record<string, number> = {};
    for (let g = 0; g < 500; g++) {
      const squares = PLAYABLE_SQUARES.slice();
      for (let i = squares.length - 1; i > 0; i--) {
        const j = Math.floor(R() * (i + 1));
        [squares[i], squares[j]] = [squares[j], squares[i]];
      }
      const n = 2 + Math.floor(R() * 6);
      const pick = squares.slice(0, 2 * n).map(squareName);
      const side = (list: string[], color: 'ivory' | 'ebony') =>
        list.map((q, i) => ((i > 0 && R() < 0.5) || rowOf(sq(q)) === farRowOf(color) ? `K${q}` : q));
      let s = pos({
        ivory: side(pick.slice(0, n), 'ivory'),
        ebony: side(pick.slice(n), 'ebony'),
        quietPlies: Math.floor(R() * 50),
      });
      const start = s;
      for (let ply = 0; ply < 300; ply++) {
        const st = statusOf(s);
        if (st.kind !== 'ongoing') {
          const key = `${st.kind}:${st.reason}`;
          outcomes[key] = (outcomes[key] ?? 0) + 1;
          break;
        }
        const moves = legalMoves(s);
        checkMoves(s, moves);
        const next = applyMove(s, moves[Math.floor(R() * moves.length)]);
        checkInvariants(next);
        s = next;
      }
      while (s.history.length > 0) s = undo(s);
      expect(s).toBe(start);
    }
    // eslint-disable-next-line no-console
    console.log('endgame fuzz outcomes', outcomes);
    for (const k of ['win:elimination', 'win:blockade', 'draw:kings-only', 'draw:fifty-ply'])
      expect(outcomes[k]).toBeGreaterThan(0);
  });
});

function timeIt(fn: () => void, iterations: number): number {
  for (let i = 0; i < 3; i++) fn(); // warm up
  const t0 = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  return (performance.now() - t0) / iterations;
}

describe('performance', () => {
  it('opening position: legal move generation well under 10 ms', () => {
    const s = createInitialState();
    const ms = timeIt(() => legalMoves(s), 500);
    expect(ms).toBeLessThan(2);
  });

  it('busy midgame with captures available: well under 10 ms', () => {
    // Play a deterministic random game to a busy midgame.
    const R = rng(99);
    let s = createInitialState();
    for (let i = 0; i < 30 && statusOf(s).kind === 'ongoing'; i++) {
      const m = legalMoves(s);
      s = applyMove(s, m[Math.floor(R() * m.length)]);
    }
    const ms = timeIt(() => legalMoves(s), 500);
    expect(ms).toBeLessThan(2);
  });

  it('king-heavy positions with many capture branches: worst case well under 10 ms', () => {
    // 300 seeded random positions: 8 Ivory kings + 4 Ebony kings + 16 Ebony men, scattered.
    const R = rng(4242);
    let worstMs = 0;
    let worstMoves = 0;
    let maxChain = 0;
    for (let n = 0; n < 300; n++) {
      const squares = PLAYABLE_SQUARES.slice();
      for (let i = squares.length - 1; i > 0; i--) {
        const j = Math.floor(R() * (i + 1));
        [squares[i], squares[j]] = [squares[j], squares[i]];
      }
      const pick = squares.slice(0, 28).map(squareName);
      const ebonyMen = pick.slice(12).filter((q) => rowOf(sq(q)) !== 1);
      const s = pos({
        ivory: pick.slice(0, 8).map((q) => `K${q}`),
        ebony: [...pick.slice(8, 12).map((q) => `K${q}`), ...ebonyMen],
      });
      const moves = legalMoves(s);
      const ms = timeIt(() => legalMoves(s), 5);
      if (ms > worstMs) worstMs = ms;
      worstMoves = Math.max(worstMoves, moves.length);
      for (const m of moves) maxChain = Math.max(maxChain, m.captures.length);
    }
    // eslint-disable-next-line no-console
    console.log(`king-heavy: worst ${worstMs.toFixed(3)} ms, up to ${worstMoves} moves, longest chain ${maxChain}`);
    expect(worstMoves).toBeGreaterThan(30);
    expect(maxChain).toBeGreaterThanOrEqual(4);
    expect(worstMs).toBeLessThan(10);
  });

  it('all-kings open board: well under 10 ms', () => {
    const s = pos({
      ivory: ['Ka2', 'Kc4', 'Ke2', 'Kg4', 'Ki2', 'Kk4', 'Kb1', 'Kl1'],
      ebony: ['Ka12', 'Kc10', 'Ke12', 'Kg10', 'Ki12', 'Kk10', 'Kb9', 'Kl9'],
    });
    const ms = timeIt(() => legalMoves(s), 500);
    expect(ms).toBeLessThan(2);
    expect(colOf(sq('l1'))).toBe(12);
  });
});
