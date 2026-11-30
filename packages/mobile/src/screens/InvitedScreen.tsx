import { StyleSheet, Text, View } from 'react-native';
import type { ApiContext } from '../api/client';
import { AuthLayout, GoogleAuthSection, ResendEmailForm } from '../components';
import { copy } from '../copy/es';
import { useGoogleAuth } from '../hooks/use-google-auth';
import type { Session } from '../lib/session';
import type { WebTarget } from '../lib/urls';
import { colors, font, radius, spacing } from '../theme';
import { ArrowLeftIcon, Button, Subtitle, Title } from '../ui';

/**
 * Quien descargó la app porque lo invitaron a una obra. La cuenta ya existe
 * (la creó la invitación); le falta activarla:
 *
 * - Invitado a un Gmail: Google es autoridad sobre ese correo y la API la une
 *   y activa en el acto (ADR-005 §1). Entra desde acá.
 * - Otro correo: el enlace del correo de invitación (`/activate`) elige la
 *   contraseña. Si no llegó o venció, se pide otro desde acá.
 */
export function InvitedScreen({
  api,
  target,
  onSession,
  onLogin,
}: {
  api: ApiContext;
  target: WebTarget;
  onSession: (session: Session) => Promise<void>;
  onLogin: () => void;
}) {
  const google = useGoogleAuth(api, { onSession });
  const steps = google.enabled
    ? [copy.invited.stepGoogle, copy.invited.stepLink, copy.invited.stepBack]
    : [copy.invited.stepLink, copy.invited.stepBack];

  return (
    <AuthLayout
      target={target}
      footer={
        <Button
          variant="ghost"
          icon={<ArrowLeftIcon />}
          label={copy.register.login}
          onPress={onLogin}
        />
      }
    >
      <Title>{copy.invited.title}</Title>
      <Subtitle>{copy.invited.subtitle}</Subtitle>

      <View style={styles.steps}>
        {steps.map((step, index) => (
          <View key={step} style={styles.step}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      <GoogleAuthSection google={google} target={target} dividerLabel={copy.common.or} />
      <ResendEmailForm api={api} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  steps: {
    gap: spacing.md - 4,
    marginBottom: spacing.lg,
  },
  step: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md - 4,
  },
  badge: {
    alignItems: 'center',
    borderColor: colors.primary,
    borderRadius: radius.control * 2,
    borderWidth: 1,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  badgeText: {
    color: colors.primary,
    fontSize: 12,
  },
  stepText: {
    color: colors.text,
    flex: 1,
    fontSize: font.small,
    lineHeight: 20,
  },
});
