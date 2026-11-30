import { StyleSheet, Text, View } from 'react-native';
import { colors, font, spacing } from '../theme';

/** Línea divisoria, con un rótulo al medio si se pasa. */
export function Divider({ label }: { label?: string }) {
  if (!label) return <View style={[styles.line, styles.alone]} />;
  return (
    <View style={styles.row}>
      <View style={styles.line} />
      <Text style={styles.label}>{label}</Text>
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md - 4,
    marginVertical: spacing.lg - 4,
  },
  line: {
    backgroundColor: colors.border,
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  alone: {
    flex: 0,
    marginVertical: spacing.lg - 4,
  },
  label: {
    color: colors.muted,
    fontSize: font.small,
  },
});
