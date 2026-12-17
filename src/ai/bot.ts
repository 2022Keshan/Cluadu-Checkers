import { farRowOf, forwardOf, opponentOf, rowOf, colOf } from '../core/board';
import { generateMoves } from '../core/moves';
import { OFFICIAL_RULES } from '../core/rules';
import type { Color, Move, Piece, Position } from '../core/types';

/*
 * Computer opponent. Pure TypeScript, no React / Expo imports.
 *
 * Every move it considers comes from the engine's own generateMoves, so it can never play an
 * illegal move. Search: negamax with alpha-beta and iterative deepening; forced captures are
 * always searched to the end of the exchange. A time limit keeps slow phones responsive, and
 * the search hands control back to the UI between root moves.
 */

export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

interface LevelConfig {
  readonly maxDepth: number;
  readonly timeMs: number;
  /** Random +/- added to each root score, so play varies and is less exact. */
  readonly jitter: number;
  /** Chance of playing any legal move at random. */
  readonly blunder: number;
}

const CONFIG: Record<BotLevel, LevelConfig> = {
  easy: { maxDepth: 1, timeMs: 300, jitter: 45, blunder: 0.25 },
  medium: { maxDepth: 3, timeMs: 700, jitter: 10, blunder: 0 },
  hard: { maxDepth: 14, timeMs: 1800, jitter: 0, blunder: 0 },
};

export interface ChooseOptions {
  readonly signal?: AbortSignal;
  readonly random?: () => number;
  readonly timeMs?: number;
}

const WIN = 1_000_000;
const MAX_PLY = 60;
const TIMEOUT = Symbol('timeout');

interface SearchContext {
  deadline: number;
  nodes: number;
}

/** Same result as engine.applyMove, without building history (the caller passes generated moves only). */
export function playOn(pos: Position, move: Move): Position {
  const board = pos.board.slice() as (Piece | null)[];
  const from = move.path[0];
  const to = move.path[move.path.length - 1];
  const piece = board[from]!;
  board[from] = null;
  for (const sq of move.captures) board[sq] = null;
  board[to] = !piece.king && rowOf(to) === farRowOf(piece.color) ? { ...piece, king: true } : piece;
  const resets = move.captures.length > 0 || !piece.king;
  return { board, turn: opponentOf(pos.turn), quietPlies: resets ? 0 : pos.quietPlies + 1 };
}

/** Static score from the point of view of the side to move. */
export function evaluate(pos: Position): number {
  const score: Record<Color, number> = { ivory: 0, ebony: 0 };
  let total = 0;
  for (let sq = 0; sq < pos.board.length; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    total++;
    if (p.king) {
      score[p.color] += 330;
      continue;
    }
    const row = rowOf(sq);
    const advanced = forwardOf(p.color) === 1 ? row - 1 : 12 - row;
    const col = colOf(sq);
    score[p.color] += 100 + advanced * 2 + (advanced === 0 ? 9 : 0) + (col >= 4 && col <= 9 ? 3 : 0);
    if (advanced >= 8) score[p.color] += (advanced - 7) * 8;
  }
  const diff = score[pos.turn] - score[opponentOf(pos.turn)];
  // A lead is worth more when fewer pieces remain, which makes the bot trade when ahead.
  return Math.round(diff * (1 + (60 - total) / 120));
}

function hasMen(pos: Position): boolean {
  for (const p of pos.board) if (p && !p.king) return true;
  return false;
}

const promise = (m: Move, pos: Position): number => {
  const p = pos.board[m.path[0]]!;
  const to = m.path[m.path.length - 1];
  return m.captures.length * 100 + (!p.king && rowOf(to) === farRowOf(p.color) ? 60 : 0);
};

function search(pos: Position, depth: number, alpha: number, beta: number, ply: number, ctx: SearchContext): number {
  if ((++ctx.nodes & 63) === 0 && Date.now() > ctx.deadline) throw TIMEOUT;
  const moves = generateMoves(pos);
  if (moves.length === 0) return -WIN + ply; // eliminated or blockaded
  if (!hasMen(pos) || pos.quietPlies >= OFFICIAL_RULES.drawPlyLimit) return 0;
  const capturing = moves[0].captures.length > 0;
  if ((depth <= 0 && !capturing) || ply >= MAX_PLY) return evaluate(pos);
  if (moves.length > 1) moves.sort((a, b) => promise(b, pos) - promise(a, pos));
  let best = -Infinity;
  for (const m of moves) {
    const v = -search(playOn(pos, m), depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Picks a move for the side to move. Returns null if there is no legal move or the
 * search was aborted.
 */
export async function chooseMove(pos: Position, level: BotLevel, opts: ChooseOptions = {}): Promise<Move | null> {
  const cfg = CONFIG[level];
  const random = opts.random ?? Math.random;
  const root = generateMoves(pos);
  if (root.length === 0) return null;
  if (root.length === 1) return root[0];
  if (cfg.blunder > 0 && random() < cfg.blunder) return root[Math.floor(random() * root.length)];

  for (let i = root.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [root[i], root[j]] = [root[j], root[i]];
  }
  const ctx: SearchContext = { deadline: Date.now() + (opts.timeMs ?? cfg.timeMs), nodes: 0 };
  let order = root;
  let lastYield = Date.now();

  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    const scored: { move: Move; score: number }[] = [];
    let alpha = -Infinity;
    try {
      for (const move of order) {
        if (Date.now() - lastYield > 12) {
          await breathe();
          lastYield = Date.now();
          if (opts.signal?.aborted) return null;
        }
        // With jitter every root score must be exact, so the window stays open.
        const floor = cfg.jitter > 0 ? -Infinity : alpha;
        let score = -search(playOn(pos, move), depth - 1, -Infinity, -floor, 1, ctx);
        if (cfg.jitter > 0 && Math.abs(score) < WIN / 2) score += (random() * 2 - 1) * cfg.jitter;
        if (score > alpha) alpha = score;
        else if (cfg.jitter === 0) score = Math.min(score, alpha - 1e-6); // a bound, never a tie with the best
        scored.push({ move, score });
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      // Unfinished depth: its best so far is still useful when the previous favourite was searched first.
      if (scored.length > 0 && cfg.jitter === 0) {
        scored.sort((a, b) => b.score - a.score);
        order = [scored[0].move];
      }
      break;
    }
    scored.sort((a, b) => b.score - a.score);
    order = scored.map((s) => s.move);
    if (Math.abs(scored[0].score) > WIN / 2) break; // forced result found
  }
  return opts.signal?.aborted ? null : order[0];
}
