import { TurboModuleRegistry } from 'react-native';
import { copy } from '../copy/es';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

/**
 * Expo Go y los binarios anteriores a esta versión no traen el módulo nativo:
 * importarlo revienta al abrir. Se carga sólo si el binario lo tiene (igual
 * que `cookies.ts`); si no, el botón de Google no se dibuja.
 */
function loadGoogle(): GoogleModule | null {
  if (TurboModuleRegistry.get('RNGoogleSignin') == null) return null;
  return require('@react-native-google-signin/google-signin') as GoogleModule;
}

export function isGoogleSignInAvailable(): boolean {
  return loadGoogle() != null;
}

let configuredFor: string | null = null;

/**
 * Abre el selector de cuentas de Google y devuelve el ID token, o `null` si la
 * persona lo cerró. `webClientId` es el mismo client id de la web
 * (`GOOGLE_GCP_CLIENT_ID`): con él, el token sale con esa audiencia y la API lo
 * verifica sin cambios. El token no se guarda en ningún lado.
 */
export async function requestGoogleIdToken(webClientId: string): Promise<string | null> {
  const google = loadGoogle();
  if (!google) throw new Error(copy.google.unavailable);
  const { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } = google;

  if (configuredFor !== webClientId) {
    GoogleSignin.configure({
      webClientId,
      // iOS lee el cliente propio del Info.plist que arma el config plugin.
      ...(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID && {
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      }),
    });
    configuredFor = webClientId;
  }

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Sin sesión de Google previa: que siempre pregunte qué cuenta usar.
    await GoogleSignin.signOut().catch(() => null);
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return null;
    const idToken = response.data.idToken;
    if (!idToken) throw new Error(copy.google.failed);
    return idToken;
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.IN_PROGRESS) return null;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error(copy.google.playServices);
      }
    }
    throw error instanceof Error ? error : new Error(copy.google.failed);
  }
}
