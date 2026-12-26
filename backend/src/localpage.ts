/* BringMove Local: aus den gespeicherten Angaben wird fertiges HTML (Seite eines Geschäfts, Übersichten nach Ort, Branche, Thema).
 * Reine Funktionen ohne Datenbank: Dieselbe Darstellung liefert die öffentliche Seite, der Vorschau-Link und die Vorschau im Editor (auch in der Browser-Demo).
 * Alles aus Eingaben geht durch esc(). Kein fremdes Skript, keine fremden Schriften, keine Cookies. */
import { createHash } from 'node:crypto';
import { DAYS, openState, type Hours } from './shops.ts';
import { ACTIONS, ACTION_LABEL, BRANCHES, PALETTES, SECTIONS, iconFor, type ActionId, type Colors, type FontId, type LayoutId, type Palette, type SectionId } from './localdesign.ts';
import { BRAND, ICONS, type IconId } from './localicons.ts';

export type Doc = {
  branch: string; palette: Palette; font: FontId; layout: LayoutId; name: string; headline: string; tagline: string; logo: string | null; cover: string | null; seo: string;
  /** Text auf dem farbigen Knopf (leer = Vorschlag) und was er tut */ action: { kind: ActionId; label: string }; perks: { text: string; icon: IconId }[]; /** Banner am Ende, leer = Spruch der Branche */ closing: string;
  contact: { street: string; zip: string; city: string; phone: string; email: string; website: string };
  imprint: { company: string; legalForm: string; representative: string; registerCourt: string; registerNo: string; vatId: string };
  hours: Hours; social: Record<SocialId, string>; about: { text: string; image: string | null };
  services: { name: string; text: string; image: string | null }[]; highlights: { name: string; text: string; price: string; image: string | null }[];
  offers: { title: string; text: string; until: string; image: string | null }[]; gallery: { image: string; alt: string }[];
  sections: { id: SectionId; on: boolean; title: string }[];
};
/** Ältere gespeicherte Seiten kennen die neueren Felder noch nicht */
export const complete = (d: Doc): Doc => ({ ...d, headline: d.headline ?? '', closing: d.closing ?? '', perks: d.perks ?? [], action: d.action ?? { kind: 'call', label: '' }, services: d.services.map(x => ({ ...x, image: x.image ?? null })) });
export const SOCIAL = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp' } as const;
export type SocialId = keyof typeof SOCIAL;
/** public = echte Seite, app = dieselbe Seite in der App, preview = Vorschau-Link, edit = im Editor mit Hinweisen auf leere Abschnitte */
export type Ctx = { mode: 'public' | 'app' | 'preview' | 'edit'; url: string; site: string; img: (id: string | null) => string | null; logo: string; /** Symbolbild der Branche, solange das Geschäft kein eigenes Titelbild hat */ stock?: (branch: string) => string; index: boolean; test: boolean; at: number; cityUrl?: string | null; /** „Folgen“ führt in die App */ follow?: string | null };

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const jsonLd = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const svg = (src: string, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" aria-hidden="true" focusable="false">${src}</svg>`;
const icon = (id: IconId, cls = '') => svg(ICONS[id], cls);
const paragraphs = (t: string) => t.split(/\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

const DAY_LABEL: Record<string, string> = { mo: 'Montag', di: 'Dienstag', mi: 'Mittwoch', do: 'Donnerstag', fr: 'Freitag', sa: 'Samstag', so: 'Sonntag' };
const SCHEMA_DAY: Record<string, string> = { mo: 'Monday', di: 'Tuesday', mi: 'Wednesday', do: 'Thursday', fr: 'Friday', sa: 'Saturday', so: 'Sunday' };

const TEXT = '"Instrument",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const HEAD: Record<FontId, string> = { klar: '700 1em/1.12 ' + TEXT, klassisch: '400 1em/1.14 "Young Serif",Georgia,serif', kraeftig: '800 1em/1.04 "Sofia Condensed","Arial Narrow",' + TEXT };
const FILE: Record<FontId, string> = { klar: '', klassisch: '@font-face{font-family:"Young Serif";src:url("/assets/fonts/young-serif.woff2") format("woff2");font-weight:400;font-display:swap}', kraeftig: '@font-face{font-family:"Sofia Condensed";src:url("/assets/fonts/sofia-condensed.woff2") format("woff2");font-weight:400 900;font-display:swap}' };
/* Gestaltung nach den Vorlagen des Eigentümers (24.12.2026): Kopf mit Logo, Menü und farbigem Knopf, großes Titelbild mit Etikett, Leiste mit Vorteilen,
 * „Über uns“ mit Foto, Kacheln mit Bild oder Symbol, farbiges Banner, dunkler Fuß. Auf Fotos liegt immer ein Verlauf, damit Schrift lesbar bleibt. */
const css = (p: Palette, f: FontId) => { const c: Colors = PALETTES[p], light = c.hero === 'light', base = light ? c.soft : c.deep, ban = c.ban ?? c.deep, onBan = c.onBan ?? W, bright = c.on === W ? W : 'var(--btn)'; return `
@font-face{font-family:"Instrument";src:url("/assets/fonts/instrument.woff2") format("woff2");font-weight:400 700;font-display:swap}${FILE[f]}
:root{--main:${c.main};--soft:${c.soft};--btn:${c.btn};--on:${c.on};--deep:${c.deep};--ink:#1c1f24;--muted:#565d68;--line:#e0e3e8;--gap:clamp(20px,4.6vw,64px);--r:12px}
*,*::before,*::after{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
body{margin:0;background:#fff;color:var(--ink);font:400 17px/1.6 ${TEXT};overflow-wrap:break-word}
img{display:block;max-width:100%}svg{display:block;width:24px;height:24px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}svg.fill{fill:currentColor;stroke:none}
a{color:inherit;text-underline-offset:.2em;text-decoration-thickness:1px}a:hover{text-decoration-thickness:2px}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid currentColor;outline-offset:3px}
h1,h2,h3,p,ul{margin:0;padding:0}ul{list-style:none}
h1,h2{text-wrap:balance}h1,h2,.h{font:${HEAD[f]}}h1{font-size:clamp(36px,4.5vw,60px)}h2{font-size:clamp(26px,2.7vw,36px)}
.w{width:100%;max-width:1240px;margin:0 auto;padding:0 var(--gap)}
.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;z-index:9;background:#fff;padding:8px 14px}
.flag{background:var(--ink);color:#fff;font-size:15px;line-height:1.45}.flag .w{padding-top:9px;padding-bottom:9px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:10px 24px;border:0;border-radius:10px;background:var(--btn);color:var(--on);font:600 17px/1.2 ${TEXT};text-decoration:none;text-align:center;cursor:pointer}.btn svg{width:20px;height:20px}.btn:hover{text-decoration:underline}
.btn.round{border-radius:26px}.btn.line{background:none;color:inherit;box-shadow:inset 0 0 0 1.5px currentColor}
.bar{background:${c.top ? 'var(--deep)' : '#fff'};color:${c.top ? '#fff' : 'var(--ink)'}}.bar .w{display:flex;align-items:center;gap:12px 32px;min-height:76px}
.bar .home{text-decoration:none;font-size:22px;margin-right:auto}.bar .home img{height:52px;width:auto;max-width:230px;object-fit:contain;object-position:left}.bar .bm{background:#fff;border-radius:8px;padding:6px 10px}.bar .bm img{height:26px;width:auto}${c.top ? '.bar .home:not(.bm) img{background:#fff;border-radius:8px;padding:5px 8px}' : ''}
.bar nav{display:flex;flex-wrap:wrap;gap:4px 26px;font-size:16px;font-weight:500}.bar nav a{text-decoration:none;padding:8px 0}.bar nav a:hover{text-decoration:underline}.bar .btn{min-height:44px;padding:8px 18px;font-size:16px;flex:none}
.hero{position:relative;overflow:hidden;background:${base};color:${light ? 'var(--ink)' : '#fff'}}.hero .w{position:relative;display:flex;align-items:center;min-height:clamp(460px,43vw,620px);padding-top:52px;padding-bottom:56px}.hero .in{max-width:600px}
.hero .cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.hero .cover+.w::before{content:"";position:absolute;inset:0 -50vw;background:linear-gradient(90deg,${base} 27%,${base}e6 41%,${base}99 52%,${base}26 64%,${base}00 74%)}.hero .in{position:relative}
.hero .deco{position:absolute;right:max(var(--gap),calc((100% - 1240px)/2 + var(--gap)));top:50%;width:min(36%,400px);height:auto;aspect-ratio:1;transform:translateY(-50%);stroke-width:.8;color:${light ? 'var(--main)' : 'var(--btn)'};opacity:.5}
.pill{display:inline-flex;padding:7px 14px;border-radius:8px;background:var(--btn);color:var(--on);font-size:16px;font-weight:600;line-height:1.3}.hero h1{margin-top:18px}
.tag{font-size:clamp(18px,1.6vw,22px);line-height:1.45;margin-top:16px;max-width:27em}.hero .now{margin-top:18px;line-height:1.5;display:flex;gap:10px;align-items:flex-start;text-wrap:balance}.now svg{width:20px;height:20px;margin-top:3px}.now b{font-weight:600}
.acts{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:28px}
.hero.split{background:${base}}.hero.split .w{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px}.hero.split .cover{position:static;height:clamp(320px,34vw,480px);border-radius:var(--r)}
.sign{position:absolute;right:12px;bottom:12px;padding:3px 8px;border-radius:4px;background:rgb(0 0 0/.6);color:#fff;font-size:13px;line-height:1.4}
.hero.plain{background:var(--soft);color:var(--ink)}.hero.plain .w{min-height:0;justify-content:center;text-align:center;padding-top:clamp(48px,6vw,88px);padding-bottom:clamp(48px,6vw,88px)}.hero.plain .in{max-width:760px}.hero.plain .tag{margin-left:auto;margin-right:auto}.hero.plain .now,.hero.plain .acts{justify-content:center}
.perks{background:${c.band ? 'var(--deep)' : light ? '#fff' : 'var(--soft)'};color:${c.band ? '#fff' : 'var(--ink)'};border-top:1px solid ${c.band ? 'rgb(255 255 255/.16)' : 'transparent'}}.hero.plain+.perks:not(:empty){border-top-color:var(--line)}.perks ul{display:flex;flex-wrap:wrap;justify-content:space-around;gap:24px 16px;padding-top:28px;padding-bottom:28px}
.perks li{flex:1 1 150px;max-width:260px;display:grid;justify-items:center;gap:10px;text-align:center;font-weight:600;line-height:1.35}.perks svg{width:32px;height:32px;color:${c.band ? bright : 'var(--main)'}}
section{scroll-margin-top:12px;padding:clamp(44px,5vw,76px) 0}section h2{margin-bottom:26px}.mid h2{text-align:center}.tint{background:var(--soft)}
.about .w{display:grid;gap:28px 64px;align-items:center}.about.pic .w{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.about h2{margin-bottom:16px}.about img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--r)}.about:not(.pic) .txt{max-width:46em}
.txt p+p,.txt details p{margin-top:16px}.txt summary{display:inline-flex;margin-top:22px;list-style:none}.txt summary::-webkit-details-marker{display:none}.txt details[open] summary{display:none}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:32px clamp(14px,1.8vw,24px)}.tiles.n1,.tiles.n2{grid-template-columns:repeat(2,minmax(0,1fr));max-width:720px;margin:0 auto}.tiles.n3,.tiles.n5,.tiles.n6,.tiles.n9{grid-template-columns:repeat(3,minmax(0,1fr))}.tiles.n1{grid-template-columns:minmax(0,360px);justify-content:center}
.tiles li{text-align:center}.tiles img,.tiles .ico{width:100%;aspect-ratio:3/2;border-radius:var(--r);object-fit:cover}.tiles .ico{display:grid;place-items:center;background:var(--soft);color:var(--main)}.tiles .ico svg{width:46px;height:46px;stroke-width:1.6}
.tint .tiles .ico{background:#fff}.tiles h3{hyphens:auto;font-size:19px;line-height:1.3;margin-top:14px;font-weight:700}.tiles p{color:var(--muted);font-size:16px;line-height:1.5;margin-top:4px}.tiles .price{color:var(--main);font-weight:700}
.tiles.round .ico{width:104px;aspect-ratio:1;border-radius:50%;margin:0 auto}
.small{color:var(--muted);font-size:15px;margin-top:26px}.mid .small{text-align:center}
.ban{position:relative;overflow:hidden;background:${ban};color:${onBan}}.ban+.ban{border-top:1px solid rgb(128 128 128/.35)}.ban img{position:absolute;right:0;top:0;width:52%;height:100%;object-fit:cover}.ban img+.w::before{content:"";position:absolute;inset:0 -50vw 0 -50vw;background:linear-gradient(90deg,${ban} 50%,${ban}cc 66%,${ban}66 100%)}
.ban .w{position:relative;display:flex;align-items:center;gap:24px 36px;padding-top:40px;padding-bottom:40px}.ban .w>*{position:relative}.ban .mark{width:64px;height:64px;stroke-width:1.4;color:${c.ban ? 'inherit' : bright}}.ban .t{flex:1;max-width:640px}.ban h2,.ban h3{font:${HEAD[f]};font-size:clamp(24px,2.7vw,34px);margin:0}.ban .pill{margin-bottom:12px;font-size:15px;padding:4px 10px}.ban p{margin-top:8px}.ban .btn{margin-left:auto;flex:none${c.ban ? ';background:#fff;color:var(--main)' : ''}}.ban .pill{${c.ban ? 'background:#fff;color:var(--main)' : ''}}
section.offers{padding:0}.offers h2.off{position:absolute;left:-9999px}
.gal{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.gal.two{grid-template-columns:repeat(2,minmax(0,1fr))}.gal.one{grid-template-columns:minmax(0,820px);justify-content:center}.gal img{width:100%;height:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.info{background:var(--soft);padding:clamp(44px,5vw,72px) 0}.info .w{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:40px 64px}.info section{padding:0}.info h2{font-size:clamp(22px,2vw,26px);margin-bottom:16px}
.times{border-collapse:collapse;width:100%;max-width:400px}.times td,.times th{padding:5px 0;text-align:left;font-weight:400;vertical-align:top}.times th{padding-right:16px}.times td{text-align:right;white-space:nowrap}.times .now td,.times .now th{font-weight:700}
.find li{display:flex;gap:12px;align-items:flex-start}.find li+li{margin-top:12px}.find svg{width:22px;height:22px;margin-top:3px;color:var(--main)}
.legal{padding:36px 0 32px;font-size:15px;line-height:1.55;color:var(--muted)}.legal h2{font:600 16px/1.4 ${TEXT};color:var(--ink);margin-bottom:6px}.legal .small{margin-top:12px}
.dark{background:#15181d;color:#fff}.dark .w{display:flex;flex-wrap:wrap;align-items:center;gap:16px 36px;padding-top:26px;padding-bottom:26px}.dark .name{font-size:21px;margin-right:auto}.dark ul{display:flex;gap:6px;margin-left:-10px}.dark ul a{display:grid;place-items:center;width:44px;height:44px}.dark nav{display:flex;flex-wrap:wrap;gap:4px 24px;font-size:16px}.dark nav a,.share{padding:8px 0}.share{font:inherit;color:inherit;background:none;border:0;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em;cursor:pointer}
.foot{border-top:1px solid var(--line);font-size:15px;color:var(--muted)}.foot .w{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px 32px;padding-top:18px;padding-bottom:20px}.foot img{height:22px;width:auto}.foot nav{display:flex;flex-wrap:wrap;gap:6px 22px}
.hint{border:1px dashed #8d95a1;border-radius:var(--r);padding:16px;color:var(--muted);font-size:15px;text-align:left}.ban .hint,.perks .hint{color:inherit;border-color:currentColor;flex:1}
.crumb{font-size:15px;color:var(--muted);padding-top:12px}.lead{max-width:40em;margin-top:18px;font-size:19px}.over section{padding-top:32px;padding-bottom:24px}
.shops{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px clamp(16px,2.4vw,32px);margin-top:40px}.shops a{text-decoration:none;display:block}.shops a:hover h2{text-decoration:underline}
.shops h2{font-size:22px;margin:14px 0 4px}.shops p{font-size:16px;color:var(--muted);line-height:1.5}
.shops img,.shops .none{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--r)}.shops img.asis{object-fit:contain;border:1px solid var(--line);padding:18px}.shops .none{background:var(--soft)}
.more{margin-bottom:40px;border-top:1px solid var(--line);padding-top:26px}.more h2{font-size:20px}.more ul{display:flex;flex-wrap:wrap;gap:8px 24px;margin-top:10px}
@media (max-width:900px){.bar nav{display:none}.hero.split .w{grid-template-columns:1fr;gap:32px}.tiles,.tiles.n3,.tiles.n5,.tiles.n6,.tiles.n9{grid-template-columns:repeat(2,minmax(0,1fr))}.about.pic .w{grid-template-columns:1fr}.shops{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.bar .w{min-height:64px;gap:12px}.bar .home{font-size:19px}.bar .home img{height:44px;max-width:150px}.bar .btn{padding:8px 14px;font-size:15px}
.hero .w{min-height:0;padding-top:36px;padding-bottom:36px}.hero:not(.split) .cover{height:84vw;bottom:auto}.hero:not(.split) .cover+.w{padding-top:58vw}.hero .cover+.w::before{inset:0 -20px;background:linear-gradient(180deg,${base}00 34vw,${base}bf 58vw,${base} 78vw)}.hero.split .cover{height:62vw}.hero:not(.split) .sign{top:12px;bottom:auto}.hero .deco{width:150px;top:14px;right:-34px;transform:none;opacity:.25}.acts .btn{width:100%}
.perks ul{display:grid;grid-template-columns:1fr 1fr}.perks li{max-width:none}.tiles{gap:26px 14px}.tiles h3{font-size:17px}.tiles p{font-size:15px}.gal,.gal.two{grid-template-columns:1fr 1fr;gap:8px}.gal li:first-child:nth-last-child(odd){grid-column:1/-1}
.ban img{width:100%;height:52vw;position:static}.ban img+.w::before{display:none}.ban .w{flex-direction:column;align-items:flex-start;padding-top:30px;padding-bottom:32px}.ban .mark{width:48px;height:48px}.ban .btn{width:100%;margin:0}.dark .w{flex-direction:column;align-items:flex-start}.shops{grid-template-columns:1fr}}
`.trim(); };
const W = '#FFFFFF';

/* Teilen, und auf der öffentlichen Seite zählen, wie oft jemand auf Anrufen, Route usw. tippt (nur eine Zahl je Tag, local.ts) */
const SHARE = `document.querySelectorAll('[data-share]').forEach(function(b){b.hidden=false;b.addEventListener('click',function(){var d={title:document.title,url:b.dataset.share};if(navigator.share){navigator.share(d).catch(function(){})}else if(navigator.clipboard){navigator.clipboard.writeText(d.url).then(function(){b.lastElementChild.textContent='Link kopiert'})}})});var z=document.querySelector('main').dataset.tipp;if(z&&navigator.sendBeacon)document.querySelectorAll('[data-tipp]').forEach(function(a){if(a!==document.querySelector('main'))a.addEventListener('click',function(){navigator.sendBeacon(z+a.dataset.tipp)})});`;
const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

type Head = { title: string; description: string; url: string; image: string | null; index: boolean; palette: Palette; font: FontId; ld: unknown[]; script?: boolean; /** Übersichten: Suchfeld und Karten */ find?: boolean; /** eigener dunkler Fuß des Geschäfts */ foot?: string };
function shell(h: Head, body: string, c: Pick<Ctx, 'site' | 'logo'>, legal: string) {
  const style = css(h.palette, h.font) + (h.find ? FIND : '');
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(h.title)}</title><meta name="description" content="${esc(h.description)}">
<meta name="robots" content="${h.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">${h.index ? `<link rel="canonical" href="${esc(h.url)}">` : ''}
<meta property="og:type" content="website"><meta property="og:locale" content="de_DE"><meta property="og:site_name" content="BringMove"><meta property="og:title" content="${esc(h.title)}"><meta property="og:description" content="${esc(h.description)}"><meta property="og:url" content="${esc(h.url)}">${h.image ? `<meta property="og:image" content="${esc(h.image)}">` : ''}
<meta name="twitter:card" content="${h.image ? 'summary_large_image' : 'summary'}"><link rel="icon" href="/favicon-32.png" type="image/png">
<style>${style}</style>${h.ld.map(jsonLd).join('')}</head>
<body><a class="skip" href="#inhalt">Zum Inhalt</a>${body}
${h.foot ?? ''}<footer class="foot"><div class="w"><a href="${esc(c.site)}/"><img src="${esc(c.logo)}" alt="BringMove, lokale Geschäfte" width="114" height="24"></a><nav aria-label="Rechtliches">${legal}${h.foot ? '' : `<a href="${esc(c.site)}/datenschutz/">Datenschutz</a>`}<a href="${esc(c.site)}/kontakt/">Seite melden</a></nav></div></footer>
${h.script ? `<script>${SHARE}</script>` : ''}</body></html>`;
  const headers = {
    'content-security-policy': `default-src 'none'; img-src 'self' data:; style-src ${hash(style)}; script-src ${h.script ? hash(SHARE) : "'none'"}; font-src 'self'; connect-src ${h.script ? "'self'" : "'none'"}; frame-ancestors 'none'; base-uri 'none'; form-action ${h.find ? "'self'" : "'none'"}`,
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()', ...(h.index ? {} : { 'x-robots-tag': 'noindex' }),
  };
  return { html, headers };
}
const bar = (c: Pick<Ctx, 'site' | 'logo'>, right = '') => `<header class="bar"><div class="w"><a class="bm" href="${esc(c.site)}/"><img src="${esc(c.logo)}" alt="BringMove, zur Startseite" width="124" height="26"></a>${right}</div></header>`;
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
export function renderSite(raw: Doc, c: Ctx, today: string) {
  const d = complete(raw), br = BRANCHES[d.branch], edit = c.mode === 'edit', open = openState(d.hours, c.at), hint = (t: string) => edit ? `<p class="hint">${t}</p>` : '';
  const pic = (id: string | null, alt: string, cls = '', lazy = true) => { const u = c.img(id); return u ? `<img${cls ? ` class="${cls}"` : ''} src="${esc(u)}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}>` : ''; };
  const place = [d.contact.street, [d.contact.zip, d.contact.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  /* Der farbige Knopf: was das Geschäft gewählt hat, sonst der erste Weg, für den es Angaben gibt */
  const way: Record<ActionId, string> = { call: d.contact.phone && tel(d.contact.phone), whatsapp: d.social.whatsapp && socialUrl('whatsapp', d.social.whatsapp), mail: d.contact.email && `mailto:${d.contact.email}`, route: d.contact.street && place && routeUrl(d) };
  const kind = way[d.action.kind] ? d.action.kind : (Object.keys(ACTIONS) as ActionId[]).find(k => way[k]), link = (k: ActionId) => `href="${esc(way[k])}" data-tipp="${k}"${way[k].startsWith('http') ? ' rel="nofollow noopener"' : ''}`;
  const button = (cls = '') => kind ? `<a class="btn${cls}" ${link(kind)}>${esc((kind === d.action.kind && d.action.label) || ACTION_LABEL[kind])}${icon('arrow-right')}</a>` : '';

  /* Öffnungszeiten wie auf dem Türschild: gleiche Tage hintereinander in einer Zeile */
  const todayKey = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'][new Date(today + 'T12:00:00Z').getUTCDay()], days: { from: string; to: string; time: string; now: boolean }[] = [];
  for (const x of DAYS) { const time = (d.hours[x] ?? []).map(r => `${r[0]} – ${r[1]}`).join('<br>') || 'geschlossen', last = days[days.length - 1], now = x === todayKey; if (last?.time === time) { last.to = x; last.now ||= now; } else days.push({ from: x, to: x, time, now }); }
  /** Langer Text: der Anfang steht da, der Rest hinter „Mehr erfahren“ */
  const story = (t: string) => { const [first = '', ...rest] = t.split(/\n{2,}/).map(x => x.trim()).filter(Boolean); return rest.length ? `${paragraphs(first)}<details${edit ? ' open' : ''}><summary class="btn line">Mehr erfahren${icon('arrow-right')}</summary>${paragraphs(rest.join('\n\n'))}</details>` : paragraphs(t); };
  const photos = d.services.some(x => c.img(x.image));
  const tiles = (list: string[], round = false) => `<ul class="tiles n${list.length}${round ? ' round' : ''}">${list.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const social = (Object.keys(SOCIAL) as SocialId[]).filter(x => d.social[x]), row = (i: string, h: string) => `<li>${i}<div>${h}</div></li>`;
  const inner: Record<SectionId, () => string> = {
    about: () => d.about.text ? `<div class="txt">${story(d.about.text)}</div>` : hint('Erzähl hier, was dein Geschäft ausmacht.') || (c.img(d.about.image) ? ' ' : ''),
    hours: () => !DAYS.some(x => d.hours[x]?.length) ? hint('Hier stehen deine Öffnungszeiten.') : `<table class="times"><tbody>${days.map(x => `<tr${x.now ? ' class="now"' : ''}><th scope="row">${DAY_LABEL[x.from]}${x.to === x.from ? '' : ` bis ${DAY_LABEL[x.to]}`}</th><td>${x.time}</td></tr>`).join('')}</tbody></table>`,
    contact: () => { const li = [place && row(icon('map-pin'), `${d.contact.street ? `${esc(d.contact.street)}<br>` : ''}${esc(`${d.contact.zip} ${d.contact.city}`.trim())}${way.route ? `<br><a ${link('route')}>Route planen</a>` : ''}`), d.contact.phone && row(icon('phone'), `<a ${link('call')}>${esc(d.contact.phone)}</a>`),
      d.contact.email && row(icon('mail'), `<a ${link('mail')}>${esc(d.contact.email)}</a>`), d.contact.website && row(icon('house'), `<a href="${esc(d.contact.website)}" rel="nofollow ugc noopener">${esc(d.contact.website.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`)].filter(Boolean); return li.length ? `<ul class="find">${li.join('')}</ul>` : hint('Hier stehen Adresse, Telefon und E-Mail.'); },
    services: () => d.services.length ? tiles(d.services.map(x => `${pic(x.image, x.name) || `<div class="ico">${icon(iconFor(x.name, d.branch))}</div>`}<h3>${esc(x.name)}</h3>${x.text ? `<p>${esc(x.text)}</p>` : ''}`), !photos) : hint('Hier stehen deine Leistungen.'),
    highlights: () => d.highlights.length ? `${tiles(d.highlights.map(x => `${pic(x.image, x.name) || `<div class="ico">${icon(iconFor(x.name, d.branch))}</div>`}<h3>${esc(x.name)}</h3>${x.price ? `<p class="price">${esc(x.price)}</p>` : ''}${x.text ? `<p>${esc(x.text)}</p>` : ''}`))}${d.highlights.some(h => h.price) ? '<p class="small">Eine Auswahl. Verkauf direkt im Geschäft.</p>' : ''}` : hint('Zeig hier bis zu acht Produkte. Wenn du keine zeigen willst, schalte den Abschnitt einfach aus.'),
    offers: () => { const list = currentOffers(d, today); return list.length ? list.map(o => `<div class="ban">${pic(o.image, '')}<div class="w"><div class="t"><p class="pill">${o.until ? `Bis ${dm(o.until)}` : 'Aktuell'}</p><h3>${esc(o.title)}</h3>${paragraphs(o.text)}</div>${button()}</div></div>`).join('') : edit ? `<div class="ban"><div class="w">${hint(d.offers.length ? 'Deine Angebote sind abgelaufen und werden nicht mehr gezeigt.' : 'Hier stehen Angebote und Neuigkeiten.')}</div></div>` : ''; },
    gallery: () => d.gallery.length ? `<ul class="gal${d.gallery.length === 1 ? ' one' : d.gallery.length === 2 || d.gallery.length === 4 ? ' two' : ''}">${d.gallery.map((g, i) => `<li>${pic(g.image, g.alt || `${d.name}, Bild ${i + 1}`)}</li>`).join('')}</ul>` : hint('Hier erscheinen deine Bilder.'),
    social: () => social.length ? `<ul class="find">${social.map(x => row(svg(BRAND[x], 'fill'), `<a href="${esc(socialUrl(x, d.social[x]))}" rel="nofollow ugc noopener"${x === 'whatsapp' ? ' data-tipp="whatsapp"' : ''}>${SOCIAL[x]}</a>`)).join('')}</ul>` : hint('Hier stehen deine Links zu Instagram, Facebook und Co.'),
  };
  const shown = d.sections.filter(s => s.on).map(s => ({ id: s.id, html: inner[s.id](), title: s.title || (s.id === 'highlights' ? br.highlights : s.id === 'services' ? br.services : SECTIONS[s.id].title) })).filter(s => s.html);
  const open1 = (s: (typeof shown)[number], cls = '') => `<section id="${s.id}" data-part="${s.id}"${cls ? ` class="${cls}"` : ''}>`;
  // Flächen wechseln sich ab: „Über uns“ und Produkte hell getönt, der Rest weiß
  const wide = (s: (typeof shown)[number]) => { const img = s.id === 'about' ? pic(d.about.image, d.name) : '';
    if (s.id === 'about') return `${open1(s, `about tint${img ? ' pic' : ''}`)}<div class="w"><div>${h2(s.title)}${s.html}</div>${img}</div></section>`;
    if (s.id === 'offers') return `${open1(s, 'offers')}<h2 class="off">${esc(s.title)}</h2>${s.html}</section>`;
    return `${open1(s, s.id === 'highlights' ? 'mid tint' : 'mid')}<div class="w">${h2(s.title)}${s.html}</div></section>`; };
  // Öffnungszeiten, Kontakt und Social stehen, wenn sie aufeinander folgen, nebeneinander auf einer hellen Fläche
  let main = '';
  for (let i = 0; i < shown.length;) { let j = i; while (j < shown.length && COMPACT.includes(shown[j].id)) j++;
    if (j > i) { main += `<div class="info"><div class="w">${shown.slice(i, j).map(s => `${open1(s)}${h2(s.title)}${s.html}</section>`).join('')}</div></div>`; i = j; } else main += wide(shown[i++]); }

  const label = `${d.branch === 'other' ? 'Geschäft' : br.name}${d.contact.city ? ` in ${d.contact.city}` : ''}`, services = shown.find(s => s.id === 'services') ?? shown.find(s => s.id === 'highlights');
  const head1 = `<div class="in"><p class="pill">${esc(label)}</p><h1>${esc(d.headline || d.name || 'Name deines Geschäfts')}</h1>${d.tagline ? `<p class="tag">${esc(d.tagline)}</p>` : ''}${open ? `<p class="now">${icon('clock')}<b>${esc(open.label)}</b></p>` : ''}<div class="acts">${button(' on')}${services ? `<a class="btn line" href="#${services.id}">${esc(services.title)}</a>` : ''}${c.follow ? `<a class="btn line round" href="${esc(c.follow)}" rel="nofollow">${icon('heart')}Folgen</a>` : ''}</div></div>`;
  // Google, Vorschaubild und Übersichten bekommen nie das Symbolbild, nur eigene Fotos
  const own = d.layout === 'ruhig' ? '' : pic(d.cover, d.layout === 'bild' ? '' : d.name, 'cover', false), stock = own || d.layout === 'ruhig' || !c.stock ? '' : `<img class="cover" src="${esc(c.stock(d.branch))}" alt="" width="1280" height="720" fetchpriority="high">`, cover = own || stock, sign = stock && '<p class="sign">Symbolbild, mit KI erstellt</p>', deco = cover || d.layout === 'ruhig' ? '' : icon(br.icon, 'deco');
  const hero = d.layout === 'ruhig' ? `<div class="hero plain" data-part="top"><div class="w">${head1}</div></div>` : !cover ? `<div class="hero nopic" data-part="top">${deco}<div class="w">${head1}</div></div>`
    : d.layout === 'geteilt' ? `<div class="hero split" data-part="top"><div class="w">${head1}${cover}</div>${sign}</div>` : `<div class="hero" data-part="top">${cover}<div class="w">${head1}</div>${sign}</div>`;
  const perks = d.perks.length ? `<div class="perks" data-part="perks"><ul class="w">${d.perks.map(x => `<li>${icon(x.icon)}${esc(x.text)}</li>`).join('')}</ul></div>` : edit ? `<div class="perks" data-part="perks"><ul class="w">${hint('Hier stehen bis zu vier Vorteile deines Geschäfts, mit Symbol. Ohne Eintrag fehlt die Leiste.')}</ul></div>` : '';
  const closing = `<div class="ban last" data-part="closing"><div class="w">${icon(br.icon, 'mark')}<div class="t"><h2>${esc(d.closing || br.closing)}</h2>${place ? `<p>${esc([d.name, place].filter(Boolean).join(', '))}</p>` : ''}</div>${button()}</div></div>`;
  const links = shown.filter(s => ['about', 'services', 'highlights', 'gallery'].includes(s.id)).slice(0, 4).concat(shown.filter(s => s.id === 'contact')), logo = pic(d.logo, d.name, '', false);
  const head = `<header class="bar"><div class="w"><a class="home" href="#inhalt">${logo || `<span class="h">${esc(d.name)}</span>`}</a><nav aria-label="Auf dieser Seite">${links.map(s => `<a href="#${s.id}">${esc(s.id === 'contact' ? 'Kontakt' : s.title)}</a>`).join('')}</nav>${button()}</div></header>`;
  const im = d.imprint, register = [im.registerCourt, im.registerNo].filter(Boolean).join(', ');
  const imprint = `<section class="legal" id="impressum" data-part="legal"><div class="w"><h2>Impressum</h2>${im.company ? `<p>${esc(`${im.company}${im.legalForm && !im.company.includes(im.legalForm) ? ` (${im.legalForm})` : ''}`)}<br>${esc(place)}${im.representative ? `<br>Vertreten durch: ${esc(im.representative)}` : ''}<br>${d.contact.phone ? `Telefon: ${esc(d.contact.phone)}<br>` : ''}${d.contact.email ? `E-Mail: ${esc(d.contact.email)}` : ''}${register ? `<br>Register: ${esc(register)}` : ''}${im.vatId ? `<br>USt-IdNr.: ${esc(im.vatId)}` : ''}</p>` : hint('Hier steht dein Impressum.')}
<p class="small">Für die Inhalte dieser Seite ist ${esc(im.company || d.name || 'das Geschäft')} verantwortlich. BringMove stellt nur die Webseite bereit.</p></div></section>`;
  const foot = `<div class="dark"><div class="w"><p class="name h">${esc(d.name)}</p>${social.length ? `<ul>${social.map(x => `<li><a href="${esc(socialUrl(x, d.social[x]))}" rel="nofollow ugc noopener" aria-label="${SOCIAL[x]}">${svg(BRAND[x], 'fill')}</a></li>`).join('')}</ul>` : ''}<nav aria-label="Fuß"><a href="#impressum">Impressum</a><a href="${esc(c.site)}/datenschutz/">Datenschutz</a>${shown.some(s => s.id === 'contact') ? '<a href="#contact">Kontakt</a>' : ''}<button type="button" class="share" data-share="${esc(c.url)}" hidden><span>Seite teilen</span></button></nav></div></div>`;
  const flag = c.test ? 'Testseite: Dieses Geschäft ist frei erfunden. Name, Adresse, Kontaktdaten und Angebote sind Beispiele.' : c.mode === 'preview' ? 'Vorschau: Diese Seite ist noch nicht veröffentlicht. Nur wer den Link kennt, sieht sie.' : '';
  const image = c.img(d.cover) ?? c.img(d.logo), index = c.index && !c.test && c.mode === 'public';
  const out = shell({ title: pageTitle(d), description: pageDescription(d), url: c.url, image, index, palette: d.palette, font: d.font, ld: index ? [ld(d, c)] : [], script: !edit, foot },
    `${flag ? `<div class="flag"><p class="w">${flag}</p></div>` : ''}${head}<main id="inhalt"${c.mode === 'public' ? ` data-tipp="${esc(new URL(c.url).pathname)}/tipp/"` : ''}>${hero}${perks}${main}${closing}${imprint}</main>`,
    c, c.cityUrl ? `<a href="${esc(c.cityUrl)}">Geschäfte in ${esc(d.contact.city)}</a>` : '');
  if (c.mode !== 'app') return out;
  // In der App steckt die Seite in einem Rahmen ohne Skripte: Sprünge bleiben darin, alles andere öffnet sich außerhalb
  return { ...out, html: out.html.replace(/<a ([^>]*?)href="([^"]*)"/g, (_, x, h) => h.startsWith('#') ? `<a ${x}href="about:srcdoc${h}"` : `<a ${x}href="${h}" target="${/^(tel|mailto):/.test(h) ? '_top' : '_blank'}"`) };
}

/* ---------- Übersichten ---------- */
const FIND = `
.bar .bm{margin-left:-10px;margin-right:auto}.bar .add{font-size:16px;font-weight:600;padding:10px 0}.shops .sym{position:relative}
.over h1{font-size:clamp(30px,3.4vw,42px)}.over .lead{margin-top:10px}.over section{padding-top:36px}
.find{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) auto;gap:12px;align-items:end;margin-top:26px;max-width:900px}.find label{display:grid;gap:6px;font-size:15px;font-weight:600}
.find input[type=search],.find input[type=text]{width:100%;min-height:52px;padding:10px 14px;border:1px solid #767d89;border-radius:10px;background:#fff;color:var(--ink);font:400 17px/1.3 ${TEXT};-webkit-appearance:none;appearance:none}.find input:focus-visible{outline:3px solid var(--main);outline-offset:1px}
.find .check{grid-column:1/-1;display:flex;align-items:center;gap:10px;font-weight:400;font-size:16px;min-height:44px;cursor:pointer}.find .check input{width:22px;height:22px;accent-color:var(--main);margin:0}
.kinds{display:flex;gap:8px;overflow-x:auto;margin:14px calc(var(--gap)*-1) 0;padding:4px var(--gap) 10px;scrollbar-width:thin}.kinds a{display:inline-flex;align-items:center;gap:8px;flex:none;min-height:44px;padding:8px 16px;border:1px solid var(--line);border-radius:22px;font-size:16px;text-decoration:none}.kinds a:hover{border-color:var(--main)}.kinds a[aria-current]{background:var(--main);border-color:var(--main);color:#fff}.kinds svg{width:19px;height:19px}
.hits{margin-top:22px;color:var(--muted)}.hits a{color:var(--ink)}.shops{margin-top:22px}.shops li{position:relative}.shops .st{display:flex;align-items:flex-start;gap:8px}.shops .st::before{content:"";flex:none;width:9px;height:9px;margin-top:8px;border-radius:50%;background:#9aa1ac}.shops .st.on{color:#0b6b3a}.shops .st.on::before{background:#12924f}
.shops .fol{position:absolute;right:12px;top:12px;display:inline-flex;align-items:center;min-height:40px;padding:6px 16px;border-radius:20px;background:#fff;color:var(--ink);font-weight:600;font-size:15px;box-shadow:0 1px 4px rgb(0 0 0/.25)}
.none-yet{margin-top:26px;padding:26px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.none-yet p{margin-top:6px;color:var(--muted)}.pages{display:flex;gap:24px;align-items:center;margin-top:36px}.join{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px 32px}.join p{color:var(--muted);margin-top:4px}
@media (max-width:640px){.find{grid-template-columns:minmax(0,1fr) auto}.find label:first-child{grid-column:1/-1}.shops{gap:32px}.join .btn{width:100%}}`;
export type Card = { slug?: string; km?: number | null; /** „Folgen“ führt in die App */ follow?: string | null; /** Symbolbild der Branche, solange es kein eigenes Bild gibt */ stock?: string | null; name: string; url: string; branch: string; place: string; tagline: string; image: string | null; logo: string | null; open: { open: boolean; label: string } | null };
export type Overview = { title: string; h1: string; description: string; lead: string; url: string; index: boolean; crumbs: { name: string; url: string }[]; cards: Card[]; more: { title: string; links: { name: string; url: string }[] }[];
  /** Suche oben: Eingaben, Branchen zum Antippen, Ergebniszeile, Blättern */ search: { q: string; place: string; branch: string; open: boolean; kinds: { name: string; url: string; icon: IconId | null; on: boolean }[]; hits: string; reset: boolean; empty: { title: string; text: string } | null; prev: string | null; next: string | null; page: string } };
export function renderOverview(o: Overview, c: Pick<Ctx, 'site' | 'logo'>) {
  const f = o.search, all = `${c.site}/geschaefte`;
  const cards = o.cards.map(x => `<li><a href="${esc(x.url)}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy" decoding="async">` : x.logo ? `<img class="asis" src="${esc(x.logo)}" alt="" loading="lazy" decoding="async">` : x.stock ? `<div class="sym"><img src="${esc(x.stock)}" alt="" loading="lazy" decoding="async"><span class="sign">Symbolbild</span></div>` : '<div class="none"></div>'}${h2(x.name)}<p>${esc([x.branch, x.place, x.km != null && x.km >= 1 ? `${Math.round(x.km)} km` : ''].filter(Boolean).join(' · '))}</p>${x.open ? `<p class="st${x.open.open ? ' on' : ''}">${esc(x.open.label)}</p>` : ''}${x.tagline ? `<p>${esc(x.tagline)}</p>` : ''}</a>${x.follow ? `<a class="fol" href="${esc(x.follow)}" rel="nofollow" aria-label="${esc(x.name)} folgen">Folgen</a>` : ''}</li>`).join('');
  const data = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [...o.crumbs, { name: o.h1, url: o.url }].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.url })) },
    { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: o.cards.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: x.url, name: x.name })) }];
  const form = `<form class="find" method="get" action="/geschaefte" role="search"><label>Was suchst du?<input type="search" name="q" value="${esc(f.q)}" maxlength="60" placeholder="Name, Branche oder Produkt" enterkeyhint="search"></label><label>Ort oder Postleitzahl<input type="text" name="ort" value="${esc(f.place)}" maxlength="60" placeholder="z. B. Darmstadt" autocomplete="address-level2" enterkeyhint="search"></label>${f.branch ? `<input type="hidden" name="branche" value="${esc(f.branch)}">` : ''}<button class="btn" type="submit">Suchen</button><label class="check"><input type="checkbox" name="offen" value="1"${f.open ? ' checked' : ''}>Nur Geschäfte, die jetzt geöffnet haben</label></form>`;
  const kinds = f.kinds.length > 1 ? `<nav class="kinds" aria-label="Branche">${f.kinds.map(k => `<a href="${esc(k.url)}"${k.on ? ' aria-current="true"' : ''}>${k.icon ? icon(k.icon) : ''}${esc(k.name)}</a>`).join('')}</nav>` : '';
  const pages = f.prev || f.next ? `<nav class="pages" aria-label="Seiten">${f.prev ? `<a href="${esc(f.prev)}" rel="prev">Zurück</a>` : ''}<span>${esc(f.page)}</span>${f.next ? `<a href="${esc(f.next)}" rel="next">Weiter</a>` : ''}</nav>` : '';
  const list = o.cards.length ? `<ul class="shops">${cards}</ul>${pages}` : f.empty ? `<div class="none-yet">${h2(f.empty.title)}<p>${esc(f.empty.text)}</p></div>` : '';
  const join = `<div class="more join"><div>${h2('Du hast ein Geschäft?')}<p>Stell es hier kostenlos mit einer eigenen Seite vor.</p></div><a class="btn" href="${esc(c.site)}/geschaeft-eintragen/">Geschäft eintragen</a></div>`;
  return shell({ find: true, title: o.title, description: o.description, url: o.url, image: o.cards.find(x => x.image)?.image ?? null, index: o.index, palette: 'blau', font: 'klar', ld: o.index ? data : [] },
    `${bar(c, `<a class="add" href="${esc(c.site)}/geschaeft-eintragen/">Geschäft eintragen</a>`)}<main class="w over" id="inhalt">${o.crumbs.length ? `<nav class="crumb" aria-label="Pfad">${o.crumbs.map(x => `<a href="${esc(x.url)}">${esc(x.name)}</a> › `).join('')}${esc(o.h1)}</nav>` : ''}<section><h1>${esc(o.h1)}</h1><p class="lead">${esc(o.lead)}</p>${form}${kinds}${f.hits ? `<p class="hits">${esc(f.hits)}${f.reset ? ` <a href="${esc(all)}">Alle anzeigen</a>` : ''}</p>` : ''}${list}</section>
${o.more.filter(m => m.links.length).map(m => `<div class="more">${h2(m.title)}<ul>${m.links.map(l => `<li><a href="${esc(l.url)}">${esc(l.name)}</a></li>`).join('')}</ul></div>`).join('')}${join}</main>`, c, '');
}
/** Einfache Seite eines Laden-Profils ohne eigene Webseite: Ziel des QR-Codes, solange die App für Kunden noch zu ist (shopLanding in local.ts) */
export type Profile = { name: string; category: string; about: string | null; hours: Hours; open: { label: string } | null; url: string;
  info: { name: string; legalForm: string; street: string; zip: string; city: string; email: string; phone: string; representative: string | null; registerCourt: string | null; registerNo: string | null; vatId: string | null } };
