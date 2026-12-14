import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy/es';
import type { GoogleAuth } from '../../hooks/use-google-auth';
import type { WebTarget } from '../../lib/urls';
import { spacing } from '../../theme';
import { Divider, FormError, Muted } from '../../ui';
import { GoogleButton } from './GoogleButton';
import { GoogleSignupConfirm } from './GoogleSignupConfirm';

/**
 * Entrar o registrarse con Google: el botón, el alta con los Términos y su
 * propio aviso. El mismo bloque en login, registro e invitación. Sin Google
 * (sin client id o sin el módulo nativo) no se dibuja nada, ni el divisor.
 */
export function GoogleAuthSection({
  google,
  target,
  dividerLabel = copy.login.orEmail,
  disabled = false,
}: {
  google: GoogleAuth;
  target: WebTarget;
  dividerLabel?: string;
  /** Mientras otro envío de la pantalla está en curso. */
  disabled?: boolean;
}) {
  // Mientras se lee la configuración, el botón ocupa su lugar cargando: así
  // el formulario no salta cuando aparece.
  if (google.checking) {
    return (
      <View>
        <GoogleButton loading disabled onPress={() => undefined} />
        <Divider label={dividerLabel} />
      </View>
    );
  }
  // TEMPORAL: en lugar de no dibujar nada, decir qué condición falla.
  if (!google.enabled) return <Muted>{`Google [${target.origin}] ${google.diagnostic}`}</Muted>;

  return (
    <View>
      <GoogleButton
        loading={google.pending && !google.signup}
        disabled={disabled || Boolean(google.signup)}
        onPress={() => void google.start()}
      />
      {google.error && !google.signup ? (
        <View style={styles.error}>
          <FormError>{google.error}</FormError>
        </View>
      ) : null}
      {google.signup ? (
        <GoogleSignupConfirm
          target={target}
          email={google.signup.email}
          pending={google.pending}
          onConfirm={() => void google.confirmSignup()}
          onCancel={google.cancelSignup}
        />
      ) : null}
      <Divider label={dividerLabel} />
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    marginTop: spacing.sm + 4,
  },
});
