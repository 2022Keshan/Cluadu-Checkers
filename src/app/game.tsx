import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { chooseMove } from '../ai/bot';
import { type Color, type GameState, type Move } from '../core';
import { engine, useGame } from '../game/GameProvider';
import { BOTH_SEATS, describeReason, describeStatus } from '../game/useGameController';
import { Button, Dialog, Screen } from '../ui/components';
import { GameTable } from '../ui/GameTable';

/** Shortest "thinking" time, so the bot's reply never feels like a glitch. */
const MIN_THINK_MS = 450;

export default function GameScreen() {
  const { game, ready, newGame } = useGame();
  useEffect(() => {
    if (ready && !game) newGame();
  }, [ready, game, newGame]);
  if (!game) return <Screen>{null}</Screen>;
  return <GameView game={game} />;
}

/** Two players on this phone, or one player against the bot. */
function GameView({ game }: { game: GameState }) {
  const router = useRouter();
  const { setGame, players, mode } = useGame();
  const [confirmRestart, setConfirmRestart] = useState(false);
  // The result dialog can be dismissed to look at the board; it returns for any new final state.
  const [dismissedFor, setDismissedFor] = useState<GameState | null>(null);
  const dismiss = () => setDismissedFor(game);

  const human: Color | null = mode.kind === 'bot' ? mode.human : null;
  const level = mode.kind === 'bot' ? mode.level : null;
  const seats = useMemo(() => (human ? [human] : BOTH_SEATS), [human]);

  // The reply is kept with the position it was made for, so an old one can never be played.
  const [reply, setReply] = useState<{ to: GameState; move: Move } | null>(null);
  useEffect(() => {
    if (!human || !level || game.turn === human || engine.statusOf(game).kind !== 'ongoing') return;
    const stop = new AbortController();
    const pause = new Promise((r) => setTimeout(r, MIN_THINK_MS));
    Promise.all([chooseMove(game, level, { signal: stop.signal }), pause]).then(([move]) => {
      if (move && !stop.signal.aborted) setReply({ to: game, move });
    });
    return () => stop.abort();
  }, [game, human, level]);

  return (
    <GameTable
      game={game}
      setGame={setGame}
      players={players}
      seats={seats}
      autoMove={reply?.to === game ? reply.move : null}
      bottom={human ?? 'ivory'}
      waitingText="Bot is thinking"
    >
      {(ctl) => {
        const st = ctl.status;
        let title = describeStatus(st);
        let message = describeReason(st);
        if (st.kind === 'win' && human) {
          title = st.winner === human ? 'You win' : 'The bot wins';
          message += st.winner === human ? ' Well played.' : ' Try again?';
        } else if (st.kind === 'win') message = `Congratulations, ${players[st.winner]}. ${message}`;
        return (
          <>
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
              <Button
                label="Rules"
                compact
                testID="btn-rules"
                onPress={() => router.push('/rules')}
                style={styles.ctrl}
              />
              <Button
                label="Menu"
                compact
                testID="btn-menu"
                onPress={() => router.navigate('/')}
                style={styles.ctrl}
              />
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
              <Button
                label="Cancel"
                variant="ghost"
                testID="cancel-restart"
                onPress={() => setConfirmRestart(false)}
              />
            </Dialog>

            <Dialog visible={ctl.over && dismissedFor !== game} title={title} message={message} onRequestClose={dismiss}>
              <Button label="Play Again" variant="primary" testID="result-play-again" onPress={ctl.restart} />
              {human && (
                <Button
                  label="Change level or side"
                  testID="result-change"
                  onPress={() => {
                    dismiss();
                    router.replace('/bot');
                  }}
                />
              )}
              <Button label="Undo Last Move" testID="result-undo" onPress={ctl.undo} />
              <Button label="View Board" variant="ghost" testID="result-view" onPress={dismiss} />
              <Button
                label="Main Menu"
                variant="ghost"
                testID="result-menu"
                onPress={() => {
                  dismiss();
                  router.navigate('/');
                }}
              />
            </Dialog>
          </>
        );
      }}
    </GameTable>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  ctrl: { flex: 1 },
});
