/* BringMove Local: aus den gespeicherten Angaben wird fertiges HTML (Seite eines Geschäfts, Übersichten nach Ort, Branche, Thema).
 * Reine Funktionen ohne Datenbank: Dieselbe Darstellung liefert die öffentliche Seite, der Vorschau-Link und die Vorschau im Editor (auch in der Browser-Demo).
 * Alles aus Eingaben geht durch esc(). Kein fremdes Skript, keine fremden Schriften, keine Cookies. */
import { createHash } from 'node:crypto';
import { DAYS, openState, type Hours } from './shops.ts';
import { BRANCHES, PALETTES, SECTIONS, type FontId, type LayoutId, type Palette, type SectionId } from './localdesign.ts';

export type Doc = {
  branch: string; palette: Palette; font: FontId; layout: LayoutId; name: string; tagline: string; logo: string | null; cover: string | null; seo: string;
  contact: { street: string; zip: string; city: string; phone: string; email: string; website: string };
  imprint: { company: string; legalForm: string; representative: string; registerCourt: string; registerNo: string; vatId: string };
  hours: Hours; social: Record<SocialId, string>; about: { text: string; image: string | null };
  services: { name: string; text: string }[]; highlights: { name: string; text: string; price: string; image: string | null }[];
  offers: { title: string; text: string; until: string; image: string | null }[]; gallery: { image: string; alt: string }[];
  sections: { id: SectionId; on: boolean; title: string }[];
};
export const SOCIAL = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp' } as const;
export type SocialId = keyof typeof SOCIAL;
/** public = echte Seite, preview = Vorschau-Link, edit = im Editor mit Hinweisen auf leere Abschnitte */
export type Ctx = { mode: 'public' | 'preview' | 'edit'; url: string; site: string; img: (id: string | null) => string | null; logo: string; index: boolean; test: boolean; at: number; cityUrl?: string | null };

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const jsonLd = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const paragraphs = (t: string) => t.split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

const DAY_LABEL: Record<string, string> = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
const SCHEMA_DAY: Record<string, string> = { mo: 'Monday', di: 'Tuesday', mi: 'Wednesday', do: 'Thursday', fr: 'Friday', sa: 'Saturday', so: 'Sunday' };

const TEXT = '"Instrument",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const HEAD: Record<FontId, string> = { klar: '700 1em/1.12 ' + TEXT, klassisch: '400 1em/1.14 "Young Serif",Georgia,serif', kraeftig: '800 1em/1.04 "Sofia Condensed","Arial Narrow",' + TEXT };
const FILE: Record<FontId, string> = { klar: '', klassisch: '@font-face{font-family:"Young Serif";src:url("/assets/fonts/young-serif.woff2") format("woff2");font-weight:400;font-display:swap}', kraeftig: '@font-face{font-family:"Sofia Condensed";src:url("/assets/fonts/sofia-condensed.woff2") format("woff2");font-weight:400 900;font-display:swap}' };
/* Gestaltung: eine kräftige Farbfläche in der Farbe des Geschäfts, Fotos unverdeckt und randlos, Überschriften in der Ladenschrift, Symbole nur wo nötig.
 * Bewusst ohne runde Karten, Schatten, Verläufe und gleichförmige Kachelreihen. .h setzt die Ladenschrift, die Größe kommt vom Elternelement. */
