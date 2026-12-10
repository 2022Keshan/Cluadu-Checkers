import {
  applyMove,
  createInitialState,
  legalMoves,
  legalMovesFrom,
  moveKey,
  parseSquare,
  setupPosition,
  stateFromPosition,
  statusOf,
  type Board,
  type GameState,
  type SetupSpec,
  type Square,
} from '../core';

/*
 * Rules-screen diagrams. Every diagram is a real engine position, and every highlighted
 * destination, path and captured piece is computed by the engine (legalMoves / applyMove).
 * Nothing here restates a rule: if the engine changed, the diagrams would change with it.
 */

export interface Diagram {
  board: Board;
  selected?: Square | null;
  targets?: Square[];
  targetsAreCaptures?: boolean;
  captured?: Square[];
  path?: Square[];
  hints?: Square[];
  /** Short caption; includes engine-derived facts (e.g. number of legal moves). */
  caption: string;
}

const st = (spec: SetupSpec): GameState => stateFromPosition(setupPosition(spec));
const sq = parseSquare;

function destinations(state: GameState, from: string): Diagram {
  const moves = legalMovesFrom(state, sq(from));
  const caps = moves.some((m) => m.captures.length > 0);
  return {
    board: state.board,
    selected: sq(from),
    targets: [...new Set(moves.map((m) => m.path[m.path.length - 1]))],
    targetsAreCaptures: caps,
    captured: caps ? [...new Set(moves.flatMap((m) => m.captures))] : [],
    caption: '',
  };
}

function chain(state: GameState, key: string): Diagram {
  const move = legalMoves(state).find((m) => moveKey(m) === key);
  if (!move) throw new Error(`Rules diagram move not legal: ${key}`);
  return {
    board: state.board,
    selected: move.path[0],
    path: move.path.slice(1, -1),
    targets: [move.path[move.path.length - 1]],
    targetsAreCaptures: true,
    captured: [...move.captures],
    caption: '',
  };
}

function after(state: GameState, key: string): GameState {
  const move = legalMoves(state).find((m) => moveKey(m) === key);
  if (!move) throw new Error(`Rules diagram move not legal: ${key}`);
  return applyMove(state, move);
}

export function buildDiagrams() {
  const setup = createInitialState();

  const manMove = st({ ivory: ['e4'], ebony: ['h9'] });
  const manCap = st({ ivory: ['e4'], ebony: ['f5', 'd3', 'h9'] });
  const compulsory = st({ ivory: ['e4', 'i2'], ebony: ['f5', 'k8'] });
  const compulsoryMoves = legalMoves(compulsory);

  const chainPos = st({ ivory: ['c2'], ebony: ['d3', 'd5', 'f5', 'f7', 'k10'] });
  const chainKeys = legalMoves(chainPos).map(moveKey).sort();

  const loopPos = st({ ivory: ['e4'], ebony: ['d5', 'd7', 'f7', 'f5', 'k10'] });

  const kingMove = st({ ivory: ['Kf7'], ebony: ['a10', 'l9'] });
  const kingMoves = legalMovesFrom(kingMove, sq('f7'));
  const kingCap = st({ ivory: ['Kb3'], ebony: ['f7', 'a10'] });
  const kingCapMoves = legalMovesFrom(kingCap, sq('b3'));

  const promoPos = st({ ivory: ['e10'], ebony: ['f11', 'a4'] });
  const promoAfter = after(promoPos, 'e10xg12');
  const midPos = st({ ivory: ['e10'], ebony: ['f11', 'h11', 'a4'] });
  const midAfter = after(midPos, 'e10xg12xi10');

  const blockade = st({ ivory: ['b1'], ebony: ['a2', 'c2', 'd3'] });
  const blockadeStatus = statusOf(blockade);

  return {
    setup: {
      board: setup.board,
      caption: '30 Ivory men on rows 1–5, 30 Ebony men on rows 8–12. Ivory moves first.',
    } as Diagram,
    manMove: {
      ...destinations(manMove, 'e4'),
      caption: `The man on e4 has ${legalMovesFrom(manMove, sq('e4')).length} moves: one square diagonally forward.`,
    },
    manCapture: {
      ...destinations(manCap, 'e4'),
      caption: 'The man on e4 may capture forward (f5) or backward (d3).',
    },
    compulsory: {
      ...destinations(compulsory, 'e4'),
      hints: [...new Set(compulsoryMoves.map((m) => m.path[0]))],
      caption: `Ivory has ${compulsoryMoves.length} legal move: the capture. The man on i2 may not move this turn.`,
    },
    chain: {
      ...chain(chainPos, 'c2xe4xg6xe8'),
      caption: `One piece continues jumping, changing direction. Legal choices here: ${chainKeys.join(', ')} (the shorter chain is allowed too).`,
    },
    loop: {
      ...chain(loopPos, 'e4xc6xe8xg6xe4'),
      caption: 'A chain may even return to its starting square. All four pieces are removed together at the end.',
    },
    kingMove: {
      ...destinations(kingMove, 'f7'),
      caption: `A king flies along open diagonals: ${kingMoves.length} squares from f7 here.`,
    },
    kingCapture: {
      ...destinations(kingCap, 'b3'),
      caption: `The king captures f7 from a distance and may land on any of ${kingCapMoves.length} empty squares beyond it.`,
    },
    promotion: {
      board: promoAfter.board,
      selected: sq('g12'),
      caption: 'This man ended its turn on the far row, so it is crowned (two layers with a crown).',
    },
    midChain: {
      ...chain(midPos, 'e10xg12xi10'),
      caption: `Touching the far row mid-chain does not promote: the man finishes on i10 and is still a ${
        midAfter.board[sq('i10')]?.king ? 'king' : 'man'
      }.`,
    },
    blockade: {
      board: blockade.board,
      selected: sq('b1'),
      caption:
        blockadeStatus.kind === 'win'
          ? `Ivory to move but the man on b1 is blocked: ${blockadeStatus.winner === 'ebony' ? 'Ebony' : 'Ivory'} wins by blockade.`
          : '',
    },
  };
}
