/* Name für „Sicherheit & Sitzungen“: im Browser z. B. „Chrome · Android“ statt überall „Browser · Web“ (App-Test 25.12.2026).
 * Nur Browser und System, keine Versionen oder andere Merkmale. */
import { Platform } from 'react-native';
import * as Device from 'expo-device';

export function browserName(ua: string, touch = 0): string {
  const app = /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Edg(e|A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  // iPads melden sich als Mac, haben aber einen Touchscreen
  const os = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Web';
  return `${app} · ${os}`;
}
export const deviceName = () => Platform.OS === 'web' ? browserName(typeof navigator === 'undefined' ? '' : navigator.userAgent, typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints)
  : `${Device.modelName ?? Platform.OS} · ${Platform.OS === 'ios' ? 'iOS' : 'Android'}`;
