import { Alert, Linking } from 'react-native';
import { copy } from '../copy/es';

/**
 * Abre una página de la web en el navegador. Si el sistema no puede (sin
 * navegador, URL rechazada), avisa en vez de no hacer nada.
 */
export async function openUrl(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(copy.common.linkFailed);
  }
}
