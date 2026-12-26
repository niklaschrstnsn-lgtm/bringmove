/* BringMove Local: kostenlose Webseite für Geschäfte aller Branchen, selbst gebaut im Editor der App (app/src/app/local).
 *
 * Eigener Bereich neben den Läden in der App: Die Tarife (shopplans.ts), Artikel, Reservierungen usw. bleiben davon unberührt.
 * Eine Seite hat einen Entwurf (draft, speichert von allein) und eine veröffentlichte Fassung (live). Online geht etwas nur, wenn der Inhaber es
 * ausdrücklich bestätigt. Beim ersten Mal und wenn sich Name, Adresse, Kontakt oder Impressum ändern, prüft das Team zuerst (review);
 * bis dahin bleibt die alte Fassung online. Farben, Texte und Bilder kann der Inhaber danach ohne Prüfung ändern.
 * Öffentlich: /geschaefte/<name-ort>, /geschaefte/<ort>, /branchen/<branche>/<ort>, /themen/<thema>/<ort>, /sitemap-geschaefte.xml.
 * Übersichten entstehen nur aus echten Geschäften und kommen erst ab MIN_INDEX Einträgen in den Google-Index.
 * Im Live-Betrieb aus, bis LOCAL=on gesetzt ist; vorher können nur die Vorschau-Konten bauen und über den Vorschau-Link zeigen. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { all, id, now, one, run, tx, type Row } from './db.ts';
import { config } from './config.ts';
import { appBase, hostsOn } from './hosts.ts';
import { addDays, berlinDate, fail, isEmail, km, str } from './domain.ts';
import { requireAuth } from './auth.ts';
import { requireVerifiedContact } from './terms.ts';
import { LEGAL_FORMS, companyRow } from './company.ts';
import { placeInfo } from './serviceareas.ts';
import { allPlz, plz } from './plz.ts';
import { uploadUrl } from './orders.ts';
import { notify } from './messaging.ts';
import { hitsFor, recordHit, throttle } from './ratelimit.ts';
import { audit, requireStaff } from './staff.ts';
import { assertPrivateAccount, requireShopAccount } from './shopaccount.ts';
import { DAYS, SHOP_CATEGORIES, image, openState, parseHours, shownArticles, visible as shopVisible } from './shops.ts';
import { limitsOf } from './shopplans.ts';
import { count as countShop } from './shopextras.ts';
import { ACTIONS, ACTION_LABEL, BRANCHES, FONTS, LAYOUTS, LIMITS, MIN_INDEX, PALETTES, SECTIONS, TOPICS, orderOf, type ActionId, type FontId, type LayoutId, type Palette, type SectionId } from './localdesign.ts';
import { ICONS, type IconId } from './localicons.ts';
import { SOCIAL, complete, renderNote, renderOverview, renderSite, type Card, type Ctx, type Doc, type Overview, type SocialId } from './localpage.ts';
import { sampleDoc, sampleFiles } from './localsample.ts';

type Body = Record<string, any>;
const optAuth = (req: FastifyRequest) => { if (!req.headers.authorization) return null; try { return requireAuth(req); } catch { return null; } };
const B = (r: FastifyRequest) => (r.body ?? {}) as Body;
const P = (r: FastifyRequest) => r.params as Record<string, string>;
const DAY_MS = 86400_000, NO_REGISTER = ['Einzelunternehmen', 'GbR', 'Freiberuflich', 'Verein'];
const FORMS = [...LEGAL_FORMS, 'Freiberuflich', 'Verein'];
const own = (uid: string) => one('SELECT * FROM local_sites WHERE owner_id = ?', uid);
const active = (uid: string) => !!one('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL AND blocked_at IS NULL', uid);
const visible = (s: Row) => !!s.live && s.status === 'live' && !s.hidden_at && active(s.owner_id);
export const slugify = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' und ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const base = () => config.websiteUrl;
const siteUrl = (slug: string) => `${base()}/geschaefte/${slug}`;

/** Darf dieses Konto eine Webseite bauen? Für alle (config.local) oder Vorschau im Live-Betrieb mit bestätigter E-Mail-Adresse */
export function localFor(uid?: string): boolean {
  if (config.local) return true;
  const u = uid && config.localPreviewEmails.length ? one('SELECT email, email_verified FROM users WHERE id = ? AND deleted_at IS NULL', uid) : null;
  return !!u?.email_verified && config.localPreviewEmails.includes(String(u.email).toLowerCase());
}

