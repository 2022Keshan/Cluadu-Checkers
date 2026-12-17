import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { colOf, countPieces, type Color, type GameState, type GameStatus, type Move, type Square } from '../core';
import { engine } from './GameProvider';

/*
 * Game controller: turns taps into engine calls. It never decides legality itself; every
 * selectable piece and every tappable square comes from engine.legalMoves / chainOptions.
 *
 * A turn is entered one landing at a time (tap piece, tap landing, tap next landing ...).
 * The partial path lives only here; the engine state changes once, atomically, when the
 * engine reports the path as a complete legal move.
 */

export type Notice = { text: string; tone: 'info' | 'warn' | 'good' } | null;

export interface ControllerOptions {
  game: GameState;
  setGame: (s: GameState) => void;
  reduceMotion: boolean;
  /** Colours played on this phone. Both for two players on one device. */
  seats?: readonly Color[];
  /** A legal move to play on screen for the other side (bot or online opponent). */
  autoMove?: Move | null;
}

export const BOTH_SEATS: readonly Color[] = ['ivory', 'ebony'];

/** The state Undo goes back to: one turn, or back to this phone's own last turn. Null if there is none. */
export function undoTarget(game: GameState, seats: readonly Color[]): GameState | null {
  let s = game;
  while (s.history.length > 0) {
    s = engine.undo(s);
    if (seats.includes(s.turn)) return s;
  }
  return null;
}

const FADE_MS = 180;

export const colorName = (c: Color) => (c === 'ivory' ? 'Ivory' : 'Ebony');

export function describeStatus(status: GameStatus): string {
  if (status.kind === 'win') {
    return `${colorName(status.winner)} wins`;
  }
  if (status.kind === 'draw') return 'Draw';
  return `${colorName(status.turn)}'s turn`;
}

export function describeReason(status: GameStatus): string {
  if (status.kind === 'win') {
    const loser = colorName(status.winner === 'ivory' ? 'ebony' : 'ivory');
    return status.reason === 'elimination' ? `${loser} has no pieces left.` : `${loser} has no legal move (blockade).`;
  }
  if (status.kind === 'draw') {
    return status.reason === 'kings-only'
      ? 'Neither side has any men left (kings only).'
      : '50 plies in a row without a capture or a man move.';
  }
  return '';
}

