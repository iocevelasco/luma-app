import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { authApi } from '../api/auth';
import type { ApiContext } from '../api/client';
import { AuthLayout, GoogleAuthSection, TermsCheckbox } from '../components';
import { copy } from '../copy/es';
import { useGoogleAuth } from '../hooks/use-google-auth';
import { messageOf } from '../lib/errors';
import type { Session } from '../lib/session';
import type { WebTarget } from '../lib/urls';
import { registerIssue, type RegisterIssue } from '../lib/validation';
import { colors, font, spacing } from '../theme';
import { Button, type FieldHandle, FormError, PasswordField, Subtitle, TextField, Title } from '../ui';

const ISSUE_MESSAGE: Record<RegisterIssue, string> = {
  name: copy.register.nameTooShort,
  email: copy.register.invalidEmail,
  password: copy.register.passwordTooShort,
  mismatch: copy.register.mismatch,
  terms: copy.terms.required,
};

/** Crear cuenta: los mismos campos que `/register` de la web, y Google arriba. */
export function RegisterScreen({
  api,
  target,
  onSession,
  onCheckEmail,
  onLogin,
}: {
  api: ApiContext;
  target: WebTarget;
  onSession: (session: Session) => Promise<void>;
  onCheckEmail: (email: string) => void;
  onLogin: () => void;
}) {
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const google = useGoogleAuth(api, { onSession });
  const emailRef = useRef<FieldHandle>(null);
  const passwordRef = useRef<FieldHandle>(null);
  const confirmRef = useRef<FieldHandle>(null);

  const busy = pending || google.pending;

  // Escribir de nuevo borra el aviso de la falla anterior.
  const set = (key: keyof typeof values) => (text: string) => {
    setValues((current) => ({ ...current, [key]: text }));
    if (error) setError(null);
  };

  const submit = async () => {
    const issue = registerIssue(values, acceptedTerms);
    if (issue) {
      setError(ISSUE_MESSAGE[issue]);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { user } = await authApi.register(api, values);
      // Sin verificación obligatoria la cuenta ya entra: se ahorra el login.
      if ((user as { email_verified?: boolean } | null)?.email_verified) {
        await onSession(await authApi.login(api, values.email, values.password));
      } else {
        onCheckEmail(values.email.trim());
      }
    } catch (cause) {
      setError(messageOf(cause, copy.register.failed));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout
      target={target}
      footer={
        <Text style={styles.footer}>
          {copy.register.hasAccount}{' '}
          <Text accessibilityRole="link" onPress={onLogin} style={styles.footerLink}>
            {copy.register.login}
          </Text>
        </Text>
      }
    >
      <Title>{copy.register.title}</Title>
      <Subtitle>{copy.register.subtitle}</Subtitle>

      <GoogleAuthSection google={google} target={target} disabled={pending} />

      <TextField
        autoComplete="name"
        editable={!busy}
        label={copy.common.name}
        onChangeText={set('name')}
        onSubmitEditing={() => emailRef.current?.focus()}
        placeholder={copy.common.namePlaceholder}
        returnKeyType="next"
        textContentType="name"
        value={values.name}
      />
      <TextField
        ref={emailRef}
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        keyboardType="email-address"
        editable={!busy}
        label={copy.common.email}
        onChangeText={set('email')}
        onSubmitEditing={() => passwordRef.current?.focus()}
        placeholder={copy.common.emailPlaceholder}
        returnKeyType="next"
        textContentType="emailAddress"
        value={values.email}
      />
      <PasswordField
        ref={passwordRef}
        autoComplete="new-password"
        editable={!busy}
        label={copy.common.password}
        onChangeText={set('password')}
        onSubmitEditing={() => confirmRef.current?.focus()}
        returnKeyType="next"
        textContentType="newPassword"
        value={values.password}
      />
      <PasswordField
        ref={confirmRef}
        autoComplete="new-password"
        editable={!busy}
        label={copy.register.confirmPassword}
        onChangeText={set('confirm')}
        onSubmitEditing={() => {
          if (!busy) void submit();
        }}
        returnKeyType="done"
        textContentType="newPassword"
        value={values.confirm}
      />

      <TermsCheckbox
        target={target}
        checked={acceptedTerms}
        disabled={busy}
        onChange={(next) => {
          setAcceptedTerms(next);
          if (next && error === copy.terms.required) setError(null);
        }}
      />

      {error ? <FormError>{error}</FormError> : null}
      <View>
        <Button
          label={copy.register.submit}
          loading={pending}
          disabled={google.pending}
          onPress={() => void submit()}
        />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  footer: {
    color: colors.muted,
    fontSize: font.small,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  footerLink: {
    color: colors.text,
    textDecorationLine: 'underline',
  },
});
