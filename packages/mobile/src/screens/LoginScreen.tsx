import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { authApi } from '../api/auth';
import type { ApiContext } from '../api/client';
import { AuthLayout, GoogleAuthSection } from '../components';
import { copy } from '../copy/es';
import { useGoogleAuth } from '../hooks/use-google-auth';
import { isApiError, messageOf } from '../lib/errors';
import { openUrl } from '../lib/open-url';
import { clearRememberedEmail, loadRememberedEmail, saveRememberedEmail } from '../lib/remembered-user';
import type { Session } from '../lib/session';
import { forgotPasswordUrl, type WebTarget } from '../lib/urls';
import { colors, font, spacing } from '../theme';
import {
  Button,
  Checkbox,
  FormError,
  type FieldHandle,
  FormNotice,
  Muted,
  PasswordField,
  TextField,
  TextLink,
  Title,
  UserPlusIcon,
} from '../ui';

export function LoginScreen({
  api,
  target,
  onSession,
  onRegister,
  onInvited,
}: {
  api: ApiContext;
  target: WebTarget;
  onSession: (session: Session) => Promise<void>;
  onRegister: () => void;
  onInvited: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  // Tras un `GOOGLE_LINK_REQUIRED`: si entra ahora con su contraseña, se
  // conecta ese Google sin pasar por la cuenta. Sólo en memoria.
  const pendingGoogle = useRef<string | null>(null);
  const [linkPending, setLinkPending] = useState(false);
  const passwordRef = useRef<FieldHandle>(null);

  const google = useGoogleAuth(api, {
    onSession,
    onLinkRequired: useCallback((credential: string) => {
      pendingGoogle.current = credential;
      setLinkPending(true);
    }, []),
  });

  useEffect(() => {
    let alive = true;
    // El llavero puede fallar: sin correo recordado, se escribe a mano.
    loadRememberedEmail()
      .then((saved) => {
        if (!alive || !saved) return;
        setEmail((current) => current || saved);
        setRemember(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const toggleRemember = (next: boolean) => {
    if (!next) void clearRememberedEmail().catch(() => undefined);
    setRemember(next);
  };

  // Escribir de nuevo borra el aviso de la falla anterior.
  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    if (error) setError(null);
  };

  const submit = async () => {
    if (!email.trim() || !password) {
      setError(new Error(copy.login.missingFields));
      return;
    }
    setPending(true);
    setError(null);
    try {
      const session = await authApi.login(api, email, password);
      // Recordar el correo es una comodidad: si falla, la sesión sigue.
      await (remember ? saveRememberedEmail(email) : clearRememberedEmail()).catch(() => undefined);

      const credential = pendingGoogle.current;
      if (credential) {
        pendingGoogle.current = null;
        setLinkPending(false);
        // La sesión ya está abierta: una falla al conectar no la voltea.
        await authApi
          .linkGoogle(api, session.accessToken, credential, password)
          .catch(() => Alert.alert(copy.login.googleLinkFailed));
      }
      await onSession(session);
    } catch (cause) {
      setError(cause);
    } finally {
      setPending(false);
    }
  };

  // Una invitada sin activar recibe el mismo 401 que una contraseña mal
  // puesta: la pista va igual para todos (como en la web).
  const busy = pending || google.pending;
  const unauthorized = isApiError(error) && error.status === 401;

  return (
    <AuthLayout
      showVersion
      target={target}
      footer={
        <>
          <Muted>{copy.cta.manageQuestion}</Muted>
          <Button
            variant="light"
            icon={<UserPlusIcon />}
            label={copy.cta.manageAction}
            disabled={busy}
            onPress={onRegister}
          />
          <Text style={styles.invited}>
            {copy.cta.invitedQuestion}{' '}
            <Text accessibilityRole="link" onPress={onInvited} style={styles.invitedLink}>
              {copy.cta.invitedAction}
            </Text>
          </Text>
        </>
      }
    >
      <View style={styles.title}>
        <Title>{copy.login.title}</Title>
      </View>

      <GoogleAuthSection google={google} target={target} disabled={pending} />

      <TextField
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        editable={!busy}
        keyboardType="email-address"
        label={copy.common.email}
        onChangeText={edit(setEmail)}
        onSubmitEditing={() => passwordRef.current?.focus()}
        placeholder={copy.common.emailPlaceholder}
        returnKeyType="next"
        textContentType="username"
        value={email}
      />
      <PasswordField
        ref={passwordRef}
        autoComplete="current-password"
        editable={!busy}
        label={copy.common.password}
        onChangeText={edit(setPassword)}
        onSubmitEditing={() => {
          if (!busy) void submit();
        }}
        placeholder="••••••••"
        returnKeyType="go"
        textContentType="password"
        value={password}
      />

      <View style={styles.forgot}>
        <TextLink onPress={() => void openUrl(forgotPasswordUrl(target))}>
          {copy.login.forgot}
        </TextLink>
      </View>
      <Checkbox checked={remember} disabled={busy} onChange={toggleRemember} label={copy.login.remember} />

      {linkPending && !error ? <FormNotice>{copy.login.googleLinkPending}</FormNotice> : null}

      {error ? (
        <View style={styles.errors}>
          <FormError>{messageOf(error, copy.login.failed)}</FormError>
          {unauthorized ? (
            <Text style={styles.hint}>
              {copy.login.pendingHint}{' '}
              <Text accessibilityRole="link" onPress={onInvited} style={styles.hintLink}>
                {copy.login.pendingAction}
              </Text>
            </Text>
          ) : null}
          {unauthorized && google.enabled ? <Text style={styles.hint}>{copy.login.googleHint}</Text> : null}
        </View>
      ) : null}

      <Button
        label={copy.login.submit}
        loading={pending}
        disabled={google.pending}
        onPress={() => void submit()}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: spacing.md,
  },
  // Como en la web: el enlace bajo la contraseña, alineado a la derecha.
  forgot: {
    alignSelf: 'flex-end',
    marginBottom: spacing.md,
    marginTop: -spacing.sm,
  },
  errors: {
    marginBottom: spacing.sm,
  },
  hint: {
    color: colors.muted,
    fontSize: font.small,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  hintLink: {
    color: colors.primary,
  },
  invited: {
    color: colors.muted,
    fontSize: font.small,
    lineHeight: 20,
  },
  invitedLink: {
    color: colors.text,
    textDecorationLine: 'underline',
  },
});
