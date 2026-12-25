/* Knopf „Mit Google anmelden“ (nur Web-App, Google Identity Services).
 * Erscheint nur, wenn der Server eine Google-Client-ID meldet (/api/meta → googleClientId).
 * Liefert das ID-Token („credential“); geprüft wird es auf dem Server (backend/src/google.ts). */
import { useEffect, useRef } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { T } from '@/components/ui';
import { CLASSIC as C } from '@/lib/theme';
import { get, isDemo } from '@/lib/api';
import Svg, { Path } from 'react-native-svg';
import { AppleButton, DEMO_HINT, isAppleDevice, useAppleConfig, type AppleResult } from './AppleButton';

const SRC = 'https://accounts.google.com/gsi/client?hl=de';
let loading: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  const w = window as any;
  if (w.google?.accounts?.id) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = SRC; s.async = true;
    s.onload = () => resolve(); s.onerror = () => { loading = null; reject(new Error('gsi')); };
    document.head.appendChild(s);
  });
  return loading;
}

export function useGoogleClientId() {
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ googleClientId?: string | null; beta?: boolean }>('/meta'), staleTime: 3600_000 });
  return Platform.OS === 'web' ? meta.data?.googleClientId ?? null : null;
}

export function GoogleButton({ onCredential, mode = 'signin', divider = true }: { onCredential: (credential: string) => void; mode?: 'signin' | 'signup'; divider?: boolean }) {
  const clientId = useGoogleClientId();
  const box = useRef<any>(null);
  const cb = useRef(onCredential);
  useEffect(() => { cb.current = onCredential; }, [onCredential]);
  useEffect(() => {
    if (!clientId || !box.current) return;
    let alive = true;
    loadGsi().then(() => {
      if (!alive || !box.current) return;
      const g = (window as any).google.accounts.id;
      g.initialize({ client_id: clientId, callback: (r: { credential: string }) => cb.current(r.credential), ux_mode: 'popup', auto_select: false });
      const width = Math.min(400, Math.max(240, Math.round((box.current as HTMLElement).getBoundingClientRect().width)));
      g.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text: mode === 'signup' ? 'signup_with' : 'signin_with', locale: 'de', width });
    }).catch(() => {});
    return () => { alive = false; };
  }, [clientId, mode]);
  if (!clientId) return null;
  return (
    <View style={{ gap: 12 }}>
      <View ref={box} style={{ minHeight: 44, alignItems: 'center' }} />
      {divider && <OrEmail />}
    </View>
  );
}

export function OrEmail({ label = 'oder mit E-Mail' }: { label?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><T size={14} color={C.muted}>{label}</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
    </View>
  );
}

/** Google- und Apple-Knopf zusammen (Apple nur auf Apple-Geräten), darunter „oder mit E-Mail“ – nichts, wenn beides aus ist.
 *  `below`: Knöpfe stehen unter dem Formular, dann kommt „oder“ davor statt „oder mit E-Mail“ danach (Registrierung). */
export function SocialButtons({ mode = 'signin', onGoogle, onApple, onError, below }: { mode?: 'signin' | 'signup'; onGoogle: (credential: string) => void; onApple: (r: AppleResult) => void; onError?: (msg: string) => void; below?: boolean }) {
  const g = useGoogleClientId(), a = useAppleConfig();
  // Browser-Demo ohne Schlüssel: Knöpfe trotzdem zeigen (Apple nur auf Apple-Geräten), Antippen gibt einen Hinweis
  const demo = isDemo() && Platform.OS === 'web';
  if (!g && !a && !demo) return null;
  return (
    <View style={{ gap: 12 }}>
      {below && <OrEmail label="oder" />}
      <AppleButton mode={mode} onCredential={onApple} onError={onError} demo={demo && isAppleDevice()} />
      {g ? <GoogleButton mode={mode} onCredential={onGoogle} divider={false} /> : demo && <DemoGoogle mode={mode} onPress={() => onError?.(DEMO_HINT('Google'))} />}
      {!below && <OrEmail />}
    </View>
  );
}

/** Nachbau des Google-Knopfs nur für die Browser-Demo (der echte kommt von Google, sobald GOOGLE_CLIENT_ID gesetzt ist) */
function DemoGoogle({ mode, onPress }: { mode: 'signin' | 'signup'; onPress: () => void }) {
  const label = mode === 'signup' ? 'Mit Google registrieren' : 'Mit Google anmelden';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [{ minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: '#DADCE0', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'center', width: '100%', maxWidth: 400 }, pressed && { backgroundColor: '#F6F8FC' }]}>
      <Svg width={18} height={18} viewBox="0 0 48 48">
        <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
        <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 7.1-10.3 6.9-17.7z" />
        <Path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z" />
        <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
      </Svg>
      <T w="semibold" size={16} color="#3C4043">{label}</T>
    </Pressable>
  );
}

/** Übergabe Login → Registrierung, wenn es zum Google-/Apple-Konto noch kein BringMove-Konto gibt (nicht in der URL, das Token ist geheim) */
export type GoogleSignup = { provider?: 'google' | 'apple'; credential: string; email: string; firstName: string; lastName: string };
let pending: GoogleSignup | null = null;
export const setPendingGoogle = (g: GoogleSignup | null) => { pending = g; };
export const takePendingGoogle = () => { const g = pending; pending = null; return g; };
