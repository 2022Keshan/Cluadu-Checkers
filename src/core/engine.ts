import { farRowOf, opponentOf, rowOf } from './board';
import { captureAvailable, generateMoves, hasAnyMove, moveKey, sameMove } from './moves';
import { OFFICIAL_RULES } from './rules';
import { countPieces } from './state';
import {
  EngineError,
  type GameState,
  type GameStatus,
  type HistoryEntry,
  type Move,
  type Piece,
  type Square,
} from './types';

/**
 * Game status, in the official precedence order (GDD 3.6, 3.7):
 *   1. elimination  2. blockade  (wins)   3. kings-only  4. fifty-ply  (draws)
 */
export function statusOf(state: GameState): GameStatus {
  const counts = countPieces(state.board);
  const toMove = state.turn;
  const other = opponentOf(toMove);
  if (counts[toMove].total === 0) return { kind: 'win', winner: other, reason: 'elimination' };
  if (counts[other].total === 0) return { kind: 'win', winner: toMove, reason: 'elimination' };
  if (!hasAnyMove(state)) return { kind: 'win', winner: other, reason: 'blockade' };
  if (counts.ivory.men === 0 && counts.ebony.men === 0) return { kind: 'draw', reason: 'kings-only' };
  if (state.quietPlies >= OFFICIAL_RULES.drawPlyLimit) return { kind: 'draw', reason: 'fifty-ply' };
  return { kind: 'ongoing', turn: toMove, captureRequired: captureAvailable(state) };
}

export const isGameOver = (state: GameState): boolean => statusOf(state).kind !== 'ongoing';

/** All legal full-turn moves. Empty once the game is over (no moves after game over). */
export function legalMoves(state: GameState): Move[] {
  if (isGameOver(state)) return [];
  return generateMoves(state);
}

/** Legal moves of the piece standing on `square` (empty for opponent / inactive pieces). */
export function legalMovesFrom(state: GameState, square: Square): Move[] {
  return legalMoves(state).filter((m) => m.path[0] === square);
}

export function isLegalMove(state: GameState, move: Move): boolean {
  if (!move || !Array.isArray(move.path) || !Array.isArray(move.captures)) return false;
  return legalMoves(state).some((m) => sameMove(m, move));
}

/** Plays a full turn and returns a new state. Throws EngineError on illegal moves or after game over. */
export function applyMove(state: GameState, move: Move): GameState {
  if (isGameOver(state)) throw new EngineError('GAME_OVER', 'The game is over; no more moves');
  const legal = generateMoves(state).find((m) => sameMove(m, move));
  if (!legal) {
    let key = '?';
    try {
      key = moveKey(move);
    } catch {
      /* malformed move */
    }
    throw new EngineError('ILLEGAL_MOVE', `Illegal move: ${key}`);
  }

  const board = state.board.slice() as (Piece | null)[];
  const from = legal.path[0];
  const to = legal.path[legal.path.length - 1];
  const piece = board[from]!;
  board[from] = null;

  // Captured pieces are removed together, only after the whole chain.
  const removed = legal.captures.map((sq) => ({ square: sq, piece: board[sq]! }));
  for (const sq of legal.captures) board[sq] = null;

  // Promotion only when the turn ends on the far row.
  const promoted = !piece.king && rowOf(to) === farRowOf(piece.color);
  board[to] = promoted ? Object.freeze({ ...piece, king: true }) : piece;

  const resets = legal.captures.length > 0 || !piece.king;
  const entry: HistoryEntry = Object.freeze({
    move: legal,
    before: state,
    promoted,
    removed: Object.freeze(removed),
  });
  return Object.freeze({
    board: Object.freeze(board),
    turn: opponentOf(state.turn),
    quietPlies: resets ? 0 : state.quietPlies + 1,
    ply: state.ply + 1,
    start: state.start,
    history: Object.freeze([...state.history, entry]),
  });
}

/** Returns the exact state before the last move. Throws if there is nothing to undo. */
export function undo(state: GameState): GameState {
  const last = state.history[state.history.length - 1];
  if (!last) throw new EngineError('NOTHING_TO_UNDO', 'Nothing to undo');
  return last.before;
}

export const canUndo = (state: GameState): boolean => state.history.length > 0;

/* ------------------------------------------------------------------------------------------
 * Chain stepping for the UI. A Move is atomic (a whole turn), but players enter a chain one
 * landing at a time. These helpers answer "what may the player tap next?" purely from
 * legalMoves(), so the UI never decides legality.
 * ---------------------------------------------------------------------------------------- */

export interface ChainOptions {
  /** Legal moves whose path starts with the partial path. Empty means the partial path is not legal. */
  readonly moves: readonly Move[];
  /** Distinct squares the player may tap next to extend the partial path. */
  readonly next: readonly Square[];
  /** The completed move if the partial path is a whole legal turn, else null. */
  readonly complete: Move | null;
  /** Squares already captured along the partial path (still on the board until the turn ends). */
  readonly captured: readonly Square[];
  /** True when at least one step has been played and more steps are required. */
  readonly mustContinue: boolean;
}

export function chainOptions(state: GameState, partial: readonly Square[]): ChainOptions {
  const n = partial.length;
  const moves =
    n === 0 ? [] : legalMoves(state).filter((m) => m.path.length >= n && partial.every((s, i) => m.path[i] === s));
  const complete = moves.find((m) => m.path.length === n) ?? null;
  const next: Square[] = [];
  for (const m of moves) if (m.path.length > n && !next.includes(m.path[n])) next.push(m.path[n]);
  const captured = moves.length > 0 && n > 1 ? moves[0].captures.slice(0, n - 1) : [];
  return { moves, next, complete, captured, mustContinue: n > 1 && complete === null && moves.length > 0 };
}

/**
 * The board as it looks part-way through a chain: the moving piece on the last square of
 * the partial path, captured pieces still in place (they are listed in `captured`).
 */
export function previewChain(
  state: GameState,
  partial: readonly Square[],
): { board: readonly (Piece | null)[]; captured: readonly Square[] } {
  const opts = chainOptions(state, partial);
  if (opts.moves.length === 0 || partial.length < 2) return { board: state.board, captured: [] };
  const board = state.board.slice();
  const piece = board[partial[0]];
  board[partial[0]] = null;
  board[partial[partial.length - 1]] = piece;
  return { board, captured: opts.captured };
}
