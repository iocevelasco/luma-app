import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTopInset } from '../lib/safe-top';
import { colors, spacing } from '../theme';

/**
 * Pantalla con scroll que no queda tapada por el teclado ni por la barra del
 * sistema. Toda pantalla nativa arranca de acá.
 */
export function Screen({ children }: { children: ReactNode }) {
  const top = useTopInset();
  const { bottom } = useSafeAreaInsets();
  // Sólo hay scroll si el contenido no entra: una pantalla que entera cabe
  // no debe rebotar ni dejar un desplazamiento de unos píxeles.
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: top + spacing.md, paddingBottom: bottom + spacing.lg },
        ]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
        scrollEnabled={content > viewport + 1}
        onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
        onContentSizeChange={(_width, height) => setContent(height)}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
  },
});
