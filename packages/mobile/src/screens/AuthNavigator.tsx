import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import type { MobileConfig } from '../lib/config';
import { saveSession, type Session } from '../lib/session';
import { CheckEmailScreen } from './CheckEmailScreen';
import { InvitedScreen } from './InvitedScreen';
import { LoginScreen } from './LoginScreen';
import { RegisterScreen } from './RegisterScreen';

type AuthRoute =
  | { name: 'login' }
  | { name: 'register' }
  | { name: 'invited' }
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
  const toLogin = useCallback(() => setRoute({ name: 'login' }), []);

  useEffect(() => {
    if (route.name === 'login') return;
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

  switch (route.name) {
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
    case 'checkEmail':
      return <CheckEmailScreen api={config} target={config.target} email={route.email} onLogin={toLogin} />;
    default:
      return (
        <LoginScreen
          {...shared}
          onRegister={() => setRoute({ name: 'register' })}
          onInvited={() => setRoute({ name: 'invited' })}
        />
      );
  }
}
