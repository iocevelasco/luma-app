import { StyleSheet, Text } from 'react-native';
import { copy } from '../../copy/es';
import { openUrl } from '../../lib/open-url';
import { legalUrl, type WebTarget } from '../../lib/urls';
import { colors, font } from '../../theme';
import { Checkbox } from '../../ui';

/** Aceptar Términos y Privacidad: el texto vive en la web (`/legal`). */
export function TermsCheckbox({
  target,
  checked,
  onChange,
  disabled,
}: {
  target: WebTarget;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Checkbox
      accessibilityLabel={`${copy.terms.accept}${copy.terms.link}`}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      label={
        <Text style={styles.text}>
          {copy.terms.accept}
          <Text
            accessibilityRole="link"
            onPress={() => void openUrl(legalUrl(target))}
            style={styles.link}
          >
            {copy.terms.link}
          </Text>
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  text: {
    color: colors.text,
    fontSize: font.small,
    lineHeight: 20,
  },
  link: {
    textDecorationLine: 'underline',
  },
});
