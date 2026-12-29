/* Bereiche in der Konsole ein- und ausschalten (Wunsch Eigentümer 25.12.2026), ohne Render und ohne Deploy.
 *  - Nur der Inhaber (Recht system.manage), jede Änderung steht im Audit-Protokoll. Daten werden dabei nie gelöscht.
 *  - Solange hier nichts gewählt wurde, gilt der Wert vom Server (GROUPS, LOCAL, MARKET, ADS, NEARBY, SERVICES). Danach gilt die Wahl aus der Konsole.
 *  - Steht auf dem Server ausdrücklich „off“, bleibt der Bereich aus und lässt sich hier nicht einschalten (Notbremse).
 *  - Alle Stellen lesen config.<schlüssel> erst bei der Anfrage, deshalb wirkt eine Änderung sofort. */
import type { FastifyInstance } from 'fastify';
import { config } from './config.ts';
import { all, now, run } from './db.ts';
import { fail } from './domain.ts';
import { audit, requireStaff } from './staff.ts';

type Key = 'groups' | 'local' | 'market' | 'ads' | 'nearby' | 'services';
const SWITCHES: { key: Key; env: string; label: string; text: string; onText: string; offText: string }[] = [
  { key: 'groups', env: 'GROUPS', label: 'Community', text: 'Gruppen, Beiträge und private Nachrichten für Kunden und Kuriere.',
    onText: 'Alle Kunden und Kuriere mit Zugang zur App sehen dann Gruppen, Beiträge und private Nachrichten.',
    offText: 'Niemand sieht dann noch Gruppen und Beiträge. Es wird nichts gelöscht, beim Einschalten ist alles wieder da.' },
  { key: 'local', env: 'LOCAL', label: 'Webseiten für Geschäfte', text: 'Eigene Seiten der Geschäfte und ihr Zugang unter laden.bringmove.de.',
    onText: 'Geschäfte können sich dann registrieren, und freigegebene Seiten sind öffentlich.',
    offText: 'Alle Seiten der Geschäfte sind dann nicht mehr erreichbar, und Geschäfte ohne Zugangscode kommen nicht mehr hinein. Es wird nichts gelöscht.' },
  { key: 'market', env: 'MARKET', label: 'Marktplatz', text: 'Gebrauchtes verkaufen, verschenken und suchen, mit Chat und Transport vom Verkäufer.',
    onText: 'Alle Kunden und Kuriere mit Zugang zur App können dann Artikel einstellen, suchen und Verkäufern schreiben. Schau bitte jeden Tag in der Konsole unter „Marktplatz“ nach Meldungen und Inseraten in Prüfung.',
    offText: 'Niemand sieht dann noch Inserate, und neue lassen sich nicht einstellen. Laufende Käufe und Chats bleiben erreichbar. Es wird nichts gelöscht, beim Einschalten ist alles wieder da.' },
  { key: 'ads', env: 'ADS', label: 'Werbung von Geschäften', text: 'Bezahlte Anzeigen auf der Startseite der Kunden und in der Community.',
    onText: 'Geschäfte mit freigegebener Webseite können dann Anzeigen bestellen. Du gibst jede einzeln frei und bestätigst den Geldeingang unter „Marktplatz“ → „Anzeigen“.',
    offText: 'Laufende Anzeigen sind dann nicht mehr zu sehen, und neue lassen sich nicht bestellen. Bezahlte Laufzeit geht dabei weiter. Es wird nichts gelöscht.' },
  { key: 'nearby', env: 'NEARBY', label: 'In deiner Nähe', text: 'Liste auf der Startseite der Kunden: neue Inserate, Beiträge und Geschäfte aus der Umgebung, sortiert nach festen Regeln.',
    onText: 'Alle Kunden sehen dann die Liste auf ihrer Startseite. Darin steht nur, was in den eingeschalteten Bereichen wirklich eingestellt wurde.',
    offText: 'Die Liste verschwindet von der Startseite. Die Bereiche selbst ändern sich nicht.' },
  { key: 'services', env: 'SERVICES', label: 'Helfer & Handwerker', text: 'Möbelaufbau, Tragehilfe und Gartenhilfe: Kunden fragen an, geprüfte Kurierkonten nennen ihren Preis.',
    onText: 'Kunden können dann Hilfe anfragen, und Kuriere können sich als Helfer eintragen und Angebote abgeben. Bitte erst einschalten, wenn Handwerkskammer und Anwalt die Liste der Arbeiten bestätigt haben und es ein paar Helfer gibt.',
    offText: 'Niemand kann dann noch Hilfe anfragen oder anbieten. Schon gebuchte Arbeiten laufen zu Ende. Es wird nichts gelöscht.' },
];
const server: Record<Key, boolean> = { groups: config.groups, local: config.local, market: config.market, ads: config.ads, nearby: config.nearby, services: config.services }; // Werte vom Server beim Start
const locked = (env: string) => process.env[env] === 'off';
const saved = () => new Map(all('SELECT * FROM feature_switches').map(r => [r.key as string, r]));

/** Beim Start: gespeicherte Wahl übernehmen */
export function loadSwitches() {
  const rows = saved();
  for (const s of SWITCHES) { const r = rows.get(s.key); if (r && !locked(s.env)) config[s.key] = !!r.enabled; }
}
function list() {
  const rows = saved();
  return SWITCHES.map(({ key, env, ...s }) => { const r = rows.get(key); return { key, ...s, on: config[key], server: server[key], locked: locked(env), changedAt: r?.updated_at ?? null, changedBy: r?.updated_by ?? null }; });
}

export function registerSwitchRoutes(app: FastifyInstance) {
  app.get('/api/staff/switches', async req => { requireStaff(req, 'system.manage'); return list(); });
  app.post('/api/staff/switches/:key', async req => {
    const staff = requireStaff(req, 'system.manage'), key = (req.params as { key: string }).key, on = (req.body as { on?: unknown } | null)?.on;
    const s = SWITCHES.find(x => x.key === key) ?? fail(404, 'not_found', 'Diesen Schalter gibt es nicht.');
    if (typeof on !== 'boolean') fail(400, 'validation', 'Bitte wähle „ein“ oder „aus“.');
    if (locked(s!.env)) fail(409, 'locked', `„${s!.label}“ ist auf dem Server fest ausgeschaltet.`);
    run('INSERT INTO feature_switches (key, enabled, updated_at, updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at, updated_by = excluded.updated_by', s!.key, on ? 1 : 0, now(), staff.label);
    config[s!.key] = on as boolean;
    audit(staff, on ? 'Bereich eingeschaltet' : 'Bereich ausgeschaltet', s!.key, s!.label);
    return list();
  });
}
