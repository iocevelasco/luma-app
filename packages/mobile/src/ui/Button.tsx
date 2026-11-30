import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius, spacing } from '../theme';

/**
 * - `primary`: la acción de la pantalla, el único verde.
 * - `light`: superficie clara sobre el canvas oscuro (Google, crear cuenta),
 *   como los botones blancos del login de la web.
 * - `ghost`: un enlace con área de toque de botón.
 */
export type ButtonVariant = 'primary' | 'light' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && styles.pressed,
        // Cargando conserva su color (es la acción en curso); deshabilitado se atenúa.
        loading ? styles.loading : disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onPrimary : colors.onLight} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.label, labelStyles[variant]]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    alignSelf: 'stretch',
    borderRadius: radius.control,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  light: {
    backgroundColor: colors.light,
    borderColor: colors.lightBorder,
    borderWidth: 1,
  },
  ghost: {
    backgroundColor: 'transparent',
    minHeight: 40,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
  loading: {
    opacity: 0.9,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm + 2,
  },
  label: {
    fontSize: font.body,
    fontWeight: '500',
  },
});

const labelStyles = StyleSheet.create({
  primary: { color: colors.onPrimary },
  light: { color: colors.onLight },
  ghost: { color: colors.muted, fontSize: font.small, fontWeight: '400' },
});
