/* API-Client für das BringMove-Backend */
import type { PayMethod } from './fees';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Schedule } from './format';

function defaultUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  // Web-App auf derselben Domain wie die API (bringmove.de/app → bringmove.de/api)
  if (fromEnv === 'same-origin' && Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  if (fromEnv) return fromEnv;
  const fromConfig = (Constants.expoConfig?.extra as any)?.apiUrl as string | undefined;
  // Im Expo-Dev-Server: gleicher Rechner wie der Metro-Bundler
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host && Platform.OS !== 'web' && fromConfig?.includes('localhost')) return fromConfig.replace('localhost', host);
  return fromConfig ?? 'http://localhost:4000';
}
export const API_URL = defaultUrl().replace(/\/$/, '');

/* ---------- Token-Speicher ---------- */
const KEY = 'bringmove.token';
export const storage = {
  async get(k: string) { if (Platform.OS === 'web') { try { return localStorage.getItem(k); } catch { return null; } } return SecureStore.getItemAsync(k); },
  async set(k: string, v: string) { if (Platform.OS === 'web') { try { localStorage.setItem(k, v); } catch {} return; } await SecureStore.setItemAsync(k, v); },
  async del(k: string) { if (Platform.OS === 'web') { try { localStorage.removeItem(k); } catch {} return; } await SecureStore.deleteItemAsync(k); },
};
let token: string | null = null;
let onUnauthorized: () => void = () => {};
export const setToken = async (t: string | null) => { token = t; if (t) await storage.set(KEY, t); else await storage.del(KEY); };
export const loadToken = async () => (token = await storage.get(KEY));
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

/* Demo-Modus: das Backend läuft im Browser (window.BringMoveDemo), keine Netzwerkverbindung nötig */
type Demo = { request: (m: string, url: string, h: Record<string, string>, body?: any) => Promise<{ status: number; body: any }>; reset: () => Promise<void> };
export const demoApi = (): Demo | undefined => (Platform.OS === 'web' ? (globalThis as any).BringMoveDemo : undefined);
export const isDemo = () => !!demoApi();

export class ApiError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

export async function api<T = any>(method: string, path: string, body?: any): Promise<T> {
  const demo = demoApi();
  if (demo) {
    const r = await demo.request(method, `/api${path}`, token ? { Authorization: `Bearer ${token}` } : {}, body);
    if (r.status >= 400) {
      if (r.status === 401 && token) onUnauthorized();
      throw new ApiError(r.status, r.body?.error ?? 'error', r.body?.message ?? 'Etwas ist schiefgelaufen.');
    }
    return r.body as T;
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', 'Verbindung unterbrochen. Deine Eingaben bleiben gespeichert. Bitte versuche es erneut.');
  }
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, json.error ?? 'error', json.message ?? 'Etwas ist schiefgelaufen.');
  }
  return json as T;
}
export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b: any = {}) => api<T>('POST', p, b);
export const patch = <T = any>(p: string, b: any = {}) => api<T>('PATCH', p, b);
export const del = <T = any>(p: string, b?: any) => api<T>('DELETE', p, b);
export const put = <T = any>(p: string, b: any = {}) => api<T>('PUT', p, b);

