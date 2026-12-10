import { RAYS, forwardOf, isPlayable, parseSquare, squareName } from './board';
import type { Board, Color, Move, Piece, Position, Square } from './types';

/*
 * Move generation (GDD 3.1 - 3.4).
 *
 * Capture chains are generated depth-first on a scratch copy of the board:
 *  - the moving piece is lifted off its origin, so the origin is empty and can be
 *    landed on or passed through later in the chain;
 *  - jumped pieces stay on the board (they keep blocking landings and lines) and are
 *    remembered in `taken` so they can never be jumped twice;
 *  - a man keeps moving as a man for the whole chain, even if it touches the far row;
 *  - a sequence is complete exactly when no further capture exists from its last
 *    landing square. Every complete sequence is legal (longest capture not required).
 */

const UP = [0, 1];
const DOWN = [2, 3];
const ALL = [0, 1, 2, 3];

/** Ordinary (non-capturing) moves for the piece on `from`. */
function quietMovesFrom(board: Board, from: Square, piece: Piece, out: Move[]): void {
  if (piece.king) {
    for (const d of ALL) {
      for (const to of RAYS[from][d]) {
        if (board[to]) break;
        out.push({ path: [from, to], captures: [] });
      }
    }
    return;
  }
  for (const d of forwardOf(piece.color) === 1 ? UP : DOWN) {
    const to = RAYS[from][d][0];
    if (to !== undefined && !board[to]) out.push({ path: [from, to], captures: [] });
  }
}

/** Single jumps available from `at` given the chain so far. Each item: [captured, landing]. */
function jumpsFrom(
  scratch: (Piece | null)[],
  at: Square,
  piece: Piece,
  taken: ReadonlySet<Square>,
  out: [Square, Square][],
): void {
  for (const d of ALL) {
    const ray = RAYS[at][d];
    if (piece.king) {
      let i = 0;
      while (i < ray.length && !scratch[ray[i]]) i++; // fly over empty squares
      if (i >= ray.length) continue;
      const victimSq = ray[i];
      const victim = scratch[victimSq]!;
      if (victim.color === piece.color || taken.has(victimSq)) continue; // friendly or already captured: blocked
      for (let j = i + 1; j < ray.length && !scratch[ray[j]]; j++) out.push([victimSq, ray[j]]);
    } else {
      if (ray.length < 2) continue;
      const victimSq = ray[0];
      const victim = scratch[victimSq];
      if (!victim || victim.color === piece.color || taken.has(victimSq)) continue;
      if (!scratch[ray[1]]) out.push([victimSq, ray[1]]);
    }
  }
}

/** All complete capture sequences for the piece on `from`. */
function captureMovesFrom(board: Board, from: Square, piece: Piece, out: Move[]): void {
  const scratch = board.slice() as (Piece | null)[];
  scratch[from] = null; // origin is free once the piece leaves
  const path: Square[] = [from];
  const caps: Square[] = [];
  const taken = new Set<Square>();

  const walk = (at: Square) => {
    const jumps: [Square, Square][] = [];
    jumpsFrom(scratch, at, piece, taken, jumps);
    if (jumps.length === 0) {
      if (caps.length > 0) out.push({ path: path.slice(), captures: caps.slice() });
      return;
    }
    for (const [victim, landing] of jumps) {
      taken.add(victim);
      path.push(landing);
      caps.push(victim);
      walk(landing);
      caps.pop();
      path.pop();
      taken.delete(victim);
    }
  };
  walk(from);
}

/** Whether the piece on `from` has at least one capture (cheap check, no chain expansion). */
function canCapture(board: Board, from: Square, piece: Piece): boolean {
  const out: [Square, Square][] = [];
  jumpsFrom(board as (Piece | null)[], from, piece, EMPTY_SET, out);
  // The origin square is occupied by the piece itself in `board`, but a first jump
  // never lands on or passes through its own origin, so this is exact.
  return out.length > 0;
}
const EMPTY_SET: ReadonlySet<Square> = new Set();

function piecesOf(board: Board, color: Color): Square[] {
  const out: Square[] = [];
  for (let sq = 0; sq < board.length; sq++) {
    const p = board[sq];
    if (p && p.color === color) out.push(sq);
  }
  return out;
}

/** True when the side to move has a capture somewhere (compulsory capture applies). */
export function captureAvailable(position: Position): boolean {
  const { board, turn } = position;
  for (const sq of piecesOf(board, turn)) if (canCapture(board, sq, board[sq]!)) return true;
  return false;
}

/** Every legal full-turn move for the side to move (ignores game-over; see engine). */
export function generateMoves(position: Position): Move[] {
  const { board, turn } = position;
  const mine = piecesOf(board, turn);
  const captures: Move[] = [];
  for (const sq of mine) {
    const p = board[sq]!;
    if (canCapture(board, sq, p)) captureMovesFrom(board, sq, p, captures);
  }
  if (captures.length > 0) return captures; // compulsory capture
  const quiet: Move[] = [];
  for (const sq of mine) quietMovesFrom(board, sq, board[sq]!, quiet);
  return quiet;
}

/** True when the side to move has at least one legal move. */
export function hasAnyMove(position: Position): boolean {
  const { board, turn } = position;
  for (const sq of piecesOf(board, turn)) {
    const p = board[sq]!;
    if (canCapture(board, sq, p)) return true;
    const q: Move[] = [];
    quietMovesFrom(board, sq, p, q);
    if (q.length > 0) return true;
  }
  return false;
}

/** Canonical text key: "c3-d4" for a quiet move, "c3xe5xc7" for a capture. */
export function moveKey(move: Move): string {
  const sep = move.captures.length > 0 ? 'x' : '-';
  return move.path.map(squareName).join(sep);
}

/** Inverse of moveKey for the path; captures are recovered by matching against legal moves. */
export function parseMoveKeyPath(key: string): Square[] | null {
  if (typeof key !== 'string') return null;
  const parts = key.split(/[-x]/);
  if (parts.length < 2) return null;
  try {
    const path = parts.map(parseSquare);
    return path.every(isPlayable) ? path : null;
  } catch {
    return null;
  }
}

export const sameMove = (a: Move, b: Move): boolean =>
  a.path.length === b.path.length &&
  a.captures.length === b.captures.length &&
  a.path.every((s, i) => s === b.path[i]) &&
  a.captures.every((s, i) => s === b.captures[i]);
