/* Anmeldung, aktueller Nutzer, Toasts, Gast-Entwurf, Push-Registrierung */
import { deviceName } from './device';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { QueryClient, useQuery } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { registerPushCategories, runPushAction } from './push';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { router, usePathname } from 'expo-router';
import { api, get, post, loadToken, setToken, setUnauthorizedHandler, storage, type Me } from './api';
import { ping } from './sound';
import { applyEasy, EASY_KEY } from './theme';
import { disableWebPush, refreshWebPush, useWebPushKey } from './webpush';

const FRESH = 2_000;
/** Kein regelmäßiges Nachladen: Berechnungen und alles, was beim Laden Aufrufe zählt */
const ONCE = ['estimate', 'market-item', 'market-draft', 'my-listing', 'shop', 'site', 'ad', 'places'];
/** Jede offene Seite holt sich alle 20 Sekunden den neuen Stand (Wunsch Eigentümer 31.12.2026). Seiten mit eigenem Takt oder eigener
 *  staleTime behalten ihn; im Hintergrund lädt nichts. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: FRESH, refetchOnWindowFocus: true,
  refetchInterval: q => ((q.options as { staleTime?: unknown }).staleTime === FRESH && q.options.gcTime !== 0 && !ONCE.includes(String(q.queryKey[0])) ? 20_000 : false) } } });
/** nach jeder Aktion alles neu laden – Daten ändern sich durch Kunde und Fahrer gleichzeitig */
export const refreshAll = () => queryClient.invalidateQueries();
/** Nach unten ziehen: alles holen, was gerade zu sehen ist */
export const reloadShown = () => queryClient.refetchQueries({ type: 'active' });

export type Draft = Record<string, any>;
/** Selbst gespeicherter Entwurf einer Transportanfrage: nur auf diesem Gerät, je Konto, wird nie automatisch veröffentlicht */
export type SavedDraft = { id: string; owner: string; at: number; step: number; data: Draft };
export const MAX_DRAFTS = 10;
type Toast = { title: string; text?: string; link?: () => void } | null;
type Ctx = {
  ready: boolean; token: string | null; me: Me | undefined;
  login: (email: string, password: string) => Promise<Me>;
  register: (data: Record<string, any>) => Promise<Me>;
  /** Mit Google: angemeldet → Me; noch kein Konto → needsSignup mit Name/E-Mail von Google */
  google: (credential: string, data?: Record<string, any>) => Promise<Me | { needsSignup: true; email: string; firstName: string; lastName: string }>;
  /** Mit Apple: wie Google; den Namen liefert Apple nur beim ersten Mal an die App (data.firstName/lastName) */
  apple: (credential: string, data?: Record<string, any>) => Promise<Me | { needsSignup: true; email: string; firstName: string; lastName: string }>;
  logout: () => Promise<void>;
  /** Kurierkonto: zwischen Kurier- und Kundenprofil wechseln (gleiches Konto) */
  switchProfile: (to: 'customer' | 'driver') => Promise<Me>;
  toast: Toast; showToast: (t: Exclude<Toast, null>) => void; hideToast: () => void;
  /** Wartende Anfrage (Gast oder noch nicht bestätigtes Konto): wird nach Anmeldung/Bestätigung veröffentlicht */
  draft: Draft | null; saveDraft: (d: Draft | null) => Promise<void>;
  /** Eigene Entwürfe, neueste zuerst. keepDraft: „full“ = Höchstzahl erreicht, „failed“ = Gerät hat nicht gespeichert. dropDraft ohne id = alle eigenen */
  savedDrafts: SavedDraft[]; keepDraft: (data: Draft, step: number, id?: string) => Promise<'ok' | 'full' | 'failed'>; dropDraft: (id?: string) => Promise<void>;
};
const SessionCtx = createContext<Ctx>(null as any);
// „ready“ wartet beim Start auch auf das eigene Konto, damit Seiten mit useMe() nach einem Neuladen nicht leer abstürzen
export const useSession = () => useContext(SessionCtx);
export const useMe = () => useContext(SessionCtx).me!;
const DRAFT_KEY = 'bringmove.draft', SAVED_KEY = 'bringmove.drafts';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }) });
}

