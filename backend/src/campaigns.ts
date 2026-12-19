/* Werbe-Auswertung für die Konsole (#/campaigns, Recht stats.read).
 *
 * Grundlage sind die Kampagnen-Parameter (utm_*), mit denen jemand auf die Website kam und sich auf die
 * Warteliste eingetragen hat. Gezählt wird anonym in `waitlist_signups` (keine E-Mail, kein Name, keine PLZ),
 * damit die Zahlen stimmen, auch wenn Einträge später gelöscht werden (Abmeldung, Löschfristen).
 * Werbeausgaben trägt der Inhaber selbst ein (`ad_spend`) – daraus ergeben sich die Kosten pro Eintrag.
 * Besuche/Klicks zählen wir nicht (kein Tracking) – die zeigt die Werbeplattform selbst. */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, type Row } from './db.ts';
import { fail, str, berlinDate, addDays } from './domain.ts';
import { requireStaff, audit } from './staff.ts';
import { normalizeSource, normalizeTag, DIRECT } from './utm.ts';

/** Werbeplan: Kosten pro Eintrag bis 3 € gut, über 5 € anderes Video/anderen Text testen */
export const GOOD_CENTS = 300, BAD_CENTS = 500;
export const PERIODS = [7, 14, 30, 0]; // 0 = alles

/** beim Eintragen auf die Warteliste (nur neue Einträge) */
export function recordSignup(wid: string, role: string, utm: Record<string, unknown>, inArea: boolean, t = now()) {
  run('INSERT OR IGNORE INTO waitlist_signups (id, role, source, medium, campaign, content, in_area, created_at) VALUES (?,?,?,?,?,?,?,?)',
    wid, role, normalizeSource(utm.source), normalizeTag(utm.medium), normalizeTag(utm.campaign), normalizeTag(utm.content), inArea ? 1 : 0, t);
}
/** beim Klick auf den Bestätigungslink */
export function recordConfirm(wid: string, t = now()) {
  run('UPDATE waitlist_signups SET confirmed_at = COALESCE(confirmed_at, ?) WHERE id = ?', t, wid);
}

type Bucket = { signups: number; confirmed: number; customers: number; drivers: number; companies: number; market: number; providers: number; shops: number; inArea: number; spendCents: number };
const empty = (): Bucket => ({ signups: 0, confirmed: 0, customers: 0, drivers: 0, companies: 0, market: 0, providers: 0, shops: 0, inArea: 0, spendCents: 0 });
const per = (cents: number, n: number) => cents > 0 && n > 0 ? Math.round(cents / n) : null;
/** Einschätzung nach dem Werbeplan */
export function verdict(b: Bucket) {
  if (b.spendCents <= 0) return null;
  if (!b.signups) return { tone: 'red', text: 'Noch keine Einträge für das Geld' };
  const c = b.spendCents / b.signups;
  if (c <= GOOD_CENTS) return { tone: 'green', text: 'Gut – weiterlaufen lassen' };
  if (c <= BAD_CENTS) return { tone: 'orange', text: 'Geht so – beobachten' };
  return { tone: 'red', text: 'Zu teuer – anderes Video oder anderen Text testen' };
}
const out = (b: Bucket) => ({ ...b, costPerSignupCents: per(b.spendCents, b.signups), costPerConfirmedCents: per(b.spendCents, b.confirmed), verdict: verdict(b) });

