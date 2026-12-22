/* Mollie Connect for Marketplaces – Grundlage (Schritt 1 des Mollie-Plans, Eigentümer 22.12.2026).
 *
 * Was hier steht:
 *   - Modus aus dem Schlüssel: `test_…` = Testmodus (kein echtes Geld, überall „Testzahlung“), `live_…` = Echtgeld.
 *   - Startprüfung (fail-closed): ein Live-Schlüssel startet nur, wenn die Echtgeld-Sperre im Code offen ist.
 *   - Schlanker API-Zugriff (fetch, ohne Zusatzpaket) mit Idempotency-Key und klaren Fehlern.
 *   - Austauschbarer Transport: Tests und Klicktests nutzen die Attrappe (`mollie-fake.ts`), nie das echte Mollie.
 *
 * Was hier NICHT passiert (kommt in den nächsten Schritten, jeweils mit eigener Freigabe):
 *   Bezahlseite beim Buchen (Schritt 4), Webhook-Verarbeitung (Schritt 5), Weiterleitung nach dem PIN (Schritt 6),
 *   Kurierkonten per Client Links/OAuth (Schritt 3). Bis dahin antwortet der Anbieter „mollie“ beim Buchen mit 503.
 *
 * Schlüssel stehen nur in Render (MOLLIE_API_KEY, später MOLLIE_CLIENT_ID/MOLLIE_CLIENT_SECRET), nie im Repo oder Chat.
 * Läuft auch im Browser-Paket der Demo: keine node:*-Module. */
import { config } from './config.ts';

export type MollieMode = 'off' | 'test' | 'live';

/** Modus aus dem Schlüssel. Ein Schlüssel, der weder mit test_ noch mit live_ beginnt, gilt als „off“ (Startprüfung meldet ihn). */
export function mollieMode(key = config.mollie.apiKey): MollieMode {
  if (/^test_[A-Za-z0-9]{20,}$/.test(key)) return 'test';
  if (/^live_[A-Za-z0-9]{20,}$/.test(key)) return 'live';
  return 'off';
}

export const KNOWN_PROVIDERS = ['test', 'mollie', 'stripe'] as const;

/** Startprüfung für die Zahlungskonfiguration. Liefert einen Grund (dann startet der Server nicht) oder null.
 *  `realOpen` = Echtgeld-Sperre aus payouts.ts (als Wert übergeben, damit diese Datei keine Kreisabhängigkeit bekommt). */
export function paymentConfigProblem(c: { provider: string; apiKey: string }, realOpen: boolean): string | null {
  if (!(KNOWN_PROVIDERS as readonly string[]).includes(c.provider)) return `PAYMENT_PROVIDER="${c.provider}" ist unbekannt (erlaubt: ${KNOWN_PROVIDERS.join(', ')}).`;
  const mode = mollieMode(c.apiKey);
  if (c.apiKey && mode === 'off') return 'MOLLIE_API_KEY hat ein unbekanntes Format (erwartet test_… oder live_…).';
  if (c.provider === 'mollie' && mode === 'off') return 'PAYMENT_PROVIDER=mollie, aber MOLLIE_API_KEY fehlt.';
  // Ein Live-Schlüssel ist immer Echtgeld – auch wenn er nur „liegt“. Ohne geöffnete Sperre (Codeänderung mit Freigabe) kein Start.
  if (mode === 'live' && !realOpen) return 'MOLLIE_API_KEY ist ein Live-Schlüssel, aber die Echtgeld-Sperre im Code ist geschlossen. Bis zum freigegebenen Live-Switch nur einen test_-Schlüssel eintragen.';
  return null;
}

/** Zeigt die App „Testzahlung“? Ja, solange kein Echtgeld fließen kann: Testanbieter oder Mollie mit test_-Schlüssel. */
export function paymentIsTest(provider = config.paymentProvider, key = config.mollie.apiKey) {
  if (provider === 'mollie') return mollieMode(key) !== 'live';
  return provider !== 'stripe'; // 'test' = Testgeld; 'stripe' ist gesperrt (503) und zahlt nie
}

/* ---------- Beträge ---------- */
export type Amount = { currency: 'EUR'; value: string };
export const eur = (cents: number): Amount => {
  if (!Number.isInteger(cents) || cents < 0) throw new Error(`Ungültiger Betrag: ${cents}`);
  return { currency: 'EUR', value: (cents / 100).toFixed(2) };
};
/** Mollie-Betrag → Cent, nur EUR und genau zwei Nachkommastellen (alles andere ist ein Fehler, nie stilles Runden) */
export function cents(a: Amount | { currency: string; value: string }): number {
  if (a.currency !== 'EUR' || !/^\d+\.\d{2}$/.test(a.value)) throw new Error(`Unerwarteter Betrag von Mollie: ${a.value} ${a.currency}`);
  const [e, c] = a.value.split('.');
  return Number(e) * 100 + Number(c);
}

