import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { setupPosition } from '../core';
import { useSettings, type Settings } from '../game/settings';
import { BoardView } from '../ui/Board';
import { Button, Header, Screen } from '../ui/components';
import { BOARD_THEMES, PIECE_THEMES, boardThemeById, colors, fonts, pieceThemeById } from '../ui/theme';

const PREVIEW = setupPosition({ ivory: ['c4', 'e4', 'Kg6'], ebony: ['f7', 'h9', 'Kd9'] }).board;

function Choice({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      style={[styles.choice, active && styles.choiceActive]}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.toggleText}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.brassDim, false: '#3a2a1e' }}
        thumbColor={value ? colors.brass : '#9c8c7a'}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, update, reset } = useSettings();
  const set =
    <K extends keyof Settings>(k: K) =>
    (v: Settings[K]) =>
      update({ [k]: v } as Partial<Settings>);

  return (
    <Screen scroll>
      <Header title="Settings" onBack={() => router.back()} />
      <Text style={styles.note}>Appearance and display only. Settings never change the rules of the game.</Text>

      <View style={styles.preview}>
        <BoardView
          board={PREVIEW}
          size={220}
          theme={boardThemeById(settings.boardTheme)}
          pieceTheme={pieceThemeById(settings.pieceTheme)}
          showCoordinates={settings.showCoordinates}
        />
      </View>

      <Text style={styles.h}>Board</Text>
      <View style={styles.choices}>
        {BOARD_THEMES.map((t) => (
          <Choice
            key={t.id}
            label={t.name}
            active={settings.boardTheme === t.id}
            onPress={() => update({ boardTheme: t.id })}
            testID={`board-${t.id}`}
          />
        ))}
      </View>

      <Text style={styles.h}>Pieces</Text>
      <View style={styles.choices}>
        {PIECE_THEMES.map((t) => (
          <Choice
            key={t.id}
            label={t.name}
            active={settings.pieceTheme === t.id}
            onPress={() => update({ pieceTheme: t.id })}
            testID={`pieces-${t.id}`}
          />
        ))}
      </View>

      <Text style={styles.h}>Display</Text>
      <Toggle label="Show coordinates (a–l, 1–12)" value={settings.showCoordinates} onChange={set('showCoordinates')} />
      <Toggle label="Show legal-move dots" value={settings.showLegalMoves} onChange={set('showLegalMoves')} />
      <Toggle label="Highlight the last move" value={settings.showLastMove} onChange={set('showLastMove')} />
      <Toggle label="Reduce motion" value={settings.reduceMotion} onChange={set('reduceMotion')} />
      <Text style={styles.small}>Sound effects will arrive in a later version.</Text>

      <Button label="Reset to defaults" variant="ghost" onPress={reset} style={{ marginTop: 16 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textDim, textAlign: 'center', marginBottom: 12, fontSize: 14 },
  preview: { alignItems: 'center', marginBottom: 8 },
  h: { color: colors.text, fontFamily: fonts.serif, fontSize: 19, marginTop: 18, marginBottom: 8 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
  },
  choiceActive: { borderColor: colors.brass, backgroundColor: '#3a2516' },
  choiceText: { color: colors.textDim, fontSize: 15 },
  choiceTextActive: { color: colors.text },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.panelBorder,
  },
  toggleText: { color: colors.text, fontSize: 16, flex: 1, paddingRight: 12 },
  small: { color: colors.textFaint, fontSize: 13, marginTop: 10 },
});
