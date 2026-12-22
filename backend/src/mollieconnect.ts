/* Mollie-Konten für Kuriere und Transportunternehmen (Schritt 3 des Mollie-Plans, Eigentümer 22.12.2026).
 *
 * Wer ein Konto braucht:
 *   - Kurier (account_type 'individual'): eigenes Mollie-Konto auf seinen Namen.
 *   - Transportunternehmen (account_type 'company'): Mollie-Konto auf die Firma (Name und Anschrift aus `companies`).
 *     Das Geld für alle Fahrten des Teams geht an dieses Firmenkonto.
 *   - Teamfahrer (account_type 'employee'): kein eigenes Konto, keine Einrichtung (403 wie bei Auszahlungen).
 * Ob Mollie Privatpersonen ohne Gewerbe aufnimmt, klärt der Eigentümer mit Mollie – BringMove sagt das ehrlich vorher.
 *
 * Ablauf: Kurier tippt „Auszahlungskonto bei Mollie einrichten“ → BringMove legt einen Client Link an (vorausgefüllt)
 * → Kurier richtet das Konto bei Mollie ein und erlaubt BringMove den Zugriff → Rücksprung auf /api/mollie/oauth/callback
 * mit `code` + `state` → Tokens tauschen, Konto-ID und Prüfstand holen → zurück in die App (/app/driver/payout-account).
 * Danach prüft der Job `mollie.accounts` den Stand bei Mollie, bis die Prüfung fertig ist (und danach täglich).
 *
 * Sicherheit: `state` ist ein Zufallswert, gespeichert wird nur sein SHA-256 (einmal verwendbar, 24 h gültig).
 * Zugriffs- und Erneuerungstoken nur verschlüsselt (encrypt aus payouts.ts), nie in Logs, Antworten oder der Datenauskunft.
 * Eingeschaltet nur mit PAYMENT_PROVIDER=mollie und vollständigen Mollie-Zugangsdaten (connectMissing) – sonst 503.
 * Die alten IBAN-/SEPA-Wege für Kuriere sind gesperrt, solange Mollie aktiv ist (payoutAccountRequired, app.ts). */
import type { FastifyInstance } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { all, one, run, now } from './db.ts';
import { fail, str } from './domain.ts';
import { requireAuth } from './auth.ts';
import { requireVerifiedContact } from './terms.ts';
import { throttle } from './ratelimit.ts';
import { notify } from './messaging.ts';
import { encrypt, decrypt } from './payouts.ts';
import { connectMissing, mollieConnect, mollieMode, MOLLIE_SCOPES, mollieRedirectUri, MollieError, type MollieOnboarding } from './mollie.ts';
import { payoutAccountRequired, payoutAccountState } from './courierpay.ts';

export const onboardingEnabled = () => config.paymentProvider === 'mollie' && connectMissing().length === 0;
const STATE_TTL = 24 * 60 * 60 * 1000;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const appTarget = (result: string) => `${config.publicUrl}/app/driver/payout-account?mollie=${result}`;

type Kind = 'individual' | 'company';
function accountKind(uid: string): Kind {
  const d = one('SELECT account_type FROM drivers WHERE user_id = ?', uid);
  if (!d) fail(403, 'forbidden', 'Nur für Kuriere und Transportunternehmen.');
  if (d!.account_type === 'employee') fail(403, 'employee', 'Du fährst für ein Unternehmen – ausgezahlt wird an das Mollie-Konto deines Unternehmens. Du brauchst kein eigenes Konto.');
  return d!.account_type === 'company' ? 'company' : 'individual';
}

/** Für App (me.driver.payoutAccount und GET /api/driver/mollie): Stand ohne Tokens oder Konto-ID */
export function mollieAccountOut(uid: string) {
  const s = payoutAccountState(uid);
  const a = one('SELECT onboarding_status, dashboard_url, checked_at FROM mollie_accounts WHERE user_id = ?', uid);
  return { ...s, enabled: onboardingEnabled(), needsData: a?.onboarding_status === 'needs-data', dashboardUrl: a?.onboarding_status === 'needs-data' ? (a.dashboard_url ?? null) : null, checkedAt: a?.checked_at ?? null };
}

