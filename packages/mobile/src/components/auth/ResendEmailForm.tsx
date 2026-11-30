import { useState } from 'react';
import { View } from 'react-native';
import { authApi } from '../../api/auth';
import type { ApiContext } from '../../api/client';
import { copy } from '../../copy/es';
import { messageOf } from '../../lib/errors';
import { isEmail } from '../../lib/validation';
import { spacing } from '../../theme';
import { Button, FormError, FormNotice, Muted, TextField } from '../../ui';

/**
 * Pedir otro correo de confirmación o de activación (la API decide cuál). La
 * respuesta es la misma exista o no la cuenta: no enumera direcciones.
 */
export function ResendEmailForm({ api, knownEmail }: { api: ApiContext; knownEmail?: string }) {
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const email = knownEmail ?? typed;

  const resend = async () => {
    setPending(true);
    setError(null);
    setSent(false);
    try {
      await authApi.resendVerification(api, email);
      setSent(true);
    } catch (cause) {
      setError(messageOf(cause, copy.common.unexpected));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {knownEmail ? null : (
        <>
          <View style={{ marginBottom: spacing.md }}>
            <Muted>{copy.invited.askEmail}</Muted>
          </View>
          <TextField
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            label={copy.common.email}
            editable={!pending}
            onChangeText={(text) => {
              setTyped(text);
              setSent(false);
              setError(null);
            }}
            placeholder={copy.common.emailPlaceholder}
            textContentType="emailAddress"
            value={typed}
          />
        </>
      )}
      {sent ? <FormNotice>{copy.checkEmail.resent}</FormNotice> : null}
      {error ? <FormError>{error}</FormError> : null}
      <Button
        variant="light"
        label={copy.checkEmail.resend}
        loading={pending}
        disabled={!isEmail(email)}
        onPress={() => void resend()}
      />
    </>
  );
}
