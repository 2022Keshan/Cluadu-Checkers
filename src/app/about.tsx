import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { OFFICIAL_RULES } from '../core';
import { Header, Ornament, Screen, Title } from '../ui/components';
import { colors } from '../ui/theme';

export default function About() {
  const router = useRouter();
  return (
    <Screen scroll>
      <Header title="About" onBack={() => router.back()} />
      <Title size={28}>Sri Lanka Checkers</Title>
      <Ornament />
      <Text style={styles.p}>
        A digital adaptation of a modern family variant of traditional Sri Lankan Dām: a 12 × 12 board, 30 men a side,
        compulsory captures, long capture chains and flying kings.
      </Text>
      <Text style={styles.p}>
        Play the bot at three levels, share one phone, or play a friend online with a game code. The game enforces every rule: legal moves, compulsory captures, complete chains,
        promotion, wins and draws. Undo is unlimited when you play on one phone.
      </Text>
      <Text style={styles.p}>
        The rules used here describe one family variant. Regional Dām games differ, and this app does not claim that
        every version of Dām follows them.
      </Text>
      <Text style={styles.meta}>
        App version {Constants.expoConfig?.version ?? '1.0.0'} · Rules version {OFFICIAL_RULES.version}
      </Text>
      <Text style={styles.meta}>Made by BATMEDIA</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  p: { color: colors.textDim, fontSize: 16, lineHeight: 24, marginBottom: 14 },
  meta: { color: colors.textFaint, fontSize: 14, textAlign: 'center', marginTop: 6 },
});