/** Prüfstand von Mollie in die Tabelle übernehmen (completed + Auszahlung möglich = bereit für Weiterleitungen) */
function applyOnboarding(uid: string, o: MollieOnboarding) {
  const before = one('SELECT onboarding_status, can_receive FROM mollie_accounts WHERE user_id = ?', uid);
  const status = ['needs-data', 'in-review', 'completed'].includes(o.status) ? o.status : 'in-review';
  const canReceive = status === 'completed' && o.canReceiveSettlements === true ? 1 : 0;
  run('UPDATE mollie_accounts SET onboarding_status = ?, can_receive = ?, dashboard_url = ?, checked_at = ?, updated_at = ? WHERE user_id = ?',
    status, canReceive, o._links?.dashboard?.href ?? null, now(), now(), uid);
  if (canReceive && !(before?.can_receive === 1)) notify(uid, { type: 'payout_account_ready', title: 'Auszahlungskonto bereit', body: 'Mollie hat dein Konto geprüft. Du kannst jetzt Angebote abgeben.', link: { screen: 'driver/earnings' }, important: true });
}

/** Gültiger Zugriffstoken (erneuert ihn bei Bedarf mit dem Erneuerungstoken) */
async function accessTokenFor(uid: string): Promise<string | null> {
  const a = one('SELECT access_token_enc, refresh_token_enc, token_expires_at FROM mollie_accounts WHERE user_id = ?', uid);
  if (!a?.refresh_token_enc) return null;
  if (a.access_token_enc && (a.token_expires_at ?? 0) > now() + 60_000) return decrypt(a.access_token_enc as string);
  const t = await mollieConnect.refresh(decrypt(a.refresh_token_enc as string));
  run('UPDATE mollie_accounts SET access_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?, updated_at = ? WHERE user_id = ?',
    encrypt(t.access_token), encrypt(t.refresh_token), now() + t.expires_in * 1000, now(), uid);
  return t.access_token;
}

/** Stand eines Kontos bei Mollie abfragen; false = kein verbundenes Konto */
export async function refreshAccount(uid: string): Promise<boolean> {
  const token = await accessTokenFor(uid);
  if (!token) return false;
  applyOnboarding(uid, await mollieConnect.onboarding(token));
  return true;
}

/** Job: offene Prüfungen alle 30 Minuten, fertige Konten einmal am Tag nachsehen. Fehler einzelner Konten halten die anderen nicht auf. */
export async function refreshAccounts() {
  if (!onboardingEnabled()) return { checked: 0, errors: 0 };
  const rows = all(`SELECT user_id FROM mollie_accounts WHERE refresh_token_enc IS NOT NULL AND (
      (onboarding_status != 'completed' AND COALESCE(checked_at, 0) < ?) OR (onboarding_status = 'completed' AND COALESCE(checked_at, 0) < ?))
    ORDER BY COALESCE(checked_at, 0) LIMIT 50`, now() - 30 * 60_000, now() - 24 * 60 * 60_000);
  let checked = 0, errors = 0;
  for (const r of rows) {
    try { if (await refreshAccount(r.user_id as string)) checked++; }
    catch (e) { errors++; run('UPDATE mollie_accounts SET checked_at = ? WHERE user_id = ?', now(), r.user_id); if (!process.env.NODE_TEST_CONTEXT) console.error('Mollie-Konto prüfen fehlgeschlagen:', (e as Error).message); }
  }
  return { checked, errors };
}

