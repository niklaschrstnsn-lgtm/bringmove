/* Identitätsprüfung der Kuriere – austauschbarer Prüfdienst (vorbereitet, Eigentümer 21.12.2026).
 *  - 'manual' (Standard): Fotos liegen im geschützten Ordner (PRIVATE_DIR), das Team prüft in der Konsole.
 *  - externer Dienst (z. B. Video- oder Foto-Ident): Der Dienst nimmt die Unterlagen selbst entgegen, BringMove speichert nur das
 *    Ergebnis. Dafür hier einen Anbieter mit start() ergänzen und in PROVIDERS eintragen. Braucht vorher: Vertrag zur
 *    Auftragsverarbeitung, Ergänzung der Datenschutzerklärung, Schlüssel nur als Umgebungsvariable.
 * Ein eingestellter, aber nicht angeschlossener Dienst lehnt ab (503) – nie stillschweigend „geprüft“. */
import { config } from './config.ts';
import { fail } from './domain.ts';

export type KycProvider = {
  name: string;
  /** Müssen Ausweis- und Selfie-Fotos bei BringMove hochgeladen werden? */
  needsUploads: boolean;
  /** Unterlagen einreichen: sofort bestätigt (nur Demo/Test) oder in Prüfung; externe Dienste liefern den Link zur Prüfung */
  start(uid: string): { status: 'verified' | 'pending'; url?: string };
};
const manual: KycProvider = { name: 'manual', needsUploads: true, start: () => ({ status: config.autoApproveDrivers ? 'verified' : 'pending' }) };
const PROVIDERS: Record<string, KycProvider> = { manual };
export function kycProvider(): KycProvider {
  return PROVIDERS[config.kycProvider] ?? { name: config.kycProvider, needsUploads: false, start: () => fail(503, 'kyc_unavailable', 'Die Ausweisprüfung ist gerade nicht verfügbar. Bitte versuche es später erneut.') };
}

/** Prüfstand je Unterlage: 'missing' (nicht eingereicht), 'checking', 'ok', 'rejected', 'due' (neues Selfie nötig); null = nicht nötig (ohne Auto) */
export type CheckState = 'missing' | 'checking' | 'ok' | 'rejected' | 'due';
export function driverChecks(d: Record<string, any>): { id: CheckState; selfie: CheckState; vehicle: CheckState | null } {
  const v = d.verification as string;
  const base: CheckState = v === 'incomplete' ? 'missing' : v === 'pending' ? 'checking' : v === 'rejected' ? 'rejected' : 'ok'; // verified, suspended
  const selfie: CheckState = base !== 'ok' ? base : d.selfie_status === 'ok' ? 'ok' : d.selfie_status === 'checking' ? 'checking' : 'due';
  const car = d.account_type === 'company' || String(d.modes ?? 'car').split(',').includes('car');
  return { id: base, selfie, vehicle: car ? base : null };
}
