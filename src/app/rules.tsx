import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { OFFICIAL_RULES } from '../core';
import { buildDiagrams, type Diagram } from '../game/rulesDiagrams';
import { useSettings } from '../game/settings';
import { BoardView } from '../ui/Board';
import { Header, Screen } from '../ui/components';
import { boardThemeById, colors, fonts, pieceThemeById } from '../ui/theme';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.h2}>{title}</Text>
      {children}
    </View>
  );
}

const P = ({ children }: { children: React.ReactNode }) => <Text style={styles.p}>{children}</Text>;
const Li = ({ children }: { children: React.ReactNode }) => <Text style={styles.li}>◆ {children}</Text>;

export default function RulesScreen() {
  const router = useRouter();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  const d = useMemo(() => buildDiagrams(), []);
  const size = Math.min(width - 40, 420);
  const theme = boardThemeById(settings.boardTheme);
  const pieces = pieceThemeById(settings.pieceTheme);

  const fig = (dia: Diagram, testID?: string) => (
    <View style={styles.fig} testID={testID}>
      <BoardView
        board={dia.board}
        size={size}
        theme={theme}
        pieceTheme={pieces}
        showCoordinates
        selected={dia.selected ?? null}
        targets={dia.targets ?? []}
        targetsAreCaptures={dia.targetsAreCaptures}
        captured={dia.captured ?? []}
        path={dia.path ?? []}
        hints={dia.hints ?? []}
      />
      <Text style={styles.caption}>{dia.caption}</Text>
    </View>
  );

  return (
    <Screen scroll>
      <Header title="Rules of the Game" onBack={() => router.back()} />
      <Text style={styles.version}>Official rules · Version {OFFICIAL_RULES.version}</Text>
      <P>
        Sri Lanka Checkers follows one modern family variant of the traditional Sri Lankan game of Dām. Regional Dām
        games differ; these are the rules used in this app. Every diagram below is a live position from the game engine.
      </P>

      <Section title="1. The board and setup">
        <Li>A 12 × 12 board. Only the 72 dark squares are used.</Li>
        <Li>Columns a–l from left to right, rows 1–12 from bottom to top (as seen from Ivory).</Li>
        <Li>Each player has {OFFICIAL_RULES.menPerSide} men on five rows; the two middle rows start empty.</Li>
        <Li>Ivory sits at the bottom and always moves first. Ebony sits at the top.</Li>
        {fig(d.setup, 'diagram-setup')}
      </Section>

      <Section title="2. Moving a man">
        <Li>A man moves one square diagonally forward onto an empty dark square.</Li>
        <Li>Men never move backward or sideways without capturing.</Li>
        {fig(d.manMove)}
      </Section>

      <Section title="3. Capturing with a man">
        <Li>Jump over an adjacent opponent piece to the empty square directly beyond it.</Li>
        <Li>Men capture forward and backward.</Li>
        {fig(d.manCapture)}
      </Section>

      <Section title="4. Capture is compulsory">
        <Li>If any capture is possible anywhere on the board, you must capture.</Li>
        <Li>You do not have to choose the longest capture: any complete capture sequence is allowed.</Li>
        {fig(d.compulsory)}
      </Section>

      <Section title="5. Capture chains">
        <Li>
          After a jump, the same piece must keep capturing while it can. The turn ends only when no capture is left.
        </Li>
        <Li>The direction may change between jumps. A piece can be captured only once.</Li>
        <Li>
          Captured pieces stay on the board until the chain ends and still block squares and lines. They are all removed
          together at the end. The square the piece started from is free once it leaves.
        </Li>
        {fig(d.chain)}
        {fig(d.loop)}
      </Section>

      <Section title="6. Kings (flying kings)">
        <Li>A king moves any distance along a clear diagonal, in all four directions.</Li>
        <Li>
          It captures from a distance by passing over exactly one opponent piece and landing on any empty square beyond
          it. It may change direction between captures.
        </Li>
        <Li>It cannot jump over its own pieces, two pieces in a row, or a piece already captured in this chain.</Li>
        {fig(d.kingMove)}
        {fig(d.kingCapture)}
      </Section>

      <Section title="7. Promotion">
        <Li>A man becomes a king when its turn ends on the far row (row 12 for Ivory, row 1 for Ebony).</Li>
        <Li>If a man reaches the far row in the middle of a chain and can capture again, it continues as a man.</Li>
        {fig(d.promotion)}
        {fig(d.midChain)}
      </Section>

      <Section title="8. Winning">
        <Li>You win when your opponent has no pieces left.</Li>
        <Li>You also win when your opponent has no legal move on their turn (blockade).</Li>
        {fig(d.blockade)}
      </Section>

      <Section title="9. Draws">
        <Li>
          Fifty-ply rule: the game is drawn after {OFFICIAL_RULES.drawPlyLimit} plies in a row (
          {OFFICIAL_RULES.drawPlyLimit / 2} per side) with no capture and no man move. Quiet king moves do not reset the
          count.
        </Li>
        <Li>Kings only: the game is drawn as soon as neither side has any men left.</Li>
        <Li>A win (no pieces, or no legal move) is always checked before a draw.</Li>
        <Li>There is no clock and no repetition draw.</Li>
      </Section>

      <Section title="10. Undo and restart">
        <Li>Undo takes back moves one turn at a time, as many as you like. A capture chain is undone as a whole.</Li>
        <Li>Restart returns to the starting position after you confirm.</Li>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  version: { color: colors.brass, textAlign: 'center', fontFamily: fonts.serif, marginBottom: 10, fontSize: 15 },
  section: { marginTop: 18 },
  h2: { color: colors.text, fontFamily: fonts.serif, fontSize: 21, marginBottom: 8 },
  p: { color: colors.textDim, fontSize: 15, lineHeight: 22 },
  li: { color: colors.textDim, fontSize: 15, lineHeight: 22, marginBottom: 4 },
  fig: { alignItems: 'center', marginVertical: 12 },
  caption: {
    color: colors.textFaint,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 8,
    fontSize: 14,
    lineHeight: 19,
    paddingHorizontal: 8,
  },
});
