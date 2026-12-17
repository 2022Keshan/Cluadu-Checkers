import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Rect, Stop } from 'react-native-svg';
import {
  COLUMNS,
  PLAYABLE_SQUARES,
  SIZE,
  colOf,
  isPlayable,
  rowOf,
  squareName,
  type Board as BoardCells,
  type Piece,
  type Square,
} from '../core';
import { PieceGraphic } from './PieceGraphic';
import { fonts, highlight, type BoardTheme, type PieceTheme } from './theme';

export interface BoardProps {
  board: BoardCells;
  /** Outer size in px (frame included). */
  size: number;
  theme: BoardTheme;
  pieceTheme: PieceTheme;
  showCoordinates?: boolean;
  selected?: Square | null;
  /** Squares the player may tap next (legal-move dots). */
  targets?: readonly Square[];
  /** Whether the targets are capture landings (drawn in the capture colour). */
  targetsAreCaptures?: boolean;
  /** Pieces already jumped in the current chain (still on the board). */
  captured?: readonly Square[];
  /** Fade the captured pieces out (end of chain). */
  fadeCaptured?: boolean;
  /** Squares of the last move, softly tinted. */
  lastMove?: readonly Square[];
  /** Pieces to ring softly (e.g. the pieces that must capture). */
  hints?: readonly Square[];
  /** Squares visited by the current chain. */
  path?: readonly Square[];
  onSquarePress?: (sq: Square) => void;
  /** Duration of a piece hop animation, in ms (0 = instant). */
  moveDuration?: number;
  testIDPrefix?: string;
  /** Draw the board from Ebony's side (Ebony at the bottom). */
  flipped?: boolean;
}

/** Deterministic pseudo-random for wood grain. */
function grainRand(seed: number) {
  let a = seed * 9301 + 49297;
  return () => {
    a = (a * 9301 + 49297) % 233280;
    return a / 233280;
  };
}

const StaticBoard = memo(function StaticBoard({
  size,
  frame,
  theme,
  showCoordinates,
  flipped,
}: {
  size: number;
  frame: number;
  theme: BoardTheme;
  showCoordinates: boolean;
  flipped: boolean;
}) {
  const cell = (size - frame * 2) / SIZE;
  // Gradient ids must be unique per board: on web, SVG ids are document-global and a board on
  // a hidden screen would otherwise swallow the references.
  const uid = 'b' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const rects = useMemo(() => {
    const out: React.ReactElement[] = [];
    for (let sq = 0; sq < SIZE * SIZE; sq++) {
      const c = colOf(sq);
      const r = rowOf(sq);
      const x = frame + (c - 1) * cell;
      const y = frame + (SIZE - r) * cell;
      const dark = isPlayable(sq);
      out.push(
        <Rect
          key={`s${sq}`}
          x={x}
          y={y}
          width={cell + 0.5}
          height={cell + 0.5}
          fill={dark ? `url(#${uid}dark${(c + r * 3) % 2})` : `url(#${uid}light${(c * 3 + r) % 2})`}
        />,
      );
      if (dark) {
        const rnd = grainRand(sq + 7);
        for (let g = 0; g < 3; g++) {
          const gy = y + cell * (0.15 + 0.7 * rnd());
          out.push(
            <Line
              key={`g${sq}-${g}`}
              x1={x + 1}
              y1={gy}
              x2={x + cell - 1}
              y2={gy + cell * (rnd() - 0.5) * 0.18}
              stroke={theme.grain}
              strokeWidth={0.6 + rnd() * 0.8}
            />,
          );
        }
      }
    }
    return out;
  }, [cell, frame, theme, uid]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={`${uid}frame`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.frame[1]} />
            <Stop offset="1" stopColor={theme.frame[0]} />
          </LinearGradient>
          <LinearGradient id={`${uid}dark0`} x1="0" y1="0" x2="1" y2="0.3">
            <Stop offset="0" stopColor={theme.dark[0]} />
            <Stop offset="1" stopColor={theme.dark[1]} />
          </LinearGradient>
          <LinearGradient id={`${uid}dark1`} x1="0" y1="0.2" x2="1" y2="0">
            <Stop offset="0" stopColor={theme.dark[1]} />
            <Stop offset="1" stopColor={theme.dark[0]} />
          </LinearGradient>
          <LinearGradient id={`${uid}light0`} x1="0" y1="0" x2="1" y2="0.2">
            <Stop offset="0" stopColor={theme.light[0]} />
            <Stop offset="1" stopColor={theme.light[1]} />
          </LinearGradient>
          <LinearGradient id={`${uid}light1`} x1="0" y1="0.3" x2="1" y2="0">
            <Stop offset="0" stopColor={theme.light[1]} />
            <Stop offset="1" stopColor={theme.light[0]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} rx={frame * 0.35} fill={`url(#${uid}frame)`} />
        {rects}
        <Rect
          x={frame - 1.5}
          y={frame - 1.5}
          width={size - frame * 2 + 3}
          height={size - frame * 2 + 3}
          fill="none"
          stroke={theme.frameInner}
          strokeWidth={1.5}
        />
      </Svg>
      {showCoordinates &&
        Array.from({ length: SIZE }, (_, i) => (
          <React.Fragment key={i}>
            <Text
              style={[
                styles.label,
                {
                  color: theme.label,
                  fontSize: frame * 0.5,
                  left: frame + i * cell,
                  width: cell,
                  top: size - frame * 0.88,
                },
              ]}
            >
              {COLUMNS[flipped ? SIZE - 1 - i : i]}
            </Text>
            <Text
              style={[
                styles.label,
                {
                  color: theme.label,
                  fontSize: frame * 0.5,
                  left: 0,
                  width: frame,
                  top: frame + (SIZE - 1 - i) * cell + cell / 2 - frame * 0.34,
                },
              ]}
            >
              {flipped ? SIZE - i : i + 1}
            </Text>
          </React.Fragment>
        ))}
    </View>
  );
});

