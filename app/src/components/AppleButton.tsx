/* Knopf „Mit Apple anmelden“ (nur Web-App auf Apple-Geräten: iPhone, iPad, Mac – Sign in with Apple JS).
 * Erscheint nur, wenn der Server Apple meldet (/api/meta → apple: { clientId, redirectUri }).
 * Liefert das ID-Token und – nur bei der allerersten Anmeldung – den Namen; geprüft wird auf dem Server (backend/src/apple.ts). */
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import { T } from '@/components/ui';
import { get } from '@/lib/api';

const SRC = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/de_DE/appleid.auth.js';
let loading: Promise<void> | null = null;
function loadApple(): Promise<void> {
  const w = window as any;
  if (w.AppleID?.auth) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = SRC; s.async = true;
    s.onload = () => resolve(); s.onerror = () => { loading = null; reject(new Error('apple')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** iPhone, iPad (meldet sich teils als „Macintosh“) und Mac */
export const isAppleDevice = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(navigator.userAgent);

export function useAppleConfig() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ apple?: { clientId: string; redirectUri: string } | null }>('/meta'), staleTime: 3600_000 });
  return isAppleDevice() ? meta.data?.apple ?? null : null;
}

/** Browser-Demo: Knopf zur Ansicht – ohne eingerichteten Schlüssel nur ein Hinweis */
export const DEMO_HINT = (p: string) => `„Mit ${p}“ funktioniert in der Demo nicht. Auf bringmove.de geht es, sobald der ${p}-Zugang eingerichtet ist.`;

export type AppleResult = { credential: string; firstName: string; lastName: string };

export function AppleButton({ onCredential, onError, mode = 'signin', demo }: { onCredential: (r: AppleResult) => void; onError?: (msg: string) => void; mode?: 'signin' | 'signup'; demo?: boolean }) {
  const cfg = useAppleConfig();
  const [busy, setBusy] = useState(false);
  if (!cfg && !demo) return null;
  async function go() {
    if (!cfg) { onError?.(DEMO_HINT('Apple')); return; }
    setBusy(true);
    try {
      await loadApple();
      const A = (window as any).AppleID.auth;
      A.init({ clientId: cfg!.clientId, scope: 'name email', redirectURI: cfg!.redirectUri, usePopup: true });
      const r = await A.signIn();
      const name = r?.user?.name ?? {};
      if (r?.authorization?.id_token) onCredential({ credential: r.authorization.id_token, firstName: name.firstName ?? '', lastName: name.lastName ?? '' });
    } catch (e: any) {
      if (e?.error !== 'popup_closed_by_user' && e?.error !== 'user_cancelled_authorize') onError?.('Anmeldung mit Apple fehlgeschlagen. Bitte versuche es erneut.');
    } finally { setBusy(false); }
  }
  return (
    <Pressable onPress={go} disabled={busy} accessibilityRole="button" accessibilityLabel={mode === 'signup' ? 'Mit Apple registrieren' : 'Mit Apple anmelden'}
      style={({ pressed }) => [{ minHeight: 44, borderRadius: 22, backgroundColor: '#000', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'center', width: '100%', maxWidth: 400 }, (pressed || busy) && { opacity: 0.8 }]}>
      <View style={{ marginTop: -2 }}>
        <Svg width={16} height={19} viewBox="0 0 170 200"><Path fill="#fff" d="M150.4 155.9c-2.8 6.4-6.1 12.3-9.9 17.7-5.2 7.4-9.5 12.5-12.7 15.3-5.1 4.7-10.5 7.1-16.4 7.2-4.2 0-9.2-1.2-15.1-3.6-5.9-2.4-11.3-3.6-16.3-3.6-5.2 0-10.8 1.2-16.8 3.6-6 2.4-10.9 3.7-14.5 3.8-5.6.2-11.2-2.3-16.8-7.4-3.6-3.1-8-8.5-13.4-16.1-5.7-8.1-10.4-17.4-14.1-28.1C1.9 123.4 0 111.9 0 100.8c0-12.7 2.7-23.7 8.2-32.9 4.3-7.4 10.1-13.2 17.3-17.5 7.2-4.3 15-6.5 23.4-6.6 4.6 0 10.6 1.4 18.1 4.2 7.5 2.8 12.3 4.2 14.4 4.2 1.6 0 6.9-1.7 15.9-5 8.5-3.1 15.7-4.3 21.6-3.8 16 1.3 28 7.6 36 18.9-14.3 8.7-21.4 20.8-21.2 36.4.1 12.1 4.5 22.2 13.1 30.2 3.9 3.7 8.3 6.6 13.1 8.6-1.1 3.1-2.2 6.1-3.5 9zM118.1 3.3c0 9.5-3.5 18.4-10.4 26.6-8.4 9.8-18.5 15.5-29.5 14.6-.1-1.1-.2-2.3-.2-3.6 0-9.1 4-18.9 11-26.9 3.5-4 8-7.4 13.4-10.1C107.8 1.3 113 .1 117.9 0c.1 1.1.2 2.2.2 3.3z" /></Svg>
      </View>
      <T w="semibold" size={16.5} color="#fff">{mode === 'signup' ? 'Mit Apple registrieren' : 'Mit Apple anmelden'}</T>
    </Pressable>
  );
}
