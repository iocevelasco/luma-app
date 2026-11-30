import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy/es';
import type { WebTarget } from '../../lib/urls';
import { colors, font, spacing } from '../../theme';
import { Screen } from '../../ui';
import { LumaLogo } from '../LumaLogo';
import { LegalFooter } from './LegalFooter';

/**
 * El marco de las pantallas sin sesión: logo y bajada arriba, el formulario
 * directo sobre el fondo (en el teléfono una tarjeta le roba ancho y aire),
 * debajo lo que no es el formulario (crear cuenta, invitación) y, al pie, el
 * aviso legal.
 */
export function AuthLayout({
  target,
  children,
  footer,
}: {
  target: WebTarget;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Screen>
      <View style={styles.brand}>
        <LumaLogo width={148} />
        <Text style={styles.tagline}>{copy.brand.tagline}</Text>
      </View>
      <View>{children}</View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      {/* Empuja el aviso al fondo cuando la pantalla es más alta que el contenido. */}
      <View style={styles.spacer} />
      <LegalFooter target={target} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: {
    alignItems: 'center',
    gap: spacing.md - 4,
    marginBottom: spacing.xl + spacing.sm,
    marginTop: spacing.lg,
  },
  tagline: {
    color: colors.muted,
    fontSize: font.small,
    textAlign: 'center',
  },
  footer: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.xl,
  },
});