/** Startseite je Konto: Kunde, Kurier oder Geschäft */
/** to = 'webseite': Geschäfte, die von der Website kommen, landen direkt bei ihrer eigenen Seite */
export const homePath = (me: Pick<Me, 'role' | 'shopAccount'>, to?: string) => (me.role === 'driver' ? '/driver' : me.shopAccount ? (to === 'webseite' ? '/local' : '/shop') : '/customer') as any;

/** Marktplatz: angemeldet als Tab in der unteren Leiste, sonst als eigene Seite */
export const marketPath = (me?: Me | null) => me?.role === 'customer' ? '/customer/market' : me?.role === 'driver' ? '/driver/market' : '/market';
/** Ziel aus einer Benachrichtigung in eine App-Route übersetzen */
type Link = { screen: string; params?: Record<string, string> };
function targetOf(link?: Link): string | undefined {
  if (!link) return;
  const p = link.params ?? {};
  const map: Record<string, string> = {
    'customer/offers': `/customer/offers/${p.id}`, 'customer/order': `/customer/order/${p.id}`, 'customer/code': `/customer/code/${p.id}`, 'customer/track': `/customer/track/${p.id}`,
    'customer/delay': `/customer/delay/${p.id}`, 'customer/rate': `/customer/rate/${p.id}`, 'driver/job': `/driver/job/${p.id}`, 'driver/ride': '/driver/ride', 'driver/earnings': '/driver/earnings', 'driver/team': '/driver/team', 'driver/profile': '/driver/profile',
    driver: '/driver', 'driver/payout-account': '/driver/payout-account', 'driver/onboarding': '/driver/onboarding', 'driver/selfie': '/driver/selfie', 'driver/private': '/driver/private', identity: '/identity',
    services: '/helfer', 'services/job': `/helfer/${p.id}`,
    chat: `/chat/${encodeURIComponent(p.thread ?? '')}`, case: `/case/${p.id}`,
    shop: `/shops/${p.id}`, 'shops/shop': `/shops/${p.id}`, 'shops/mine': '/shops/mine', local: '/local', 'local/ads': '/local/ads', 'local/site': `/site/${p.slug}`, 'shops/plan': '/shops/plan', 'shops/desk': '/shops/desk', 'shops/reservations': '/shops/reservations', 'groups/group': `/groups/${p.id}`, 'groups/post': `/groups/post/${p.id}`,
    'market/item': `/market/item/${p.id}`, 'market/purchase': `/market/purchase/${p.id}`, 'market/business': '/market/business', 'market/payouts': '/market/payouts', market: marketPath(queryClient.getQueryData<Me>(['me'])), 'market/search': `${marketPath(queryClient.getQueryData<Me>(['me']))}?search=${p.id}`,
  };
  // Laden-Konto: gleiche Ziele im eigenen Bereich
  if (queryClient.getQueryData<Me>(['me'])?.shopAccount) Object.assign(map, { 'shops/mine': '/shop/mine', 'shops/desk': '/shop/desk' });
  return map[link.screen];
}
/** Vom SessionProvider gesetzt: Benachrichtigungen des anderen Profils wechseln vor dem Öffnen dorthin */
let changeProfile: ((to: 'customer' | 'driver') => Promise<Me>) | null = null;
export function linkTo(link?: Link) {
  const target = targetOf(link);
  if (!target) return;
  const me = queryClient.getQueryData<Me>(['me']), to = target.startsWith('/driver') ? 'driver' : target.startsWith('/customer') ? 'customer' : null;
  if (to && me && me.role !== to && me.profiles?.includes(to) && changeProfile) void changeProfile(to).then(() => router.push(target as any)).catch(() => {});
  else router.push(target as any);
}