/* ---------- Transport ---------- */
/** path beginnt mit /v2/… (API) oder /oauth2/… (Token-Tausch). token = anderer Bearer (z. B. Zugriffstoken eines Kurierkontos), basic = OAuth-Client-Zugangsdaten */
export type MollieRequest = { method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; path: string; body?: Record<string, unknown>; idempotencyKey?: string; token?: string; basic?: string };
export type MollieResponse = { status: number; json: any };
export type MollieTransport = (req: MollieRequest) => Promise<MollieResponse>;

export class MollieError extends Error {
  status: number; title: string; detail: string; retryable: boolean;
  constructor(status: number, title: string, detail: string, retryable: boolean) {
    super(`Mollie ${status} ${title}: ${detail}`);
    this.status = status; this.title = title; this.detail = detail; this.retryable = retryable;
  }
}

const API = 'https://api.mollie.com';
const httpTransport: MollieTransport = async req => {
  const key = req.token ?? config.mollie.apiKey;
  if (!req.basic && !key) throw new MollieError(0, 'no_key', 'Kein Mollie-Schlüssel gesetzt.', false);
  const headers: Record<string, string> = { authorization: req.basic ? `Basic ${req.basic}` : `Bearer ${key}`, accept: 'application/hal+json' };
  if (req.body) headers['content-type'] = 'application/json';
  if (req.idempotencyKey) headers['idempotency-key'] = req.idempotencyKey;
  let r: Response;
  try { r = await fetch(API + req.path, { method: req.method, headers, body: req.body ? JSON.stringify(req.body) : undefined, signal: AbortSignal.timeout(15000) }); }
  catch (e) { throw new MollieError(0, 'network', (e as Error).message, true); }
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { detail: text.slice(0, 200) }; }
  return { status: r.status, json };
};

let transport: MollieTransport = httpTransport;
/** Nur für Tests, Klicktests und Entwicklung: Attrappe statt echtem Mollie. Im Live-Betrieb abgelehnt. */
export function useMollieTransport(t: MollieTransport | null) {
  if (t && !config.dev) throw new Error('Die Mollie-Attrappe ist im Live-Betrieb nicht erlaubt.');
  transport = t ?? httpTransport;
}

/** Ein Aufruf der Mollie-API. Wirft MollieError (retryable bei Netzfehler, 429 und 5xx). */
export async function mollieCall<T = any>(req: MollieRequest): Promise<T> {
  let r: MollieResponse;
  try { r = await transport(req); }
  catch (e) { throw e instanceof MollieError ? e : new MollieError(0, 'network', (e as Error).message, true); }
  if (r.status >= 200 && r.status < 300) return r.json as T;
  const retryable = r.status === 0 || r.status === 429 || r.status >= 500;
  throw new MollieError(r.status, String(r.json?.title ?? 'Fehler'), String(r.json?.detail ?? ''), retryable);
}

/* ---------- Schnittstellen, die die nächsten Schritte nutzen ----------
 * Nur die Teile der Mollie-API, die BringMove braucht. Jede schreibende Anfrage braucht einen Idempotency-Key,
 * den der Aufrufer aus der eigenen Datenbank ableitet (z. B. „pay:<payments.id>“), damit eine Wiederholung nie doppelt bucht. */
export type MolliePayment = { id: string; status: 'open' | 'pending' | 'authorized' | 'paid' | 'canceled' | 'expired' | 'failed'; amount: Amount; amountRefunded?: Amount; metadata?: Record<string, string>; _links?: { checkout?: { href: string } } };

