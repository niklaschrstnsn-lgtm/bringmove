/* „Mit Google anmelden“ (Web-App, Google Identity Services).
 * Die App bekommt von Google ein ID-Token („credential“) und schickt es an POST /api/auth/google.
 * Wir prüfen es bei Google (tokeninfo) – Empfänger muss unsere Client-ID sein, E-Mail bestätigt.
 * Ohne GOOGLE_CLIENT_ID ist die Funktion aus (die App blendet den Knopf dann aus). */
import { config } from './config.ts';
import { fail } from './domain.ts';

export type GoogleUser = { sub: string; email: string; firstName: string; lastName: string };
export const googleEnabled = () => !!config.googleClientId;

export async function verifyGoogleToken(credential: unknown): Promise<GoogleUser> {
  if (!googleEnabled()) fail(404, 'google_off', 'Die Anmeldung mit Google ist nicht eingerichtet.');
  if (typeof credential !== 'string' || credential.length < 20 || credential.length > 5000) fail(400, 'google_token', 'Anmeldung mit Google fehlgeschlagen. Bitte versuche es erneut.');
  let t: Record<string, any>;
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential as string));
    if (!r.ok) fail(401, 'google_token', 'Anmeldung mit Google fehlgeschlagen. Bitte versuche es erneut.');
    t = await r.json() as Record<string, any>;
  } catch (e) {
    if ((e as any)?.status) throw e;
    fail(502, 'google_unreachable', 'Google ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.');
  }
  const ok = t!.aud === config.googleClientId && ['accounts.google.com', 'https://accounts.google.com'].includes(t!.iss)
    && (t!.email_verified === true || t!.email_verified === 'true') && Number(t!.exp) * 1000 > Date.now() && t!.sub && t!.email;
  if (!ok) fail(401, 'google_token', 'Anmeldung mit Google fehlgeschlagen. Bitte versuche es erneut.');
  return { sub: String(t!.sub), email: String(t!.email).toLowerCase(), firstName: String(t!.given_name ?? '').slice(0, 60), lastName: String(t!.family_name ?? '').slice(0, 60) };
}