export function renderProfile(p: Profile, c: Pick<Ctx, 'site' | 'logo'>) {
  const i = p.info, place = `${i.street}, ${i.zip} ${i.city}`, register = [i.registerCourt, i.registerNo].filter(Boolean).join(', ');
  const times = DAYS.some(d => p.hours[d]?.length) ? `<section><h2>Öffnungszeiten</h2><table class="times"><tbody>${DAYS.map(d => `<tr><th scope="row">${DAY_LABEL[d]}</th><td>${(p.hours[d] ?? []).map(r => esc(`${r[0]} – ${r[1]}`)).join('<br>') || 'geschlossen'}</td></tr>`).join('')}</tbody></table></section>` : '';
  return shell({ title: `${p.name} in ${i.city} | BringMove`, description: `${p.name}, ${place}`, url: p.url, image: null, index: false, palette: 'blau', font: 'klar', ld: [] },
    `${bar(c)}<main id="inhalt"><div class="hero plain"><div class="w"><div class="in"><p class="pill">${esc(`${p.category} in ${i.city}`)}</p><h1>${esc(p.name)}</h1>${p.about ? `<p class="tag">${esc(p.about)}</p>` : ''}${p.open ? `<p class="now">${icon('clock')}<b>${esc(p.open.label)}</b></p>` : ''}<div class="acts"><a class="btn on" href="${esc(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`)}" rel="nofollow noopener">Route planen${icon('arrow-right')}</a></div></div></div></div>`
    + `<div class="info"><div class="w">${times}<section><h2>Adresse</h2><ul class="find"><li>${icon('map-pin')}<div>${esc(i.street)}<br>${esc(`${i.zip} ${i.city}`)}</div></li></ul></section></div></div>`
    + `<section class="legal" id="impressum"><div class="w"><h2>Impressum</h2><p>${esc(`${i.name}${i.legalForm && !i.name.includes(i.legalForm) ? ` (${i.legalForm})` : ''}`)}<br>${esc(place)}${i.representative ? `<br>Vertreten durch: ${esc(i.representative)}` : ''}<br>Telefon: ${esc(i.phone)}<br>E-Mail: ${esc(i.email)}${register ? `<br>Register: ${esc(register)}` : ''}${i.vatId ? `<br>USt-IdNr.: ${esc(i.vatId)}` : ''}</p></div></section></main>`, c, '');
}
/** Schlichte Hinweisseite (pausiert, gibt es nicht) */
export const renderNote = (title: string, text: string, c: Pick<Ctx, 'site' | 'logo'>, url: string) => shell({ title: `${title} | BringMove`, description: text, url, image: null, index: false, palette: 'blau', font: 'klar', ld: [] },
  `${bar(c)}<main class="w over" id="inhalt"><section><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p></section></main>`, c, '');