/* ---------- Entwurf prüfen ---------- */
const text = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, max) : '';
const line = (v: unknown, max: number) => text(v, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const pick = <T extends string>(v: unknown, list: Record<string, unknown>, fallback: T) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : fallback) as T;
const list = (v: unknown, max: number) => Array.isArray(v) ? v.slice(0, max).filter(x => x && typeof x === 'object') as Body[] : [];
function https(v: string, hosts?: RegExp): string | null {
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v); if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password && (!hosts || hosts.test(u.hostname)) && u.href.length <= 300 ? u.href : null; } catch { return null; }
}
const HOST: Record<Exclude<SocialId, 'whatsapp'>, [RegExp, string]> = {
  instagram: [/^((www|m)\.)?instagram\.com$/, 'https://www.instagram.com/'], facebook: [/^((www|m|de-de)\.)?(facebook|fb)\.com$/, 'https://www.facebook.com/'],
  tiktok: [/^((www|vm)\.)?tiktok\.com$/, 'https://www.tiktok.com/@'], youtube: [/^((www|m)\.)?youtube\.com$|^youtu\.be$/, 'https://www.youtube.com/@'],
};
/** Nimmt nur bekannte Felder an. Was (noch) nicht stimmt, steht in issues und kommt nicht auf die Seite – beim Tippen darf nichts verloren gehen */
export function parseDoc(b: Body, uid: string, old: Doc): { doc: Doc; issues: Record<string, string> } {
  const issues: Record<string, string> = {}, c = (b.contact ?? {}) as Body, i = (b.imprint ?? {}) as Body, s = (b.social ?? {}) as Body, a = (b.about ?? {}) as Body;
  const img = (v: unknown): string | null => {
    if (typeof v !== 'string' || !v) return null;
    const u = one('SELECT file FROM uploads WHERE id = ? AND user_id = ?', v, uid);
    if (!u || !uploadUrl(u.file)) fail(400, 'photos', 'Foto nicht gefunden. Bitte lade es erneut hoch.'); // fremde Fotos und Prüfunterlagen gehen nicht
    return v;
  };
  let hours = old.hours; try { hours = parseHours(b.hours); } catch (e) { issues.hours = (e as Error).message; }
  let website = ''; { const v = line(c.website, 200); if (v) { const u = https(v); if (u) website = u; else issues['contact.website'] = 'Bitte gib eine Adresse wie www.beispiel.de an.'; } }
  const social = Object.fromEntries((Object.keys(SOCIAL) as SocialId[]).map(k => {
    const v = line(s[k], 200); if (!v) return [k, ''];
    if (k === 'whatsapp') { if (/^\+?[\d\s/()-]{7,24}$/.test(v)) return [k, v]; issues['social.whatsapp'] = 'Bitte gib eine Handynummer an.'; return [k, '']; }
    const [host, prefix] = HOST[k], u = /^@?[\p{L}\d._-]{2,60}$/u.test(v) && !/\.(com|be)$/i.test(v) ? prefix + encodeURIComponent(v.replace(/^@/, '')) : https(v, host);
    if (!u) issues['social.' + k] = `Bitte gib deinen Namen oder Link bei ${SOCIAL[k]} an.`;
    return [k, u ?? ''];
  })) as Doc['social'];
  const seen = new Set<string>(), branch = pick(b.branch, BRANCHES, old.branch);
  const sections = [...list(b.sections, 20), ...orderOf(branch).map(x => ({ id: x, on: false, title: '' }))].filter(x => Object.hasOwn(SECTIONS, String(x.id)) && !seen.has(x.id) && !!seen.add(x.id)).map(x => ({ id: x.id as SectionId, on: x.on === true, title: line(x.title, 50) }));
  const doc: Doc = {
    branch, palette: pick<Palette>(b.palette, PALETTES, old.palette), font: pick<FontId>(b.font, FONTS, old.font), layout: pick<LayoutId>(b.layout, LAYOUTS, old.layout),
    name: line(b.name, 60), headline: line(b.headline, 60), tagline: line(b.tagline, 90), logo: img(b.logo), cover: img(b.cover), seo: line(b.seo, 155),
    contact: { street: line(c.street, 80), zip: line(c.zip, 10).replace(/\D/g, '').slice(0, 5), city: line(c.city, 60), phone: line(c.phone, 30), email: line(c.email, 120).toLowerCase(), website },
    imprint: { company: line(i.company, 120), legalForm: FORMS.includes(i.legalForm) ? i.legalForm : '', representative: line(i.representative, 120), registerCourt: line(i.registerCourt, 80), registerNo: line(i.registerNo, 40), vatId: line(i.vatId, 20).toUpperCase().replace(/\s/g, '') },
    action: { kind: pick<ActionId>(b.action?.kind, ACTIONS, 'call'), label: line(b.action?.label, 30) }, closing: line(b.closing, 60),
    perks: list(b.perks, LIMITS.perks).map(x => ({ text: line(x.text, 40), icon: pick<IconId>(x.icon, ICONS, BRANCHES[branch].icon) })).filter(x => x.text),
    hours, social, about: { text: text(a.text, 2000).trim(), image: img(a.image) },
    services: list(b.services, LIMITS.services).map(x => ({ name: line(x.name, 60), text: line(x.text, 200), image: img(x.image) })).filter(x => x.name),
    highlights: list(b.highlights, LIMITS.highlights).map(x => ({ name: line(x.name, 60), text: line(x.text, 160), price: line(x.price, 30), image: img(x.image) })).filter(x => x.name),
    offers: list(b.offers, LIMITS.offers).map(x => ({ title: line(x.title, 80), text: text(x.text, 400).trim(), until: /^\d{4}-\d{2}-\d{2}$/.test(String(x.until ?? '')) && !Number.isNaN(Date.parse(x.until)) ? x.until as string : '', image: img(x.image) })).filter(x => x.title),
    gallery: list(b.gallery, LIMITS.gallery).map(x => ({ image: img(x.image)!, alt: line(x.alt, 120) })).filter(x => x.image),
    sections,
  };
  return { doc, issues };
}
/** Was vor dem Veröffentlichen noch fehlt; part = Bereich im Editor */
export function missing(d: Doc): { part: string; text: string }[] {
  const m: { part: string; text: string }[] = [], need = (ok: unknown, part: string, t: string) => { if (!ok) m.push({ part, text: t }); }, c = d.contact, i = d.imprint, on = (x: SectionId) => d.sections.some(s => s.id === x && s.on);
  need(d.name.length >= 2, 'top', 'Name deines Geschäfts');
  need(on('about') && d.about.text.length >= 80, 'about', 'Ein paar Sätze „Über uns“ (mindestens 80 Zeichen)');
  need((on('hours') && DAYS.some(x => d.hours[x]?.length)) || (on('services') && d.services.length), 'hours', 'Öffnungszeiten oder Leistungen');
  need(c.street.length >= 5 && /\d/.test(c.street) && placeInfo(c.zip).known && c.city.length >= 2, 'contact', 'Vollständige Adresse');
  need(c.phone.replace(/\D/g, '').length >= 6, 'contact', 'Telefonnummer');
  need(isEmail(c.email), 'contact', 'E-Mail-Adresse');
  need(i.company.length >= 2 && i.legalForm && i.representative.length >= 3, 'legal', 'Impressum: Firma, Rechtsform und verantwortliche Person');
  need(!i.legalForm || NO_REGISTER.includes(i.legalForm) || (i.registerCourt && i.registerNo), 'legal', 'Impressum: Registergericht und Registernummer');
  need(!i.vatId || /^DE\d{9}$/.test(i.vatId), 'legal', 'USt-IdNr. im Format DE123456789 (oder leer lassen)');
  return m;
}
/** Diese Angaben hat das Team geprüft; ändern sie sich, wird neu geprüft */
const identity = (d: Doc) => { const { website: _w, ...c } = d.contact; return JSON.stringify([d.name, d.branch, c, d.imprint]); };

function emptyDoc(branch: string, name: string, zip: string, city: string): Doc {
  const t = BRANCHES[branch], on: SectionId[] = ['about', 'hours', 'contact', 'services']; // der Rest ist freiwillig und geht an, sobald etwas eingetragen ist
  return { branch, palette: t.palette, font: t.font, layout: t.layout, name, headline: t.headline, tagline: t.tagline, action: { kind: 'call', label: '' }, perks: [], closing: '', logo: null, cover: null, seo: '', contact: { street: '', zip, city, phone: '', email: '', website: '' },
    imprint: { company: '', legalForm: '', representative: '', registerCourt: '', registerNo: '', vatId: '' }, hours: {}, social: { instagram: '', facebook: '', tiktok: '', youtube: '', whatsapp: '' }, about: { text: '', image: null },
    services: [], highlights: [], offers: [], gallery: [], sections: orderOf(branch).map(x => ({ id: x, on: on.includes(x), title: '' })) };
}
/** Schon bekannte Angaben als Vorschlag übernehmen, damit niemand etwas zweimal eintippt: Laden in der App, Händlerprofil, Transportunternehmen */
function known(uid: string, d: Doc) {
  const shop = one('SELECT * FROM shops WHERE owner_id = ?', uid);
  if (shop) { d.hours = JSON.parse(shop.hours); d.about.text = shop.description; d.logo = shop.logo_id; d.cover = shop.cover_id; Object.assign(d.contact, { street: shop.street, website: shop.website }); }
  const b = one('SELECT * FROM business_sellers WHERE user_id = ?', uid), c = b ? null : companyRow(uid), x = b ?? c; if (!x) return d;
  Object.assign(d.imprint, { company: b?.company_name ?? c?.name ?? '', legalForm: x.legal_form ?? '', representative: b?.representative ?? '', registerCourt: x.register_court ?? '', registerNo: x.register_no ?? '', vatId: x.vat_id ?? '' });
  Object.assign(d.contact, { street: x.street ?? '', zip: x.zip ?? d.contact.zip, city: x.city ?? d.contact.city, phone: b?.phone ?? '', email: b?.email ?? '' });
  return d;
}

const SHOP_BRANCH: Record<string, string> = { bakery: 'bakery', flowers: 'flowers', fashion: 'fashion', home: 'furniture', tech: 'electronics', books: 'books', sport: 'bike' };
/** Vorbelegung beim Anlegen, wenn es den Laden in der App schon gibt */
function suggest(uid: string) {
  const s = one('SELECT name, category, zip FROM shops WHERE owner_id = ?', uid), b = one('SELECT company_name, zip FROM business_sellers WHERE user_id = ?', uid);
  return { name: (s?.name ?? b?.company_name ?? '') as string, zip: (b?.zip ?? s?.zip ?? '') as string, branch: SHOP_BRANCH[s?.category] ?? '' };
}