const css = (p: Palette, f: FontId) => `
@font-face{font-family:"Instrument";src:url("/assets/fonts/instrument.woff2") format("woff2");font-weight:400 700;font-display:swap}${FILE[f]}
:root{--main:${PALETTES[p].main};--soft:${PALETTES[p].soft};--ink:#1c1f24;--muted:#565d68;--line:#d9dce1;--gap:clamp(20px,5vw,72px)}
*,*::before,*::after{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
body{margin:0;background:#fff;color:var(--ink);font:400 17px/1.6 ${TEXT};overflow-wrap:break-word}
img{display:block;max-width:100%}
a{color:inherit;text-underline-offset:.2em;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
a:focus-visible,button:focus-visible{outline:3px solid currentColor;outline-offset:3px}
h1,h2,h3,p,ul{margin:0;padding:0}ul{list-style:none}
h1,h2{text-wrap:balance}h1,h2,.h{font:${HEAD[f]}}h1{font-size:clamp(34px,4.4vw,54px)}h2{font-size:clamp(26px,3vw,36px)}
.w{width:100%;max-width:1320px;margin:0 auto;padding:0 var(--gap)}
.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;z-index:9;background:#fff;padding:8px 14px}
.flag{background:var(--ink);color:#fff;font-size:15px;line-height:1.45}.flag .w{padding-top:9px;padding-bottom:9px}
.bar .w{display:flex;align-items:center;justify-content:space-between;gap:12px 32px;min-height:84px}
.bar .home{text-decoration:none;font-size:23px;flex:none;max-width:60%}.bar .home img{height:60px;width:auto;max-width:260px;object-fit:contain;object-position:left}.bar .bm img{height:26px;width:auto}
.bar nav{display:flex;flex-wrap:wrap;gap:4px 28px;font-size:16px}.bar nav a{text-decoration:none;padding:8px 0}.bar nav a:hover{text-decoration:underline}
.cover{width:100%;object-fit:cover}
.sign{background:var(--main);color:#fff}.tag{font-size:clamp(18px,1.7vw,22px);line-height:1.4;margin-top:14px;max-width:30em}
.now{margin-top:26px;line-height:1.55}.now b{font-weight:600}
.acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px 28px}.acts a:not(.btn),.acts button{padding:10px 0;font:500 17px/1.3 ${TEXT};background:none;border:0;color:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em;cursor:pointer}
.btn{display:inline-flex;align-items:center;min-height:52px;padding:0 24px;background:var(--main);color:#fff;font:600 17px/1.2 ${TEXT};text-decoration:none}.btn:hover{text-decoration:underline}
.bild .cover{height:clamp(260px,44vw,600px)}.bild .w{display:grid;grid-template-columns:minmax(0,620px) minmax(0,1fr);gap:0 56px}
.bild .sign{position:relative;padding:44px 48px 48px;margin-top:-150px}.bild .acts{align-content:center;padding:28px 0}.bild.nopic .sign{margin-top:0}
.geteilt{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);background:var(--main)}.geteilt .cover{height:100%;min-height:clamp(420px,44vw,640px);max-height:760px}.geteilt.nopic{grid-template-columns:1fr}
.geteilt .sign{align-self:center;padding:56px var(--gap);padding-left:max(var(--gap),calc((100vw - 1320px)/2 + var(--gap)))}.sign .btn{background:#fff;color:var(--main)}.sign .acts,.ruhig .acts{margin-top:30px}
.ruhig{padding:clamp(28px,5vw,72px) 0 clamp(44px,5vw,72px)}.ruhig h1{font-size:clamp(38px,5vw,64px);color:var(--main)}
section{scroll-margin-top:16px;padding:clamp(48px,6vw,88px) 0}section h2{margin-bottom:28px}main>section:not(.offers)+section:not(.offers):not(.legal){padding-top:0}
.side{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:12px 56px}
.big{font-size:clamp(21px,2.1vw,28px);line-height:1.42;text-wrap:pretty}.txt{max-width:40em}.txt p+p{margin-top:18px}.about.pic{grid-template-columns:minmax(0,7fr) minmax(0,5fr);align-items:center}.about.pic img{width:100%;max-height:560px;object-fit:cover}
.info{background:var(--soft);padding:clamp(44px,5vw,72px) 0}.info .w{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:44px 64px}.info section{padding:0}.info h2{font-size:clamp(24px,2.2vw,28px);margin-bottom:16px}
.state{font-weight:600;margin-bottom:10px}
.times{border-collapse:collapse;width:100%;max-width:400px}.times td,.times th{padding:5px 0;text-align:left;font-weight:400;vertical-align:top}.times td{text-align:right;white-space:nowrap}.times .now td,.times .now th{font-weight:600}
.find p+p{margin-top:12px}.find .no{font-size:22px;line-height:1.3;font-weight:600;text-decoration:none}
.serv li{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:4px 32px;align-items:baseline;padding:20px 0;border-top:1px solid var(--line)}.serv li:first-child{border-top:0;padding-top:4px}.serv h3{font-size:clamp(20px,1.9vw,25px)}.serv p{color:var(--muted)}
.goods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:44px clamp(16px,2.4vw,32px)}.goods.many{grid-template-columns:repeat(3,minmax(0,1fr))}
.goods img{width:100%;aspect-ratio:16/9;object-fit:cover;margin-bottom:14px}.goods .many img{aspect-ratio:4/3}.goods .line{display:flex;justify-content:space-between;align-items:baseline;gap:4px 20px;flex-wrap:wrap;font-size:clamp(19px,1.7vw,23px)}.goods .price{white-space:nowrap}.goods h3{font-size:1em}.goods li>p{color:var(--muted)}
.small{color:var(--muted);font-size:15px;margin-top:28px}
.offers{background:var(--main);color:#fff}.offers h2{font:500 19px/1.4 ${TEXT};margin-bottom:22px}.offers li{display:grid;grid-template-columns:1fr;gap:28px 56px;align-items:center}.offers li+li{margin-top:44px;padding-top:44px;border-top:1px solid rgb(255 255 255/.35)}
.offers .pic{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}.offers h3{font-size:clamp(28px,3.4vw,42px);margin-bottom:16px;text-wrap:balance}.offers p{font-size:19px;max-width:34em}.offers .till{margin-top:18px;font-size:16px}.offers img{width:100%;max-height:420px;object-fit:cover}
.gal{display:flex;flex-wrap:wrap;gap:8px;padding:0 8px}.gal li{height:clamp(220px,30vw,430px);flex:1 1 45%}.gal .t{flex-basis:28%}.gal .t:nth-child(3n+2){flex-basis:38%}.gal img{height:100%;width:100%;object-fit:cover}
.legal{border-top:1px solid var(--line);padding:36px 0 28px;font-size:15px;line-height:1.55;color:var(--muted)}.legal h2{font:600 16px/1.4 ${TEXT};color:var(--ink);margin-bottom:6px}.legal .small{margin-top:12px}
.foot{border-top:1px solid var(--line);font-size:15px;color:var(--muted)}.foot .w{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px 32px;padding-top:22px;padding-bottom:26px}.foot img{height:24px;width:auto}.foot nav{display:flex;flex-wrap:wrap;gap:6px 22px}
.hint{border:1px dashed #a9afb9;padding:16px;color:var(--muted);font-size:15px}.offers .hint{color:#fff;border-color:#fff}
.crumb{font-size:15px;color:var(--muted);padding-top:12px}.lead{max-width:40em;margin-top:18px;font-size:19px}.over section{padding-top:32px;padding-bottom:24px}
.shops{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px clamp(16px,2.4vw,32px);margin-top:40px}.shops a{text-decoration:none;display:block}.shops a:hover h2{text-decoration:underline}
.shops h2{font-size:22px;margin:14px 0 4px}.shops p{font-size:16px;color:var(--muted);line-height:1.5}
.shops img,.shops .none{width:100%;aspect-ratio:3/2;object-fit:cover}.shops img.asis{object-fit:contain;border:1px solid var(--line);padding:18px}.shops .none{background:var(--soft)}
.more{margin-bottom:40px;border-top:1px solid var(--line);padding-top:26px}.more h2{font-size:20px}.more ul{display:flex;flex-wrap:wrap;gap:8px 24px;margin-top:10px}
@media (max-width:900px){.bild .w{grid-template-columns:1fr}.bild .sign{margin-top:-72px;padding:32px 30px 34px}.bild .acts{padding:22px 0 0}.geteilt{grid-template-columns:1fr}.geteilt .cover{order:-1;min-height:0;height:62vw}.geteilt .sign{padding-top:36px;padding-bottom:40px}.side,.about.pic,.offers .pic{grid-template-columns:1fr}.side h2{margin-bottom:12px}.shops,.goods.many{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.bar .w{min-height:68px}.bar .home img{height:46px;max-width:190px}.bar .home{font-size:20px}.bar nav a:not(.keep){display:none}.bild .cover{height:74vw}.bild .sign{margin:-44px calc(var(--gap)*-1) 0 0;padding:26px 22px 28px}.acts .btn{width:100%;justify-content:center}.acts{gap:4px 24px}
.goods,.goods.many{gap:30px}.goods,.goods.many,.shops{grid-template-columns:1fr}.serv li{grid-template-columns:1fr;padding:16px 0}.gal li,.gal .t,.gal .t:nth-child(3n+2){height:56vw;flex-basis:100%}.gal{gap:6px;padding:0 6px}.offers p{font-size:17px}}
`.trim();