async function registerPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    // eslint-disable-next-line import/namespace -- Enum wird von expo-notifications exportiert (tsc prüft es)
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'BringMove', importance: Notifications.AndroidImportance.HIGH });
    await registerPushCategories();
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId || (Constants as any).easConfig?.projectId;
    if (!projectId) return; // ohne EAS-Projekt keine Push-Tokens
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await post('/me/push-token', { token: data, platform: Platform.OS });
  } catch { /* Push ist optional */ }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setTok] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<SavedDraft[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const meQ = useQuery({ queryKey: ['me'], queryFn: () => get<Me>('/me'), enabled: !!token, refetchInterval: 8_000 });

  useEffect(() => {
    (async () => {
      const t = await loadToken(); setTok(t);
      const d = await storage.get(DRAFT_KEY); if (d) try { setDraft(JSON.parse(d)); } catch {}
      const l = await storage.get(SAVED_KEY); if (l) try { const x = JSON.parse(l); if (Array.isArray(x)) setSaved(x); } catch {}
      if (Platform.OS !== 'web') applyEasy(await storage.get(EASY_KEY) === '1');
      setReady(true);
    })();
    setUnauthorizedHandler(() => { void setToken(null); setTok(null); queryClient.clear(); router.replace('/'); });
  }, []);

  useEffect(() => { if (token) void registerPush(); }, [token]);
  const webPushKey = useWebPushKey();
  useEffect(() => { if (token) void refreshWebPush(webPushKey); }, [token, webPushKey]);

  const [device] = useState(deviceName);
  const finish = async (res: { token: string; user: Me }) => { await setToken(res.token); queryClient.clear(); queryClient.setQueryData(['me'], res.user); setTok(res.token); return res.user; };
  const login = useCallback((email: string, password: string) => api<{ token: string; user: Me }>('POST', '/auth/login', { email, password, device }).then(finish), [device]);
  const register = useCallback((data: Record<string, any>) => api<{ token: string; user: Me }>('POST', '/auth/register', { ...data, device }).then(finish), [device]);
  const google = useCallback((credential: string, data: Record<string, any> = {}) => api<any>('POST', '/auth/google', { ...data, credential, device }).then(r => r.token ? finish(r) : r), [device]);
  const apple = useCallback((credential: string, data: Record<string, any> = {}) => api<any>('POST', '/auth/apple', { ...data, credential, device }).then(r => r.token ? finish(r) : r), [device]);
  const switchProfile = useCallback((to: 'customer' | 'driver') => post<{ token: string; user: Me }>('/me/profile', { profile: to }).then(finish), []);
  useEffect(() => { changeProfile = switchProfile; return () => { changeProfile = null; }; }, [switchProfile]);
  const logout = useCallback(async () => { await disableWebPush().catch(() => {}); try { await post('/auth/logout'); } catch {} await setToken(null); setTok(null); setToast(null); queryClient.clear(); }, []); // Hinweis des alten Kontos nicht beim nächsten zeigen
  const showToast = useCallback((t: Exclude<Toast, null>) => { setToast(t); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 3500); }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    // Tippen auf die Mitteilung öffnet das Ziel; Knöpfe (Antworten, Annehmen …) führen die Aktion aus
    const sub = Notifications.addNotificationResponseReceivedListener(async r => {
      const msg = await runPushAction(r.actionIdentifier, (r.notification.request.content.data ?? {}) as any, r.userText, linkTo);
      refreshAll();
      if (msg) showToast(msg);
    });
    const rec = Notifications.addNotificationReceivedListener(() => refreshAll());
    return () => { sub.remove(); rec.remove(); };
  }, [showToast]);
  const hideToast = useCallback(() => setToast(null), []);
  const saveDraft = useCallback(async (d: Draft | null) => { setDraft(d); if (d) await storage.set(DRAFT_KEY, JSON.stringify(d)); else await storage.del(DRAFT_KEY); }, []);
  const myId = meQ.data?.id;
  const savedDrafts = useMemo(() => saved.filter(d => d.owner === myId), [saved, myId]);
  // Erst schreiben und nachlesen (voller Speicher meldet im Browser keinen Fehler), dann anzeigen
  const writeSaved = useCallback(async (l: SavedDraft[]) => {
    try { if (l.length) { const s = JSON.stringify(l); await storage.set(SAVED_KEY, s); if (await storage.get(SAVED_KEY) !== s) return false; } else await storage.del(SAVED_KEY); } catch { return false; }
    setSaved(l); return true;
  }, []);
  const keepDraft = useCallback(async (data: Draft, step: number, id?: string) => {
    if (!myId) return 'failed' as const;
    const rest = saved.filter(d => d.id !== id);
    if (rest.filter(d => d.owner === myId).length >= MAX_DRAFTS) return 'full' as const;
    const at = Date.now();
    return await writeSaved([{ id: id ?? `${at.toString(36)}${Math.random().toString(36).slice(2, 7)}`, owner: myId, at, step, data }, ...rest]) ? 'ok' as const : 'failed' as const;
  }, [saved, myId, writeSaved]);
  const dropDraft = useCallback(async (id?: string) => { await writeSaved(saved.filter(d => d.owner !== myId || (!!id && d.id !== id))); }, [saved, myId, writeSaved]);

  return (
    <SessionCtx.Provider value={{ ready: ready && !(token && meQ.isLoading), token, me: meQ.data, login, register, google, apple, logout, switchProfile, toast, showToast, hideToast, draft, saveDraft, savedDrafts, keepDraft, dropDraft }}>
      {children}
    </SessionCtx.Provider>
  );
}