/* ---------- Darstellung ---------- */
/** In der Browser-Demo gibt es die Bilder der Website nicht, dort kommen sie aus dem Demo-Speicher (demo/entry.ts) */
const logo = () => config.publicUrl === 'demo:' ? 'demo:/uploads/beispiel-bringmove.png' : '/assets/img/logo.png';
const chrome = () => ({ site: base(), logo: logo() });
/** Titelbild je Branche (website/src/assets/img/branchen/, mit KI erstellt), bis das Geschäft ein eigenes Foto hochlädt */
const stock = (branch: string) => config.publicUrl === 'demo:' ? `demo:/uploads/branche-${branch}.webp` : `/assets/img/branchen/${branch}.webp`;
/** Ort für Adresse und Übersichten: immer aus der Postleitzahl, damit niemand in einer fremden Stadt auftaucht */
const cityOf = (d: Doc) => placeInfo(d.contact.zip).town ?? d.contact.city;
let towns: Set<string> | null = null;
/** Adressen, die wie ein Ort heißen, bleiben für die Ortsübersicht frei */
const isTown = (slug: string) => (towns ??= new Set(allPlz().map(p => slugify(p.town)))).has(slug);
const ctx = (s: Row, mode: Ctx['mode']): Ctx => ({ ...chrome(), stock, mode, url: siteUrl(s.slug ?? 'vorschau'), img: image, index: mode === 'public' && config.local, test: !!s.test, at: now(), cityUrl: mode === 'public' && s.city_slug && !s.test ? siteUrl(s.city_slug) : null, follow: mode === 'public' ? appPath(s) : null });
const render = (s: Row, mode: Ctx['mode'], d: Doc = JSON.parse(mode === 'public' || mode === 'app' ? s.live : s.draft)) => renderSite(d, ctx(s, mode), berlinDate());

/* ---------- Besuche: nur Zähler je Tag und Herkunft, nichts über Personen ---------- */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|lighthouse|headless|monitor|curl|wget|python|axios|node/i;
export function sourceOf(ref: string, host: string): string {
  let h = ''; try { h = new URL(ref).hostname.replace(/^www\./, ''); } catch { return 'direct'; }
  if (h === host.replace(/^www\./, '')) return 'bringmove';
  if (/^(.+\.)?google\.[a-z.]{2,6}$/.test(h)) return 'google';
  if (/^(.+\.)?(instagram|facebook|tiktok|youtube|whatsapp|pinterest)\.com$|^(wa\.me|t\.co|x\.com|youtu\.be)$/.test(h)) return 'social';
  return /^(.+\.)?(bing|duckduckgo|ecosia|yahoo|startpage|qwant)\.[a-z.]{2,6}$/.test(h) ? 'search' : 'other';
}
/** Zeitpunkte der letzten Aufrufe je Seite, nur im Arbeitsspeicher und nur für „gerade eben“ in der Übersicht */
const recent = new Map<string, number[]>();
const LIVE_MS = 30 * 60_000;
const liveNow = (sid: string) => { const list = (recent.get(sid) ?? []).filter(t => t > now() - LIVE_MS); if (list.length) recent.set(sid, list); else recent.delete(sid); return list; };
const bump = (sid: string, kind: string, source: string) => run('INSERT INTO local_stats (site_id, day, kind, source, n) VALUES (?,?,?,?,1) ON CONFLICT(site_id, day, kind, source) DO UPDATE SET n = n + 1', sid, berlinDate(), kind, source);
const isBot = (req: FastifyRequest) => BOT.test(req.headers['user-agent'] ?? 'bot');
function countVisit(req: FastifyRequest, s: Row, app = false) {
  if (req.method !== 'GET' || isBot(req)) return;
  const source = app ? 'app' : sourceOf(req.headers.referer ?? '', new URL(base()).hostname), key = `local:${s.id}:${berlinDate()}:${req.ip}`;
  if (hitsFor(key + ':n', DAY_MS) >= 50) return; // ein Gerät kann die Zahlen nicht hochtreiben
  recordHit(key + ':n'); bump(s.id, 'view', source); recent.set(s.id, [...liveNow(s.id).slice(-499), now()]);
  if (!hitsFor(key, DAY_MS)) { recordHit(key); bump(s.id, 'visitor', source); }
}
/** Tipp auf Anrufen, Route usw.: nur eine Zahl je Tag */
function countTap(req: FastifyRequest, s: Row, kind: string, source: string) {
  const key = `local-tap:${s.id}:${berlinDate()}:${req.ip}`;
  if (!Object.hasOwn(ACTIONS, kind) || isBot(req) || hitsFor(key, DAY_MS) >= 20) return;
  recordHit(key); bump(s.id, 'tap_' + kind, source);
}
function statsOut(sid: string) {
  const today = berlinDate(), from = addDays(today, -29), before = addDays(today, -59);
  const sum = (kind: string, a: string, b: string, source?: string) => one(`SELECT COALESCE(SUM(n),0) n FROM local_stats WHERE site_id = ? AND kind = ? AND day >= ? AND day <= ?${source ? ' AND source = ?' : ''}`, ...[sid, kind, a, b, ...(source ? [source] : [])])!.n as number;
  const pair = (kind: string, source?: string) => ({ now: sum(kind, from, today, source), before: sum(kind, before, addDays(from, -1), source) });
  const byDay = new Map(all(`SELECT day, SUM(n) n FROM local_stats WHERE site_id = ? AND kind = 'visitor' AND day >= ? GROUP BY day`, sid, from).map(r => [r.day as string, r.n as number]));
  return { visitors: pair('visitor'), views: pair('view'), google: pair('visitor', 'google'), days: Array.from({ length: 30 }, (_, i) => { const day = addDays(from, i); return { day, n: byDay.get(day) ?? 0 }; }),
    today: { visitors: sum('visitor', today, today), views: sum('view', today, today) }, followers: followers(sid), live: liveNow(sid).length, at: now(),
    sources: all(`SELECT source id, SUM(n) n FROM local_stats WHERE site_id = ? AND kind = 'visitor' AND day >= ? GROUP BY source ORDER BY n DESC, source`, sid, from) as unknown as { id: string; n: number }[],
    taps: Object.fromEntries(Object.keys(ACTIONS).map(k => [k, sum('tap_' + k, from, today)])) };
}

/* ---------- Folgen: Kunden bekommen eine Mitteilung, wenn das Geschäft ein neues Angebot veröffentlicht ---------- */
const followers = (sid: string) => one('SELECT COUNT(*) n FROM local_follows f JOIN users u ON u.id = f.user_id WHERE f.site_id = ? AND u.deleted_at IS NULL', sid)!.n as number;
const follows = (sid: string, uid?: string) => !!uid && !!one('SELECT 1 FROM local_follows WHERE site_id = ? AND user_id = ?', sid, uid);
const offersOf = (json: string | null) => { if (!json) return []; const d = JSON.parse(json) as Doc; return d.sections.some(x => x.id === 'offers' && x.on) ? d.offers.filter(o => !o.until || o.until >= berlinDate()).map(o => o.title) : []; };
function tellFollowers(s: Row, before: string | null) {
  const old = new Set(offersOf(before)), fresh = offersOf(s.live).filter(t => !old.has(t)), key = 'local-news:' + s.id;
  if (!before || !fresh.length || !visible(s) || hitsFor(key, DAY_MS)) return; // höchstens eine Mitteilung am Tag je Geschäft
  recordHit(key);
  for (const f of all('SELECT user_id FROM local_follows WHERE site_id = ?', s.id)) if (active(f.user_id)) notify(f.user_id, { type: 'shop', title: `Neu bei ${s.name}`, body: fresh[0], link: { screen: 'local/site', params: { slug: s.slug } } });
}