export function registerMollieConnectRoutes(app: FastifyInstance) {
  app.get('/api/driver/mollie', async req => { const a = requireAuth(req, 'driver'); return mollieAccountOut(a.userId); });

  /** Client Link anlegen → Adresse, an die die App den Kurier schickt */
  app.post('/api/driver/mollie/link', async req => {
    const a = requireAuth(req, 'driver');
    const kind = accountKind(a.userId);
    requireVerifiedContact(a.userId, 'ein Auszahlungskonto einzurichten');
    if (!onboardingEnabled()) fail(503, 'mollie_unavailable', 'Die Einrichtung des Auszahlungskontos ist noch nicht freigeschaltet.');
    if (payoutAccountState(a.userId).ready) fail(409, 'already_ready', 'Dein Auszahlungskonto bei Mollie ist schon eingerichtet.');
    throttle(`mollie-link:${a.userId}`, 5, 24 * 60 * 60 * 1000, 'Du hast heute schon mehrere Einrichtungslinks erstellt. Bitte versuche es morgen erneut oder schreib unserem Support.');
    const u = one('SELECT email, first_name, last_name FROM users WHERE id = ?', a.userId)!;
    const b = (req.body ?? {}) as Record<string, any>;
    let name: string, address: { streetAndNumber: string; postalCode: string; city: string; country: string };
    if (kind === 'company') {
      const c = one('SELECT name, street, zip, city FROM companies WHERE user_id = ?', a.userId);
      if (!c?.name || !c.street || !c.zip || !c.city) fail(409, 'company_incomplete', 'Bitte ergänze zuerst Name und Anschrift deines Unternehmens im Profil.');
      name = c!.name as string; address = { streetAndNumber: c!.street as string, postalCode: c!.zip as string, city: c!.city as string, country: 'DE' };
    } else {
      const zip = str(b, 'zip', { min: 5, max: 5 });
      if (!/^\d{5}$/.test(zip)) fail(400, 'zip', 'Bitte gib eine gültige Postleitzahl an.');
      name = `${u.first_name} ${u.last_name}`.trim();
      address = { streetAndNumber: str(b, 'street', { min: 3, max: 120 }), postalCode: zip, city: str(b, 'city', { min: 2, max: 80 }), country: 'DE' };
    }
    const state = randomBytes(24).toString('base64url');
    const res = await mollieConnect.clientLink({ owner: { email: u.email as string, givenName: u.first_name as string, familyName: u.last_name as string, locale: 'de_DE' }, name, address }, `cl:${a.userId}:${hash(state).slice(0, 16)}`);
    run(`INSERT INTO mollie_accounts (user_id, client_link_id, state_hash, onboarding_status, can_receive, test, created_at, updated_at) VALUES (?,?,?,'link_created',0,?,?,?)
         ON CONFLICT(user_id) DO UPDATE SET client_link_id = excluded.client_link_id, state_hash = excluded.state_hash, updated_at = excluded.updated_at,
           onboarding_status = CASE WHEN mollie_accounts.organization_id IS NULL THEN 'link_created' ELSE mollie_accounts.onboarding_status END`,
      a.userId, res.id, hash(state), mollieMode() === 'live' ? 0 : 1, now(), now());
    const url = new URL(res._links.clientLink.href);
    url.searchParams.set('client_id', config.mollie.clientId);
    url.searchParams.set('state', state);
    url.searchParams.set('scope', MOLLIE_SCOPES);
    url.searchParams.set('redirect_uri', mollieRedirectUri());
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('approval_prompt', 'force');
    return { url: url.toString() };
  });

  /** Kurier fragt den Stand selbst nach („Stand aktualisieren“) */
  app.post('/api/driver/mollie/refresh', async req => {
    const a = requireAuth(req, 'driver'); accountKind(a.userId);
    if (!onboardingEnabled()) fail(503, 'mollie_unavailable', 'Die Einrichtung des Auszahlungskontos ist noch nicht freigeschaltet.');
    throttle(`mollie-refresh:${a.userId}`, 20, 60 * 60 * 1000);
    try { await refreshAccount(a.userId); }
    catch (e) { if (e instanceof MollieError) fail(502, 'mollie_error', 'Mollie ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.'); throw e; }
    return mollieAccountOut(a.userId);
  });

  /** Rücksprung von Mollie (ohne Anmeldung – zugeordnet wird nur über den einmaligen state) */
  app.get('/api/mollie/oauth/callback', async (req, reply) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const state = String(q.state ?? '');
    const row = state ? one('SELECT * FROM mollie_accounts WHERE state_hash = ?', hash(state)) : null;
    if (!row || now() - (row.updated_at as number) > STATE_TTL) return reply.redirect(appTarget('abgelaufen'));
    run('UPDATE mollie_accounts SET state_hash = NULL, updated_at = ? WHERE user_id = ?', now(), row.user_id); // einmal verwendbar
    if (q.error || !q.code) return reply.redirect(appTarget('abgebrochen'));
    try {
      const t = await mollieConnect.exchangeCode(String(q.code));
      const org = await mollieConnect.organization(t.access_token);
      const other = one('SELECT user_id FROM mollie_accounts WHERE organization_id = ? AND user_id != ?', org.id, row.user_id);
      if (other) return reply.redirect(appTarget('vergeben')); // ein Mollie-Konto gehört genau einem BringMove-Konto
      if (row.organization_id && row.organization_id !== org.id) return reply.redirect(appTarget('anderes-konto'));
      run('UPDATE mollie_accounts SET organization_id = ?, access_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?, updated_at = ? WHERE user_id = ?',
        org.id, encrypt(t.access_token), encrypt(t.refresh_token), now() + t.expires_in * 1000, now(), row.user_id);
      applyOnboarding(row.user_id as string, await mollieConnect.onboarding(t.access_token));
      return reply.redirect(appTarget('ok'));
    } catch (e) {
      if (!process.env.NODE_TEST_CONTEXT) console.error('Mollie-Rücksprung fehlgeschlagen:', (e as Error).message);
      return reply.redirect(appTarget('fehler'));
    }
  });
}

/** Alte Auszahlungswege (IBAN bei BringMove, SEPA-Auszahlung beantragen) – gesperrt, solange Mollie aktiv ist */
export function assertLegacyPayouts() {
  if (payoutAccountRequired()) fail(409, 'mollie_active', 'Auszahlungen laufen über dein Mollie-Konto. Dein Bankkonto hinterlegst du direkt bei Mollie.');
}
