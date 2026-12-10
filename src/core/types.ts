/**
 * Core types for the Sri Lanka Checkers engine.
 * Pure TypeScript: no React / React Native / Expo imports anywhere in src/core.
 */

export type Color = 'ivory' | 'ebony';

/** Index 0..143 into the 12x12 grid: (row - 1) * 12 + (col - 1). */
export type Square = number;

export interface Piece {
  /** Stable identity, 1..30 Ivory and 31..60 Ebony in a standard game. */
  readonly id: number;
  readonly color: Color;
  readonly king: boolean;
}

/** 144 cells; non-playable cells are always null. */
export type Board = readonly (Piece | null)[];

/**
 * A full turn. `path[0]` is the origin, every later entry is a landing square.
 * A quiet move has path length 2 and no captures. A capture move lists, in order,
 * the square of every piece jumped (`captures.length === path.length - 1`).
 */
export interface Move {
  readonly path: readonly Square[];
  readonly captures: readonly Square[];
}

/** The part of a state that describes a position (no history). */
export interface Position {
  readonly board: Board;
  readonly turn: Color;
  /** Consecutive plies without a capture or a man move (fifty-ply rule). */
  readonly quietPlies: number;
}

export interface HistoryEntry {
  /** The move that was played from `before`. */
  readonly move: Move;
  /** The full state before the move; undo returns it exactly. */
  readonly before: GameState;
  /** True when the moving man ended the turn on the far row. */
  readonly promoted: boolean;
  /** Pieces removed by the move, with the squares they stood on. */
  readonly removed: readonly { readonly square: Square; readonly piece: Piece }[];
}

export interface GameState extends Position {
  /** Number of plies played since `start`. */
  readonly ply: number;
  /** The position the game (or scenario) started from; used by serialize. */
  readonly start: Position;
  /** Last entry is the most recent move; empty at the start. */
  readonly history: readonly HistoryEntry[];
}

export type WinReason = 'elimination' | 'blockade';
export type DrawReason = 'fifty-ply' | 'kings-only';

export type GameStatus =
  | { readonly kind: 'ongoing'; readonly turn: Color; readonly captureRequired: boolean }
  | { readonly kind: 'win'; readonly winner: Color; readonly reason: WinReason }
  | { readonly kind: 'draw'; readonly reason: DrawReason };

export interface Rules {
  readonly version: '1.0.0';
  readonly boardSize: 12;
  readonly menPerSide: 30;
  readonly firstPlayer: 'ivory';
  readonly longestCaptureRequired: false;
  readonly menCaptureBackward: true;
  readonly flyingKings: true;
  readonly midChainPromotion: false;
  readonly drawPlyLimit: 50;
  readonly kingsOnlyDraw: true;
  readonly repetitionDraw: false;
}

/** The thrown error type for misuse of the engine (illegal move, game over, ...). */
export class EngineError extends Error {
  constructor(
    readonly code:
      | 'ILLEGAL_MOVE'
      | 'GAME_OVER'
      | 'NOTHING_TO_UNDO'
      | 'BAD_SQUARE'
      | 'BAD_POSITION'
      | 'UNSUPPORTED_RULES',
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