const SHARE = `document.querySelectorAll('[data-share]').forEach(function(b){b.hidden=false;b.addEventListener('click',function(){var d={title:document.title,url:b.dataset.share};if(navigator.share){navigator.share(d).catch(function(){})}else if(navigator.clipboard){navigator.clipboard.writeText(d.url).then(function(){b.lastElementChild.textContent='Link kopiert'})}})});`;
const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

type Head = { title: string; description: string; url: string; image: string | null; index: boolean; palette: Palette; font: FontId; ld: unknown[]; script?: boolean };
function shell(h: Head, body: string, c: Pick<Ctx, 'site' | 'logo'>, legal: string) {
  const style = css(h.palette, h.font);
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(h.title)}</title><meta name="description" content="${esc(h.description)}">
<meta name="robots" content="${h.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">${h.index ? `<link rel="canonical" href="${esc(h.url)}">` : ''}
<meta property="og:type" content="website"><meta property="og:locale" content="de_DE"><meta property="og:site_name" content="BringMove"><meta property="og:title" content="${esc(h.title)}"><meta property="og:description" content="${esc(h.description)}"><meta property="og:url" content="${esc(h.url)}">${h.image ? `<meta property="og:image" content="${esc(h.image)}">` : ''}
<meta name="twitter:card" content="${h.image ? 'summary_large_image' : 'summary'}"><link rel="icon" href="/favicon-32.png" type="image/png">
<style>${style}</style>${h.ld.map(jsonLd).join('')}</head>
<body><a class="skip" href="#inhalt">Zum Inhalt</a>${body}
<footer class="foot"><div class="w"><a href="${esc(c.site)}/"><img src="${esc(c.logo)}" alt="BringMove, lokale Geschäfte" width="114" height="24"></a><nav aria-label="Rechtliches">${legal}<a href="${esc(c.site)}/datenschutz/">Datenschutz</a><a href="${esc(c.site)}/kontakt/">Seite melden</a></nav></div></footer>
${h.script ? `<script>${SHARE}</script>` : ''}</body></html>`;
  const headers = {
    'content-security-policy': `default-src 'none'; img-src 'self' data:; style-src ${hash(style)}; script-src ${h.script ? hash(SHARE) : "'none'"}; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()', ...(h.index ? {} : { 'x-robots-tag': 'noindex' }),
  };
  return { html, headers };
}
const bar = (c: Pick<Ctx, 'site' | 'logo'>) => `<header class="bar"><div class="w"><a class="bm" href="${esc(c.site)}/"><img src="${esc(c.logo)}" alt="BringMove, zur Startseite" width="124" height="26"></a></div></header>`;
/** Überschrift in der Ladenschrift */
const h2 = (t: string) => `<h2>${esc(t)}</h2>`;

