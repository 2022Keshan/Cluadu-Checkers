import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { BotLevel } from '../ai/bot';
import { useGame } from '../game/GameProvider';
import { Button, Choice, Header, Ornament, Screen } from '../ui/components';
import { colors, fonts } from '../ui/theme';

const LEVELS: readonly { value: BotLevel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];
const ABOUT: Record<BotLevel, string> = {
  easy: 'Makes mistakes. Good for learning the rules.',
  medium: 'Looks a few moves ahead and punishes loose pieces.',
  hard: 'Thinks for about two seconds and plans whole exchanges.',
};
type Side = 'ivory' | 'ebony' | 'random';
const SIDES: readonly { value: Side; label: string }[] = [
  { value: 'ivory', label: 'Ivory' },
  { value: 'ebony', label: 'Ebony' },
  { value: 'random', label: 'Random' },
];

export default function BotSetup() {
  const router = useRouter();
  const { newGame, game, mode } = useGame();
  const [level, setLevel] = useState<BotLevel>(mode.kind === 'bot' ? mode.level : 'medium');
  const [side, setSide] = useState<Side>(mode.kind === 'bot' ? mode.human : 'ivory');
  const inProgress = game !== null && game.history.length > 0;

  const begin = () => {
    const human = side === 'random' ? (Math.random() < 0.5 ? 'ivory' : 'ebony') : side;
    const bot = `Bot (${LEVELS.find((l) => l.value === level)!.label})`;
    newGame(human === 'ivory' ? { ivory: 'You', ebony: bot } : { ivory: bot, ebony: 'You' }, {
      kind: 'bot',
      level,
      human,
    });
    router.replace('/game');
  };

  return (
    <Screen scroll>
      <Header title="Play the Bot" onBack={() => router.back()} />
      <Ornament />
      <Text style={styles.label}>Level</Text>
      <Choice options={LEVELS} value={level} onChange={setLevel} testIDPrefix="level" />
      <Text style={styles.note}>{ABOUT[level]}</Text>
      <Text style={styles.label}>Your side</Text>
      <Choice options={SIDES} value={side} onChange={setSide} testIDPrefix="side" />
      <Text style={styles.note}>Ivory moves first. Your pieces are always at the bottom.</Text>
      {inProgress && <Text style={styles.warn}>Starting a new game replaces the game in progress.</Text>}
      <Button label="Start Game" variant="primary" testID="begin-bot" onPress={begin} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.brass, fontFamily: fonts.serif, fontSize: 17, marginBottom: 10 },
  note: { color: colors.textDim, fontSize: 15, lineHeight: 22, marginTop: -8, marginBottom: 28 },
  warn: { color: colors.danger, textAlign: 'center', marginBottom: 12 },
});
