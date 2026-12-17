import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEV_PORT = 5480;
const isLocal = (host: string) =>
  host === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

/**
 * Address of the game server.
 *  - Released app: EXPO_PUBLIC_ONLINE_URL, set when the app is built (wss://...).
 *  - While developing: the computer that serves the app, port 5480.
 * Null means online play is not available in this build.
 */
export function onlineUrl(): string | null {
  const set = process.env.EXPO_PUBLIC_ONLINE_URL;
  if (set) return set;
  const host =
    Platform.OS === 'web'
      ? typeof window === 'undefined'
        ? ''
        : window.location.hostname
      : (Constants.expoConfig?.hostUri ?? '').split(':')[0];
  return isLocal(host) ? `ws://${host}:${DEV_PORT}` : null;
}
