import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { opponentOf, type Color, type GameState } from '../core';
import { engine } from '../game/GameProvider';
import { useOnline } from '../game/OnlineProvider';
import { colorName } from '../game/useGameController';
import { CODE_LENGTH, MAX_NAME, cleanCode, type ResultReason, type RoomView, type SeatChoice } from '../online/protocol';
import { Button, Choice, Dialog, Header, Ornament, Screen } from '../ui/components';
import { GameTable } from '../ui/GameTable';
import { colors, fonts } from '../ui/theme';

const NAME_KEY = 'slc.name.v1';
const SEATS: readonly { value: SeatChoice; label: string }[] = [
  { value: 'random', label: 'Random' },
  { value: 'ivory', label: 'Ivory' },
  { value: 'ebony', label: 'Ebony' },
];

const NO_SEATS: readonly Color[] = [];

export default function Online() {
  const { room } = useOnline();
  if (!room) return <Lobby />;
  if (room.phase === 'waiting') return <Waiting room={room} />;
  return <OnlineGame key={room.gameNo} room={room} />;
}

function Lobby() {
  const router = useRouter();
  const { available, status, error, create, join, leave } = useOnline();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [seat, setSeat] = useState<SeatChoice>('random');
  const busy = status !== 'off';

  useEffect(() => {
    AsyncStorage.getItem(NAME_KEY)
      .then((n) => n && setName((now) => now || n))
      .catch(() => {});
  }, []);
  const saveName = () => {
    AsyncStorage.setItem(NAME_KEY, name.trim()).catch(() => {});
  };

  return (
    <Screen scroll>
      <Header title="Play Online" onBack={() => router.back()} />
      <Ornament />
      {!available && (
        <Text style={styles.error} testID="online-off">
          Online play is not switched on in this version yet.
        </Text>
      )}
      <Text style={styles.label}>Your name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={MAX_NAME}
        placeholder="Player"
        placeholderTextColor={colors.textFaint}
        style={styles.input}
        testID="online-name"
      />

      <View style={styles.box}>
        <Text style={styles.boxTitle}>Start a game</Text>
        <Text style={styles.note}>You get a code to send to your friend.</Text>
        <Choice options={SEATS} value={seat} onChange={setSeat} testIDPrefix="seat" />
        <Button
          label="Get a Game Code"
          variant="primary"
          testID="online-create"
          disabled={busy || !available}
          onPress={() => {
            saveName();
            create(name, seat);
          }}
        />
      </View>

      <View style={styles.box}>
        <Text style={styles.boxTitle}>Join a friend</Text>
        <TextInput
          value={code}
          onChangeText={(t) => setCode(cleanCode(t).slice(0, CODE_LENGTH))}
          placeholder="CODE"
          placeholderTextColor={colors.textFaint}
          autoCapitalize="characters"
          autoCorrect={false}
          style={[styles.input, styles.codeInput]}
          testID="online-code"
        />
        <Button
          label="Join Game"
          testID="online-join"
          disabled={busy || !available || code.length !== CODE_LENGTH}
          onPress={() => {
            saveName();
            join(code, name);
          }}
        />
      </View>
      {error && (
        <Text style={styles.error} testID="online-error">
          {error}
        </Text>
      )}
      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.brass} />
          <Text style={styles.note}>{status === 'retrying' ? 'Going back to your game' : 'Connecting'}</Text>
          <Button label="Cancel" variant="ghost" compact onPress={leave} />
        </View>
      )}
    </Screen>
  );
}

function Waiting({ room }: { room: RoomView }) {
  const router = useRouter();
  const { leave, status } = useOnline();
  return (
    <Screen scroll>
      <Header title="Play Online" onBack={() => router.back()} />
      <Ornament />
      <Text style={styles.center}>Send this code to your friend</Text>
      <Text style={styles.code} selectable testID="room-code">
        {room.code}
      </Text>
      <Text style={styles.center}>
        You play {colorName(room.you)}. The game starts as soon as they join.
      </Text>
      <View style={styles.busy}>
        <ActivityIndicator color={colors.brass} />
        <Text style={styles.note}>{status === 'open' ? 'Waiting for your friend' : 'Reconnecting'}</Text>
      </View>
      <View style={styles.stack}>
        <Button
          label="Share Code"
          variant="primary"
          testID="share-code"
          onPress={() => {
            Share.share({
              message: `Play Sri Lanka Checkers with me. Open the app, tap Play Online and enter this code: ${room.code}`,
            }).catch(() => {});
          }}
        />
        <Button label="Cancel Game" variant="ghost" testID="cancel-room" onPress={leave} />
      </View>
    </Screen>
  );
}

/** `loser` is null when it is the person holding this phone. */
function reasonText(reason: ResultReason, loser: string | null): string {
  const who = loser ?? 'You';
  const has = loser === null ? 'have' : 'has';
  switch (reason) {
    case 'elimination':
      return `${who} ${has} no pieces left.`;
    case 'blockade':
      return `${who} ${has} no legal move (blockade).`;
    case 'resigned':
      return `${who} resigned.`;
    case 'abandoned':
      return `${who} left the game.`;
    case 'kings-only':
      return 'Neither side has any men left (kings only).';
    case 'fifty-ply':
      return '50 plies in a row without a capture or a man move.';
  }
}

