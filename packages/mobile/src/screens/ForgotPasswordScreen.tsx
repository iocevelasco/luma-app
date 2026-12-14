import { useState } from 'react';
import { authApi } from '../api/auth';
import type { ApiContext } from '../api/client';
import { AuthLayout } from '../components';
import { copy } from '../copy/es';
import { messageOf } from '../lib/errors';
import type { WebTarget } from '../lib/urls';
import { isEmail } from '../lib/validation';
import { ArrowLeftIcon, Button, FormError, FormNotice, Subtitle, TextField, Title } from '../ui';

/**
 * Pedir el enlace para elegir una contraseña nueva. La contraseña se elige en la
 * web, desde el correo. La respuesta es la misma exista o no la cuenta.
 */
export function ForgotPasswordScreen({
  api,
  target,
  initialEmail,
  onLogin,
}: {
  api: ApiContext;
  target: WebTarget;
  initialEmail: string;
  onLogin: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (pending || !isEmail(email)) return;
    setPending(true);
    setError(null);
    setSent(false);
    try {
      await authApi.forgotPassword(api, email);
      setSent(true);
    } catch (cause) {
      setError(messageOf(cause, copy.common.unexpected));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout
      target={target}
      footer={
        <Button variant="ghost" icon={<ArrowLeftIcon />} label={copy.forgot.backToLogin} onPress={onLogin} />
      }
    >
      <Title>{copy.forgot.title}</Title>
      <Subtitle>{copy.forgot.subtitle}</Subtitle>

      <TextField
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        editable={!pending}
        keyboardType="email-address"
        label={copy.common.email}
        onChangeText={(text) => {
          setEmail(text);
          setSent(false);
          setError(null);
        }}
        onSubmitEditing={() => void submit()}
        placeholder={copy.common.emailPlaceholder}
        returnKeyType="send"
        textContentType="emailAddress"
        value={email}
      />
      {sent ? <FormNotice>{copy.forgot.sent}</FormNotice> : null}
      {error ? <FormError>{error}</FormError> : null}
      <Button
        label={copy.forgot.submit}
        loading={pending}
        disabled={!isEmail(email)}
        onPress={() => void submit()}
      />
    </AuthLayout>
  );
}
