/* Push-Mitteilungen in der Web-App (Browser): Service Worker public/sw.js, Abo beim Server (/api/me/web-push, backend/src/webpush.ts).
 * Einschalten nur nach Tipp (Browser verlangen das), danach wird das Abo bei jedem Start still erneuert.
 * iPhone/iPad: nur wenn die Web-App zum Home-Bildschirm hinzugefügt wurde (iOS 16.4+). */
import { Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { del, get, post } from './api';

export type WebPushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

const w = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? (window as any) : null);
const scope = () => { const p = w()?.location?.pathname ?? '/'; return /^\/(app|laden)(?=\/|$)/.exec(p)?.[0].concat('/') ?? '/'; };
const isIos = () => { const n = w()?.navigator; return !!n && (/iPad|iPhone|iPod/.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)); };
/** Vom Home-Bildschirm geöffnet: ganzer Bildschirm, ohne Leiste des Browsers */
export const standalone = () => !!(w()?.matchMedia?.('(display-mode: standalone)').matches || w()?.navigator?.standalone);
const supported = () => { const x = w(); return !!x && 'serviceWorker' in x.navigator && 'PushManager' in x && 'Notification' in x; };
const toKey = (b64: string) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); };
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => { if (!a) return false; const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };

/** Öffentlicher Server-Schlüssel (null = Push aus, z. B. in der Demo) */
export function useWebPushKey() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ webPush?: string | null }>('/meta'), staleTime: 3600_000, enabled: Platform.OS === 'web' });
  return meta.data?.webPush ?? null;
}

async function registration() { return w()!.navigator.serviceWorker.register(scope() + 'sw.js', { scope: scope() }); }

export async function webPushState(): Promise<WebPushState> {
  if (!supported()) return isIos() && !standalone() ? 'ios-install' : 'unsupported';
  const perm = w()!.Notification.permission;
  if (perm === 'denied') return 'denied';
  if (perm !== 'granted') return 'off';
  try { const reg = await w()!.navigator.serviceWorker.getRegistration(scope()); return (await reg?.pushManager.getSubscription()) ? 'on' : 'off'; } catch { return 'off'; }
}

/** Abo anlegen bzw. erneuern (neuer Server-Schlüssel → altes Abo kündigen) und beim Server melden */
async function subscribe(key: string) {
  const reg = await registration(); await w()!.navigator.serviceWorker.ready;
  const k = toKey(key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey, k)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  await post('/me/web-push', { subscription: sub.toJSON() });
}

/** Nach Tipp: Erlaubnis fragen und einschalten. Liefert den neuen Zustand. */
export async function enableWebPush(key: string): Promise<WebPushState> {
  if (!supported()) return webPushState();
  const perm = await w()!.Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  await subscribe(key);
  return 'on';
}

export async function disableWebPush() {
  if (!supported()) return;
  const reg = await w()!.navigator.serviceWorker.getRegistration(scope());
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await del('/me/web-push', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Beim Start (angemeldet): bestehende Erlaubnis → Abo still erneuern, damit der Server es kennt */
export async function refreshWebPush(key: string | null) {
  if (!key || !supported() || w()!.Notification.permission !== 'granted') return;
  try { await subscribe(key); } catch { /* Push ist optional */ }
}