function OnlineGame({ room }: { room: RoomView }) {
  const router = useRouter();
  const { status, play, resign, rematch, leave } = useOnline();
  const { you } = room;
  const them = opponentOf(you);
  const [confirmResign, setConfirmResign] = useState(false);
  const [viewBoard, setViewBoard] = useState(false);

  const server = useMemo<GameState>(() => {
    const r = engine.deserialize(room.game);
    return r.ok ? r.state : engine.createInitialState();
  }, [room.game]);

  // What this phone shows can be one move away from the server: my own move before it is
  // confirmed, or the opponent's move while it is still being played on screen.
  const [mine, setMine] = useState<{ on: RoomView; next: GameState } | null>(null);
  const [shownPly, setShownPly] = useState(0);
  const last = server.history[server.history.length - 1];
  const replay = last !== undefined && last.before.turn === them && shownPly < server.ply;
  const game = replay ? last.before : mine?.on === room ? mine.next : server;

  const setGame = useCallback(
    (next: GameState) => {
      if (replay) {
        setShownPly(server.ply);
        return;
      }
      setMine({ on: room, next }); // dropped by the next message, so a lost move never sticks
      play(server.ply, next.history[next.history.length - 1].move.path);
    },
    [replay, room, server, play],
  );

  const seats = useMemo<readonly Color[]>(() => [you], [you]);
  const nameOf = (c: Color) => room.players[c]?.name ?? colorName(c);
  const online = room.players[them]?.connected ?? false;
  const result = replay ? null : room.result;
  const reason = result ? reasonText(result.reason, result.winner === you ? nameOf(them) : null) : '';
  const title = !result ? '' : result.winner === null ? 'Draw' : result.winner === you ? 'You win' : `${nameOf(them)} wins`;

  let waitingText = `${nameOf(them)} is thinking`;
  if (!online) waitingText = `${nameOf(them)} is offline. Waiting for them to come back`;
  const headline = result
    ? { main: title, sub: reason }
    : status !== 'open'
      ? { main: 'Reconnecting', sub: 'Your game is safe' }
      : null;

  return (
    <GameTable
      game={game}
      setGame={setGame}
      players={{ ivory: nameOf('ivory'), ebony: nameOf('ebony') }}
      seats={result || status !== 'open' ? NO_SEATS : seats}
      autoMove={replay ? last.move : null}
      bottom={you}
      headline={headline}
      waitingText={waitingText}
      offline={online ? null : them}
    >
      {() => (
        <>
          <View style={styles.controls}>
            {result ? (
              <Button label="Result" compact testID="btn-result" onPress={() => setViewBoard(false)} style={styles.ctrl} />
            ) : (
              <Button
                label="Resign"
                compact
                testID="btn-resign"
                onPress={() => setConfirmResign(true)}
                style={styles.ctrl}
              />
            )}
            <Button label="Rules" compact testID="btn-rules" onPress={() => router.push('/rules')} style={styles.ctrl} />
            <Button label="Menu" compact testID="btn-menu" onPress={() => router.navigate('/')} style={styles.ctrl} />
          </View>

          <Dialog
            visible={confirmResign && !result}
            title="Resign this game?"
            message={`${nameOf(them)} wins if you resign.`}
            onRequestClose={() => setConfirmResign(false)}
          >
            <Button
              label="Resign"
              variant="danger"
              testID="confirm-resign"
              onPress={() => {
                setConfirmResign(false);
                resign();
              }}
            />
            <Button label="Keep Playing" variant="ghost" onPress={() => setConfirmResign(false)} />
          </Dialog>

          <Dialog
            visible={result !== null && !viewBoard}
            title={title}
            message={
              reason +
              (room.rematch.includes(them) ? ` ${nameOf(them)} wants to play again.` : '') +
              (room.rematch.includes(you) ? ` Waiting for ${nameOf(them)}.` : '')
            }
            onRequestClose={() => setViewBoard(true)}
          >
            <Button
              label={online ? 'Play Again' : `${nameOf(them)} has left`}
              variant="primary"
              testID="online-rematch"
              disabled={!online || room.rematch.includes(you)}
              onPress={rematch}
            />
            <Button label="View Board" testID="online-view" onPress={() => setViewBoard(true)} />
            <Button
              label="Leave"
              variant="ghost"
              testID="online-leave"
              onPress={() => {
                leave();
                router.navigate('/');
              }}
            />
          </Dialog>
        </>
      )}
    </GameTable>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.brass, fontFamily: fonts.serif, fontSize: 17, marginBottom: 8 },
  input: {
    color: colors.text,
    fontSize: 18,
    fontFamily: fonts.serif,
    backgroundColor: colors.panel,
    borderWidth: 1.5,
    borderColor: colors.panelBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  codeInput: { textAlign: 'center', fontSize: 28, letterSpacing: 10, marginTop: 12, marginBottom: 14 },
  box: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    backgroundColor: colors.bgRaised,
    marginBottom: 16,
  },
  boxTitle: { color: colors.text, fontFamily: fonts.serif, fontSize: 20, marginBottom: 4 },
  note: { color: colors.textDim, fontSize: 15, lineHeight: 22, marginBottom: 12 },
  center: { color: colors.textDim, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  code: {
    color: colors.brass,
    fontFamily: fonts.serif,
    fontSize: 54,
    letterSpacing: 10,
    textAlign: 'center',
    marginVertical: 18,
  },
  busy: { alignItems: 'center', gap: 10, marginVertical: 22 },
  stack: { gap: 10 },
  error: { color: colors.danger, fontSize: 16, textAlign: 'center', marginBottom: 14 },
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  ctrl: { flex: 1 },
});
