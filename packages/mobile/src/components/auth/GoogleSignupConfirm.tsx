import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy/es';
import type { WebTarget } from '../../lib/urls';
import { spacing } from '../../theme';
import { Button, FormError, Muted } from '../../ui';
import { TermsCheckbox } from './TermsCheckbox';

/**
 * `GOOGLE_SIGNUP_REQUIRED`: no hay cuenta con ese Google. Se crea sólo con los
 * Términos aceptados, igual que el diálogo de la web.
 */
export function GoogleSignupConfirm({
  target,
  email,
  pending,
  onConfirm,
  onCancel,
}: {
  target: WebTarget;
  email: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const [missing, setMissing] = useState(false);

  return (
    <View style={styles.box}>
      <Muted>{copy.google.signupIntro(email)}</Muted>
      <View style={styles.gap} />
      <TermsCheckbox target={target} checked={accepted} disabled={pending} onChange={(next) => {
        setAccepted(next);
        if (next) setMissing(false);
      }} />
      {missing ? <FormError>{copy.terms.required}</FormError> : null}
      <Button
        label={copy.google.signupConfirm}
        loading={pending}
        onPress={() => (accepted ? onConfirm() : setMissing(true))}
      />
      <Button variant="ghost" label={copy.google.cancel} disabled={pending} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: spacing.md,
  },
  gap: {
    height: spacing.md,
  },
});
