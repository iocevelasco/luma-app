import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme';
import { Screen } from '../../ui';
import { LumaLogo } from '../LumaLogo';

/**
 * El marco de las pantallas sin sesión: logo arriba, el formulario directo
 * sobre el fondo (en el teléfono una tarjeta le roba ancho y aire) y, debajo,
 * lo que no es el formulario (crear cuenta, invitación).
 */
export function AuthLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <Screen>
      <View style={styles.logo}>
        <LumaLogo width={148} />
      </View>
      <View>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: {
    alignItems: 'center',
    marginBottom: spacing.xl + spacing.sm,
    marginTop: spacing.lg,
  },
  footer: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
