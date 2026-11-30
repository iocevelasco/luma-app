import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, font, spacing } from '../theme';

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <Text style={styles.subtitle}>{children}</Text>;
}

/** Texto secundario de párrafo. */
export function Muted({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return <Text style={[styles.muted, center && styles.center]}>{children}</Text>;
}

/** Un aviso de falla dentro de un formulario: el banner, nunca un toast. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
      {children}
    </Text>
  );
}

/** Un aviso de que algo salió bien. */
export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.notice}>
      {children}
    </Text>
  );
}

/** Enlace de texto dentro de un párrafo o suelto. */
export function TextLink({
  children,
  onPress,
  center = false,
  strong = false,
}: {
  children: ReactNode;
  onPress: () => void;
  center?: boolean;
  strong?: boolean;
}) {
  return (
    <Pressable accessibilityRole="link" hitSlop={6} onPress={onPress}>
      <Text style={[styles.link, strong && styles.linkStrong, center && styles.center]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.muted,
    fontSize: font.body,
    marginBottom: spacing.lg,
    marginTop: 6,
  },
  muted: {
    color: colors.muted,
    fontSize: font.small,
    lineHeight: 20,
  },
  center: {
    textAlign: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: font.small,
    marginBottom: spacing.sm + 4,
  },
  notice: {
    color: colors.primary,
    fontSize: font.small,
    marginBottom: spacing.sm + 4,
  },
  link: {
    color: colors.muted,
    fontSize: font.small,
  },
  linkStrong: {
    color: colors.text,
    textDecorationLine: 'underline',
  },
});
