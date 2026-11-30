import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import { Card, Screen } from '../../ui';
import { LumaLogo } from '../LumaLogo';

/**
 * El marco de las pantallas sin sesión: logo arriba, la tarjeta del formulario
 * y, debajo, lo que no es el formulario (crear cuenta, invitación).
 */
export function AuthLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <Screen>
      <View style={styles.logo}>
        <LumaLogo width={148} />
      </View>
      <Card>{children}</Card>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: {
    alignItems: 'center',
    marginBottom: spacing.xl,
    marginTop: spacing.md,
  },
  footer: {
    gap: spacing.md,
    marginTop: spacing.lg,
  },
});
