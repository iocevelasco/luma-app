import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius, spacing } from '../theme';
import { CheckIcon } from './icons';

export function Checkbox({
  checked,
  onChange,
  label,
  accessibilityLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Texto o nodos (un enlace adentro, por ejemplo). */
  label: ReactNode;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.row, disabled && styles.disabled]}
    >
      <View style={[styles.box, checked && styles.boxOn]}>{checked ? <CheckIcon /> : null}</View>
      {typeof label === 'string' ? <Text style={styles.label}>{label}</Text> : <View style={styles.custom}>{label}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disabled: {
    opacity: 0.6,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  box: {
    alignItems: 'center',
    backgroundColor: colors.field,
    borderColor: colors.input,
    borderRadius: radius.checkbox,
    borderWidth: 1,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  boxOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  label: {
    color: colors.text,
    flexShrink: 1,
    fontSize: font.small,
  },
  custom: {
    flexShrink: 1,
  },
});
