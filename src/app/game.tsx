import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Color, GameState } from '../core';
import { useGame, type Players } from '../game/GameProvider';
import { useSettings } from '../game/settings';
import { colorName, describeReason, describeStatus, useGameController } from '../game/useGameController';
import { BoardView } from '../ui/Board';
import { Button, Dialog, Screen } from '../ui/components';
import { PieceGraphic } from '../ui/PieceGraphic';
import { boardThemeById, colors, fonts, pieceThemeById } from '../ui/theme';

export default function GameScreen() {
  const { game, ready, newGame } = useGame();
  useEffect(() => {
    if (ready && !game) newGame();
  }, [ready, game, newGame]);
  if (!game) return <Screen>{null}</Screen>;
  return <GameView game={game} />;
}

function PlayerCard({
  color,
  name,
  active,
  men,
  kings,
  pieceTheme,
}: {
  color: Color;
  name: string;
  active: boolean;
  men: number;
  kings: number;
  pieceTheme: ReturnType<typeof pieceThemeById>;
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
        </Text>
      </View>
      {active && <View style={styles.turnDot} />}
    </View>
  );
}

function GameView({ game }: { game: GameState }) {
  const router = useRouter();
  const { setGame, players } = useGame();
  const { settings } = useSettings();
  const { width, height } = useWindowDimensions();
  const ctl = useGameController({ game, setGame, reduceMotion: settings.reduceMotion });
  const [confirmRestart, setConfirmRestart] = useState(false);
  // The result dialog can be dismissed to look at the board; it returns for any new final state.
  const [dismissedFor, setDismissedFor] = useState<GameState | null>(null);
  const resultDismissed = dismissedFor === game;
  const setResultDismissed = () => setDismissedFor(game);

  const boardSize = Math.floor(Math.min(width - 12, height - 300, 720));
  const boardTheme = boardThemeById(settings.boardTheme);
  const pieceTheme = pieceThemeById(settings.pieceTheme);
  const st = ctl.status;
  const turn: Color | null = st.kind === 'ongoing' ? st.turn : null;

  let sub = ' ';
  if (st.kind === 'ongoing') {
    if (ctl.midChain) sub = 'Continue capturing';
    else if (ctl.captureRequired) sub = 'Capture required';
    else sub = (st.turn === 'ivory' ? players.ivory : players.ebony) + ' to move';
  } else sub = describeReason(st);

  const nameOf = (p: Players, c: Color) => (c === 'ivory' ? p.ivory : p.ebony);

  return (
    <Screen style={styles.wrap}>
      <View style={styles.table}>
        <PlayerCard
          color="ebony"
          name={players.ebony}
          active={turn === 'ebony'}
          men={ctl.counts.ebony.men}
          kings={ctl.counts.ebony.kings}
          pieceTheme={pieceTheme}
        />

        <View style={styles.status} accessibilityLiveRegion="polite">
          <Text style={styles.statusMain} testID="status-text">
            {describeStatus(st)}
          </Text>
          <Text
            style={[
              styles.statusSub,
              (ctl.midChain || ctl.captureRequired) && st.kind === 'ongoing' && styles.statusWarn,
            ]}
            testID="status-sub"
          >
            {sub}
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

        <PlayerCard
          color="ivory"
          name={players.ivory}
          active={turn === 'ivory'}
          men={ctl.counts.ivory.men}
          kings={ctl.counts.ivory.kings}
          pieceTheme={pieceTheme}
        />
      </View>

      <View style={styles.controls}>
        <Button
          label="Undo"
          compact
          testID="btn-undo"
          disabled={!ctl.canUndo || ctl.busy}
          onPress={ctl.undo}
          style={styles.ctrl}
        />
        <Button
          label="Restart"
          compact
          testID="btn-restart"
          onPress={() => setConfirmRestart(true)}
          style={styles.ctrl}
        />
        <Button label="Rules" compact testID="btn-rules" onPress={() => router.push('/rules')} style={styles.ctrl} />
        <Button label="Menu" compact testID="btn-menu" onPress={() => router.navigate('/')} style={styles.ctrl} />
      </View>

      <Dialog
        visible={confirmRestart}
        title="Restart game?"
        message="The board returns to the starting position and the move history is cleared."
        onRequestClose={() => setConfirmRestart(false)}
      >
        <Button
          label="Restart"
          variant="danger"
          testID="confirm-restart"
          onPress={() => {
            setConfirmRestart(false);
            ctl.restart();
          }}
        />
        <Button label="Cancel" variant="ghost" testID="cancel-restart" onPress={() => setConfirmRestart(false)} />
      </Dialog>

      <Dialog
        visible={ctl.over && !resultDismissed}
        title={describeStatus(st)}
        message={(st.kind === 'win' ? `Congratulations, ${nameOf(players, st.winner)}. ` : '') + describeReason(st)}
        onRequestClose={setResultDismissed}
      >
        <Button label="Play Again" variant="primary" testID="result-play-again" onPress={ctl.restart} />
        <Button label="Undo Last Move" testID="result-undo" onPress={ctl.undo} />
        <Button label="View Board" variant="ghost" testID="result-view" onPress={setResultDismissed} />
        <Button label="Main Menu" variant="ghost" testID="result-menu" onPress={() => router.navigate('/')} />
      </Dialog>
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
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  ctrl: { flex: 1 },
});
