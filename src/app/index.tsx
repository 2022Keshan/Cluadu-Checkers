import { useRouter } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { setupPosition } from '../core';
import { useGame } from '../game/GameProvider';
import { useSettings } from '../game/settings';
import { BoardView } from '../ui/Board';
import { Button, Ornament, Screen, Title } from '../ui/components';
import { boardThemeById, colors, fonts, pieceThemeById } from '../ui/theme';

// A small decorative position for the menu, built with the engine's own setup helper.
const MENU_BOARD = setupPosition({
  ivory: ['b1', 'd1', 'f1', 'h1', 'j1', 'l1', 'a2', 'c2', 'e2', 'g2', 'i2', 'k2', 'Kf5'],
  ebony: ['a12', 'c12', 'e12', 'g12', 'i12', 'k12', 'b11', 'd11', 'f11', 'h11', 'j11', 'l11', 'Kg8'],
}).board;

export default function MainMenu() {
  const router = useRouter();
  const { game, mode, ready } = useGame();
  const { settings } = useSettings();
  const { width, height } = useWindowDimensions();
  const boardSize = Math.min(width - 96, height * 0.3, 300);
  const hasSaved = ready && game !== null && game.history.length > 0;

  return (
    <Screen style={styles.wrap}>
      <View style={styles.top}>
        <Text style={styles.kicker}>THE TRADITIONAL GAME OF DĀM</Text>
        <Title size={36}>Sri Lanka Checkers</Title>
        <Ornament />
      </View>
      <View style={styles.boardWrap} pointerEvents="none">
        <BoardView
          board={MENU_BOARD}
          size={boardSize}
          theme={boardThemeById(settings.boardTheme)}
          pieceTheme={pieceThemeById(settings.pieceTheme)}
          showCoordinates={false}
        />
      </View>
      <View style={styles.menu}>
        {hasSaved && (
          <Button
            label={mode.kind === 'bot' ? 'Continue vs Bot' : 'Continue Game'}
            testID="menu-continue"
            onPress={() => router.push('/game')}
          />
        )}
        <Button label="Play the Bot" variant="primary" testID="menu-bot" onPress={() => router.push('/bot')} />
        <View style={styles.row}>
          <Button
            label="2 Players"
            testID="menu-play"
            style={styles.half}
            onPress={() => router.push('/new-game')}
          />
          <Button
            label="Play Online"
            testID="menu-online"
            style={styles.half}
            onPress={() => router.push('/online')}
          />
        </View>
        <View style={styles.row}>
          <Button
            label="Rules"
            compact
            testID="menu-rules"
            style={styles.half}
            onPress={() => router.push('/rules')}
          />
          <Button
            label="Settings"
            compact
            testID="menu-settings"
            style={styles.half}
            onPress={() => router.push('/settings')}
          />
          <Button label="About" compact testID="menu-about" style={styles.half} onPress={() => router.push('/about')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, justifyContent: 'space-between', paddingVertical: 16 },
  top: { alignItems: 'center', marginTop: 12 },
  kicker: { color: colors.brass, fontFamily: fonts.serif, letterSpacing: 3, fontSize: 12, marginBottom: 8 },
  boardWrap: { alignItems: 'center', justifyContent: 'center', flex: 1, paddingVertical: 8 },
  menu: { gap: 12, width: '100%', maxWidth: 420, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
});
