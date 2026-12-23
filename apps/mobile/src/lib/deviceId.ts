import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as SecureStore from 'expo-secure-store';

/**
 * This phone's ID for the hidden admin entry. Android: the per-app ANDROID_ID;
 * iPhone: a random ID kept in the Keychain (it survives a reinstall). It only
 * decides whether the admin sign-in may be shown, never who someone is, and it
 * is sent to the server only after several taps on the version label.
 */
const KEY = 'df.deviceId';
let cached: string | null = null;

function randomId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  try {
    cached = await SecureStore.getItemAsync(KEY);
  } catch {
    /* storage unavailable: fall through */
  }
  if (cached) return cached;
  let id: string | null = null;
  if (Platform.OS === 'android') {
    try {
      id = Application.getAndroidId();
    } catch {
      id = null;
    }
  }
  cached = id || randomId();
  await SecureStore.setItemAsync(KEY, cached, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  }).catch(() => undefined);
  return cached;
}