/* ---------- Ausgabe an den Inhaber ---------- */
const OPTIONS = {
  branches: Object.entries(BRANCHES).map(([k, x]) => ({ id: k, name: x.name, palette: x.palette, font: x.font, layout: x.layout, icon: x.icon, highlights: x.highlights, headline: x.headline, tagline: x.tagline, services: x.services, closing: x.closing, ideas: x.ideas.map(i => i[0]), perks: x.perks.map(([text, icon]) => ({ text, icon })), order: orderOf(k) })),
  palettes: Object.entries(PALETTES).map(([k, x]) => ({ id: k, ...x })), fonts: FONTS, layouts: LAYOUTS, sections: SECTIONS, social: SOCIAL, legalForms: FORMS, noRegister: NO_REGISTER, limits: LIMITS, actions: ACTIONS, actionLabels: ACTION_LABEL,
  /** Symbole, die der Editor zeichnen muss: für die Branchen und zum Aussuchen bei den Vorteilen */
  icons: Object.fromEntries([...new Set(Object.values(BRANCHES).flatMap(b => [b.icon, ...b.perks.map(p => p[1])]))].map(i => [i, ICONS[i]])) as Partial<Record<IconId, string>>,
};
function mineOut(uid: string, issues: Record<string, string> = {}) {
  const s = own(uid); if (!s) return { options: OPTIONS, sample: config.dev, site: null, suggest: suggest(uid) };
  const draft = complete(JSON.parse(s.draft)), ids = [draft.logo, draft.cover, draft.about.image, ...draft.services.map(x => x.image), ...draft.highlights.map(x => x.image), ...draft.offers.map(x => x.image), ...draft.gallery.map(x => x.image)].filter(Boolean) as string[];
  return { options: OPTIONS, sample: config.dev, site: {
    status: s.hidden_at ? 'hidden' : s.review ? (s.live ? 'live-review' : 'review') : s.live ? s.status : s.reject_reason ? 'rejected' : 'draft', paused: s.status === 'paused', test: !!s.test, reason: s.hidden_at ? s.hidden_reason : s.reject_reason,
    draft, images: Object.fromEntries(ids.map(x => [x, image(x)])), issues, missing: missing(draft), changed: s.draft !== (s.review ?? s.live), online: visible(s), needsReview: needsReview(s, draft, uid),
    url: s.slug ? siteUrl(s.slug) : null, previewUrl: `${base()}/geschaefte/vorschau/${s.preview_key}`, publishedAt: s.published_at, html: render(s, 'edit').html, stats: statsOut(s.id),
  } };
}
/** Schon vom Team bestätigte Angaben brauchen keine zweite Prüfung: gleiche Angaben wie zuletzt oder wie im freigegebenen Händlerprofil */
function needsReview(s: Row, d: Doc, uid: string) {
  if (config.autoApproveBusiness || s.checked === identity(d)) return false;
  const b = one(`SELECT * FROM business_sellers WHERE user_id = ? AND status = 'approved'`, uid);
  return !(b && d.imprint.company === b.company_name && d.imprint.legalForm === b.legal_form && d.name === b.company_name && d.contact.street === b.street && d.contact.zip === b.zip && d.contact.city === b.city);
}
function goLive(s: Row, json: string) {
  const d = JSON.parse(json) as Doc, city = cityOf(d), citySlug = slugify(city), name = slugify(d.name) || 'geschaeft';
  let slug = s.slug as string | null;
  if (!slug) { // Die Adresse bleibt danach für immer gleich, auch wenn sich der Name ändert (Links und Google)
    const wish = name.endsWith('-' + citySlug) ? name : `${name}-${citySlug}`; slug = wish;
    for (let n = 2; slug === 'vorschau' || isTown(slug) || one('SELECT 1 FROM local_sites WHERE slug = ? OR city_slug = ?', slug, slug); n++) slug = `${wish}-${n}`;
  }
  run(`UPDATE local_sites SET live = ?, review = NULL, review_at = NULL, reject_reason = NULL, checked = ?, slug = ?, name = ?, branch = ?, city = ?, city_slug = ?, status = CASE WHEN status = 'paused' THEN 'paused' ELSE 'live' END, published_at = ?, updated_at = ? WHERE id = ?`,
    json, identity(d), slug, d.name, d.branch, city, citySlug, now(), now(), s.id);
  tellFollowers(one('SELECT * FROM local_sites WHERE id = ?', s.id)!, s.live);
}