/** Hier wird gerade etwas eingegeben, übergeben oder gelesen: neue Benachrichtigungen nur an der Glocke zählen, nicht einblenden */
const QUIET = /^\/(login|register|forgot|reset|password|edit|bio|identity|problem|chat|inbox|notifications|help\/(kontakt|assistent)|customer\/(request|requested|verify|rate|reschedule)|driver\/(onboarding|selfie|pickup|drop|complete|issue|listing|vehicle|payout-account)|market\/sell|helfer\/(neu|profil))(\/|$)/;

/** Diese Meldungen öffnen ein Fenster (components/LivePopups.tsx). Dort zusätzlich still: Buchen und Bezahlen, Angebot abgeben, Navigation, Übergabe und Formulare */
export const POPUP_TYPES = ['at_dropoff', 'direct_booking'];
const POPUP_QUIET = /^\/(address|security|email-confirm|case|withdrawal|privacy|customer\/(code|offers|delay)|driver\/(job|nav|delay|area|availability|location|modes|team|join|welcome)|helfer|market\/(purchase|business|payouts|searches|location|item))(\/|$)/;
export const popupQuiet = (path: string) => QUIET.test(path) || POPUP_QUIET.test(path);

/** Der Abholcode steht auf allen Kundenseiten schon als Aufgabe (components/PickupCode.tsx), dort kein Toast mit demselben Text (Nachtest 25.12.2026).
 *  Neues (Benachrichtigung oder Chat-Nachricht) mit Ton melden und als Toast anzeigen (für Web/ohne Push) – Toast nicht auf Seiten aus QUIET und nicht, wenn man die Seite dazu schon offen hat */
export function useNotificationToasts() {
  const { me, showToast } = useSession();
  const path = usePathname();
  const seen = useRef<{ id: string; notes: number; msgs: number } | null>(null);
  useEffect(() => {
    if (!me) return;
    const s = seen.current?.id === me.id ? seen.current : null; // anderes Konto → neu zählen
    const fresh = !!s && (me.unreadNotifications > s.notes || me.unreadMessages > s.msgs);
    if (fresh) void ping();
    if (fresh && !QUIET.test(path)) {
      get<any[]>('/notifications').then(list => { const n = list.find(x => !x.read); if (n && seen.current?.id === me.id && targetOf(n.link) !== path && !(POPUP_TYPES.includes(n.type) && !popupQuiet(path)) && !(n.type === 'pickup_code' && path.startsWith('/customer'))) showToast({ title: n.title, text: n.body, link: () => { post(`/notifications/${n.id}/read`); linkTo(n.link); } }); }).catch(() => {});
    }
    seen.current = { id: me.id, notes: me.unreadNotifications, msgs: me.unreadMessages };
  }, [me, path, showToast]);
}