export function useGameController({
  game,
  setGame,
  reduceMotion,
  seats = BOTH_SEATS,
  autoMove = null,
}: ControllerOptions) {
  const [partial, setPartial] = useState<Square[]>([]);
  const [busy, setBusy] = useState(false);
  const [fading, setFading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [hopMs, setHopMs] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const flash = useCallback((text: string, tone: 'info' | 'warn' | 'good' = 'info', ms = 1600) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ text, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), ms);
  }, []);

  const status = useMemo(() => engine.statusOf(game), [game]);
  const over = status.kind !== 'ongoing';
  const legal = useMemo(() => engine.legalMoves(game), [game]);
  const opts = useMemo(() => engine.chainOptions(game, partial), [game, partial]);
  const preview = useMemo(() => engine.previewChain(game, partial), [game, partial]);
  const midChain = partial.length > 1;
  const myTurn = status.kind === 'ongoing' && seats.includes(status.turn);
  const captureRequired = myTurn && status.kind === 'ongoing' && status.captureRequired;

  /** Pieces that must capture (shown when a capture is compulsory and nothing is selected). */
  const hints = useMemo(() => {
    if (!captureRequired || partial.length > 0) return [];
    return [...new Set(legal.map((m) => m.path[0]))];
  }, [captureRequired, partial.length, legal]);

  const hopDuration = (from: Square, to: Square) =>
    reduceMotion ? 0 : Math.min(150 + Math.abs(colOf(to) - colOf(from)) * 28, 360);

  const commit = useCallback(
    (path: Square[]) => {
      const o = engine.chainOptions(game, path);
      if (!o.complete) return;
      const move = o.complete;
      const finish = () => {
        const next = engine.applyMove(game, move);
        const last = next.history[next.history.length - 1];
        setFading(false);
        setPartial([]);
        setBusy(false);
        setHopMs(0);
        setGame(next);
        const st = engine.statusOf(next);
        if (st.kind !== 'ongoing') return; // the result overlay takes over
        if (last.promoted) flash('King promoted', 'good', 1800);
      };
      if (move.captures.length > 0 && !reduceMotion) {
        setFading(true);
        later(FADE_MS, finish);
      } else finish();
    },
    [game, setGame, flash, reduceMotion],
  );

  // Plays the other side's move one landing at a time, exactly like a person would.
  useEffect(() => {
    if (!autoMove) return;
    const { path } = autoMove;
    const ids: ReturnType<typeof setTimeout>[] = [];
    let t = reduceMotion ? 0 : 120;
    for (let i = 1; i < path.length; i++) {
      const d = hopDuration(path[i - 1], path[i]);
      ids.push(
        setTimeout(() => {
          setHopMs(d);
          setPartial(path.slice(0, i + 1));
        }, t),
      );
      t += d + (i < path.length - 1 && !reduceMotion ? 90 : 0);
    }
    ids.push(setTimeout(() => commit([...path]), t));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMove, commit, reduceMotion]);

  const onSquarePress = useCallback(
    (sq: Square) => {
      if (busy || over || autoMove) return;
      if (!myTurn) {
        flash('Wait for your turn', 'info');
        return;
      }
      const piece = game.board[sq];

      // Extend the current path?
      if (partial.length > 0 && opts.next.includes(sq)) {
        const path = [...partial, sq];
        const d = hopDuration(partial[partial.length - 1], sq);
        setHopMs(d);
        setPartial(path);
        const next = engine.chainOptions(game, path);
        setBusy(true);
        if (next.complete) {
          later(d, () => commit(path));
        } else {
          later(d, () => {
            setBusy(false);
            setHopMs(0);
          });
        }
        return;
      }

      if (midChain) {
        flash('Continue capturing', 'warn');
        return;
      }

      if (partial.length === 1 && partial[0] === sq) {
        setPartial([]);
        return;
      }

      if (piece && piece.color === game.turn) {
        const mine = engine.legalMovesFrom(game, sq);
        if (mine.length > 0) {
          setHopMs(0);
          setPartial([sq]);
        } else if (captureRequired) {
          setPartial([]);
          flash('Capture required', 'warn');
        } else {
          setPartial([]);
          flash('That piece has no legal move', 'info');
        }
        return;
      }

      if (piece && piece.color !== game.turn) flash(`It is ${colorName(game.turn)}'s turn`, 'info');
      setPartial([]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, over, autoMove, myTurn, game, partial, opts, midChain, captureRequired, commit, flash, reduceMotion],
  );

  const undo = useCallback(() => {
    if (busy || autoMove) return;
    if (partial.length > 1) {
      // Cancel an unfinished chain: the piece goes back to its origin; engine state is untouched.
      setHopMs(reduceMotion ? 0 : 200);
      setPartial([]);
      return;
    }
    if (partial.length === 1) setPartial([]);
    const target = undoTarget(game, seats);
    if (!target) {
      flash('Nothing to undo', 'info');
      return;
    }
    setHopMs(0);
    setGame(target);
  }, [busy, autoMove, partial, game, seats, setGame, flash, reduceMotion]);

  const restart = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPartial([]);
    setBusy(false);
    setFading(false);
    setHopMs(0);
    setNotice(null);
    setGame(engine.createInitialState());
  }, [setGame]);

  const counts = useMemo(() => countPieces(game.board), [game]);
  const lastMove = game.history.length > 0 ? game.history[game.history.length - 1].move.path : [];

  return {
    status,
    over,
    counts,
    notice,
    busy: busy || autoMove !== null,
    myTurn,
    midChain: midChain && !autoMove,
    captureRequired,
    selected: partial.length > 0 ? partial[partial.length - 1] : null,
    targets: busy || autoMove ? [] : opts.next,
    targetsAreCaptures: opts.moves.some((m) => m.captures.length > 0),
    captured: preview.captured.length > 0 ? preview.captured : fading && opts.complete ? opts.complete.captures : [],
    fading,
    displayBoard: preview.board,
    path: partial.length > 1 ? partial.slice(0, -1) : [],
    hints,
    lastMove: partial.length > 0 ? [] : lastMove,
    hopMs,
    canUndo: partial.length > 0 || undoTarget(game, seats) !== null,
    onSquarePress,
    undo,
    restart,
  };
}
