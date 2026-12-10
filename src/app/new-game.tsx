import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { OFFICIAL_RULES } from '../core';
import { useGame } from '../game/GameProvider';
import { useSettings } from '../game/settings';
import { Button, Header, Ornament, Screen } from '../ui/components';
import { PieceGraphic } from '../ui/PieceGraphic';
import { colors, fonts, pieceThemeById } from '../ui/theme';

const RULE_SUMMARY = [
  `12 × 12 board, 72 dark playable squares, ${OFFICIAL_RULES.menPerSide} men each`,
  'Ivory starts at the bottom and moves first',
  'Capture is compulsory; the longest capture is not required',
  'Men move forward, capture forward and backward',
  'Flying kings; promotion only when the turn ends on the far row',
  `Draw after ${OFFICIAL_RULES.drawPlyLimit} plies without a capture or man move, or kings only`,
];

export default function NewGame() {
  const router = useRouter();
  const { newGame, players, game } = useGame();
  const { settings } = useSettings();
  const pt = pieceThemeById(settings.pieceTheme);
  const [ivory, setIvory] = useState(players.ivory);
  const [ebony, setEbony] = useState(players.ebony);
  const inProgress = game !== null && game.history.length > 0;

  const begin = () => {
    newGame({ ivory: ivory.trim() || 'Player 1', ebony: ebony.trim() || 'Player 2' });
    router.replace('/game');
  };

  const seat = (color: 'ivory' | 'ebony', value: string, set: (v: string) => void, note: string) => (
    <View style={styles.seat}>
      <PieceGraphic color={color} king={false} size={44} theme={pt} />
      <View style={styles.seatBody}>
        <Text style={styles.seatLabel}>
          {color === 'ivory' ? 'Ivory' : 'Ebony'} · {note}
        </Text>
        <TextInput
          value={value}
          onChangeText={set}
          maxLength={18}
          style={styles.input}
          placeholder={color === 'ivory' ? 'Player 1' : 'Player 2'}
          placeholderTextColor={colors.textFaint}
          testID={`name-${color}`}
        />
      </View>
    </View>
  );

  return (
    <Screen scroll>
      <Header title="New Game" onBack={() => router.back()} />
      <Text style={styles.mode}>Local two-player · same device</Text>
      <Ornament />
      {seat('ebony', ebony, setEbony, 'top, moves second')}
      {seat('ivory', ivory, setIvory, 'bottom, moves first')}
      <Button
        label="Swap seats"
        variant="ghost"
        compact
        testID="swap-seats"
        onPress={() => {
          setIvory(ebony);
          setEbony(ivory);
        }}
      />
      <View style={styles.rulesBox}>
        <Text style={styles.rulesTitle}>Official rules · Version {OFFICIAL_RULES.version}</Text>
        {RULE_SUMMARY.map((r) => (
          <Text key={r} style={styles.rule}>
            ◆ {r}
          </Text>
        ))}
        <Button label="Read the full rules" variant="ghost" compact onPress={() => router.push('/rules')} />
      </View>
      {inProgress && <Text style={styles.warn}>Starting a new game replaces the game in progress.</Text>}
      <Button label="Begin Game" variant="primary" testID="begin-game" onPress={begin} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  mode: { color: colors.textDim, textAlign: 'center', fontFamily: fonts.serif, fontSize: 16, marginTop: 4 },
  seat: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  seatBody: { flex: 1 },
  seatLabel: { color: colors.brass, fontSize: 13, letterSpacing: 0.5, marginBottom: 4 },
  input: {
    color: colors.text,
    fontSize: 18,
    fontFamily: fonts.serif,
    borderBottomWidth: 1,
    borderBottomColor: colors.brassDim,
    paddingVertical: 4,
  },
  rulesBox: {
    marginVertical: 14,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  rulesTitle: { color: colors.text, fontFamily: fonts.serif, fontSize: 17, marginBottom: 8 },
  rule: { color: colors.textDim, fontSize: 14, lineHeight: 21 },
  warn: { color: colors.danger, textAlign: 'center', marginBottom: 10 },
});