export const molliePayments = {
  create: (b: { amountCents: number; description: string; redirectUrl: string; webhookUrl: string; metadata: Record<string, string> }, idempotencyKey: string) =>
    mollieCall<MolliePayment>({ method: 'POST', path: '/v2/payments', idempotencyKey, body: { amount: eur(b.amountCents), description: b.description.slice(0, 255), redirectUrl: b.redirectUrl, webhookUrl: b.webhookUrl, metadata: b.metadata } }),
  get: (id: string) => mollieCall<MolliePayment>({ method: 'GET', path: `/v2/payments/${encodeURIComponent(id)}` }),
  /** Verzögerte Weiterleitung (Delayed Routing): erst nach „paid“, Ziel muss verbunden und geprüft sein */
  route: (paymentId: string, b: { amountCents: number; organizationId: string; description: string }, idempotencyKey: string) =>
    mollieCall<{ id: string; amount: Amount }>({ method: 'POST', path: `/v2/payments/${encodeURIComponent(paymentId)}/routes`, idempotencyKey, body: { amount: eur(b.amountCents), description: b.description.slice(0, 255), destination: { type: 'organization', organizationId: b.organizationId } } }),
  /** Erstattung. Zurückgeholt wird beim Kurier nur, wenn im Fall endgültig „Verantwortung Kurier“ entschieden ist (Eigentümer 22.12.2026).
   *  Volle Erstattung mit voller Rückholung: reverseRouting. Sonst (Teilbetrag) routingReversals mit Betrag und Konto des Kuriers. */
  refund: (paymentId: string, b: { amountCents: number; description: string; reverseRouting: boolean; reversal?: { amountCents: number; organizationId: string } }, idempotencyKey: string) =>
    mollieCall<{ id: string; status: string; amount: Amount }>({ method: 'POST', path: `/v2/payments/${encodeURIComponent(paymentId)}/refunds`, idempotencyKey, body: {
      amount: eur(b.amountCents), description: b.description.slice(0, 255),
      ...(b.reverseRouting ? { reverseRouting: true } : b.reversal && b.reversal.amountCents > 0 ? { routingReversals: [{ amount: eur(b.reversal.amountCents), source: { type: 'organization', organizationId: b.reversal.organizationId } }] } : {}) } }),
};

/* ---------- Kurierkonten (Schritt 3): Client Links + OAuth ----------
 * Ablauf: BringMove legt mit einem erweiterten Zugriffstoken (MOLLIE_ACCESS_TOKEN, Recht clients.write) einen Client Link an
 * → Kurier richtet sein Konto bei Mollie ein und erlaubt der BringMove-App den Zugriff → Mollie leitet mit `code` und `state`
 * auf /api/mollie/oauth/callback zurück → Code gegen Zugriffs- und Erneuerungstoken tauschen (OAuth-Client-Zugangsdaten)
 * → Konto-ID und Prüfstand bei Mollie abfragen. Erneuerungstoken nur verschlüsselt speichern. */
export const MOLLIE_SCOPES = 'onboarding.read onboarding.write organizations.read';
export const mollieRedirectUri = () => `${config.publicUrl}/api/mollie/oauth/callback`;

/** Was für die Kurierkonten fehlt (leer = alles da). Fehlt etwas, ist die Einrichtung in der App aus – der Server startet trotzdem. */
export function connectMissing(c = config.mollie): string[] {
  const m: string[] = [];
  if (!/^app_[A-Za-z0-9]{10,}$/.test(c.clientId)) m.push('MOLLIE_CLIENT_ID');
  if (c.clientSecret.length < 16) m.push('MOLLIE_CLIENT_SECRET');
  if (!/^access_[A-Za-z0-9]{10,}$/.test(c.accessToken)) m.push('MOLLIE_ACCESS_TOKEN');
  return m;
}
const clientBasic = () => btoa(`${config.mollie.clientId}:${config.mollie.clientSecret}`);

export type MollieTokens = { access_token: string; refresh_token: string; expires_in: number; scope?: string };
export type MollieOnboarding = { status: 'needs-data' | 'in-review' | 'completed'; canReceivePayments: boolean; canReceiveSettlements: boolean; _links?: { dashboard?: { href: string } } };

export const mollieConnect = {
  /** Neues Mollie-Konto vorausgefüllt anlegen; Antwort enthält den Link, an den BringMove noch client_id, state und scope hängt */
  clientLink: (b: { owner: { email: string; givenName: string; familyName: string; locale: string }; name: string; address: { streetAndNumber: string; postalCode: string; city: string; country: string } }, idempotencyKey: string) =>
    mollieCall<{ id: string; _links: { clientLink: { href: string } } }>({ method: 'POST', path: '/v2/client-links', token: config.mollie.accessToken, idempotencyKey, body: b }),
  exchangeCode: (code: string) =>
    mollieCall<MollieTokens>({ method: 'POST', path: '/oauth2/tokens', basic: clientBasic(), body: { grant_type: 'authorization_code', code, redirect_uri: mollieRedirectUri() } }),
  refresh: (refreshToken: string) =>
    mollieCall<MollieTokens>({ method: 'POST', path: '/oauth2/tokens', basic: clientBasic(), body: { grant_type: 'refresh_token', refresh_token: refreshToken, redirect_uri: mollieRedirectUri() } }),
  organization: (accessToken: string) => mollieCall<{ id: string; name?: string }>({ method: 'GET', path: '/v2/organizations/me', token: accessToken }),
  onboarding: (accessToken: string) => mollieCall<MollieOnboarding>({ method: 'GET', path: '/v2/onboarding/me', token: accessToken }),
};
