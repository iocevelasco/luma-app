import * as SecureStore from 'expo-secure-store';

const WELCOME_SEEN = 'luma.welcomeSeen';

/** ¿Ya vio la bienvenida? Si el llavero falla, se la damos por vista: nunca bloquea el login. */
export async function loadWelcomeSeen(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(WELCOME_SEEN)) === '1';
  } catch {
    return true;
  }
}

export async function saveWelcomeSeen(): Promise<void> {
  await SecureStore.setItemAsync(WELCOME_SEEN, '1').catch(() => undefined);
}
