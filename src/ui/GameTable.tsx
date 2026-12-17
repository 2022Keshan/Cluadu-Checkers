import type React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Color, GameState, Move } from '../core';
import type { Players } from '../game/GameProvider';
import { useSettings } from '../game/settings';
import { BOTH_SEATS, colorName, describeReason, describeStatus, useGameController } from '../game/useGameController';
import { BoardView } from './Board';
import { Screen } from './components';
import { PieceGraphic } from './PieceGraphic';
import { boardThemeById, colors, fonts, pieceThemeById } from './theme';

export type GameController = ReturnType<typeof useGameController>;

function PlayerCard({
  color,
  name,
  active,
  men,
  kings,
  pieceTheme,
  offline = false,
}: {
  color: Color;
  name: string;
  active: boolean;
  men: number;
  kings: number;
  pieceTheme: ReturnType<typeof pieceThemeById>;
  offline?: boolean;
}) {
  return (
    <View style={[styles.card, active && styles.cardActive]} testID={`card-${color}`}>
      <PieceGraphic color={color} king={false} size={34} theme={pieceTheme} />
      <View style={styles.cardBody}>
        <Text style={styles.cardName} numberOfLines={1}>
          {colorName(color)} · {name}
        </Text>
        <Text style={styles.cardCount} testID={`count-${color}`}>
          {men + kings} {men + kings === 1 ? 'piece' : 'pieces'} · {men} {men === 1 ? 'man' : 'men'} · {kings}{' '}
          {kings === 1 ? 'king' : 'kings'}
          {offline ? ' · offline' : ''}
        </Text>
      </View>
      {active && <View style={styles.turnDot} />}
    </View>
  );
}

/**
 * The game screen shared by all three modes: player cards, status line, board and animations.
 * Each mode supplies who may tap (`seats`), the other side's moves (`autoMove`) and its own buttons.
 */
export function GameTable({
  game,
  setGame,
  players,
  seats = BOTH_SEATS,
  autoMove = null,
  bottom = 'ivory',
  headline,
  waitingText,
  offline,
  children,
}: {
  game: GameState;
  setGame: (s: GameState) => void;
  players: Players;
  seats?: readonly Color[];
  autoMove?: Move | null;
  /** Colour drawn at the bottom of the board. */
  bottom?: Color;
  /** Replaces the two status lines (e.g. after a resignation). */
  headline?: { main: string; sub: string } | null;
  /** Second status line while the other side is to move. */
  waitingText?: string;
  offline?: Color | null;
  children: (ctl: GameController) => React.ReactNode;
}) {
  const { settings } = useSettings();
  const { width, height } = useWindowDimensions();
  const ctl = useGameController({ game, setGame, reduceMotion: settings.reduceMotion, seats, autoMove });
  const boardSize = Math.floor(Math.min(width - 12, height - 300, 720));
  const boardTheme = boardThemeById(settings.boardTheme);
  const pieceTheme = pieceThemeById(settings.pieceTheme);
  const st = ctl.status;
  const turn: Color | null = st.kind === 'ongoing' && !headline ? st.turn : null;

  let sub: string;
  if (st.kind !== 'ongoing') sub = describeReason(st);
  else if (ctl.midChain) sub = 'Continue capturing';
  else if (ctl.captureRequired) sub = 'Capture required';
  else if (!ctl.myTurn && waitingText) sub = waitingText;
  else sub = seats.length === 1 ? 'Your move' : `${players[st.turn]} to move`;

  const card = (color: Color) => (
    <PlayerCard
      color={color}
      name={players[color]}
      active={turn === color}
      men={ctl.counts[color].men}
      kings={ctl.counts[color].kings}
      pieceTheme={pieceTheme}
      offline={offline === color}
    />
  );

  return (
    <Screen style={styles.wrap}>
      <View style={styles.table}>
        {card(bottom === 'ivory' ? 'ebony' : 'ivory')}

        <View style={styles.status} accessibilityLiveRegion="polite">
          <Text style={styles.statusMain} testID="status-text">
            {headline?.main ?? describeStatus(st)}
          </Text>
          <Text
            style={[
              styles.statusSub,
              (ctl.midChain || ctl.captureRequired) && st.kind === 'ongoing' && !headline && styles.statusWarn,
            ]}
            testID="status-sub"
          >
            {headline?.sub ?? sub}
          </Text>
        </View>

        <View style={styles.boardWrap}>
          <BoardView
            board={ctl.displayBoard}
            size={boardSize}
            theme={boardTheme}
            pieceTheme={pieceTheme}
            showCoordinates={settings.showCoordinates}
            selected={ctl.selected}
            targets={settings.showLegalMoves || ctl.midChain ? ctl.targets : []}
            targetsAreCaptures={ctl.targetsAreCaptures}
            captured={ctl.captured}
            fadeCaptured={ctl.fading}
            lastMove={settings.showLastMove ? ctl.lastMove : []}
            hints={ctl.hints}
            path={ctl.path}
            onSquarePress={ctl.onSquarePress}
            moveDuration={ctl.hopMs}
            flipped={bottom === 'ebony'}
          />
          {ctl.notice && (
            <View
              pointerEvents="none"
              style={[
                styles.toast,
                ctl.notice.tone === 'warn' && styles.toastWarn,
                ctl.notice.tone === 'good' && styles.toastGood,
              ]}
              testID="notice"
            >
              <Text style={styles.toastText}>{ctl.notice.text}</Text>
            </View>
          )}
        </View>

        {card(bottom)}
      </View>
      {children(ctl)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 6, paddingTop: 6, paddingBottom: 6, gap: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginHorizontal: 4,
    borderRadius: 14,
    backgroundColor: colors.panel,
    borderWidth: 1.5,
    borderColor: colors.panelBorder,
    opacity: 0.72,
  },
  cardActive: { borderColor: colors.brass, opacity: 1, backgroundColor: '#3a2516' },
  cardBody: { flex: 1 },
  cardName: { color: colors.text, fontFamily: fonts.serif, fontSize: 17 },
  cardCount: { color: colors.textDim, fontSize: 13, marginTop: 1 },
  turnDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brass },
  status: { alignItems: 'center', paddingVertical: 2 },
  statusMain: { color: colors.text, fontFamily: fonts.serif, fontSize: 24, letterSpacing: 0.5 },
  statusSub: { color: colors.textDim, fontSize: 15, marginTop: 1 },
  statusWarn: { color: '#f0b06a', fontWeight: '700' },
  boardWrap: { alignItems: 'center', justifyContent: 'center' },
  table: { flex: 1, justifyContent: 'center', gap: 10 },
  toast: {
    position: 'absolute',
    top: '44%',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: 'rgba(30,18,10,0.92)',
    borderWidth: 1.5,
    borderColor: colors.brassDim,
  },
  toastWarn: { borderColor: '#f0b06a' },
  toastGood: { borderColor: colors.brass, backgroundColor: 'rgba(60,40,15,0.95)' },
  toastText: { color: colors.text, fontFamily: fonts.serif, fontSize: 18 },
});
