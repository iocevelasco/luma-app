import { StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy/es';
import { openUrl } from '../../lib/open-url';
import { legalUrl, type WebTarget } from '../../lib/urls';
import { colors, font, spacing } from '../../theme';

/** El mismo aviso que el pie del login de la web: derechos y enlace a `/legal`. */
export function LegalFooter({ target }: { target: WebTarget }) {
  return (
    <View style={styles.footer}>
      <Text style={styles.text}>{copy.brand.rights(new Date().getFullYear())}</Text>
      <Text
        accessibilityRole="link"
        onPress={() => void openUrl(legalUrl(target))}
        style={[styles.text, styles.link]}
      >
        {copy.brand.legal}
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
