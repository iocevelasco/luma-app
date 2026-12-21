import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from './src/copy/es';
import { isMobileConfig, readConfig } from './src/lib/config';
import { restoreSession } from './src/lib/restore-session';
import { saveSession, type Session } from './src/lib/session';
import { AppWebView } from './src/screens/AppWebView';
import { AuthNavigator } from './src/screens/AuthNavigator';
import { colors } from './src/theme';
import { Button } from './src/ui';

export default function App() {
  const [config] = useState(readConfig);
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  useEffect(() => {
    if (!isMobileConfig(config)) {
      setBooting(false);
      return;
    }
    let alive = true;
    setBooting(true);
    setBootError(null);
    void restoreSession(config)
      .then((restored) => {
        if (!alive) return;
        setSession(restored);
        setBooting(false);
      })
      .catch(() => {
        if (!alive) return;
        setBootError(copy.common.noConnection);
        setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, [config, bootAttempt]);

  const onSessionRefreshed = (accessToken: string) => {
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, accessToken };
      void saveSession(next).catch(() => undefined);
      return next;
    });
  };

  let body;
  if (!isMobileConfig(config)) {
    body = (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <Text style={styles.error}>{config.error}</Text>
      </View>
    );
  } else if (booting) {
    body = (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  } else if (bootError) {
    body = (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <Text style={styles.error}>{bootError}</Text>
        <Button variant="light" label={copy.common.retry} onPress={() => setBootAttempt((n) => n + 1)} />
      </View>
    );
  } else if (!session) {
    body = <AuthNavigator config={config} onLoggedIn={setSession} />;
  } else {
    body = (
      <AppWebView
        target={config.target}
        session={session}
        onSessionEnded={() => setSession(null)}
        onSessionRefreshed={onSessionRefreshed}
      />
    );
  }

  return <SafeAreaProvider>{body}</SafeAreaProvider>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: 24,
    gap: 16,
  },
  error: {
    color: colors.text,
    fontSize: 16,
    textAlign: 'center',
  },
});
