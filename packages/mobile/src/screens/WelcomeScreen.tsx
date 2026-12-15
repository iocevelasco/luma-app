import { StyleSheet, Text, View } from 'react-native';
import { LumaLogo } from '../components';
import { copy } from '../copy/es';
import { colors, font, spacing } from '../theme';
import { Button, Muted, Screen, Title } from '../ui';

/**
 * Lo primero que ve quien abre la app por primera vez. Se muestra una sola
 * vez (`welcome-seen`) y lleva a crear cuenta o a iniciar sesión.
 */
export function WelcomeScreen({
  onRegister,
  onLogin,
}: {
  onRegister: () => void;
  onLogin: () => void;
}) {
  return (
    <Screen>
      <View style={styles.brand}>
        <LumaLogo width={148} />
      </View>
      <View style={styles.body}>
        <Title>{copy.welcome.title}</Title>
        <View style={styles.subtitle}>
          <Muted>{copy.welcome.subtitle}</Muted>
        </View>
        <View style={styles.points}>
          {copy.welcome.points.map((point) => (
            <View key={point} style={styles.point}>
              <View style={styles.dot} />
              <Text style={styles.pointText}>{point}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.actions}>
        <Button label={copy.welcome.start} onPress={onRegister} />
        <Button variant="ghost" label={copy.welcome.haveAccount} onPress={onLogin} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', marginTop: spacing.xl },
  body: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.lg },
  subtitle: { marginTop: spacing.sm, marginBottom: spacing.lg },
  points: { gap: spacing.md },
  point: { alignItems: 'center', flexDirection: 'row', gap: spacing.md - 4 },
  dot: { backgroundColor: colors.primary, borderRadius: 4, height: 8, width: 8 },
  pointText: { color: colors.text, flex: 1, fontSize: font.body },
  actions: { gap: spacing.sm },
});
