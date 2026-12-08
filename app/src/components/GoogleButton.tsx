/* Knopf „Mit Google anmelden“ (nur Web-App, Google Identity Services).
 * Erscheint nur, wenn der Server eine Google-Client-ID meldet (/api/meta → googleClientId).
 * Liefert das ID-Token („credential“); geprüft wird es auf dem Server (backend/src/google.ts). */
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';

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

export function GoogleButton({ onCredential, mode = 'signin' }: { onCredential: (credential: string) => void; mode?: 'signin' | 'signup' }) {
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><T size={14} color={C.muted}>oder mit E-Mail</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
      </View>
    </View>
  );
}

/** Übergabe Login → Registrierung, wenn es zum Google-Konto noch kein BringMove-Konto gibt (nicht in der URL, das Token ist geheim) */
export type GoogleSignup = { credential: string; email: string; firstName: string; lastName: string };
let pending: GoogleSignup | null = null;
export const setPendingGoogle = (g: GoogleSignup | null) => { pending = g; };
export const takePendingGoogle = () => { const g = pending; pending = null; return g; };