export function campaignStats(days: number, t = now()) {
  const today = berlinDate(t);
  const fromDay = days > 0 ? addDays(today, -(days - 1)) : '0000-00-00';
  const rows = all('SELECT role, source, campaign, in_area, created_at, confirmed_at FROM waitlist_signups WHERE created_at >= ? ORDER BY created_at',
    days > 0 ? t - (days + 1) * 86_400_000 : 0).map(r => ({ ...r, day: berlinDate(r.created_at) }) as Row & { day: string }).filter(r => r.day >= fromDay);
  const spend = all('SELECT * FROM ad_spend WHERE day >= ? AND day <= ? ORDER BY day DESC, created_at DESC', fromDay, today);

  const sources = new Map<string, Bucket>(), camps = new Map<string, Bucket & { source: string; campaign: string | null }>(), total = empty();
  const src = (k: string) => { let b = sources.get(k); if (!b) sources.set(k, b = empty()); return b; };
  const camp = (s: string, c: string | null) => { const k = s + '|' + (c ?? ''); let b = camps.get(k); if (!b) camps.set(k, b = { ...empty(), source: s, campaign: c }); return b; };
  for (const r of rows) for (const b of [total, src(r.source), camp(r.source, r.campaign)]) {
    b.signups++; if (r.confirmed_at) b.confirmed++; if (r.role === 'customer') b.customers++; else if (r.role === 'company') b.companies++; else if (r.role === 'market') b.market++; else if (r.role === 'provider') b.providers++; else if (r.role === 'shop') b.shops++; else b.drivers++; if (r.in_area) b.inArea++;
  }
  for (const s of spend) for (const b of [total, src(s.source), camp(s.source, s.campaign)]) b.spendCents += s.cents;

  // Verlauf je Tag (höchstens 30 Tage)
  const span = days > 0 ? days : Math.min(30, rows.length ? Math.max(1, Math.round((Date.parse(today) - Date.parse(rows[0].day)) / 86_400_000) + 1) : 7);
  const daily = Array.from({ length: span }, (_, i) => addDays(today, -(span - 1 - i))).map(day => {
    const bySource: Record<string, number> = {};
    for (const r of rows) if (r.day === day) bySource[r.source] = (bySource[r.source] ?? 0) + 1;
    return { day, total: Object.values(bySource).reduce((a, b) => a + b, 0), bySource };
  });
  const order = (a: Bucket, b: Bucket) => b.signups - a.signups || b.spendCents - a.spendCents;
  return {
    days, from: days > 0 ? fromDay : (rows[0]?.day ?? today), to: today,
    total: out(total),
    sources: [...sources.entries()].sort((a, b) => order(a[1], b[1])).map(([source, b]) => ({ source, direct: source === DIRECT, ...out(b) })),
    campaigns: [...camps.values()].sort(order).map(b => ({ ...out(b), source: b.source, campaign: b.campaign })),
    daily,
    spend: spend.map(s => ({ id: s.id, source: s.source, campaign: s.campaign, day: s.day, cents: s.cents, note: s.note })),
    thresholds: { goodCents: GOOD_CENTS, badCents: BAD_CENTS },
  };
}

export function registerCampaigns(app: FastifyInstance) {
  app.get('/api/staff/campaigns', async req => {
    requireStaff(req, 'stats.read');
    const d = Number((req.query as Record<string, string>).days ?? 7);
    return campaignStats(PERIODS.includes(d) ? d : 7);
  });
  /** Werbeausgabe eintragen: { source, campaign?, day: 'YYYY-MM-DD', euros, note? } */
  app.post('/api/staff/campaigns/spend', async req => {
    const s = requireStaff(req, 'stats.read');
    const b = (req.body ?? {}) as Record<string, any>;
    const source = normalizeSource(str(b, 'source', { max: 40 }));
    if (source === DIRECT) fail(400, 'source', 'Bitte gib die Plattform an (z. B. instagram).');
    const campaign = normalizeTag(b.campaign);
    const day = str(b, 'day', { max: 10 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || day > berlinDate()) fail(400, 'day', 'Bitte gib ein gültiges Datum an (nicht in der Zukunft).');
    const euros = typeof b.euros === 'number' ? b.euros : Number(String(b.euros ?? '').replace(',', '.'));
    if (!Number.isFinite(euros) || euros <= 0 || euros > 10_000) fail(400, 'euros', 'Bitte gib einen Betrag zwischen 0,01 € und 10.000 € an.');
    const note = str(b, 'note', { optional: true, max: 120 }) || null;
    const sid = id('ad'), cents = Math.round(euros * 100);
    run('INSERT INTO ad_spend (id, source, campaign, day, cents, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', sid, source, campaign, day, cents, note, s.userId, now());
    audit(s, 'Werbeausgabe eingetragen', sid, `${source}${campaign ? ' / ' + campaign : ''}, ${day}, ${(cents / 100).toFixed(2)} €`);
    return { ok: true, id: sid };
  });
  app.delete('/api/staff/campaigns/spend/:sid', async req => {
    const s = requireStaff(req, 'stats.read');
    const sid = ((req.params ?? {}) as Record<string, string>).sid;
    const r = one('SELECT * FROM ad_spend WHERE id = ?', sid) ?? fail(404, 'not_found', 'Eintrag nicht gefunden.');
    run('DELETE FROM ad_spend WHERE id = ?', sid);
    audit(s, 'Werbeausgabe gelöscht', sid, `${r!.source}, ${r!.day}, ${(r!.cents / 100).toFixed(2)} €`);
    return { ok: true };
  });
}
