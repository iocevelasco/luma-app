import { StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy/es';
import { openUrl } from '../../lib/open-url';
import { legalUrl, type WebTarget } from '../../lib/urls';
import { colors, font, spacing } from '../../theme';

/** El mismo aviso que el pie del login de la web: derechos en una línea; enlace a `/legal` y versión en la otra. */
export function LegalFooter({ target, version }: { target: WebTarget; version?: string }) {
  return (
    <View style={styles.footer}>
      <Text style={styles.text}>{copy.brand.rights(new Date().getFullYear())}</Text>
      <Text style={styles.text}>
        <Text accessibilityRole="link" onPress={() => void openUrl(legalUrl(target))} style={styles.link}>
          {copy.brand.legal}
        </Text>
        {version ? ` · ${copy.brand.version} ${version}` : null}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    alignItems: 'center',
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  text: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  link: {
    textDecorationLine: 'underline',
  },
});
