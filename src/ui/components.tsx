import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from './theme';

export function Screen({
  children,
  scroll = false,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.scrollContent, style]}>{children}</ScrollView>
      ) : (
        <View style={[styles.flex, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled = false,
  testID,
  style,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        compact && styles.btnCompact,
        variant === 'primary' && styles.btnPrimary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[styles.btnText, compact && styles.btnTextCompact, variant === 'primary' && styles.btnTextPrimary]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Title({ children, size = 30 }: { children: React.ReactNode; size?: number }) {
  return <Text style={[styles.title, { fontSize: size }]}>{children}</Text>;
}

export function Ornament() {
  return (
    <View style={styles.ornament}>
      <View style={styles.ornLine} />
      <View style={styles.ornDiamond} />
      <View style={styles.ornLine} />
    </View>
  );
}

export function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
        testID="back"
        style={styles.backBtn}
        hitSlop={12}
      >
        <Text style={styles.backText}>‹ Back</Text>
      </Pressable>
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={styles.backBtn} />
    </View>
  );
}

export function Dialog({
  visible,
  title,
  message,
  children,
  onRequestClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  children: React.ReactNode;
  onRequestClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      <View style={styles.dialogBackdrop}>
        <View style={styles.dialog} accessibilityRole="alert">
          <Text style={styles.dialogTitle}>{title}</Text>
          {message ? <Text style={styles.dialogMsg}>{message}</Text> : null}
          <View style={styles.dialogButtons}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: 20, paddingBottom: 48 },
  btn: {
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.brassDim,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: { minHeight: 44, paddingHorizontal: 10, borderRadius: 12 },
  btnPrimary: { backgroundColor: colors.brass, borderColor: '#e6c98a', minHeight: 64 },
  btnGhost: { backgroundColor: 'transparent', borderColor: 'transparent' },
  btnDanger: { borderColor: colors.danger },
  btnText: { color: colors.text, fontSize: 18, fontFamily: fonts.serif, letterSpacing: 0.5 },
  btnTextCompact: { fontSize: 15 },
  btnTextPrimary: { color: '#24160a', fontSize: 22, fontWeight: '700' },
  title: { color: colors.text, fontFamily: fonts.serif, textAlign: 'center', letterSpacing: 1 },
  ornament: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
  ornLine: { height: 1, width: 64, backgroundColor: colors.brassDim },
  ornDiamond: {
    width: 9,
    height: 9,
    backgroundColor: colors.brass,
    transform: [{ rotate: '45deg' }],
    marginHorizontal: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  backBtn: { width: 72 },
  backText: { color: colors.brass, fontSize: 17, fontFamily: fonts.serif },
  headerTitle: { color: colors.text, fontSize: 21, fontFamily: fonts.serif, letterSpacing: 0.5 },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.bgRaised,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.brassDim,
    padding: 22,
  },
  dialogTitle: { color: colors.text, fontFamily: fonts.serif, fontSize: 24, textAlign: 'center', marginBottom: 8 },
  dialogMsg: { color: colors.textDim, fontSize: 16, textAlign: 'center', marginBottom: 18, lineHeight: 22 },
  dialogButtons: { gap: 10 },
});

/** A row of choices where exactly one is picked. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix: string;
}) {
  return (
    <View style={choice.row} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`${testIDPrefix}-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[choice.item, on && choice.on]}
          >
            <Text style={[choice.text, on && choice.textOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const choice = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  item: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { borderColor: colors.brass, backgroundColor: '#3a2516' },
  text: { color: colors.textDim, fontFamily: fonts.serif, fontSize: 17 },
  textOn: { color: colors.text },
});