interface PieceViewProps {
  piece: Piece;
  x: number;
  y: number;
  size: number;
  theme: PieceTheme;
  duration: number;
  dim: boolean;
  fading: boolean;
}

/** A piece that glides to its new square when its position changes. */
const PieceView = memo(function PieceView({ piece, x, y, size, theme, duration, dim, fading }: PieceViewProps) {
  const [pos] = useState(() => new Animated.ValueXY({ x, y }));
  const [opacity] = useState(() => new Animated.Value(1));
  const [scale] = useState(() => new Animated.Value(1));
  const wasKing = useRef(piece.king);

  useEffect(() => {
    if (duration <= 0) {
      pos.setValue({ x, y });
      return;
    }
    const anim = Animated.timing(pos, {
      toValue: { x, y },
      duration,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [x, y, duration, pos]);

  useEffect(() => {
    const target = fading ? 0 : dim ? 0.55 : 1;
    Animated.timing(opacity, { toValue: target, duration: fading ? 170 : 120, useNativeDriver: false }).start();
  }, [dim, fading, opacity]);

  useEffect(() => {
    if (piece.king && !wasKing.current) {
      scale.setValue(0.6);
      Animated.spring(scale, { toValue: 1, friction: 5, tension: 140, useNativeDriver: false }).start();
    }
    wasKing.current = piece.king;
  }, [piece.king, scale]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.piece,
        { width: size, height: size, opacity, transform: [{ translateX: pos.x }, { translateY: pos.y }, { scale }] },
      ]}
    >
      <PieceGraphic color={piece.color} king={piece.king} size={size} theme={theme} />
    </Animated.View>
  );
});

function BoardImpl(props: BoardProps) {
  const {
    board,
    size,
    theme,
    pieceTheme,
    showCoordinates = true,
    selected = null,
    targets = [],
    targetsAreCaptures = false,
    captured = [],
    fadeCaptured = false,
    lastMove = [],
    hints = [],
    path = [],
    onSquarePress,
    moveDuration = 0,
    testIDPrefix = 'square',
    flipped = false,
  } = props;
  const frame = Math.round(size * 0.045);
  const cell = (size - frame * 2) / SIZE;
  const pieceSize = cell * 0.88;
  const origin = (sq: Square) => ({
    // A half turn keeps dark squares dark, so the static board needs no change.
    x: frame + (flipped ? SIZE - colOf(sq) : colOf(sq) - 1) * cell,
    y: frame + (flipped ? rowOf(sq) - 1 : SIZE - rowOf(sq)) * cell,
  });

  const pieces: { piece: Piece; sq: Square }[] = [];
  board.forEach((p, sq) => {
    if (p) pieces.push({ piece: p, sq });
  });
  pieces.sort((a, b) => a.piece.id - b.piece.id); // stable order keeps React keys / animations steady

  const overlay = (sq: Square, color: string, key: string, inset = 0) => {
    const o = origin(sq);
    return (
      <View
        key={key}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: o.x + inset,
          top: o.y + inset,
          width: cell - inset * 2,
          height: cell - inset * 2,
          backgroundColor: color,
        }}
      />
    );
  };

  return (
    <View style={{ width: size, height: size }} accessibilityLabel="Game board">
      <StaticBoard size={size} frame={frame} theme={theme} showCoordinates={showCoordinates} flipped={flipped} />

      {lastMove.map((sq, i) => overlay(sq, highlight.lastMove, `lm${i}-${sq}`))}
      {path.map((sq, i) => overlay(sq, highlight.path, `p${i}-${sq}`))}
      {selected !== null && overlay(selected, highlight.selected, 'sel')}
      {hints.map((sq) => {
        const o = origin(sq);
        return (
          <View
            key={`h${sq}`}
            pointerEvents="none"
            style={[
              styles.ring,
              {
                left: o.x + cell * 0.04,
                top: o.y + cell * 0.04,
                width: cell * 0.92,
                height: cell * 0.92,
                borderRadius: cell,
                borderColor: highlight.movable,
              },
            ]}
          />
        );
      })}

      {pieces.map(({ piece, sq }) => {
        const o = origin(sq);
        const isCaptured = captured.includes(sq);
        return (
          <PieceView
            key={piece.id}
            piece={piece}
            x={o.x + (cell - pieceSize) / 2}
            y={o.y + (cell - pieceSize) / 2 - cell * 0.03}
            size={pieceSize}
            theme={pieceTheme}
            duration={moveDuration}
            dim={isCaptured}
            fading={isCaptured && fadeCaptured}
          />
        );
      })}

      {captured.map((sq) => {
        const o = origin(sq);
        return (
          <View
            key={`x${sq}`}
            pointerEvents="none"
            style={[
              styles.capturedMark,
              { left: o.x, top: o.y, width: cell, height: cell, opacity: fadeCaptured ? 0 : 1 },
            ]}
          >
            <Text
              style={{ color: highlight.captured, fontSize: cell * 0.62, fontWeight: '700', lineHeight: cell * 0.8 }}
            >
              ×
            </Text>
          </View>
        );
      })}

      {targets.map((sq) => {
        const o = origin(sq);
        const d = cell * (targetsAreCaptures ? 0.42 : 0.32);
        return (
          <View
            key={`t${sq}`}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: o.x + (cell - d) / 2,
              top: o.y + (cell - d) / 2,
              width: d,
              height: d,
              borderRadius: d,
              backgroundColor: targetsAreCaptures ? highlight.captureTarget : highlight.target,
              borderWidth: 1.5,
              borderColor: 'rgba(40,20,5,0.55)',
            }}
          />
        );
      })}

      {onSquarePress &&
        PLAYABLE_SQUARES.map((sq) => {
          const o = origin(sq);
          const name = squareName(sq);
          return (
            <Pressable
              key={`press${sq}`}
              testID={`${testIDPrefix}-${name}`}
              accessibilityLabel={`Square ${name}`}
              onPress={() => onSquarePress(sq)}
              style={{ position: 'absolute', left: o.x, top: o.y, width: cell, height: cell }}
            />
          );
        })}
    </View>
  );
}

export const BoardView = memo(BoardImpl);

const styles = StyleSheet.create({
  label: { position: 'absolute', textAlign: 'center', fontFamily: fonts.serif, fontWeight: '600' },
  piece: { position: 'absolute', left: 0, top: 0 },
  ring: { position: 'absolute', borderWidth: 2.5 },
  capturedMark: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
