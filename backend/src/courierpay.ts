/* Auszahlungskonto der Kuriere bei Mollie (Eigentümer 22.12.2026, Entscheidung 4):
 * Sobald Mollie der Zahlungsanbieter ist, darf niemand ein Angebot abgeben, eine Direktbuchung annehmen oder ein
 * Festpreis-Angebot veröffentlichen, ohne ein fertig geprüftes Mollie-Konto zu haben. Grund: Mollie leitet Geld nur an
 * verbundene und geprüfte Konten weiter; ohne Konto stünde nach der Übergabe Geld beim Marktplatz fest.
 * Ob Privatpersonen ohne Gewerbe ein Mollie-Konto bekommen, klärt der Eigentümer mit Mollie. Bis dahin gilt die Regel für alle.
 *
 * Mit dem Testanbieter (heute im Live-Betrieb) gilt die Sperre nicht: dort wird kein Geld weitergeleitet.
 * Das Konto selbst (Client Links / OAuth, Tabelle mollie_accounts) wird in Schritt 3 eingerichtet.
 * Bei Unternehmen zählt das Konto des Firmenkontos (Vertragspartner); Teamfahrer geben keine Angebote ab. */
import { config } from './config.ts';
import { one } from './db.ts';
import { fail } from './domain.ts';

export const payoutAccountRequired = () => config.paymentProvider === 'mollie';

export function payoutAccountState(uid: string): { required: boolean; ready: boolean; status: string; viaCompany?: boolean } {
  // Teamfahrer: das Geld geht an das Mollie-Konto des Unternehmens, sie brauchen kein eigenes
  if (one(`SELECT 1 FROM drivers WHERE user_id = ? AND account_type = 'employee'`, uid)) return { required: false, ready: true, status: 'company', viaCompany: true };
  const required = payoutAccountRequired();
  const a = one('SELECT onboarding_status, can_receive FROM mollie_accounts WHERE user_id = ?', uid);
  const status = String(a?.onboarding_status ?? 'none');
  return { required, ready: !!a && status === 'completed' && a.can_receive === 1, status };
}

/** Für Angebot, Direktbuchung annehmen und Festpreis-Angebot: 409, wenn ein Konto nötig ist und noch fehlt */
export function assertPayoutAccount(uid: string) {
  const s = payoutAccountState(uid);
  if (!s.required || s.ready) return;
  fail(409, 'payout_account_required', s.status === 'none'
    ? 'Richte zuerst dein Auszahlungskonto bei Mollie ein. Ohne fertiges Konto kannst du im Moment keine Angebote abgeben.'
    : 'Dein Auszahlungskonto bei Mollie ist noch nicht fertig geprüft. Sobald Mollie es freigibt, kannst du Angebote abgeben.');
}
