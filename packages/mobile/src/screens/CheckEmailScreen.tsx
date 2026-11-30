import { StyleSheet, View } from 'react-native';
import type { ApiContext } from '../api/client';
import { AuthLayout, ResendEmailForm } from '../components';
import { copy } from '../copy/es';
import { spacing } from '../theme';
import { Button, Muted, Subtitle, Title } from '../ui';

/** Después del alta: confirmar el correo, pedir otro si no llegó, y volver al login. */
export function CheckEmailScreen({
  api,
  email,
  onLogin,
}: {
  api: ApiContext;
  email: string;
  onLogin: () => void;
}) {
  return (
    <AuthLayout>
      <Title>{copy.checkEmail.title}</Title>
      <Subtitle>{copy.checkEmail.subtitle}</Subtitle>
      <Muted>{copy.checkEmail.afterConfirm}</Muted>
      <View style={styles.actions}>
        <Button label={copy.checkEmail.goToLogin} onPress={onLogin} />
        <ResendEmailForm api={api} knownEmail={email} />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: spacing.sm + 4,
    marginTop: spacing.lg,
  },
});
