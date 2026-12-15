import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import type { MobileConfig } from '../lib/config';
import { loadWelcomeSeen, saveWelcomeSeen } from '../lib/welcome-seen';
import { colors } from '../theme';
import { saveSession, type Session } from '../lib/session';
import { CheckEmailScreen } from './CheckEmailScreen';
import { ForgotPasswordScreen } from './ForgotPasswordScreen';
import { InvitedScreen } from './InvitedScreen';
import { LoginScreen } from './LoginScreen';
import { RegisterScreen } from './RegisterScreen';
import { WelcomeScreen } from './WelcomeScreen';

type AuthRoute =
  | { name: 'welcome' }
  | { name: 'login' }
  | { name: 'register' }
  | { name: 'invited' }
  | { name: 'forgot'; email: string }
  | { name: 'checkEmail'; email: string };

/**
 * Las pantallas sin sesión. La app no usa Expo Router (es un shell, ver
 * AGENTS.md): alcanza con un estado y el botón atrás de Android que vuelve al
 * login.
 */
export function AuthNavigator({
  config,
  onLoggedIn,
}: {
  config: MobileConfig;
  onLoggedIn: (session: Session) => void;
}) {
  const [route, setRoute] = useState<AuthRoute>({ name: 'login' });
  // `null` mientras se lee el llavero: un fondo liso, sin parpadear el login.
  const [welcomeSeen, setWelcomeSeen] = useState<boolean | null>(null);
  const toLogin = useCallback(() => setRoute({ name: 'login' }), []);

  useEffect(() => {
    let alive = true;
    void loadWelcomeSeen().then((seen) => {
      if (!alive) return;
      if (!seen) setRoute({ name: 'welcome' });
      setWelcomeSeen(seen);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Salir de la bienvenida la deja marcada como vista para siempre.
  const leaveWelcome = useCallback((next: AuthRoute) => {
    void saveWelcomeSeen();
    setRoute(next);
  }, []);

  useEffect(() => {
    if (route.name === 'login' || route.name === 'welcome') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      toLogin();
      return true;
    });
    return () => sub.remove();
  }, [route.name, toLogin]);

  const onSession = useCallback(
    async (session: Session) => {
      // Si el llavero falla, la persona entra igual: sólo tendrá que volver
      // a iniciar sesión la próxima vez que abra la app.
      await saveSession(session).catch(() => undefined);
      onLoggedIn(session);
    },
    [onLoggedIn],
  );

  const shared = { api: config, target: config.target, onSession };

  if (welcomeSeen === null) {
    return <View style={{ backgroundColor: colors.background, flex: 1 }} />;
  }

  switch (route.name) {
    case 'welcome':
      return (
        <WelcomeScreen
          onRegister={() => leaveWelcome({ name: 'register' })}
          onLogin={() => leaveWelcome({ name: 'login' })}
        />
      );
    case 'register':
      return (
        <RegisterScreen
          {...shared}
          onCheckEmail={(email) => setRoute({ name: 'checkEmail', email })}
          onLogin={toLogin}
        />
      );
    case 'invited':
      return <InvitedScreen {...shared} onLogin={toLogin} />;
    case 'forgot':
      return <ForgotPasswordScreen api={config} target={config.target} initialEmail={route.email} onLogin={toLogin} />;
    case 'checkEmail':
      return <CheckEmailScreen api={config} target={config.target} email={route.email} onLogin={toLogin} />;
    default:
      return (
        <LoginScreen
          {...shared}
          onRegister={() => setRoute({ name: 'register' })}
          onInvited={() => setRoute({ name: 'invited' })}
          onForgot={(email) => setRoute({ name: 'forgot', email })}
        />
      );
  }
}