/* ---------- Übersichten ---------- */
const LISTED = `live IS NOT NULL AND status = 'live' AND hidden_at IS NULL AND test = 0`;
const appPath = (s: Row) => config.webAppDir && !config.appClosed && s.slug ? `${hostsOn() ? appBase() : '/app'}/site/${s.slug}` : null; // im Vorstart kommen Kunden noch nicht in die App
const cardOf = (s: Row): Card => { const d = JSON.parse(s.live) as Doc; return { follow: appPath(s), stock: d.cover || d.logo || !BRANCHES[d.branch] ? null : stock(d.branch), name: d.name, url: siteUrl(s.slug), branch: d.branch === 'other' ? '' : BRANCHES[d.branch].name, place: `${d.contact.street}, ${d.contact.city}`, tagline: d.tagline, image: image(d.cover), logo: image(d.logo), open: openState(d.hours, now()) }; };
const inCity = (city: string, branch?: string) => all(`SELECT * FROM local_sites WHERE ${LISTED} AND city_slug = ?${branch ? ' AND branch = ?' : ''} ORDER BY name LIMIT 500`, ...[city, ...(branch ? [branch] : [])]).filter(visible);
const hasTopic = (s: Row, t: (typeof TOPICS)[number]) => { const d = JSON.parse(s.live) as Doc, on = (x: SectionId) => d.sections.some(y => y.id === x && y.on); return (on('services') && d.services.some(x => t.match.test(x.name))) || (on('highlights') && d.highlights.some(x => t.match.test(x.name))); };
const branchesIn = (rows: Row[]) => Object.entries(BRANCHES).filter(([k]) => k !== 'other').map(([k, b]) => ({ b, n: rows.filter(r => r.branch === k).length })).filter(x => x.n);
const topicsIn = (rows: Row[]) => TOPICS.map(t => ({ t, n: rows.filter(r => hasTopic(r, t)).length })).filter(x => x.n);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/* Suche unter /geschaefte: ohne Skript und ohne Konto, alles steht in der Adresse (q, ort, branche, offen, seite) */
const PER_PAGE = 24, RADIUS = 50;
type Query = { q: string; place: string; branch: string; open: boolean; page: number };
const listUrl = (x: Partial<Query>) => { const p = new URLSearchParams(); if (x.q) p.set('q', x.q); if (x.place) p.set('ort', x.place); if (x.branch) p.set('branche', x.branch); if (x.open) p.set('offen', '1'); if (x.page && x.page > 1) p.set('seite', String(x.page)); const s = p.toString(); return `${base()}/geschaefte${s ? '?' + s : ''}`; };
const kindsOf = (rows: Row[], x: Query, url = (branch: string) => listUrl({ ...x, branch, page: 1 })) => [{ name: 'Alle', url: url(''), icon: null, on: !x.branch }, ...branchesIn(rows).map(({ b }) => ({ name: b.name, url: url(b.slug), icon: b.icon, on: b.slug === x.branch }))];
let spots: Map<string, { lat: number; lng: number }> | null = null;
/** Mittelpunkt zu Ort, Ortsteil oder PLZ. Gleiche Namen: zuerst der Ort, in dem es schon Geschäfte gibt */
function spot(text: string, rows: Row[]) {
  const zip = text.match(/\b\d{5}\b/)?.[0]; if (zip) return plz(zip) ?? null;
  const slug = slugify(text), known = rows.find(r => r.city_slug === slug); if (known) { const p = plz((JSON.parse(known.live) as Doc).contact.zip); if (p) return p; }
  if (!spots) { spots = new Map(); for (const names of [(p: ReturnType<typeof allPlz>[number]) => [p.town], (p: ReturnType<typeof allPlz>[number]) => p.places]) for (const p of allPlz()) for (const x of names(p)) { const k = slugify(x); if (!spots.has(k)) spots.set(k, p); } }
  return spots.get(slug) ?? null;
}
const haystack = (d: Doc) => { const on = (x: SectionId) => d.sections.some(y => y.id === x && y.on); return slugify2([d.name, d.branch === 'other' ? '' : `${BRANCHES[d.branch].name} ${BRANCHES[d.branch].plural}`, d.contact.city, d.tagline, ...(on('services') ? d.services.map(x => x.name) : []), ...(on('highlights') ? d.highlights.map(x => x.name) : []), ...(on('offers') ? d.offers.map(x => x.title) : [])].join(' ')); };
const slugify2 = (s: string) => s.split(/\s+/).map(slugify).filter(Boolean).join(' ');
function listing(x: Query): Overview {
  const groups = cities(), every = groups.flatMap(c => c.rows).sort((a, b) => b.published_at - a.published_at), at = now(), from = x.place ? spot(x.place, every) : null, words = slugify2(x.q).split(/[\s-]+/).filter(Boolean), branch = Object.keys(BRANCHES).find(k => k !== 'other' && BRANCHES[k].slug === x.branch);
  let found = every.map(row => ({ row, d: JSON.parse(row.live) as Doc, km: null as number | null }));
  if (x.place) found = from ? found.map(f => { const p = plz(f.d.contact.zip); return { ...f, km: p ? km(from, p) : null }; }).filter(f => f.km != null && f.km <= RADIUS).sort((a, b) => a.km! - b.km!) : [];
  if (words.length) found = found.filter(f => { const h = haystack(f.d); return words.every(w => h.includes(w)); });
  if (x.open) found = found.filter(f => openState(f.d.hours, at)?.open);
  const nearby = found.map(f => f.row); if (x.branch) found = found.filter(f => f.row.branch === branch);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE)), page = Math.min(x.page, pages), filtered = !!(x.q || x.place || x.branch || x.open), n = count(found.length, 'Geschäft', 'Geschäfte'), what = branch ? count(found.length, BRANCHES[branch].name, BRANCHES[branch].plural) : n;
  return { title: 'Geschäfte aus deiner Region | BringMove', h1: 'Geschäfte aus deiner Region', lead: 'Mit Öffnungszeiten, Adresse und Telefonnummer. Du brauchst kein Konto.', url: listUrl({}),
    description: every.length ? `${count(every.length, 'Geschäft', 'Geschäfte')} aus ${groups.slice(0, 4).map(c => c.name).join(', ')} mit Öffnungszeiten, Adresse und Kontakt.` : 'Geschäfte aus deiner Region mit Öffnungszeiten, Adresse und Kontakt.',
    index: config.local && every.length >= MIN_INDEX && !filtered && page === 1, crumbs: [], cards: found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(f => ({ ...cardOf(f.row), km: f.km })),
    more: [{ title: 'Nach Ort', links: groups.map(c => ({ name: `${c.name} (${c.rows.length})`, url: siteUrl(c.slug) })) }],
    search: { q: x.q, place: x.place, branch: branch ? x.branch : '', open: x.open, kinds: kindsOf(branch && !nearby.some(r => r.branch === branch) ? [...nearby, { branch } as unknown as Row] : nearby, x), reset: filtered && !!found.length,
      hits: found.length ? `${what}${from ? ` im Umkreis von ${RADIUS} km` : ''}${x.open ? ', jetzt geöffnet' : ''}` : '', page: `Seite ${page} von ${pages}`, prev: page > 1 ? listUrl({ ...x, page: page - 1 }) : null, next: page < pages ? listUrl({ ...x, page: page + 1 }) : null,
      empty: found.length ? null : !every.length ? { title: 'Hier stehen bald die ersten Geschäfte', text: 'Schau in ein paar Tagen wieder vorbei.' } : x.place && !from ? { title: `Den Ort „${x.place}“ kennen wir nicht`, text: 'Versuch es mit der Postleitzahl.' } : { title: 'Dazu haben wir noch kein Geschäft', text: 'Versuch es mit einem anderen Wort, einem anderen Ort oder ohne Filter.' } } };
}
/** Wie viele Geschäfte öffentlich zu sehen sind (Website zeigt den Link zur Übersicht erst dann) */
export const localCount = () => config.local ? all(`SELECT * FROM local_sites WHERE ${LISTED}`).filter(visible).length : 0;
function overview(kind: 'city' | 'branch' | 'topic', city: string, key = ''): Overview | null {
  const branch = kind === 'branch' ? Object.keys(BRANCHES).find(k => k !== 'other' && BRANCHES[k].slug === key) : undefined, topic = kind === 'topic' ? TOPICS.find(t => t.slug === key) : undefined;
  if ((kind === 'branch' && !branch) || (kind === 'topic' && !topic)) return null;
  const everyone = inCity(city), rows = everyone.filter(r => (!branch || r.branch === branch) && (!topic || hasTopic(r, topic))); if (!rows.length) return null;
  const name = rows[0].city as string, cards = rows.map(cardOf), openNow = cards.filter(c => c.open?.open).length, what = branch ? BRANCHES[branch].plural : topic ? topic.name : 'Geschäfte';
  const h1 = `${what} in ${name}`, n = branch ? count(rows.length, BRANCHES[branch].name, BRANCHES[branch].plural) : count(rows.length, 'Geschäft', 'Geschäfte');
  const lead = `${n} ${topic ? `aus ${name} ${rows.length === 1 ? 'bietet' : 'bieten'} ${topic.name} an` : `aus ${name} ${rows.length === 1 ? 'stellt' : 'stellen'} sich hier selbst vor`}, mit Öffnungszeiten, Adresse und Kontakt.${openNow ? ` ${openNow === 1 ? 'Eines hat' : `${openNow} haben`} gerade geöffnet.` : ''}`;
  return { title: `${h1}: Adressen und Öffnungszeiten | BringMove`, h1, lead, description: `${h1}: ${rows.slice(0, 3).map(r => r.name).join(', ')}${rows.length > 3 ? ` und ${rows.length - 3} weitere` : ''}. Öffnungszeiten, Adresse und Kontakt auf einen Blick.`, index: config.local && rows.length >= MIN_INDEX, cards,
    url: kind === 'city' ? siteUrl(city) : `${base()}/${kind === 'branch' ? 'branchen' : 'themen'}/${key}/${city}`, crumbs: [{ name: 'Geschäfte', url: `${base()}/geschaefte` }, ...(kind === 'city' ? [] : [{ name, url: siteUrl(city) }])],
    search: { q: '', place: name, branch: branch ? key : '', open: false, kinds: kindsOf(everyone, { q: '', place: name, branch: branch ? key : '', open: false, page: 1 }, b => b ? `${base()}/branchen/${b}/${city}` : siteUrl(city)), hits: '', reset: false, empty: null, prev: null, next: null, page: '' },
    more: [{ title: `Nach Branche in ${name}`, links: branchesIn(everyone).filter(x => x.b.slug !== key).map(x => ({ name: x.b.plural, url: `${base()}/branchen/${x.b.slug}/${city}` })) }, { title: `Gesucht in ${name}`, links: topicsIn(everyone).filter(x => x.t.slug !== key).map(x => ({ name: x.t.name, url: `${base()}/themen/${x.t.slug}/${city}` })) }] };
}
function cities() { const m = new Map<string, { slug: string; name: string; rows: Row[] }>(); for (const r of all(`SELECT * FROM local_sites WHERE ${LISTED} ORDER BY city, name`).filter(visible)) { const c = m.get(r.city_slug) ?? { slug: r.city_slug, name: r.city as string, rows: [] as Row[] }; c.rows.push(r); m.set(r.city_slug, c); } return [...m.values()]; }
function sitemap() {
  const urls: [string, number][] = [], latest = (rows: Row[]) => Math.max(...rows.map(r => r.published_at as number)), groups = cities(), every = groups.flatMap(c => c.rows);
  if (every.length >= MIN_INDEX) urls.push([`${base()}/geschaefte`, latest(every)]);
  for (const c of groups) {
    if (c.rows.length >= MIN_INDEX) urls.push([siteUrl(c.slug), latest(c.rows)]);
    for (const x of branchesIn(c.rows)) if (x.n >= MIN_INDEX) urls.push([`${base()}/branchen/${x.b.slug}/${c.slug}`, latest(c.rows.filter(r => BRANCHES[r.branch].slug === x.b.slug))]);
    for (const x of topicsIn(c.rows)) if (x.n >= MIN_INDEX) urls.push([`${base()}/themen/${x.t.slug}/${c.slug}`, latest(c.rows.filter(r => hasTopic(r, x.t)))]);
    for (const r of c.rows) urls.push([siteUrl(r.slug), r.published_at]);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, at]) => `  <url><loc>${u}</loc><lastmod>${berlinDate(at)}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

const NOTE = { gone: ['Diese Seite gibt es nicht', 'Vielleicht hat sich die Adresse geändert. Schau in der Übersicht der Geschäfte nach.'], paused: ['Diese Seite macht gerade Pause', 'Das Geschäft hat seine Webseite vorübergehend ausgeschaltet. Bitte versuche es später noch einmal.'] } as const;
/** Seite eines Ladens ohne eigene Webseite: dasselbe Design wie die Geschäftsseiten (Farben, Schrift und Symbolbild der Branche), gefüllt aus dem Laden-Profil */
function profileDoc(s: Row): Doc {
  const d = known(s.owner_id, emptyDoc(SHOP_BRANCH[s.category] ?? 'other', s.name, s.zip, s.city)), media = limitsOf(s.id).media;
  const highlights = shownArticles(s.id).filter(a => a.available).slice(0, LIMITS.highlights).map(a => ({ name: a.title as string, text: (a.description ?? '') as string, price: a.price_cents == null ? '' : `${(a.price_cents / 100).toFixed(2).replace('.', ',')} €`, image: a.image_id as string | null }));
  // Überschrift ist der Name: Wer den Code scannt, soll sofort sehen, dass er richtig ist. Eigenes Logo und Titelbild gehören zum Tarif
  return { ...d, headline: s.name, tagline: '', action: { kind: 'route', label: '' }, closing: BRANCHES.other.closing, logo: media ? d.logo : null, cover: media ? d.cover : null, highlights,
    sections: d.sections.map(x => x.id === 'highlights' ? { ...x, on: true, title: 'Unsere Auswahl' } : x) };
}
/** Der QR-Code eines Ladens zeigt auf /app/shops/<id>. Solange die App für Kunden zu ist (appgate.ts), führt er auf die veröffentlichte Webseite
 *  des Geschäfts; ohne sie auf eine Seite im selben Design aus dem Laden-Profil. null = diesen Laden gibt es nicht. So gelten gedruckte Codes weiter. */
export function shopLanding(req: FastifyRequest, sid: string): { url: string } | { status: number; html: string; headers: Record<string, string> } | null {
  const s = one('SELECT * FROM shops WHERE id = ?', sid); if (!s) return null;
  const web = config.local ? own(s.owner_id) : null; if (web && visible(web)) return { url: siteUrl(web.slug) };
  const url = `${base()}/app/shops/${s.id}`;
  if (!shopVisible(s)) return { status: 404, ...renderNote('Dieser Laden ist gerade nicht zu sehen', 'Das Geschäft hat sein Profil noch nicht veröffentlicht oder macht gerade Pause. Bitte versuche es später noch einmal.', chrome(), url) };
  countShop(req, s, 'view');
  return { status: 200, ...renderSite(profileDoc(s), { ...chrome(), stock, mode: 'public', url, img: image, index: false, test: false, at: now(), count: false, kind: s.category === 'other' ? 'Geschäft' : SHOP_CATEGORIES[s.category] }, berlinDate()) };
}
export function registerLocalRoutes(app: FastifyInstance) {
  const send = (reply: FastifyReply, page: { html: string; headers: Record<string, string> }, status = 200) => { for (const [k, v] of Object.entries(page.headers)) reply.header(k, v); return reply.status(status).header('cache-control', 'no-cache').type('text/html; charset=utf-8').send(page.html); };
  const note = (reply: FastifyReply, k: keyof typeof NOTE) => send(reply, renderNote(NOTE[k][0], NOTE[k][1], chrome(), `${base()}/geschaefte`), 404);
  const need = (req: FastifyRequest) => { const a = requireAuth(req); if (!localFor(a.userId)) fail(404, 'not_found', 'Nicht gefunden.'); return a.userId; };
  const mine = (uid: string) => own(uid) ?? fail(404, 'no_site', 'Du hast noch keine Webseite angelegt.')!;

  /* Öffentlich */
  const open = (h: (req: FastifyRequest, reply: FastifyReply) => unknown) => async (req: FastifyRequest, reply: FastifyReply) => config.local ? h(req, reply) : reply.callNotFound();
  app.get('/geschaefte/vorschau/:key', async (req, reply) => {
    const s = /^[\w-]{20,}$/.test(P(req).key) ? one('SELECT * FROM local_sites WHERE preview_key = ?', P(req).key) : null;
    return !s || s.hidden_at || !active(s.owner_id) ? note(reply, 'gone') : send(reply, render(s, 'preview', JSON.parse((req.query as Body).stand === 'pruefung' && s.review ? s.review : s.draft)));
  });
  app.get('/geschaefte', open((req, reply) => {
    const q = req.query as Body, text = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
    return send(reply, renderOverview(listing({ q: text(q.q, 60), place: text(q.ort, 60), branch: text(q.branche, 60), open: q.offen === '1', page: Math.max(1, Math.min(999, Number.parseInt(text(q.seite, 3), 10) || 1)) }), chrome()));
  }));
  app.get('/geschaefte/:slug', open((req, reply) => {
    const s = one('SELECT * FROM local_sites WHERE slug = ?', P(req).slug);
    if (s) { if (!visible(s)) return note(reply, s.status === 'paused' && !s.hidden_at ? 'paused' : 'gone'); countVisit(req, s); return send(reply, render(s, 'public')); }
    const o = overview('city', P(req).slug); return o ? send(reply, renderOverview(o, chrome())) : note(reply, 'gone');
  }));
  app.post('/geschaefte/:slug/tipp/:kind', open((req, reply) => { const s = one('SELECT * FROM local_sites WHERE slug = ?', P(req).slug); if (s && visible(s)) countTap(req, s, P(req).kind, 'web'); return reply.status(204).send(); }));
  for (const [path, kind] of [['branchen', 'branch'], ['themen', 'topic']] as const) app.get(`/${path}/:key/:city`, open((req, reply) => { const o = overview(kind, P(req).city, P(req).key); return o ? send(reply, renderOverview(o, chrome())) : note(reply, 'gone'); }));
  for (const p of ['/geschaefte/', '/geschaefte/:a/', '/branchen/:a/:b/', '/themen/:a/:b/']) app.get(p, open((req, reply) => reply.redirect(req.url.split('?')[0].replace(/\/+$/, ''), 301))); // jede Seite nur unter einer Adresse
  app.get('/sitemap-geschaefte.xml', open((_req, reply) => reply.header('cache-control', 'public, max-age=300').type('application/xml; charset=utf-8').send(sitemap())));

  /* Dieselben Seiten in der App (Liste, ?shop= Seite zu einem Laden, einzelne Seite). Vor dem Start (LOCAL aus) sehen sie nur die Vorschau-Konten */
  const inApp = (req: FastifyRequest) => { if (!localFor(optAuth(req)?.userId)) fail(404, 'not_found', 'Nicht gefunden.'); };
  const bySlug = (req: FastifyRequest) => { inApp(req); const s = one('SELECT * FROM local_sites WHERE slug = ?', P(req).slug); return s && visible(s) ? s : fail(404, 'not_found', 'Diese Seite gibt es nicht mehr.')!; };
  /** Karte in der App: dazu, wem man folgt */
  const appCard = (s: Row, uid?: string) => ({ ...cardOf(s), slug: s.slug as string, city: s.city as string, test: !!s.test, followers: followers(s.id), following: follows(s.id, uid), mine: s.owner_id === uid });
  app.get('/api/local/sites', async req => { inApp(req); const uid = optAuth(req)?.userId, only = (req.query as Body).following === '1', q = slugify(line((req.query as Body).q, 60)), shop = line((req.query as Body).shop, 40), owner = shop ? one('SELECT owner_id FROM shops WHERE id = ?', shop)?.owner_id : null;
    return all(`SELECT * FROM local_sites WHERE live IS NOT NULL AND status = 'live' AND hidden_at IS NULL${config.dev ? '' : ' AND test = 0'} ORDER BY published_at DESC LIMIT 500`).filter(s => visible(s) && (!shop || s.owner_id === owner) && (!only || follows(s.id, uid))).map(s => appCard(s, uid))
      .filter(c => !q || slugify(`${c.name} ${c.branch} ${c.city}`).includes(q)).slice(0, 60); });
  app.get('/api/local/sites/:slug', async req => { const s = bySlug(req), uid = optAuth(req)?.userId; if (s.owner_id !== uid) countVisit(req, s, true); return { ...appCard(s, uid), share: config.local ? siteUrl(s.slug) : null, html: render(s, 'app').html }; });
  app.post('/api/local/sites/:slug/tap', async req => { const s = bySlug(req); countTap(req, s, String(B(req).kind ?? ''), 'app'); return { ok: true }; });
  app.post('/api/local/sites/:slug/follow', async req => {
    const a = requireAuth(req), on = B(req).follow !== false;
    if (!on) { run('DELETE FROM local_follows WHERE user_id = ? AND site_id = (SELECT id FROM local_sites WHERE slug = ?)', a.userId, P(req).slug); return { ok: true, following: false }; } // aufhören geht immer, auch wenn die Seite gerade aus ist
    const s = bySlug(req); assertPrivateAccount(a.userId); if (s.owner_id === a.userId) fail(409, 'own', 'Das ist dein eigenes Geschäft.');
    run('INSERT OR IGNORE INTO local_follows (site_id, user_id, created_at) VALUES (?,?,?)', s.id, a.userId, now());
    return { ok: true, following: true };
  });

  /* Eigene Seite */
  /** Artikel aus dem eigenen Laden in der App, zum Übernehmen als Produkte. Fotos gehören demselben Konto und können mit */
  app.get('/api/local/mine/articles', async req => { const uid = need(req); return all('SELECT p.* FROM shop_products p JOIN shops s ON s.id = p.shop_id WHERE s.owner_id = ? AND p.paused = 0 ORDER BY p.created_at, p.rowid LIMIT 60', uid)
    .map(a => ({ name: line(a.title, 60), text: line(a.description, 160), price: a.price_cents == null ? '' : `${(a.price_cents / 100).toFixed(2).replace('.', ',')} €`, image: a.image_id as string | null, url: image(a.image_id) })); });
  app.get('/api/local/mine/stats', async req => statsOut(mine(need(req)).id));
  app.get('/api/local/mine', async req => mineOut(need(req)));
  app.post('/api/local/mine', async req => {
    const uid = need(req), b = B(req); if (own(uid)) fail(409, 'exists', 'Du hast schon eine Webseite.'); requireShopAccount(uid, 'eine Webseite');
    const branch = str(b, 'branch', { max: 20 }); if (!Object.hasOwn(BRANCHES, branch)) fail(400, 'validation', 'Bitte wähle eine Branche.');
    const p = placeInfo(str(b, 'zip', { max: 5 })); if (!p.known) fail(400, 'validation', 'Diese Postleitzahl kennen wir nicht.');
    create(uid, known(uid, emptyDoc(branch, line(str(b, 'name', { min: 2, max: 60 }), 60), p.zip, p.town ?? '')));
    return mineOut(uid);
  });
  const create = (uid: string, d: Doc, test = false) => { const sid = id('ls'); run(`INSERT INTO local_sites (id, owner_id, draft, preview_key, status, test, created_at, updated_at) VALUES (?,?,?,?,'draft',?,?,?)`, sid, uid, JSON.stringify(d), randomBytes(18).toString('base64url'), test ? 1 : 0, now(), now()); return sid; };
  app.put('/api/local/mine', async req => {
    const uid = need(req), s = mine(uid); throttle('local-save:' + uid, 1500, 3600_000, 'Du hast gerade sehr oft gespeichert. Bitte warte ein paar Minuten.');
    const { doc, issues } = parseDoc(B(req).doc ?? {}, uid, JSON.parse(s.draft));
    run('UPDATE local_sites SET draft = ?, updated_at = ? WHERE id = ?', JSON.stringify(doc), now(), s.id);
    return mineOut(uid, issues);
  });
  /** Nur mit ausdrücklicher Bestätigung: Ohne confirm geht nichts online */
  app.post('/api/local/mine/publish', async req => {
    const uid = need(req), s = mine(uid), d = JSON.parse(s.draft) as Doc;
    if (B(req).confirm !== true) fail(400, 'confirm', 'Bitte bestätige zuerst, dass deine Angaben stimmen.');
    if (s.hidden_at) fail(409, 'hidden', 'Deine Seite wurde vom Team ausgeblendet. Bitte melde dich beim Support.');
    requireVerifiedContact(uid, 'deine Seite zu veröffentlichen');
    const open = missing(d); if (open.length) fail(400, 'missing', `Es fehlt noch: ${open.map(m => m.text).join(', ')}.`);
    throttle('local-publish:' + uid, 40, 3600_000, 'Du hast gerade sehr oft veröffentlicht. Bitte warte etwas.');
    if (needsReview(s, d, uid)) run('UPDATE local_sites SET review = draft, review_at = ?, reject_reason = NULL, confirmed_at = ? WHERE id = ?', now(), now(), s.id);
    else { goLive(s, s.draft); run('UPDATE local_sites SET confirmed_at = ? WHERE id = ?', now(), s.id); }
    return mineOut(uid);
  });
  app.post('/api/local/mine/pause', async req => { const uid = need(req), s = mine(uid); if (!s.live) fail(409, 'not_live', 'Deine Seite ist noch nicht online.'); run('UPDATE local_sites SET status = ? WHERE id = ?', B(req).paused === false ? 'live' : 'paused', s.id); return mineOut(uid); });
  app.delete('/api/local/mine', async req => { const uid = need(req); mine(uid); forgetLocal(uid); return mineOut(uid); });
  /** Testseite „Blumenhaus Müller“ zum Ausprobieren: nur Demo und Entwicklung, immer als Testseite gekennzeichnet und nie im Google-Index */
  app.post('/api/local/sample', async req => {
    const uid = need(req); if (!config.dev) fail(404, 'not_found', 'Nicht gefunden.');
    if (own(uid)) fail(409, 'exists', 'Du hast schon eine Webseite.'); requireShopAccount(uid, 'eine Webseite');
    tx(() => {
      const ids: Record<string, string> = {};
      for (const f of sampleFiles) { const from = resolve('demo/beispiel', f.replace('beispiel-', '')), to = resolve(config.uploadDir, f); if (existsSync(from) && !existsSync(to)) copyFileSync(from, to);
        ids[f] = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', ids[f], uid, f, f.endsWith('.png') ? 'image/png' : 'image/jpeg', now()); }
      const d = sampleDoc(ids, addDays(berlinDate(), 21)), sid = create(uid, d, true); goLive(one('SELECT * FROM local_sites WHERE id = ?', sid)!, JSON.stringify(d));
      // Beispielzahlen, damit die Übersicht etwas zeigt; die App kennzeichnet sie (test)
      for (let i = 59; i >= 0; i--) for (const [source, k] of [['google', 5], ['app', 4], ['direct', 3], ['social', 2]] as const) { const n = Math.max(1, Math.round((k + ((i * 7 + k * 3) % 5)) * (1.5 - i / 80))); for (const [kind, m] of [['visitor', n], ['view', Math.round(n * 1.7)], ...(source === 'google' ? [['tap_call', i % 3 ? 1 : 0], ['tap_route', i % 2]] as const : [])] as const) if (m) run('INSERT INTO local_stats (site_id, day, kind, source, n) VALUES (?,?,?,?,?)', sid, addDays(berlinDate(), -i), kind, source, m); }
    });
    return mineOut(uid);
  });

  /* Konsole */
  app.get('/api/staff/local', async req => {
    requireStaff(req, 'market.read');
    return all('SELECT * FROM local_sites WHERE live IS NOT NULL OR review IS NOT NULL ORDER BY review_at IS NULL, review_at, published_at DESC LIMIT 300').map(s => {
      const d = JSON.parse(s.review ?? s.live) as Doc, was = s.live && s.review ? JSON.parse(s.live) as Doc : null;
      return { id: s.id, userId: s.owner_id, name: d.name, branch: BRANCHES[d.branch].name, contact: d.contact, imprint: d.imprint, before: was ? { name: was.name, contact: was.contact, imprint: was.imprint } : null, about: d.about.text, test: !!s.test,
        waiting: !!s.review, reviewAt: s.review_at, online: visible(s), paused: s.status === 'paused', hiddenReason: s.hidden_at ? s.hidden_reason : null, url: s.slug ? siteUrl(s.slug) : null, previewUrl: `${base()}/geschaefte/vorschau/${s.preview_key}?stand=pruefung`, publishedAt: s.published_at };
    });
  });
  const staffRow = (req: FastifyRequest) => one('SELECT * FROM local_sites WHERE id = ?', P(req).sid) ?? fail(404, 'not_found', 'Seite nicht gefunden.')!;
  app.post('/api/staff/local/:sid/review', async req => {
    const st = requireStaff(req, 'market.business'), s = staffRow(req), ok = B(req).ok === true; if (!s.review) fail(409, 'no_review', 'Hier wartet nichts auf eine Prüfung.');
    const reason = ok ? null : str(B(req), 'reason', { min: 5, max: 300 });
    if (ok) goLive(s, s.review); else run('UPDATE local_sites SET review = NULL, review_at = NULL, reject_reason = ? WHERE id = ?', reason, s.id);
    notify(s.owner_id, { type: 'shop', important: true, title: ok ? 'Deine Webseite ist online' : 'Bitte ändere etwas an deiner Webseite', body: ok ? 'Unser Team hat deine Angaben geprüft. Du kannst die Seite jetzt weitergeben.' : reason!, link: { screen: 'local' } });
    audit(st, ok ? 'Webseite freigegeben' : 'Webseite abgelehnt', s.id, reason ?? JSON.parse(s.review).name);
    return { ok: true };
  });
  app.post('/api/staff/local/:sid/visibility', async req => {
    const st = requireStaff(req, 'market.moderate'), s = staffRow(req), hide = B(req).hidden !== false, reason = hide ? str(B(req), 'reason', { min: 5, max: 300 }) : null;
    run('UPDATE local_sites SET hidden_at = ?, hidden_reason = ? WHERE id = ?', hide ? now() : null, reason, s.id);
    notify(s.owner_id, { type: 'shop', important: true, title: hide ? 'Deine Webseite wurde ausgeblendet' : 'Deine Webseite ist wieder sichtbar', body: reason ?? 'Du kannst sie wieder weitergeben.', link: { screen: 'local' } });
    audit(st, hide ? 'Webseite ausgeblendet' : 'Webseite wieder eingeblendet', s.id, reason ?? s.name);
    return { ok: true };
  });
}

/** Neue Geschäfte für „In deiner Nähe“ (nearby.ts). Es zählt, wann die Seite angelegt wurde: Neu veröffentlichen bringt nicht wieder nach oben */
export function newSites(uid: string, since: number) {
  if (!localFor(uid)) return [];
  return all('SELECT * FROM local_sites WHERE live IS NOT NULL AND created_at > ? AND owner_id != ? ORDER BY created_at DESC LIMIT 100', since, uid).filter(s => visible(s) && (config.dev || !s.test)).map(s => {
    const c = cardOf(s), d = JSON.parse(s.live) as Doc; return { id: s.id as string, owner: s.owner_id as string, slug: s.slug as string, name: c.name, text: c.tagline, image: c.image ?? c.logo ?? null, branch: c.branch, city: d.contact.city, zip: d.contact.zip, at: s.created_at as number, following: follows(s.id, uid) };
  });
}
/** Freigegebene und sichtbare Seite eines Geschäfts, für Anzeigen (bizads.ts) */
export function siteCardOf(uid: string) {
  const s = own(uid); if (!s || !visible(s)) return null;
  const d = JSON.parse(s.live) as Doc, c = cardOf(s);
  return { name: d.name, slug: s.slug as string, url: siteUrl(s.slug), image: c.image ?? c.logo ?? null, test: !!s.test, company: d.imprint.company || d.name, address: `${d.contact.street}, ${d.contact.zip} ${d.contact.city}` };
}
export function forgetLocal(uid: string) { const s = own(uid); if (s) { run('DELETE FROM local_follows WHERE site_id = ?', s.id); run('DELETE FROM local_stats WHERE site_id = ?', s.id); run('DELETE FROM local_sites WHERE id = ?', s.id); } }
/** Kontolöschung: auch niemandem mehr folgen */
export const forgetLocalFollows = (uid: string) => { run('DELETE FROM local_follows WHERE user_id = ?', uid); };
export const localFollowsExport = (uid: string) => all('SELECT s.name, f.created_at FROM local_follows f JOIN local_sites s ON s.id = f.site_id WHERE f.user_id = ?', uid).map(f => ({ geschaeft: f.name as string, seit: new Date(f.created_at).toISOString() }));
/** für Datenauskunft */
export function localExport(uid: string) { const s = own(uid); return s ? { adresse: s.slug ? siteUrl(s.slug) : null, stand: s.status, veroeffentlicht: s.published_at ? new Date(s.published_at).toISOString() : null, entwurf: JSON.parse(s.draft), online: s.live ? JSON.parse(s.live) : null } : null; }