/** Lädt ein lokales Foto (uri) hoch und liefert die Upload-ID */
function dataUrlToBlob(url: string): Blob {
  const [head, data] = url.split(',', 2);
  const mime = /^data:([^;,]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = head.includes(';base64') ? atob(data) : decodeURIComponent(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
/** doc = Prüfunterlage (Ausweis, Führerschein, Selfie, Gewerbenachweis): wird privat gespeichert, die Antwort hat keinen Link (url = null) */
export async function uploadPhoto(uri: string, mime = 'image/jpeg', file?: Blob, doc = false): Promise<{ id: string; url: string | null }> {
  const path = doc ? '/uploads?purpose=document' : '/uploads';
  if (isDemo()) {
    const dataUrl = file ? await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(file); }) : uri;
    return api('POST', path, { __file: dataUrl, mime });
  }
  const fd = new FormData();
  if (Platform.OS === 'web') {
    // data:-URLs selbst umwandeln: fetch(data:…) verbietet die Content-Security-Policy (connect-src 'self')
    const blob = file ?? (uri.startsWith('data:') ? dataUrlToBlob(uri) : await (await fetch(uri)).blob());
    fd.append('file', blob, 'foto.jpg');
  } else {
    fd.append('file', { uri, name: 'foto.jpg', type: mime } as any);
  }
  return api('POST', path, fd);
}

/* ---------- Typen ---------- */
export type Role = 'customer' | 'driver' | 'admin';
export type Hint = { id: string; year: number; stage: number; title: string; text: string };
export type Me = {
  homeAddress?: { street: string; zip: string; district: string; floor: number; elevator: boolean } | null;
  /** role = gerade genutztes Profil; Kurierkonten haben zusätzlich ein Kundenprofil */
  id: string; role: Role; profiles?: Role[]; email: string; firstName: string; lastName: string; middleName: string | null; initials: string;
  accountType: 'customer' | 'driver' | 'company' | 'admin'; emailVerified: boolean;
  /** Ausweis vom Team angefordert (nur bei Auffälligkeiten) */
  identityRequest?: { reason: string; at: number } | null;
  /** AGB müssen (noch einmal) bestätigt werden – TermsGate */
  termsRequired?: boolean;
  /** KI-Hilfe (backend ai.ts): null = nicht zeigen. given = eine Zustimmung besteht, on = sie gilt für den heutigen Text */
  ai?: { available: boolean; on: boolean; given: boolean; photo?: boolean; photoOn?: boolean } | null;
  /** Läden und Abos für dieses Konto sichtbar (live nur für Vorschau-Konten) */
  shops?: boolean;
  /** Eigene Webseite bauen (lib/local.ts) */
  local?: boolean;
  /** Konto nur für ein Geschäft: eigener Bereich /shop (backend/src/shopaccount.ts) */
  shopAccount?: boolean;
  /** Hat einen Laden oder arbeitet in einem mit; hat eine eigene Webseite */
  hasShop?: boolean; hasSite?: boolean;
  /** Eingangssperre: noch offene Bestätigungen (ContactGate); null = Konto darf in die App */
  contactOpen?: { email: boolean; phone: boolean } | null;
  /** Profilbild (alle Konten), sonst null */
  avatarUrl?: string | null;
  /** Upload-ID des Profilbilds (Festpreis-Angebot: „Profilbild verwenden“) */
  avatarId?: string | null;
  /** „Über mich“ (öffentlich), sonst null */
  bio?: string | null;
  company?: Company | null;
  /** Teamfahrer: für welches Unternehmen */
  employer?: { id: string; name: string } | null;
  phone: string | null; phoneVerified: boolean; /** false = Demo ohne Bestätigung */ contactCheck?: boolean; identityStatus: 'none' | 'pending' | 'verified' | 'rejected'; birthDate: string | null;
  settings: { updates: boolean; reminders: boolean; emails?: boolean; /** Ansicht „Einfach & groß“ */ easy?: boolean; /** Farben der App (lib/design.ts), leer = Blau */ design?: string; /** „Online“ im privaten Chat zeigen (Standard: ja) */ online?: boolean }; registration: { steps: number; done: number };
  addresses: Address[]; unreadNotifications: number; unreadMessages: number;
  driver?: { /** Privat ohne Gewerbe: Stand im Kalenderjahr; null = keine Grenze */ privateLimit?: { year: number; rides: number; amount: number; maxAmount: number; reached: boolean; near: boolean; request: { status: 'pending' | 'rejected'; reason: string | null; at: number } | null } | null; /** Offener Hinweis zu Gewerbe/Steuern */ hint?: Hint | null; verification: 'incomplete' | 'pending' | 'verified' | 'rejected' | 'suspended'; rejectReason: string | null; caseId: string | null; selfieStatus: 'ok' | 'due' | 'checking'; /** Prüfstand je Unterlage (backend/src/kyc.ts) – für Anzeigen immer diesen nehmen */ checks: { id: CheckState; selfie: CheckState; vehicle: CheckState | null }; lastSelfieAt: number | null; online: boolean; /** Laufende Freigabe des Live-Standorts */ locationSharing?: { orderId: string; title: string; since: number; /** Einwilligung straßengenau? fehlt bei älterem Server */ precise?: boolean } | null; modes?: ('car' | 'cargobike' | 'bike' | 'foot')[]; vehicle: { type: string | null; plate: string | null; area: string | null; name?: string | null; model?: string | null; custom?: string | null; cargo?: string | null; fits?: 'XS' | 'S' | 'M' | 'L' | null }; workArea?: { baseZip: string | null; baseDistrict: string | null; radiusKm: number; notifyOffline: boolean }; availability?: Schedule & { summary: string }; rating: number | null; ratingCount: number; completedRides: number; accountType?: 'individual' | 'company' | 'employee'; teamSize?: number; trade?: { status: 'registered' | 'later' | 'none'; courierStatus?: 'private_cost_sharing' | 'commercial' | null; proofUploaded: boolean; insuranceConfirmed: boolean; dutiesConfirmed?: boolean } | null };
};
export type CheckState = 'missing' | 'checking' | 'ok' | 'rejected' | 'due';
export type Company = {
  name: string; legalForm: string; street: string | null; zip: string | null; city: string | null; vatId: string | null; taxNo: string | null;
  registerNo: string | null; registerCourt: string | null; fleetSize: number | null; heavyVehicles: boolean; licenseNo: string | null;
  insuranceConfirmed: boolean; tradeLicenseUploaded: boolean; submitted: boolean;
};
export type Address = { id: string; label: string; street: string; zip: string; district: string };
export type DriverPublic = { id: string; name: string; /** Womit sich der Kurier direkt bezahlen lässt */ payMethods?: PayMethod[]; company: string | null; vehicleType?: string | null; cargo?: string | null; initials: string; vehicle: string | null; modes?: ('car' | 'cargobike' | 'bike' | 'foot')[]; plate: string | null; rating: number | null; ratingCount: number; rides: number; avatarUrl?: string | null; bio?: string | null; memberSince?: number };
export type OrderStatus = 'open' | 'confirmed' | 'at_pickup' | 'in_transit' | 'at_dropoff' | 'delivered' | 'cancelled' | 'expired';
export type Order = {
  id: string; /** Testauftrag (nur eigene Aufträge): nur Kuriere mit Testkonto sehen ihn */ test?: boolean; title: string; category: string; size: 'XS' | 'S' | 'M' | 'L'; value: number | null; image: string | null; photos: string[];
  status: OrderStatus; reopened: boolean; createdAt: number;
  window: { date: string; slot: string; originalSlot: string | null; label: string };
  pickup: { district: string; zip: string; street?: string; sellerName?: string | null; sellerPhone?: string | null; codeVia?: 'sms' | 'customer' };
  drop: { district: string; zip: string; street?: string };
  /** Nur direkt nach dem Veröffentlichen: so viele Kuriere wurden benachrichtigt */ notified?: number;
  notes: string; offerCount: number; totalOffers: number; price: number | null;
  /** Maße in cm (cargo.ts), null = keine Angabe; reach = so vielen Kurieren gemeldet (nur der Kunde sieht die Zahl) */
  dims?: { length: number; width: number; height: number } | null; reach?: number | null;
  carry?: Carry;
  /** Tragen gewünscht? Und was steht im gebuchten Angebot? */
  carryWanted?: boolean; carryAgreed?: CarryPledge | null;
  payment?: Payment | null;
  issue?: { stage: 'pickup' | 'delivery'; reason: string; label: string; note: string | null; at: number; resolved: boolean; caseId: string | null } | null; distanceKm?: number | null; fitsSchedule?: boolean; /** Was dem Kurier für diesen Auftrag fehlt, null = passt */ fitWhy?: string | null; /** „Weitere Aufträge“: warum er nicht unter „Passt zu dir“ steht */ why?: { kind: 'mode' | 'area' | 'schedule' | 'withdrawn'; text: string }; modes?: ('car' | 'cargobike' | 'bike' | 'foot')[]; mode?: 'car' | 'cargobike' | 'bike' | 'foot' | null; km?: number | null; fitModes?: ('car' | 'cargobike' | 'bike' | 'foot')[];
  times: { confirmed?: number; /** Kurier ist zur Abholung losgefahren */ setOff?: number | null; atPickup?: number; pickup?: number; atDropoff?: number; delivered?: number; cancelled?: number };
  delay: { time: string; reason: string; status: 'pending' | 'accepted' | 'declined' | 'expired' | 'replaced'; at: number } | null;
  cancelledBy: string | null;
  /** Unterwegs: teilt der Kurier seinen Live-Standort für diesen Auftrag? */
  locationSharing?: boolean;
  /** Kuriersicht: direkte Zahlung des Kunden */ directPay?: Payment | null;
  driver?: DriverPublic | null; pickupCode?: string | null; /** Kunde: Code schon im Chat an den Kurier geschickt */ pickupCodeSent?: boolean; /** Kurier: Code, den der Kunde im Chat geschickt hat */ sharedPickupCode?: string | null; deliveryCode?: string | null; codeRevealed?: boolean;
  myRating?: { stars: number; comment: string } | null; events?: { text: string; at: number }[]; thread?: string | null;
  customer?: { id?: string; name: string }; pickupAttemptsLeft?: number; deliveryAttemptsLeft?: number;
  myOffer?: { id: string; price: number; helpers: number | null; mode?: 'car' | 'cargobike' | 'bike' | 'foot' | null; status: string; at: number; kind?: 'accept' | 'counter' | null; carryTo?: CarryPledge | null } | null; wishPrice?: number | null; deliveryCodeLength?: number;
  /** Kurier: ab dann geht „Ich bin am Abholort“ ohne Rückfrage; null = jederzeit */
  arriveFrom?: number | null;
  /** Auftraggeber: Anfrage lässt sich noch ändern; Upload-Nummern der eigenen Fotos (Reihenfolge wie photos) */
  canEdit?: boolean; photoIds?: string[];
  /** Gesamtpreis = Lieferpreis + Servicegebühr */
  deliveryPrice?: number; serviceFee?: number; tip?: { amount: number; at: number; test: boolean } | null;
  /** Unverbindlicher Richtwert; costGuide = reine Fahrtkosten bei privater Mitnahme */
  priceHint?: { min: number; max: number; km?: number | null; costGuide?: number | null; perKm?: number | null };
  customerRating?: number | null;
  earning?: { price: number; fee: number; net: number } | null;
  assembly?: { kind: string; label: string } | null;
  /** Mehrere Gegenstände: Liste mit Abhak-Stand (null = einzelner Gegenstand) */
  /** Fahrzeug auswählen: gewünschte Mindeststufe (null = passend) */
  vehicleNeed?: { level: 'kombi' | 'transporter'; label: string } | null;
  /** Sofort-Transport: Angebotsfrist und Ende des 2-Stunden-Fensters */
  /** Geschäfte → Kunden: Empfänger (Geschäft: Name, E-Mail, informiert; Kurier: nur Name nach der Abholung) */
  recipient?: { name: string; email?: string; notifiedAt?: number | null } | null;
  /** Anfrage verfeinern: Zusatzangaben (Zugang/Ansprechpartner je nach Rolle erst nach Zahlung bzw. Abholung) */
  details?: { furnitureType: string | null; fragile: boolean; sensitive: boolean; packed: boolean;
    pickupPlace: { key: string; label: string } | null; dropPlace: { key: string; label: string; note: string | null } | null;
    pickupAccess: string | null; dropAccess: string | null; dropContact: { name: string; phone: string | null } | null } | null;
  detailTags?: string[];
  express?: { offerDeadline: number; windowEnd: number; offersOpen: boolean; label: string; offerLabel: string } | null;
  items?: { pieces: number; list: { id: string; name: string; quantity: number; size: string; pickedUp: boolean; delivered: boolean }[] } | null;
  /** Firmenkonto: welcher Teamfahrer fährt; Teamfahrer: für welches Unternehmen */
  assignedTo?: { id: string; name: string } | null; forCompany?: string | null;
  weight?: 'light' | 'medium' | 'heavy' | 'unknown' | null; ad?: { url: string; site: string | null } | null;
  direct?: { listingId: string; listingTitle: string; price: number; driver: DriverPublic | null; waiting: boolean } | null;
};
/** Fahrer-Angebot zum Festpreis */
export type Listing = {
  id: string; title: string; description: string | null; price: number; maxSize: 'XS' | 'S' | 'M' | 'L'; helpers: number;
  /** Womit geliefert wird; limits = Grenzen ohne Auto; pausedReason nur für den Kurier selbst */
  mode: 'car' | 'cargobike' | 'bike' | 'foot'; limits: { kg: number; km: number; pieces: number; weights: string[] } | null; pausedReason?: 'vehicle' | 'mode' | null;
  area: 'all' | { zip: string; name: string }[]; active: boolean; createdAt: number; updatedAt: number;
  driver: DriverPublic | null; mine: boolean; bookable: boolean;
  /** Wann der Anbieter fährt (Direktbuchung nur zu diesen Zeiten) */
  schedule?: Schedule | null;
  /** So sieht der Kunde, wer kommt und womit (Fahrzeugfoto: Auto und Lastenrad Pflicht) */
  driverPhoto: string | null; vehiclePhoto: string | null;
};
export type Offer = { id: string; mode?: 'car' | 'cargobike' | 'bike' | 'foot'; price: number; deliveryPrice?: number; kind?: 'accept' | 'counter' | null; helpers: number; requestedHelpers: number; carryWanted?: boolean; carryTo?: CarryPledge | null; at: number; driver: DriverPublic };
export type Notification = { id: string; type: string; title: string; body: string; link?: { screen: string; params?: Record<string, string> }; image?: string; important: boolean; read: boolean; at: number };
export type Thread = { thread: string; orderId: string | null; title: string; subtitle: string; image: string | null; /** Gesprächspartner (null = Support, Marktplatz) */ person?: { avatarUrl: string | null; initials: string } | null; canWrite: boolean; last: { body: string; mine: boolean; at: number } | null; unread: number };
/** Fertige Nachrichten für diese Unterhaltung; null = freier Text. locked = Chat für dieses Konto gesperrt */
/** assistant: nur im Support-Chat (backend/src/supportbot.ts). bot = Assistent antwortet, waiting = an das Team übergeben, human = ein Mitarbeiter schreibt */
export type Replies = { replies: string[] | null; /** neben den Knöpfen auch freier Text (Auftrags-Chat) */ free?: boolean; locked: boolean; assistant?: { state: 'bot' | 'waiting' | 'human'; links: { label: string; to: string }[]; quick: string[] }; /** Private Unterhaltung aus der Community (backend/src/people.ts) */ person?: ChatPerson };
export type ChatPerson = { id: string; name: string; avatarUrl: string | null; initials: string; online: boolean; blocked: boolean; canWrite: boolean; about: { postId: string; title: string } | null };
export type Message = { id: string; body: string; system: boolean; bot?: boolean; mine: boolean; fromSupport: boolean; at: number; /** nur private Chats: vom Gegenüber gelesen, Foto */ read?: boolean; photo?: string | null };
export type Case = { id: string; orderId: string | null; orderTitle: string; type: string; description: string; step: number; question: string | null; answer: string | null; createdAt: number; photos: string[]; history: { text: string; at: number }[] };
export type Payment = { status: 'authorized' | 'captured' | 'released' | 'refunded' | 'direct'; label: string; amount: number; test: boolean; provider: string; at: number;
  /** Nur bei 'direct' (Kunde zahlt den Kurier selbst): wann fällig, vom Kurier bestätigt, womit */ due?: 'pickup' | 'delivery'; paid?: boolean; methods?: PayMethod[]; methodText?: string };
/** Zusage des Kuriers im Angebot; null = keine Angabe */
export type CarryTo = 'flat' | 'door' | 'none';
export type CarryPledge = { key: CarryTo; label: string };
/** Kleines Kundenprofil für Kuriere */
export type CustomerPublic = { firstName: string; initial: string; avatarUrl: string | null; memberSince: number; rating: number | null; ratingCount: number; transports: number };
export type Carry = { helpers: number; pickupFloor: number; pickupElevator: boolean; dropFloor: number; dropElevator: boolean };
export type Track = {
  status: OrderStatus; eta: number | null; progress: number; driverPosition: { lat: number; lng: number } | null; locationAt: number | null;
  remainingKm: number | null; remainingMin: number | null; etaSource: 'route' | 'estimate'; simulated: boolean;
  pickup: { lat: number; lng: number }; drop: { lat: number; lng: number }; target: 'pickup' | 'drop';
  /** Teilt der Kurier seinen Live-Standort für diesen Auftrag? (nur letzte Position, kein Verlauf) */
  sharing: boolean; /** straßengenau (neue Einwilligung) */ precise?: boolean; /** Straße an der Position, falls bekannt */ street?: string | null; heading: number | null; route: [number, number][];
};
export type Payout = { id: string; amount: number; status: 'requested' | 'processing' | 'paid' | 'failed'; iban: string; reference: string; createdAt: number; paidAt: number | null; failReason: string | null };
/** Rückforderung nach einer Transport-Erstattung (refunds.ts) – keine endgültige Schuld, Widerspruch möglich */
export type ClaimStatus = 'review' | 'disputed' | 'confirmed' | 'settled_order' | 'settled_transfer' | 'settled_offset' | 'waived';
export type Claim = {
  id: string; orderId: string; refundId: string; title?: string; status: ClaimStatus; statusLabel: string; amount: number; withheld: number; paidPart: number; open: number; offset: number;
  reason: string; evidence: string | null; decisionNote: string | null; decidedAt: number | null; disputeText: string | null; disputedAt: number | null; offsetConsentAt: number | null; settledAt: number | null; createdAt: number;
  statementDueAt: number | null; statementOpen: boolean; canDecide: boolean;
  statements: { id: string; at: number; text: string; afterDecision: boolean; photos: string[] }[];
  history: { at: number; kind: string; actor: string | null; text: string }[];
};
export type RefundLine = { at: number; amount: number; liability: string; liabilityLabel?: string; claim: Claim | { status: string; amount: number } | null };
export type Earnings = {
  /** Summen je Kalenderjahr (backend/src/psttg.ts) */
  /** Letzte 12 Monate */ rolling?: { transactions: number; revenue: number };
  years?: { year: number; transactions: number; revenue: number; fee: number; tips: number }[];
  /** Trinkgeld (100 % an den Kurier, getrennt vom Verdienst) */
  tips?: { total: number; items: { title: string; amount: number; at: number; test: boolean }[] };
  /** Direkt bezahlen: Zahlungswege des Kuriers; platform = es gibt Beträge aus der Zahlung über BringMove */ direct?: boolean; platform?: boolean; payMethods?: PayMethod[];
  available: number; held: number; inReview: number; offsetPending: number; minPayout: number; feePercent: number; totalEarned: number;
  /** Auszahlungsschutz: nicht auszahlbarer Teil (Testfahrten, Fahrten ohne echte Kundenzahlung) und ob der Schutz aktiv ist (Live-Betrieb) */
  notPayable?: number; guarded?: boolean;
  week: { start: string; offset: number; days: { date: string; amount: number; rides: number }[]; total: number; rides: number; lastWeek: number };
  items: { orderId: string; title: string; image: string | null; price: number; fee: number; earning: number; original: { fee: number; earning: number }; inReview: number; refunds: RefundLine[]; at: number; held: boolean; basis?: 'echt' | 'direkt' | 'test' | 'offen' | 'ohne' | 'unklar' }[];
  payouts: Payout[]; account: { holder: string; iban: string; updatedAt: number } | null; claims: Claim[];
};
export type Receipt = {
  tip?: number | null;
  number: string; role: 'customer' | 'provider'; orderId: string; deliveredAt: number; confirmedAt: number | null;
  service: { title: string; category: string; size: string; helpers?: number; date: string; slot: string; from: string; to: string };
  customer: { name: string }; provider: { name: string; company: { legalForm: string | null; address: string; vatId: string | null } | null };
  price: number; serviceFee?: number; payment?: Payment | null; fee?: number; feePercent?: number; net?: number; note: string;
  /** Erstattungen: Originalwerte bleiben oben, der aktuelle Stand steht hier */
  refunds?: { at: number; amount: number; liability: string; claim: { status: string; amount: number } | null }[]; refunded?: number; paidNet?: number;
  current?: { fee: number; net: number; inReview: number };
};

/** Fahrzeugkatalog (GET /api/vehicles) */
export type VehicleModel = { id: string; model: string; type: string; cargo: string; fits: 'S' | 'M' | 'L' };
export type VehicleCatalog = { types: string[]; brands: { brand: string; models: VehicleModel[] }[] };

/* ---------- Marktplatz ---------- */
export type MarketPriceType = 'fixed' | 'negotiable' | 'free';
export type MarketStatus = 'active' | 'review' | 'reserved' | 'sold' | 'removed' | 'expired';
/** Marktplatz-Entwurf (unvollständiges Inserat, nur für den Verfasser) */
export type MarketDraft = { id: string; title: string; kind: 'offer' | 'wanted'; image: string | null; updatedAt: number;
  data?: Record<string, any> & { imageIds: string[] }; images?: { id: string; url: string }[] };
export type MarketCard = {
  id: string; title: string; price: number; priceType: MarketPriceType; condition: string; conditionLabel: string; category: string; image: string | null; /** Anzahl der Fotos */ photos?: number;
  district: string; zip: string; size: 'S' | 'M' | 'L'; bringmove: boolean; business: boolean; pickup: boolean; status: MarketStatus; publishedAt: number; km: number | null; favorite: boolean; mine: boolean;
  views?: number; soldAt?: number | null; reviewReason?: string | null; removedReason?: string | null; openOffers?: number; openRequests?: number;
  kind: 'offer' | 'wanted'; quantity: number; trade: boolean; highlighted: boolean; top: boolean; weight: string | null;
};
export type MarketAttrDef = { key: string; label: string; type: 'text' | 'number' | 'select'; options?: string[]; unit?: string; /** Frage beim Einstellen, zum Antippen */ ask?: string };
export type MarketPromotion = { highlightUntil: number | null; topUntil: number | null; galleryUntil: number | null; bumpedAt: number | null; nextBumpAt: number | null; canPromote: boolean;
  history: { id: string; kind: string; label: string; amount: number; refunded: number; test: boolean; at: number; until: number | null }[] };
/** Kaufbeleg im Marktplatz (keine Rechnung im steuerlichen Sinn) */
export type PurchaseReceipt = { number: string; role: 'buyer' | 'seller'; at: number; status: PurchaseStatus; itemId: string; itemTitle: string;
  seller: string; business: boolean; buyer: string; handover: string; payment: string; lines: { label: string; amount: number }[]; total: number;
  refunded: number; refundedAt: number | null; paidOut: { at: number; amount: number } | null; test: boolean; note: string };
export type PromotionReceipt = { number: string; at: number; customer: string; itemId: string; itemTitle: string; label: string; days: number; until: number | null;
  amount: number; refunded: number; refundedAt: number | null; test: boolean; note: string };
export type MarketSeller = { id: string; name: string; initials: string; memberSince: number; phoneVerified: boolean; identityVerified: boolean; rating: number | null; ratingCount: number; sales: number; business: string | null;
  avatarUrl?: string | null; bio?: string | null;
  /** Vertrauens-Merkmale (profile.ts im Backend) */
  satisfaction?: 'top' | 'ok' | 'low' | null; friendly?: boolean; reliable?: boolean; replyMinutes?: number | null; replyLabel?: string | null; activeItems?: number };
/** Pflichtangaben eines Händlers (Impressum, Widerrufsbelehrung) */
export type BusinessInfo = { name: string; legalForm: string; street: string; zip: string; city: string; email: string; phone: string; representative: string;
  registerCourt: string | null; registerNo: string | null; vatId: string | null; smallBusiness: boolean; withdrawal: string; terms: string | null };
export type BusinessOwn = { status: null | 'pending' | 'approved' | 'rejected'; statusLabel?: string; rejectReason?: string | null; submittedAt?: number; profile?: BusinessInfo;
  draft?: { name: string; legalForm: string; street: string; zip: string; city: string; vatId: string | null; registerNo: string | null; registerCourt: string | null } | null };
export type MarketOffer = { id: string; itemId: string; amount: number; status: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired'; buyer: string; buyerId: string; at: number; expiresAt: number };
export type MarketItem = MarketCard & {
  /** Link zum Teilen, nur solange das Inserat online ist */ share?: string | null; description: string | null; images: string[]; imageIds?: string[]; categoryName: string; expiresAt: number; seller: MarketSeller | null; transport: { from: number; to: number };
  myPurchase: { id: string; status: PurchaseStatus } | null; myOffer: MarketOffer | null; canBuy: boolean; businessInfo: BusinessInfo | null;
  attributes: { label: string; value: string }[]; attrs: Record<string, string | number>; promotion?: MarketPromotion;
  offers?: MarketOffer[]; requests?: { id: string; buyer: string; status: PurchaseStatus; price: number; handover: 'pickup' | 'bringmove'; at: number }[];
};
export type PurchaseStatus = 'requested' | 'accepted' | 'paid' | 'disputed' | 'completed' | 'declined' | 'cancelled';
export type Purchase = {
  id: string; status: PurchaseStatus; role: 'buyer' | 'seller'; price: number; handover: 'pickup' | 'bringmove'; paymentMode: 'private' | 'platform';
  item: MarketCard; other: MarketSeller | null; thread: string; createdAt: number; acceptedAt: number | null; completedAt: number | null; cancelledAt: number | null; cancelReason: string | null;
  history: { text: string; at: number }[]; canRate: boolean; rated: boolean; transport: { from: number; to: number } | null;
  reservedUntil: number | null; sellerConfirmedAt: number | null; buyerConfirmedAt: number | null; iConfirmed: boolean; otherConfirmed: boolean; autoCompleteAt: number | null;
  canCancel: boolean; canConfirm: boolean; canDispute: boolean; completedBy: 'both' | 'auto' | 'staff' | 'seller' | null;
  dispute: { at: number; byMe: boolean; reason: string | null; resolvedAt: number | null; resolution: 'complete' | 'cancel' | 'partial' | null } | null;
  /** Abholadresse, die der Verkäufer für den BringMove-Transport freigegeben hat */
  pickup: { street: string; floor: number; elevator: boolean; sharedAt: number } | null;
  transportOrder: { id: string; status: string; statusLabel: string; date: string; slot: string; driver: string | null } | null;
  canBookTransport: boolean; canSharePickup: boolean;
  /** Zahlung über BringMove (Testmodus) – null bei privater Zahlung */
  payment: MarketPayment | null; paid: boolean; mustPay: boolean;
  /** Plattformzahlung: bis dann muss der Käufer bezahlen, sonst wird die Reservierung aufgehoben */
  payUntil: number | null;
  /** Kaufbeleg verfügbar (abgeschlossen oder über BringMove bezahlt) */
  hasReceipt: boolean;
};
export type MarketPayment = { test: boolean; status: 'captured' | 'refunded' | null; paidAt: number | null; refundedAt: number | null;
  lines: { kind: 'item' | 'buyer_fee' | 'transport'; label: string; amount: number; status?: string }[]; total?: number; itemTotal?: number;
  payout?: { amount?: number; status: PayoutState | null; label: string; releasedAt?: number | null; paidOutAt?: number | null; account?: string | null } };
export type PayoutState = 'held' | 'waiting' | 'paid' | 'refunded';
export type PayeeAccount = { holder: string; iban: string | null; status: 'pending' | 'active'; test: boolean; updatedAt: number };
export type SellerEarnings = { account: PayeeAccount | null; provider: string; test: boolean; totals: { held: number; waiting: number; paid: number };
  sales: { purchaseId: string; itemId: string; title: string; amount: number; state: PayoutState; label: string; paidAt: number; paidOutAt: number | null; test: boolean }[] };
/** Suchauftrag: gespeicherte Marktplatz-Suche mit Benachrichtigung bei neuen Treffern */
export type MarketQuery = Partial<Record<'q' | 'kind' | 'cat' | 'cond' | 'min' | 'max' | 'free' | 'bringmove' | 'sellerType' | 'zip' | 'radius', string>>;
export type SavedSearch = { id: string; name: string; query: MarketQuery; summary: string; notify: boolean; createdAt: number; newCount: number };
export type MarketMeta = { categories: { id: string; name: string }[]; conditions: Record<string, string>; reportReasons: Record<string, string>; districts: { zip: string; name: string }[]; itemDays: number; offerHours: number;
  /** Erlaubte Zahlungsarten beim Kauf */ payModes?: ('private' | 'platform')[];
  kinds: Record<string, string>; attributes: Record<string, MarketAttrDef[]>; promotions: { id: 'bump' | 'highlight' | 'top' | 'gallery'; label: string; price: number; days: number; text: string }[] };

/** Team eines Transportunternehmens */
export type TeamMember = { id: string; name: string; plate: string | null; status: 'ready' | 'selfie' | 'documents' | 'pending' | 'rejected' | 'suspended'; ridesDone: number; ridesPlanned: number };
export type Team = {
  company: string; capacity: number; self: { id: string; name: string };
  members: TeamMember[]; invites: { code: string; name: string; createdAt: number }[];
  rides: { id: string; title: string; status: string; date: string; slot: string; from: string; to: string; assignedTo: { id: string; name: string } | null }[];
};