export const socialUrl = (k: SocialId, v: string) => k === 'whatsapp' ? `https://wa.me/${v.replace(/\D/g, '').replace(/^0(?!0)/, '49').replace(/^00/, '')}` : v;
const tel = (v: string) => 'tel:' + v.replace(/[^\d+]/g, '');
const routeUrl = (d: Doc) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${d.contact.street}, ${d.contact.zip} ${d.contact.city}`)}`;
export const pageTitle = (d: Doc) => d.branch === 'other' ? `${d.name}${d.contact.city ? ` in ${d.contact.city}` : ''}` : `${d.name}${d.contact.city ? ` – ${BRANCHES[d.branch].name} in ${d.contact.city}` : ''}`;
export const pageDescription = (d: Doc) => cut(d.seo || [d.tagline, d.about.text].filter(Boolean).map(t => t.replace(/([^.!?])$/, '$1.')).join(' ') || `${pageTitle(d)}. Öffnungszeiten, Adresse und Kontakt.`, 155);
export const currentOffers = (d: Doc, today: string) => d.offers.filter(o => !o.until || o.until >= today);

function ld(d: Doc, c: Ctx) {
  const image = c.img(d.cover) ?? c.img(d.logo), same = (Object.keys(SOCIAL) as SocialId[]).filter(k => k !== 'whatsapp' && d.social[k]).map(k => d.social[k]);
  const hours = DAYS.flatMap(day => (d.hours[day] ?? []).map(([opens, closes]) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${SCHEMA_DAY[day]}`, opens, closes })));
  return { '@context': 'https://schema.org', '@type': BRANCHES[d.branch].schema, '@id': c.url, name: d.name, url: c.url, description: pageDescription(d), ...(image ? { image } : {}), telephone: d.contact.phone, email: d.contact.email,
    address: { '@type': 'PostalAddress', streetAddress: d.contact.street, postalCode: d.contact.zip, addressLocality: d.contact.city, addressCountry: 'DE' },
    ...(hours.length ? { openingHoursSpecification: hours } : {}), ...(same.length || d.contact.website ? { sameAs: [d.contact.website, ...same].filter(Boolean) } : {}) };
}

const COMPACT: SectionId[] = ['hours', 'contact', 'social'];
export function renderSite(d: Doc, c: Ctx, today: string) {
  const edit = c.mode === 'edit', open = openState(d.hours, c.at), hint = (t: string) => edit ? `<p class="hint">${t}</p>` : '';
  const pic = (id: string | null, alt: string, cls = '', lazy = true) => { const u = c.img(id); return u ? `<img${cls ? ` class="${cls}"` : ''} src="${esc(u)}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}>` : ''; };
  const place = [d.contact.street, [d.contact.zip, d.contact.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  /* Öffnungszeiten wie auf dem Türschild: gleiche Tage hintereinander in einer Zeile */
  const todayKey = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'][new Date(today + 'T12:00:00Z').getUTCDay()], days: { from: string; to: string; time: string; now: boolean }[] = [];
  for (const x of DAYS) { const time = (d.hours[x] ?? []).map(r => `${r[0]} – ${r[1]}`).join('<br>') || 'geschlossen', last = days[days.length - 1], now = x === todayKey; if (last?.time === time) { last.to = x; last.now ||= now; } else days.push({ from: x, to: x, time, now }); }
  // Galerie in Dreierreihen, der Rest zu zweit: nie ein einzelnes aufgeblasenes Bild am Ende
  const g = d.gallery.length, threes = g % 3 === 1 ? Math.max(0, g - 4) : g - (g % 3);
  const lead = (t: string) => { const [first = '', ...rest] = t.split(/\n{2,}/).map(x => x.trim()).filter(Boolean); return first.length > 260 ? paragraphs(t) : paragraphs(first).replace('<p>', '<p class="big">') + paragraphs(rest.join('\n\n')); };
  const inner: Record<SectionId, () => string> = {
    about: () => d.about.text ? `<div class="txt">${lead(d.about.text)}</div>` : hint('Erzähl hier, was dein Geschäft ausmacht.') || (c.img(d.about.image) ? ' ' : ''),
    hours: () => !DAYS.some(x => d.hours[x]?.length) ? hint('Hier stehen deine Öffnungszeiten.') : `<table class="times"><tbody>${days.map(x => `<tr${x.now ? ' class="now"' : ''}><th scope="row">${DAY_LABEL[x.from]}${x.to === x.from ? '' : ` bis ${DAY_LABEL[x.to]}`}</th><td>${x.time}</td></tr>`).join('')}</tbody></table>`,
    contact: () => { const li = [place && `<p>${esc(d.contact.street)}<br>${esc(`${d.contact.zip} ${d.contact.city}`.trim())}</p>`, d.contact.phone && `<p><a class="no" href="${esc(tel(d.contact.phone))}">${esc(d.contact.phone)}</a></p>`,
      d.contact.email && `<p><a href="mailto:${esc(d.contact.email)}">${esc(d.contact.email)}</a></p>`, d.contact.website && `<p><a href="${esc(d.contact.website)}" rel="nofollow ugc noopener">${esc(d.contact.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></p>`].filter(Boolean); return li.length ? `<div class="find">${li.join('')}</div>` : hint('Hier stehen Adresse, Telefon und E-Mail.'); },
    services: () => d.services.length ? `<ul class="serv">${d.services.map(s => `<li><h3 class="h">${esc(s.name)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}</li>`).join('')}</ul>` : hint('Hier stehen deine Leistungen.'),
    highlights: () => d.highlights.length ? `<ul class="goods${d.highlights.length > 4 ? ' many' : ''}">${d.highlights.map(h => `<li>${pic(h.image, h.name)}<div class="line"><h3 class="h">${esc(h.name)}</h3>${h.price ? `<p class="price">${esc(h.price)}</p>` : ''}</div>${h.text ? `<p>${esc(h.text)}</p>` : ''}</li>`).join('')}</ul>${d.highlights.some(h => h.price) ? '<p class="small">Eine Auswahl. Verkauf direkt im Geschäft.</p>' : ''}` : hint('Zeig hier bis zu acht Dinge, auf die du stolz bist.'),
    offers: () => { const list = currentOffers(d, today); return list.length ? `<ul>${list.map(o => { const img = pic(o.image, ''); return `<li${img ? ' class="pic"' : ''}><div><h3 class="h">${esc(o.title)}</h3>${paragraphs(o.text)}${o.until ? `<p class="till">Bis ${dm(o.until)}</p>` : ''}</div>${img}</li>`; }).join('')}</ul>` : hint(d.offers.length ? 'Deine Angebote sind abgelaufen und werden nicht mehr gezeigt.' : 'Hier stehen Angebote und Neuigkeiten.'); },
    gallery: () => d.gallery.length ? `<ul class="gal">${d.gallery.map((g, i) => `<li${i < threes ? ' class="t"' : ''}>${pic(g.image, g.alt || `${d.name}, Bild ${i + 1}`)}</li>`).join('')}</ul>` : hint('Hier erscheinen deine Bilder.'),
    social: () => { const k = (Object.keys(SOCIAL) as SocialId[]).filter(x => d.social[x]); return k.length ? `<ul class="find">${k.map(x => `<li><a href="${esc(socialUrl(x, d.social[x]))}" rel="nofollow ugc noopener">${SOCIAL[x]}</a></li>`).join('')}</ul>` : hint('Hier stehen deine Links zu Instagram, Facebook und Co.'); },
  };
  const shown = d.sections.filter(s => s.on).map(s => ({ id: s.id, html: inner[s.id](), title: s.title || (s.id === 'highlights' ? BRANCHES[d.branch].highlights : SECTIONS[s.id].title) })).filter(s => s.html);
  const open1 = (s: (typeof shown)[number], cls = '') => `<section id="${s.id}" data-part="${s.id}"${cls ? ` class="${cls}"` : ''}>`;
  const wide = (s: (typeof shown)[number]) => { const img = s.id === 'about' ? pic(d.about.image, d.name) : '';
    if (img) return `${open1(s)}<div class="w side about pic"><div>${h2(s.title)}${s.html}</div>${img}</div></section>`;
    if (s.id === 'about' || s.id === 'services') return `${open1(s)}<div class="w side">${h2(s.title)}${s.html}</div></section>`;
    if (s.id === 'gallery' && d.gallery.length) return `${open1(s)}<div class="w">${h2(s.title)}</div>${s.html}</section>`;
    return `${open1(s, s.id === 'offers' ? 'offers' : '')}<div class="w">${h2(s.title)}${s.html}</div></section>`; };
  // Öffnungszeiten, Kontakt und Social stehen, wenn sie aufeinander folgen, nebeneinander auf einer hellen Fläche
  let main = '';
  for (let i = 0; i < shown.length;) { let j = i; while (j < shown.length && COMPACT.includes(shown[j].id)) j++;
    if (j > i) { main += `<div class="info"><div class="w">${shown.slice(i, j).map(s => `${open1(s)}${h2(s.title)}${s.html}</section>`).join('')}</div></div>`; i = j; } else main += wide(shown[i++]); }

  const cover = d.layout === 'ruhig' ? '' : pic(d.cover, d.layout === 'bild' ? '' : d.name, 'cover', false), title = `<h1>${esc(d.name || 'Name deines Geschäfts')}</h1>${d.tagline ? `<p class="tag">${esc(d.tagline)}</p>` : ''}${place || open ? `<p class="now">${[open && `<b>${esc(open.label)}</b>`, esc(place)].filter(Boolean).join('<br>')}</p>` : ''}`;
  const acts = `<div class="acts">${[d.contact.phone && `<a class="btn on" href="${esc(tel(d.contact.phone))}">Anrufen: ${esc(d.contact.phone)}</a>`, place && `<a href="${esc(routeUrl(d))}" rel="noopener">Route planen</a>`,
    d.contact.email && `<a href="mailto:${esc(d.contact.email)}">E-Mail schreiben</a>`, `<button type="button" data-share="${esc(c.url)}"${edit ? '' : ' hidden'}><span>Seite teilen</span></button>`].filter(Boolean).join('')}</div>`;
  const no = cover ? '' : ' nopic', hero = d.layout === 'geteilt' ? `<div class="geteilt${no}" data-part="top"><div class="sign">${title}${acts}</div>${cover}</div>`
    : d.layout === 'ruhig' ? `<div class="ruhig" data-part="top"><div class="w">${title}${acts}</div></div>` : `<div class="bild${no}" data-part="top">${cover}<div class="w"><div class="sign">${title}</div>${acts}</div></div>`;
  const links = shown.filter(s => ['highlights', 'services', 'offers', 'gallery'].includes(s.id)).slice(0, 3).concat(shown.filter(s => s.id === 'contact')), logo = pic(d.logo, d.name, '', false);
  const head = `<header class="bar"><div class="w"><a class="home" href="#inhalt">${logo || `<span class="h">${esc(d.name)}</span>`}</a><nav aria-label="Auf dieser Seite">${links.map(s => `<a${s.id === 'contact' ? ' class="keep"' : ''} href="#${s.id}">${esc(s.id === 'contact' ? 'Kontakt' : s.title)}</a>`).join('')}</nav></div></header>`;
  const im = d.imprint, register = [im.registerCourt, im.registerNo].filter(Boolean).join(', ');
  const imprint = `<section class="legal" id="impressum" data-part="legal"><div class="w"><h2>Impressum</h2>${im.company ? `<p>${esc(`${im.company}${im.legalForm && !im.company.includes(im.legalForm) ? ` (${im.legalForm})` : ''}`)}<br>${esc(place)}${im.representative ? `<br>Vertreten durch: ${esc(im.representative)}` : ''}<br>${d.contact.phone ? `Telefon: ${esc(d.contact.phone)}<br>` : ''}${d.contact.email ? `E-Mail: ${esc(d.contact.email)}` : ''}${register ? `<br>Register: ${esc(register)}` : ''}${im.vatId ? `<br>USt-IdNr.: ${esc(im.vatId)}` : ''}</p>` : hint('Hier steht dein Impressum.')}
<p class="small">Für die Inhalte dieser Seite ist ${esc(im.company || d.name || 'das Geschäft')} verantwortlich. BringMove stellt nur die Webseite bereit.</p></div></section>`;
  const flag = c.test ? 'Testseite: Dieses Geschäft ist frei erfunden. Name, Adresse, Kontaktdaten und Angebote sind Beispiele.' : c.mode === 'preview' ? 'Vorschau: Diese Seite ist noch nicht veröffentlicht. Nur wer den Link kennt, sieht sie.' : '';
  const image = c.img(d.cover) ?? c.img(d.logo), index = c.index && !c.test && c.mode === 'public';
  return shell({ title: pageTitle(d), description: pageDescription(d), url: c.url, image, index, palette: d.palette, font: d.font, ld: index ? [ld(d, c)] : [], script: !edit },
    `${flag ? `<div class="flag"><p class="w">${flag}</p></div>` : ''}${head}<main id="inhalt">${hero}${main}${imprint}</main>`,
    c, `${c.cityUrl ? `<a href="${esc(c.cityUrl)}">Geschäfte in ${esc(d.contact.city)}</a>` : ''}<a href="#impressum">Impressum${d.name ? ` ${esc(d.name)}` : ''}</a>`);
}

/* ---------- Übersichten ---------- */
export type Card = { name: string; url: string; branch: string; place: string; tagline: string; image: string | null; logo: string | null; open: { open: boolean; label: string } | null };
export type Overview = { title: string; h1: string; description: string; lead: string; url: string; index: boolean; crumbs: { name: string; url: string }[]; cards: Card[]; more: { title: string; links: { name: string; url: string }[] }[] };
export function renderOverview(o: Overview, c: Pick<Ctx, 'site' | 'logo'>) {
  const cards = o.cards.map(x => `<li><a href="${esc(x.url)}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" decoding="async">` : x.logo ? `<img class="asis" src="${esc(x.logo)}" alt="" loading="lazy" decoding="async">` : '<div class="none"></div>'}${h2(x.name)}<p>${esc([x.branch, x.place].filter(Boolean).join(' · '))}</p>${x.open ? `<p>${esc(x.open.label)}</p>` : ''}${x.tagline ? `<p>${esc(x.tagline)}</p>` : ''}</a></li>`).join('');
  const data = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...o.crumbs, { name: o.h1, url: o.url }].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.url })) },
    { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: o.cards.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: x.url, name: x.name })) }];
  return shell({ title: o.title, description: o.description, url: o.url, image: o.cards.find(x => x.image)?.image ?? null, index: o.index, palette: 'blau', font: 'klar', ld: o.index ? data : [] },
    `${bar(c)}<main class="w over" id="inhalt">${o.crumbs.length ? `<nav class="crumb" aria-label="Pfad">${o.crumbs.map(x => `<a href="${esc(x.url)}">${esc(x.name)}</a> › `).join('')}${esc(o.h1)}</nav>` : ''}<section><h1>${esc(o.h1)}</h1><p class="lead">${esc(o.lead)}</p><ul class="shops">${cards}</ul></section>
${o.more.filter(m => m.links.length).map(m => `<div class="more">${h2(m.title)}<ul>${m.links.map(l => `<li><a href="${esc(l.url)}">${esc(l.name)}</a></li>`).join('')}</ul></div>`).join('')}</main>`, c, '');
}
/** Schlichte Hinweisseite (pausiert, gibt es nicht) */
export const renderNote = (title: string, text: string, c: Pick<Ctx, 'site' | 'logo'>, url: string) => shell({ title: `${title} | BringMove`, description: text, url, image: null, index: false, palette: 'blau', font: 'klar', ld: [] },
  `${bar(c)}<main class="w over" id="inhalt"><section><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p></section></main>`, c, '');
