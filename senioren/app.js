/* BringMove Senioren-Demo – App (nur Kundinnen und Kunden, Sie-Ansprache)
 * Eigenständig: keine Verbindung zum BringMove-Server, Daten nur im Speicher dieses Browsers (localStorage).
 * Keine echten Aufträge, keine Zahlungen, keine Nachrichten an Anbieter. */
'use strict';

/* ---------- Hilfen ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euro = c => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.') + ' €';
const P = 'bringmove.senioren.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* voll oder gesperrt */ } },
  del(k) { try { localStorage.removeItem(P + k); } catch { /* egal */ } },
};
const S = {
  account: store.get('account', null),
  session: store.get('session', false),
  settings: Object.assign({ font: 'normal', contrast: false, speak: false, notify: true, assistant: true, speakAnswers: false, micInfo: false, address: null }, store.get('settings', {})),
  orders: store.get('orders', []),
  cart: store.get('cart', []),
  draft: store.get('draft', null),
  chat: store.get('chat', []),
  support: store.get('support', []),
};
const save = k => store.set(k, S[k]);
const loggedIn = () => !!(S.account && S.session);
/** Passwort nur als Prüfsumme speichern (Demo, nur auf diesem Gerät) */
function hashPw(pw) { let h = 2166136261; for (const ch of 'bm-demo:' + pw) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); }

const WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const DAYS = [{ id: 'heute', label: 'Heute', n: 0 }, { id: 'morgen', label: 'Morgen', n: 1 }, { id: 'uebermorgen', label: 'Übermorgen', n: 2 }];
function dayDate(id) { const d = new Date(); d.setDate(d.getDate() + (DAYS.find(x => x.id === id)?.n ?? 0)); return d; }
const dmy = d => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
const dayText = id => { const d = dayDate(id); return `${WT[d.getDay()]}, ${dmy(d)}`; };
const clock = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Zeitfenster heute noch buchbar? (Fehlervermeidung: vergangene Zeiten gar nicht erst anbieten) */
function slotOpen(day, time) { if (day !== 'heute') return true; const h = new Date().getHours(); return { vormittag: h < 10, nachmittag: h < 14, abend: h < 18 }[time]; }

function greetName() {
  const a = S.account; if (!a) return '';
  return a.salutation === 'frau' ? `Frau ${a.last}` : a.salutation === 'herr' ? `Herr ${a.last}` : `${a.first} ${a.last}`;
}
function greeting() { const h = new Date().getHours(); return h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend'; }

/* ---------- Navigation (eigener Verlauf, damit „Zurück“ immer stimmt) ---------- */
let stack = (() => { try { return JSON.parse(sessionStorage.getItem(P + 'stack') || '[]'); } catch { return []; } })();
let selfNav = false;
const keepStack = () => { try { sessionStorage.setItem(P + 'stack', JSON.stringify(stack.slice(-40))); } catch { /* egal */ } };
const here = () => location.hash.slice(1) || '/';
function go(path, { replace = false, reset = false } = {}) {
  if (reset) stack = []; else if (!replace && here() !== path) stack.push(here());
  keepStack(); errors = {};
  if (here() === path) { render(); return; }
  selfNav = true; location.hash = path;
}
function back() {
  const prev = stack.pop(); keepStack(); errors = {};
  selfNav = true; location.hash = prev || (loggedIn() ? '/start' : '/willkommen');
}
let lastPath = here();
window.addEventListener('hashchange', () => {
  // Links und Browser-Zurück: Verlauf mitführen, damit unser „Zurück“ dieselbe Seite trifft
  if (!selfNav) { if (stack[stack.length - 1] === here()) stack.pop(); else if (lastPath !== here()) stack.push(lastPath); keepStack(); errors = {}; }
  selfNav = false; render();
});

/* ---------- Zustand für Formulare und Fehler ---------- */
let errors = {};
let form = {};
const fieldErr = k => errors[k] ? `<p class="err" id="err-${k}">${icon('alert')}<span>${esc(errors[k])}</span></p>` : '';
function input(k, label, value, { type = 'text', hint = '', auto = '', mode = '', max = 80, bind = '' } = {}) {
  return `<div class="field"${errors[k] ? ' data-error' : ''}>
    <label for="f-${k}">${esc(label)}</label>${hint ? `<span class="hint" id="hint-${k}">${esc(hint)}</span>` : ''}
    <input id="f-${k}" name="${k}" type="${type}" value="${esc(value ?? '')}" maxlength="${max}" ${auto ? `autocomplete="${auto}"` : ''} ${mode ? `inputmode="${mode}"` : ''}
      data-bind="${bind || 'form.' + k}" ${errors[k] ? `aria-invalid="true" aria-describedby="err-${k}"` : hint ? `aria-describedby="hint-${k}"` : ''}>
    ${fieldErr(k)}</div>`;
}
function bindValue(path, v) {
  const [root, ...rest] = path.split('.');
  const obj = root === 'form' ? form : root === 'draft' ? (S.draft ||= {}) : root === 'settings' ? S.settings : null;
  if (!obj) return;
  let o = obj; for (const k of rest.slice(0, -1)) o = (o[k] ||= {});
  o[rest[rest.length - 1]] = v;
  if (root === 'draft') save('draft');
}

/* ---------- Bausteine ---------- */
function choices(key, options, value, label) {
  return `<div class="choices" role="radiogroup" aria-label="${esc(label)}"${errors[key] ? ` aria-describedby="err-${key}"` : ''}>${options.map(o => {
    const on = o.id === value, dis = o.disabled;
    return `<button type="button" class="choice" role="radio" aria-checked="${on}" data-act="pick:${key}=${o.id}"${dis ? ' disabled aria-disabled="true"' : ''}>
      ${o.icon ? `<span class="icbox">${icon(o.icon)}</span>` : ''}<span class="t"><b>${esc(o.label)}</b>${o.text ? `<span>${esc(o.text)}</span>` : ''}</span>
      <span class="mark">${on ? icon('check') : ''}</span></button>`;
  }).join('')}</div>${errors[key] ? `<div class="errbox" tabindex="-1" id="errbox">${fieldErr(key)}</div>` : ''}`;
}
/** Knopf mit Text; Pfeil nach vorn steht hinter dem Text, andere Symbole davor. */
const btnInner = (label, ic) => ic === 'forward' ? `<span>${esc(label)}</span>${icon(ic)}` : `${ic ? icon(ic) : ''}<span>${esc(label)}</span>`;
const btn = (label, act, { kind = '', ic = '', go: to = '', attrs = '' } = {}) => to
  ? `<a class="btn ${kind}" href="#${to}" ${attrs}>${btnInner(label, ic)}</a>`
  : `<button type="button" class="btn ${kind}" data-act="${act}" ${attrs}>${btnInner(label, ic)}</button>`;
const progress = (n, of) => `<div class="progress" aria-label="Schritt ${n} von ${of}"><b>Schritt ${n} von ${of}</b><div class="bar" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div></div>`;
const initials = n => n.split(/[\s.]+/).filter(Boolean).map(x => x[0]).join('').slice(0, 2).toUpperCase();
const stars = (r, n) => `<span class="stars">${icon('star')} ${String(r).replace('.', ',')}</span> <span class="muted">(${n} Bewertungen)</span>`;
const addrText = a => a ? `${a.street}, ${a.zip} ${a.city}` : '';
function aiTag() { return assistMode.ki ? `<span class="ai-tag">KI-Assistent</span>` : `<span class="ai-tag rule">Einfache Hilfe – ohne KI</span>`; }

/* ---------- Dialog ---------- */
function dialog({ title, text = '', html = '', buttons, warn = false }) {
  return new Promise(resolve => {
    const prev = document.activeElement;
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="dialog${warn ? ' warn' : ''}" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t">${esc(title)}</h2>${text ? `<p class="lead">${esc(text)}</p>` : ''}${html}
      <div class="btns">${buttons.map((b, i) => `<button type="button" class="btn ${b.kind || ''}" data-i="${i}">${b.icon ? icon(b.icon) : ''}<span>${esc(b.label)}</span></button>`).join('')}</div></div>`;
    document.body.appendChild(ov);
    document.getElementById('app').setAttribute('aria-hidden', 'true');
    const close = i => { ov.remove(); document.getElementById('app').removeAttribute('aria-hidden'); if (prev && prev.isConnected) prev.focus(); resolve(i); };
    ov.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) close(+b.dataset.i); });
    ov.addEventListener('keydown', e => {
      if (e.key === 'Escape') close(buttons.length - 1);
      if (e.key === 'Tab') { const f = [...ov.querySelectorAll('button')]; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    });
    ov.querySelector('button').focus();
  });
}
const info = (title, text) => dialog({ title, text, buttons: [{ label: 'Verstanden' }] });

/* ---------- Vorlesen ---------- */
function speak(text) {
  if (!('speechSynthesis' in window)) { info('Vorlesen nicht möglich', 'Ihr Gerät kann leider nicht vorlesen.'); return false; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE'; u.rate = 0.85;
  const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith('de'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return true;
}

/* ---------- Kopf, Leiste, Rahmen ---------- */
function header(s) {
  const left = s.back ? `<button type="button" class="head-btn" data-act="back">${icon('back')}Zurück</button>` : `<img class="logo" src="img/logo-white.png" alt="BringMove">`;
  const right = s.cancel ? `<button type="button" class="head-btn" data-act="cancelFlow">Abbrechen</button>`
    : s.back ? `<img class="logo" style="height:1.5rem" src="img/logo-white.png" alt="BringMove">` : '';
  return `<header class="head">${left}<span class="space"></span>${right}</header>`;
}
const NAV = [
  { to: '/start', label: 'Start', ic: 'house', match: /^\/(start|transport|montage|markt|warenkorb|angebote|pruefen|erfolg)/ },
  { to: '/auftraege', label: 'Meine Aufträge', ic: 'list', match: /^\/(auftraege|auftrag)/ },
  { to: '/hilfe', label: 'Hilfe', ic: 'headset', match: /^\/(hilfe|assistent)/ },
  { to: '/konto', label: 'Mein Konto', ic: 'user', match: /^\/konto/ },
];
function navBar(path) {
  return `<nav class="nav" aria-label="Hauptmenü">${NAV.map(n => `<a href="#${n.to}" data-nav="${n.to}"${n.match.test(path) ? ' aria-current="page"' : ''}>${icon(n.ic)}<span>${n.label}</span></a>`).join('')}</nav>`;
}

/* ---------- Seiten ---------- */
const ROUTES = [];
const route = (re, fn, opts = {}) => ROUTES.push({ re, fn, opts });

/* 1. Begrüßung und Anmeldung */
const WELCOME_ART = `<svg class="welcome-art" viewBox="0 0 320 170" role="img" aria-label="Zeichnung: Ein Lieferwagen bringt ein Paket zu einem Haus">
  <rect width="320" height="170" rx="22" fill="#e9f1f9"/><circle cx="262" cy="40" r="20" fill="#f6c56b"/>
  <path d="M0 140h320v30H0z" fill="#d7e6d2"/><path d="M28 140V92l42-32 42 32v48z" fill="#fff" stroke="#14467a" stroke-width="5" stroke-linejoin="round"/>
  <rect x="58" y="108" width="24" height="32" rx="4" fill="#14467a"/><circle cx="76" cy="125" r="2.5" fill="#fff"/>
  <path d="M150 98h70v40h-70z" fill="#14467a"/><path d="M220 108h28l18 18v12h-46z" fill="#14467a"/><path d="M226 112h18l12 12h-30z" fill="#bfe3ff"/>
  <circle cx="170" cy="140" r="11" fill="#fff" stroke="#14467a" stroke-width="5"/><circle cx="244" cy="140" r="11" fill="#fff" stroke="#14467a" stroke-width="5"/>
  <rect x="122" y="118" width="22" height="20" rx="3" fill="#f2c79a" stroke="#b5520f" stroke-width="3"/>
  <circle cx="142" cy="58" r="17" fill="#1f7a3d"/><path d="m134 58 6 6 11-12" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
route(/^\/willkommen$/, () => ({
  title: 'Willkommen', guest: true,
  body: `<img src="img/logo.png" alt="BringMove" style="height:2.6rem;width:auto;align-self:center">${WELCOME_ART}
    <h1 class="center">Willkommen bei BringMove!</h1>
    <p class="lead center">Transporte, Hilfe zu Hause und Einkäufe – einfach bestellt.</p>
    <div class="card card-orange"><p><b>Dies ist eine Demo.</b> Es werden keine echten Aufträge oder Zahlungen ausgelöst.</p></div>`,
  footer: `${btn('Anmelden', '', { go: '/anmelden' })}${btn('Neu hier? Registrieren', '', { go: '/registrieren', kind: 'btn-outline' })}`,
}), { guest: true });

route(/^\/anmelden$/, () => ({
  title: 'Anmelden', back: true,
  body: `<h1>Anmelden</h1><p class="lead">Mit Ihrer E-Mail-Adresse und Ihrem Passwort.</p>
    ${errors.login ? `<div class="errbox" tabindex="-1" id="errbox">${fieldErr('login')}</div>` : ''}
    ${input('email', 'E-Mail-Adresse', form.email, { type: 'email', auto: 'email', mode: 'email' })}
    ${input('pw', 'Passwort', form.pw, { type: form.showPw ? 'text' : 'password', auto: 'current-password' })}
    ${btn(form.showPw ? 'Passwort verbergen' : 'Passwort anzeigen', 'togglePw', { kind: 'btn-link', ic: 'eye' })}`,
  footer: `${btn('Anmelden', 'login')}${btn('Passwort vergessen?', 'forgot', { kind: 'btn-link' })}`,
  acts: {
    login() {
      errors = {};
      const email = (form.email || '').trim().toLowerCase();
      if (!email) errors.email = 'Bitte geben Sie Ihre E-Mail-Adresse ein.';
      if (!form.pw) errors.pw = 'Bitte geben Sie Ihr Passwort ein.';
      if (!errors.email && !errors.pw) {
        if (!S.account) errors.login = 'Auf diesem Gerät gibt es noch kein Konto. Bitte registrieren Sie sich zuerst.';
        else if (S.account.email !== email || S.account.pw !== hashPw(form.pw)) errors.login = 'E-Mail-Adresse oder Passwort stimmen nicht. Bitte prüfen Sie Ihre Eingabe.';
      }
      if (Object.keys(errors).length) return render({ keep: true, focusError: true });
      S.session = true; save('session'); form = {}; go('/start', { reset: true });
    },
    togglePw() { form.showPw = !form.showPw; render({ keep: true }); },
    async forgot() {
      const i = await dialog({ title: 'Passwort vergessen?', text: 'In der Demo kann das Passwort nicht per E-Mail zurückgesetzt werden. Sie können die Demo aber neu beginnen. Dabei wird alles auf diesem Gerät gelöscht.', buttons: [{ label: 'Demo neu beginnen', kind: 'btn-warn' }, { label: 'Abbrechen', kind: 'btn-outline' }], warn: true });
      if (i === 0) resetDemo();
    },
  },
}), { guest: true });

route(/^\/registrieren$/, () => ({
  title: 'Registrieren', back: true,
  body: `${progress(1, 2)}<h1>Wie dürfen wir Sie ansprechen?</h1>
    <p class="hint">Sie registrieren sich als Kundin oder Kunde.</p>
    ${choices('salutation', [{ id: 'frau', label: 'Frau' }, { id: 'herr', label: 'Herr' }, { id: 'keine', label: 'Ohne Anrede' }], form.salutation, 'Anrede')}
    ${input('first', 'Vorname', form.first, { auto: 'given-name' })}
    ${input('last', 'Nachname', form.last, { auto: 'family-name' })}`,
  footer: btn('Weiter', 'next', { ic: 'forward' }),
  acts: {
    next() {
      errors = {};
      if (!form.salutation) errors.salutation = 'Bitte wählen Sie eine Anrede.';
      if (!(form.first || '').trim()) errors.first = 'Bitte geben Sie Ihren Vornamen ein.';
      if (!(form.last || '').trim()) errors.last = 'Bitte geben Sie Ihren Nachnamen ein.';
      if (Object.keys(errors).length) return render({ keep: true, focusError: true });
      go('/registrieren/zugang');
    },
  },
}), { guest: true });

route(/^\/registrieren\/zugang$/, () => ({
  title: 'Registrieren', back: true,
  body: `${progress(2, 2)}<h1>Ihre Zugangsdaten</h1><p class="lead">Damit melden Sie sich später an.</p>
    ${input('email', 'E-Mail-Adresse', form.email, { type: 'email', auto: 'email', mode: 'email' })}
    ${input('pw', 'Passwort', form.pw, { type: form.showPw ? 'text' : 'password', auto: 'new-password', hint: 'Mindestens 8 Zeichen' })}
    ${btn(form.showPw ? 'Passwort verbergen' : 'Passwort anzeigen', 'togglePw', { kind: 'btn-link', ic: 'eye' })}
    <div class="card card-soft"><p>Demo: Ihre Angaben bleiben nur auf diesem Gerät. Es wird nichts verschickt.</p></div>`,
  footer: btn('Konto erstellen', 'create'),
  acts: {
    create() {
      errors = {};
      if (!form.salutation || !form.first || !form.last) return go('/registrieren', { replace: true });
      const email = (form.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Bitte prüfen Sie die E-Mail-Adresse. Beispiel: name@beispiel.de';
      if ((form.pw || '').length < 8) errors.pw = 'Das Passwort braucht mindestens 8 Zeichen.';
      if (Object.keys(errors).length) return render({ keep: true, focusError: true });
      S.account = { salutation: form.salutation, first: form.first.trim(), last: form.last.trim(), email, pw: hashPw(form.pw) };
      S.session = true; save('account'); save('session'); form = {};
      go('/start', { reset: true });
    },
    togglePw() { form.showPw = !form.showPw; render({ keep: true }); },
  },
}), { guest: true });

/* 2. Startseite */
route(/^\/start$/, () => {
  const active = S.orders.filter(o => !o.cancelled && o.status < 3);
  const d = S.draft && S.draft.kind && !S.draft.done ? S.draft : null;
  return {
    title: 'Start', nav: true,
    body: `<div><h1>${greeting()},<br>${esc(greetName())}!</h1><p class="lead">Was möchten Sie heute erledigen?</p></div>
      ${active.length ? `<a class="card card-green" href="#/auftrag/${active[0].id}" style="text-decoration:none;color:inherit">
          <span class="badge badge-green">${icon('truck')} Laufender Auftrag</span>
          <b class="big">${esc(active[0].title)}</b><span>${esc(STATUS[active[0].kind][active[0].status])}${active[0].status === 2 ? ` – ca. ${esc(active[0].ankunft)} Uhr` : ''}</span>
          <span class="btn btn-green">Auftrag ansehen</span></a>` : ''}
      ${d ? `<div class="card card-orange"><b>Sie haben eine Anfrage angefangen.</b><span>${esc(d.kind === 'montage' ? 'Montagehilfe' : 'Transport')}</span>
          ${btn('Weitermachen', 'resume', { kind: 'btn-orange' })}${btn('Verwerfen', 'discard', { kind: 'btn-link' })}</div>` : ''}
      <a class="tile tile-blau" href="#/transport/art" data-act="newFlow:transport">${icon('truck')}<span class="t"><b>Transport & Kurier</b><span>Bequem liefern lassen</span></span>${icon('chevron', 'chev')}</a>
      <a class="tile tile-gruen" href="#/montage/art" data-act="newFlow:montage">${icon('wrench')}<span class="t"><b>Montagehilfe</b><span>Hilfe bei Ihnen zu Hause</span></span>${icon('chevron', 'chev')}</a>
      <a class="tile tile-orange" href="#/markt">${icon('cart')}<span class="t"><b>Marktplatz</b><span>Regional einkaufen</span></span>${icon('chevron', 'chev')}</a>
      ${S.settings.assistant ? `<section class="ai-card" aria-labelledby="ai-h">
        <div class="top">${robot()}<div class="stack" style="gap:.3rem">${aiTag()}<h2 id="ai-h">Ihr persönlicher BringMove-Assistent</h2></div></div>
        <p>Sagen oder schreiben Sie mir, was Sie brauchen. Ich helfe Schritt für Schritt.</p>
        ${btn(assistMode.ki ? 'Mit der KI sprechen' : 'Mit dem Assistenten sprechen', '', { go: '/assistent/sprechen', ic: 'mic' })}
        ${btn('Frage schreiben', '', { go: '/assistent', kind: 'btn-outline', ic: 'pencil' })}
        <p class="hint">Freiwillig – alles geht auch ohne Assistent.</p></section>` : ''}`,
    acts: {
      resume() { go(firstOpenStep(S.draft)); },
      async discard() { if (await confirmDiscard()) render(); },
    },
  };
}, { auth: true });

/* 3.–6. Anfrage (Transport und Montage) – ein Schritt je Bildschirm */
const FLOWS = {
  transport: ['art', 'abholung', 'ziel', 'groesse', 'tragen', 'termin', 'zeit'],
  montage: ['art', 'adresse', 'termin', 'zeit'],
};
function newDraft(kind) { S.draft = { kind }; save('draft'); }
function stepDone(d, step) {
  if (!d) return false;
  if (step === 'art') return !!d.art;
  if (step === 'abholung' || step === 'adresse') return addrOk(d.from);
  if (step === 'ziel') return addrOk(d.to);
  if (step === 'groesse') return !!d.size;
  if (step === 'tragen') return !!d.help;
  if (step === 'termin') return !!d.day;
  if (step === 'zeit') return !!d.time && slotOpen(d.day, d.time);
  return true;
}
const addrOk = a => !!(a && /\d/.test(a.street || '') && (a.street || '').trim().length >= 4 && /^\d{5}$/.test(a.zip || '') && (a.city || '').trim().length >= 2);
function firstOpenStep(d) {
  if (!d || !FLOWS[d.kind]) return '/start';
  const open = FLOWS[d.kind].find(s => !stepDone(d, s));
  return open ? `/${d.kind}/${open}` : d.offer ? '/pruefen' : '/angebote';
}
function nextStep(kind, step) {
  const d = S.draft;
  if (d.editing) { d.editing = false; save('draft'); return go('/pruefen', { replace: true }); }
  const list = FLOWS[kind]; const i = list.indexOf(step);
  if (i < list.length - 1) return go(`/${kind}/${list[i + 1]}`);
  go('/angebote');
}
async function confirmDiscard() {
  const i = await dialog({ title: 'Anfrage abbrechen?', text: 'Ihre Angaben für diese Anfrage werden gelöscht.', warn: true, buttons: [{ label: 'Ja, abbrechen', kind: 'btn-warn' }, { label: 'Nein, weitermachen', kind: 'btn-outline' }] });
  if (i !== 0) return false;
  S.draft = null; save('draft'); return true;
}
const assistNote = () => S.draft?.fromAssistant ? `<div class="card card-soft"><p>${icon('info')} <b>Vom Assistenten vorausgefüllt.</b> Bitte prüfen Sie jede Angabe.</p></div>` : '';

function flowScreen(kind, step) {
  if (!S.draft || S.draft.kind !== kind) newDraft(kind);
  const d = S.draft, list = FLOWS[kind], n = list.indexOf(step) + 1;
  const base = { back: true, cancel: true, title: kind === 'montage' ? 'Montagehilfe' : 'Transport' };
  const head = `${progress(n, list.length)}${assistNote()}`;
  const weiter = btn(d.editing ? 'Übernehmen' : 'Weiter', 'next', { ic: 'forward' });
  const pick = (k) => ({ pick: (arg) => { const [key, val] = arg.split('='); d[key] = val; save('draft'); delete errors[k]; render({ keep: true }); } });
  const choiceNext = (key, msg) => ({ next() { if (!stepDone(d, step)) { errors[key] = msg; return render({ keep: true, focusError: true }); } nextStep(kind, step); } });

  if (step === 'art' && kind === 'transport') return { ...base, title: 'Transport & Kurier',
    body: `${head}<h1>Was möchten Sie transportieren?</h1>${choices('art', TRANSPORT_ARTEN, d.art, 'Art des Transports')}`,
    footer: weiter, acts: { ...pick('art'), ...choiceNext('art', 'Bitte wählen Sie aus, was transportiert werden soll.') } };
  if (step === 'art' && kind === 'montage') return { ...base,
    body: `${head}<h1>Wobei brauchen Sie Hilfe?</h1>${choices('art', MONTAGE_ARTEN, d.art, 'Art der Hilfe')}
      <p class="hint">Arbeiten am Stromnetz oder an Gasleitungen machen nur Fachbetriebe.</p>`,
    footer: weiter, acts: { ...pick('art'), ...choiceNext('art', 'Bitte wählen Sie aus, wobei Sie Hilfe brauchen.') } };

  if (['abholung', 'ziel', 'adresse'].includes(step)) {
    const key = step === 'ziel' ? 'to' : 'from';
    d[key] ||= {};
    const a = d[key], mine = S.settings.address;
    const title = { abholung: 'Wo sollen wir abholen?', ziel: 'Wohin soll es gehen?', adresse: 'Wo sollen wir helfen?' }[step];
    return { ...base,
      body: `${head}<h1>${title}</h1>
        ${mine && addrText(mine) !== addrText(a) ? btn(`Meine Adresse verwenden: ${addrText(mine)}`, 'mine', { kind: 'btn-outline', ic: 'house' }) : ''}
        ${input('street', 'Straße und Hausnummer', a.street, { hint: 'Zum Beispiel: Musterstraße 12', auto: 'street-address', bind: `draft.${key}.street` })}
        ${input('zip', 'Postleitzahl', a.zip, { mode: 'numeric', max: 5, auto: 'postal-code', hint: '5 Ziffern', bind: `draft.${key}.zip` })}
        ${input('city', 'Ort', a.city, { auto: 'address-level2', bind: `draft.${key}.city` })}`,
      footer: weiter,
      acts: {
        mine() { d[key] = { ...mine }; save('draft'); errors = {}; render({ keep: true }); },
        next() {
          errors = {};
          if (!/\d/.test(a.street || '') || (a.street || '').trim().length < 4) errors.street = 'Bitte geben Sie Straße und Hausnummer ein, zum Beispiel: Musterstraße 12.';
          if (!/^\d{5}$/.test((a.zip || '').trim())) errors.zip = 'Die Postleitzahl hat 5 Ziffern.';
          if ((a.city || '').trim().length < 2) errors.city = 'Bitte geben Sie den Ort ein.';
          if (Object.keys(errors).length) return render({ keep: true, focusError: true });
          a.zip = a.zip.trim(); save('draft');
          if (step === 'ziel' && addrText(d.from) === addrText(d.to)) { errors.street = 'Abhol- und Zieladresse sind gleich. Bitte prüfen Sie die Zieladresse.'; return render({ keep: true, focusError: true }); }
          nextStep(kind, step);
        },
      } };
  }
  if (step === 'groesse') return { ...base,
    body: `${head}<h1>Wie groß ist der Transport?</h1>${choices('size', GROESSEN.map(g => ({ ...g, icon: 'truck' })), d.size, 'Größe')}
      <p class="hint">Nicht sicher? Wählen Sie „Mittel“. Der Kurier meldet sich, wenn etwas nicht passt.</p>`,
    footer: weiter, acts: { ...pick('size'), ...choiceNext('size', 'Bitte wählen Sie eine Größe.') } };
  if (step === 'tragen') return { ...base,
    body: `${head}<h1>Brauchen Sie Hilfe beim Tragen?</h1>${choices('help', [{ id: 'ja', label: 'Ja, bitte tragen helfen', text: 'Der Kurier trägt mit, auch Treppen', icon: 'helpers' }, { id: 'nein', label: 'Nein, danke', text: 'Ich habe selbst Hilfe', icon: 'user' }], d.help, 'Tragehilfe')}`,
    footer: weiter, acts: { ...pick('help'), ...choiceNext('help', 'Bitte wählen Sie Ja oder Nein.') } };
  if (step === 'termin') return { ...base,
    body: `${head}<h1>An welchem Tag?</h1>${choices('day', DAYS.map(x => ({ id: x.id, label: x.label, text: dayText(x.id), icon: 'calendar', disabled: x.id === 'heute' && !ZEITEN.some(z => slotOpen('heute', z.id)) })), d.day, 'Tag')}
      ${!ZEITEN.some(z => slotOpen('heute', z.id)) ? '<p class="hint">Für heute ist es leider zu spät.</p>' : ''}`,
    footer: weiter, acts: { pick: arg => { const [, val] = arg.split('='); d.day = val; if (d.time && !slotOpen(d.day, d.time)) d.time = ''; save('draft'); delete errors.day; render({ keep: true }); }, ...choiceNext('day', 'Bitte wählen Sie einen Tag.') } };
  if (step === 'zeit') return { ...base,
    body: `${head}<h1>Um welche Uhrzeit?</h1><p class="lead">${esc(dayText(d.day || 'morgen'))}</p>
      ${choices('time', ZEITEN.map(z => ({ ...z, icon: 'clock', disabled: !slotOpen(d.day, z.id), text: slotOpen(d.day, z.id) ? z.text : z.text + ' – heute nicht mehr möglich' })), d.time, 'Uhrzeit')}`,
    footer: btn(d.editing ? 'Übernehmen' : 'Angebote ansehen', 'next', { ic: 'forward' }), acts: { ...pick('time'), ...choiceNext('time', 'Bitte wählen Sie eine Uhrzeit.') } };
  return null;
}
route(/^\/(transport|montage)\/([a-z]+)$/, (kind, step) => FLOWS[kind].includes(step) ? flowScreen(kind, step) : null, { auth: true });

/* 8. Angebote */
function offersFor(d) {
  if (d.kind === 'montage') {
    const m = MONTAGE_ARTEN.find(x => x.id === d.art) || MONTAGE_ARTEN[0];
    return HELFER.map(h => { const preis = m.preis + h.aufschlag; return { ...h, preis, total: preis + GEBUEHR.service }; });
  }
  const g = GROESSEN.find(x => x.id === d.size) || GROESSEN[1];
  const artF = d.art === 'pakete' ? 0.6 : d.art === 'gross' ? 1.4 : 1;
  const extra = d.help === 'ja' ? 1000 : 0;
  return KURIERE.map(k => { const total = Math.max(990, Math.ceil((k.preis * g.faktor * artF + extra + GEBUEHR.service) / 100) * 100 - 10); return { ...k, preis: total - GEBUEHR.service, total }; });
}
route(/^\/angebote$/, () => {
  const d = S.draft; if (!d || firstOpenStep(d) !== '/angebote' && !d.offer) return { redirect: firstOpenStep(d) };
  const list = offersFor(d), who = d.kind === 'montage' ? 'Helfer' : 'Kurier';
  return { title: 'Angebote', back: true, cancel: true,
    body: `<h1>Angebote für Sie</h1><p class="lead">Wählen Sie ein Angebot. Gebucht wird noch nicht.</p>
      <p class="badge badge-orange">Demo-Anbieter – erfunden</p>
      ${list.map(o => `<article class="card offer" aria-label="Angebot von ${esc(o.name)}">
        <div class="who"><span class="avatar" aria-hidden="true">${initials(o.name)}</span><div class="stack" style="gap:.1rem"><b class="big">${esc(o.name)}</b><span>${stars(o.bewertung, o.anzahl)}</span></div></div>
        <span class="badge">${icon('shield')} Ausweis und Selfie geprüft</span>
        <div class="row" style="justify-content:space-between"><span class="muted">Gesamtpreis</span><span class="price-big">${euro(o.total)}</span></div>
        <span class="hint">inklusive ${euro(GEBUEHR.service)} Servicegebühr · ${esc(who)} ${esc(o.fahrzeug)}</span>
        ${btn('Dieses Angebot wählen', `choose:${o.id}`, { kind: d.offer === o.id ? 'btn-green' : '' })}</article>`).join('')}`,
    acts: { choose(id) { d.offer = id; save('draft'); go('/pruefen'); } } };
}, { auth: true });

/* 7. Preisübersicht und Buchung */
route(/^\/pruefen$/, () => {
  const d = S.draft; if (!d || !d.offer) return { redirect: firstOpenStep(d) };
  const o = offersFor(d).find(x => x.id === d.offer); if (!o) return { redirect: '/angebote' };
  const isM = d.kind === 'montage';
  const art = (isM ? MONTAGE_ARTEN : TRANSPORT_ARTEN).find(x => x.id === d.art);
  const row = (ic, label, val, step) => `<div class="line">${icon(ic)}<span class="t"><span>${esc(label)}</span><b>${esc(val)}</b></span>${step ? `<button type="button" class="btn-link edit" style="min-height:3rem;border:none;background:none;font-size:1rem" data-act="edit:${step}" aria-label="${esc(label)} ändern">Ändern</button>` : ''}</div>`;
  return { title: 'Übersicht', back: true, cancel: true,
    body: `<h1>Bitte prüfen Sie Ihre Angaben</h1>
      <div class="lines">
        ${row(isM ? 'wrench' : 'package', 'Was', art ? art.label : '', 'art')}
        ${row('pin', isM ? 'Adresse' : 'Abholung', addrText(d.from), isM ? 'adresse' : 'abholung')}
        ${isM ? '' : row('flag', 'Ziel', addrText(d.to), 'ziel')}
        ${isM ? '' : row('truck', 'Größe', GROESSEN.find(g => g.id === d.size)?.label || '', 'groesse')}
        ${isM ? '' : row('helpers', 'Tragehilfe', d.help === 'ja' ? 'Ja' : 'Nein', 'tragen')}
        ${row('calendar', 'Termin', `${dayText(d.day)}, ${ZEITEN.find(z => z.id === d.time)?.text || ''}`, 'termin')}
        ${row('user', isM ? 'Helfer' : 'Kurier', `${o.name} (Demo)`, '')}
      </div>
      <section class="card card-soft price" aria-label="Preis">
        <div class="p"><span>${isM ? 'Preis für die Hilfe' : 'Lieferpreis'}</span><b>${euro(o.preis)}</b></div>
        <div class="p"><span>Servicegebühr BringMove</span><b>${euro(GEBUEHR.service)}</b></div>
        <div class="p sum"><span>Gesamtpreis</span><span>${euro(o.total)}</span></div>
      </section>
      ${input('note', `Hinweis für ${isM ? 'den Helfer' : 'den Kurier'} (freiwillig)`, d.note, { hint: 'Zum Beispiel: Bitte zweimal klingeln.', bind: 'draft.note', max: 160 })}
      <div class="card card-orange"><p><b>Demo:</b> Es wird nichts bezahlt und kein Auftrag verschickt.</p></div>
      <p class="hint">Bis der ${isM ? 'Helfer' : 'Kurier'} unterwegs ist, können Sie kostenlos stornieren.</p>`,
    footer: btn('Zahlungspflichtig buchen', 'book', { kind: 'btn-green' }),
    acts: {
      edit(step) { d.editing = true; save('draft'); go(`/${d.kind}/${step}`); },
      async book() {
        const i = await dialog({ title: 'Jetzt verbindlich buchen?', html: `<p class="lead">Gesamtpreis: <b>${euro(o.total)}</b></p><p>${esc(art ? art.label : '')}, ${esc(dayText(d.day))}</p><p class="hint">Demo – es wird nichts bezahlt.</p>`,
          buttons: [{ label: `Ja, für ${euro(o.total)} buchen`, kind: 'btn-green' }, { label: 'Nein, noch nicht', kind: 'btn-outline' }] });
        if (i !== 0) return;
        const order = makeOrder(d, o, art);
        S.orders.unshift(order); save('orders');
        S.draft = null; save('draft');
        go(`/erfolg/${order.id}`, { reset: true });
      },
    } };
}, { auth: true });

const STATUS = {
  transport: ['Auftrag erteilt', 'Angebot bestätigt', 'Kurier unterwegs', 'Zugestellt'],
  montage: ['Auftrag erteilt', 'Termin bestätigt', 'Helfer unterwegs', 'Erledigt'],
  markt: ['Bestellung eingegangen', 'Vom Laden bestätigt', 'Lieferung unterwegs', 'Zugestellt'],
};
let orderSeq = store.get('seq', 1000);
function newId() { orderSeq += 1; store.set('seq', orderSeq); return 'A' + orderSeq; }
function makeOrder(d, o, art) {
  const now = new Date(), t = clock(now);
  return { id: newId(), kind: d.kind, title: art ? art.label : 'Auftrag', art: d.art, size: d.size, help: d.help, from: d.from, to: d.to,
    day: d.day, dateText: dayText(d.day), time: d.time, timeText: ZEITEN.find(z => z.id === d.time)?.text || '', ankunft: ZEITEN.find(z => z.id === d.time)?.ankunft || '',
    anbieter: { name: o.name, bewertung: o.bewertung, anzahl: o.anzahl }, preis: o.preis, service: GEBUEHR.service, total: o.total,
    note: (d.note || '').slice(0, 160), status: 1, times: [t, t], cancelled: false, pin: String(1000 + Math.floor(Math.random() * 9000)), created: now.toISOString() };
}

route(/^\/erfolg\/(\w+)$/, id => {
  const o = S.orders.find(x => x.id === id); if (!o) return { redirect: '/start' };
  const word = o.kind === 'markt' ? 'Bestellung' : 'Buchung';
  return { title: `${word} erfolgreich`,
    body: `<div class="done"><span class="circle">${icon('check')}</span><h1>${word} erfolgreich!</h1>
      <p class="lead">${o.kind === 'markt' ? 'Ihre Bestellung ist beim Laden angekommen.' : o.kind === 'montage' ? 'Ihre Montagehilfe ist gebucht.' : 'Ihr Transport ist gebucht.'}</p></div>
      <div class="card card-soft center"><span>Gesamtpreis</span><span class="price-big">${euro(o.total)}</span><span class="hint">Demo – nichts bezahlt</span></div>
      <div class="lines"><div class="line">${icon('calendar')}<span class="t"><span>Termin</span><b>${esc(o.dateText)}, ${esc(o.timeText)}</b></span></div>
      <div class="line">${icon('list')}<span class="t"><span>Auftragsnummer</span><b>${esc(o.id)}</b></span></div></div>`,
    footer: `${btn('Fertig', '', { go: '/start', kind: 'btn-green', attrs: 'data-act="home"' })}${btn('Auftrag verfolgen', `track:${o.id}`, { kind: 'btn-outline' })}`,
    acts: { home() { go('/start', { reset: true }); }, track(oid) { go(`/auftrag/${oid}`, { reset: true }); } } };
}, { auth: true });

/* 9. Auftragsverfolgung */
function mapSvg(step) {
  const pos = [[44, 118], [44, 118], [168, 70], [278, 46]][step] || [44, 118];
  return `<svg class="map" viewBox="0 0 320 160" role="img" aria-label="Kartenskizze (Demo): ${step >= 3 ? 'angekommen' : step === 2 ? 'Fahrzeug ist auf dem Weg' : 'Fahrzeug noch am Start'}">
    <rect width="320" height="160" fill="#eef3ea"/><path d="M0 40h320M0 100h320M60 0v160M150 0v160M250 0v160" stroke="#fff" stroke-width="12"/>
    <path d="M44 118 C 90 118, 110 70, 168 70 S 240 46, 278 46" fill="none" stroke="#14467a" stroke-width="6" stroke-linecap="round" stroke-dasharray="${step >= 2 ? '0' : '2 12'}"/>
    <circle cx="44" cy="118" r="10" fill="#1f7a3d"/><circle cx="278" cy="46" r="12" fill="#b5520f"/><circle cx="278" cy="46" r="4" fill="#fff"/>
    <g transform="translate(${pos[0] - 16},${pos[1] - 30})"><rect width="32" height="22" rx="5" fill="#14467a"/><circle cx="8" cy="22" r="4" fill="#102a43"/><circle cx="24" cy="22" r="4" fill="#102a43"/></g>
    <text x="10" y="152" font-size="13" fill="#2b4560" font-family="sans-serif">Demo-Karte</text></svg>`;
}
route(/^\/auftrag\/(\w+)$/, id => {
  const o = S.orders.find(x => x.id === id); if (!o) return { redirect: '/auftraege' };
  const st = STATUS[o.kind], who = o.kind === 'montage' ? 'Helfer' : o.kind === 'markt' ? 'Bote' : 'Kurier';
  const done = o.status >= 3;
  return { title: 'Mein Auftrag', back: true, nav: true,
    body: `<h1>Mein Auftrag</h1>
      <div class="card"><b class="big">${esc(o.title)}</b><span>${esc(o.dateText)}, ${esc(o.timeText)}</span><span class="muted">Nr. ${esc(o.id)} · ${euro(o.total)}</span>
      ${o.cancelled ? '<span class="badge badge-orange">Storniert – voller Betrag zurück (Demo)</span>' : ''}</div>
      ${o.cancelled ? '' : `<ol class="timeline" aria-label="Stand des Auftrags" style="list-style:none;margin:0;padding:0">${st.map((s, i) => {
        const cls = i <= o.status ? 'ok' : i === o.status + 1 ? 'now' : '';
        const extra = i <= o.status ? (o.times[i] ? `${o.times[i]} Uhr` : '') : i === 2 && o.status < 2 ? `Ankunft ca. ${o.ankunft} Uhr am Termin` : '';
        return `<li class="step ${cls}"><span class="dot"><i>${i <= o.status ? icon('check') : ''}</i>${i < st.length - 1 ? '<s></s>' : ''}</span><span class="t"><b>${esc(s)}</b>${extra ? `<span class="muted">${esc(extra)}</span>` : ''}${i === o.status && i === 2 ? `<span><b>Ankunft ca. ${esc(o.ankunft)} Uhr</b></span>` : ''}</span></li>`;
      }).join('')}</ol>`}
      ${!o.cancelled && o.kind !== 'markt' ? mapSvg(o.status) : ''}
      ${!o.cancelled && !done ? `<section class="card card-green" aria-labelledby="pin-h"><h2 id="pin-h">Ihr Übergabe-Code</h2>
        <div class="code" aria-label="Code ${[...o.pin].join(' ')}">${[...o.pin].map(c => `<span aria-hidden="true">${c}</span>`).join('')}</div>
        <p class="big center">Diese Zahl dem ${who} sagen.</p><p class="center">Erst, wenn alles in Ordnung ist.</p></section>` : ''}
      ${done && !o.rating ? `<section class="card" aria-labelledby="rate-h"><h2 id="rate-h">Wie war es?</h2>${['Sehr gut', 'Gut', 'Nicht gut'].map(r => btn(r, `rate:${r}`, { kind: 'btn-outline' })).join('')}</section>` : ''}
      ${o.rating ? `<div class="card card-soft"><p>Danke für Ihre Bewertung: <b>${esc(o.rating)}</b></p></div>` : ''}
      ${!o.cancelled && !done ? `<div class="card card-orange stack"><b>Demo-Steuerung</b><span>Zeigt den nächsten Schritt, als wäre Zeit vergangen.</span>${btn(o.status === 1 ? `Demo: ${who} losschicken` : 'Demo: Lieferung abschließen', `advance:${o.id}`, { kind: 'btn-outline' })}</div>` : ''}
      <div class="btns">${!o.cancelled && !done ? btn(`${who} anrufen`, 'call', { kind: 'btn-outline', ic: 'phone' }) : ''}
      ${!o.cancelled && o.status < 2 ? btn('Auftrag stornieren', `cancel:${o.id}`, { kind: 'btn-warn' }) : ''}
      ${btn('Hilfe zu diesem Auftrag', '', { go: '/hilfe', kind: 'btn-outline', ic: 'headset' })}</div>`,
    acts: {
      advance(oid) { const x = S.orders.find(y => y.id === oid); if (x.status < 3) { x.status += 1; x.times[x.status] = clock(new Date()); save('orders'); } render({ keep: true }); },
      call() { info('Anrufen in der Demo nicht möglich', `In der echten App verbindet BringMove Sie mit dem ${who}. Ihre Telefonnummer bleibt dabei geschützt.`); },
      async cancel(oid) {
        const i = await dialog({ title: 'Auftrag wirklich stornieren?', text: 'Sie bekommen den vollen Betrag zurück.', warn: true, buttons: [{ label: 'Ja, stornieren', kind: 'btn-warn' }, { label: 'Nein, behalten', kind: 'btn-outline' }] });
        if (i !== 0) return;
        const x = S.orders.find(y => y.id === oid); x.cancelled = true; save('orders'); render();
      },
      rate(r) { o.rating = r; save('orders'); render({ keep: true }); },
    } };
}, { auth: true });

/* 12. Meine Aufträge */
route(/^\/auftraege(?:\?(.*))?$/, q => {
  const tab = new URLSearchParams(q || '').get('tab') === 'fertig' ? 'fertig' : 'aktiv';
  const list = S.orders.filter(o => tab === 'aktiv' ? !o.cancelled && o.status < 3 : o.cancelled || o.status >= 3);
  const nActive = S.orders.filter(o => !o.cancelled && o.status < 3).length;
  return { title: 'Meine Aufträge', nav: true,
    body: `<h1>Meine Aufträge</h1>
      <div class="tabs" role="tablist"><a class="btn" role="tab" aria-selected="${tab === 'aktiv'}" href="#/auftraege">Aktiv (${nActive})</a><a class="btn" role="tab" aria-selected="${tab === 'fertig'}" href="#/auftraege?tab=fertig">Abgeschlossen</a></div>
      ${list.length ? `<div class="lines">${list.map(o => `<a class="line" href="#/auftrag/${o.id}">${icon(o.kind === 'markt' ? 'cart' : o.kind === 'montage' ? 'wrench' : 'truck')}<span class="t"><b>${esc(o.title)}</b><span>${esc(o.dateText)}</span>
          <span style="color:${o.cancelled ? 'var(--orange-dunkel)' : o.status >= 3 ? 'var(--gruen)' : 'var(--blau)'};font-weight:700">${o.cancelled ? 'Storniert' : esc(STATUS[o.kind][o.status])}</span></span>${icon('chevron', 'chev')}</a>`).join('')}</div>`
        : `<div class="card center"><p class="big">${tab === 'aktiv' ? 'Sie haben keine laufenden Aufträge.' : 'Noch keine abgeschlossenen Aufträge.'}</p>${tab === 'aktiv' ? btn('Transport bestellen', '', { go: '/transport/art', attrs: 'data-act="newFlow:transport"' }) : ''}</div>`}` };
}, { auth: true });

/* 11. Marktplatz */
route(/^\/markt(?:\?(.*))?$/, q => {
  const query = new URLSearchParams(q || '').get('q') || '';
  const nq = norm(query).trim();
  const list = nq ? PRODUKTE.filter(p => norm(p.name).includes(nq) || p.worte.some(w => norm(w).trim().startsWith(nq) || nq.includes(norm(w).trim()))) : PRODUKTE;
  form.q ??= query;
  const nCart = S.cart.reduce((a, c) => a + c.qty, 0);
  return { title: 'Marktplatz', back: true, nav: true,
    body: `<h1>Marktplatz</h1><p class="lead">Aus Läden in Ihrer Nähe.</p><span class="badge badge-orange">Demo-Läden – erfunden</span>
      <div class="row" style="align-items:flex-end">${input('q', 'Suchen', form.q, { hint: '' })}</div>${btn('Suchen', 'search', { kind: 'btn-outline' })}
      ${query ? `<p>${list.length ? `Ergebnisse für „${esc(query)}“:` : `Nichts gefunden für „${esc(query)}“.`} ${btn('Alle Produkte zeigen', 'all', { kind: 'btn-link' })}</p>` : '<h2>Beliebte Produkte</h2>'}
      ${list.map(p => `<article class="card"><a class="product" href="#/markt/${p.id}" style="text-decoration:none;color:inherit"><span class="pic">${icon(p.icon)}</span><span class="t"><b>${esc(p.name)}</b><span class="big" style="color:var(--blau)">${euro(p.preis)}</span><span class="muted">${esc(p.laden)}</span></span></a>
        ${btn('In den Warenkorb', `add:${p.id}`, { kind: 'btn-orange', ic: 'cart' })}</article>`).join('')}`,
    footer: nCart ? btn(`Zum Warenkorb (${nCart})`, '', { go: '/warenkorb', ic: 'forward' }) : '',
    acts: {
      search() { const v = (form.q || '').trim(); go(v ? `/markt?q=${encodeURIComponent(v)}` : '/markt', { replace: true }); },
      all() { form.q = ''; go('/markt', { replace: true }); },
      add(pid) { addToCart(pid); },
    } };
}, { auth: true });
function addToCart(pid) {
  const c = S.cart.find(x => x.id === pid); if (c) c.qty += 1; else S.cart.push({ id: pid, qty: 1 }); save('cart');
  const p = PRODUKTE.find(x => x.id === pid);
  dialog({ title: 'Im Warenkorb', text: `${p.name} liegt jetzt im Warenkorb.`, buttons: [{ label: 'Zum Warenkorb', icon: 'cart' }, { label: 'Weiter einkaufen', kind: 'btn-outline' }] })
    .then(i => { if (i === 0) go('/warenkorb'); else render({ keep: true }); });
}
route(/^\/markt\/(p\d+)$/, pid => {
  const p = PRODUKTE.find(x => x.id === pid); if (!p) return { redirect: '/markt' };
  return { title: p.name, back: true, nav: true,
    body: `<div class="product" style="flex-direction:column;align-items:stretch"><span class="pic pic-big">${icon(p.icon)}</span></div>
      <h1>${esc(p.name)}</h1><p class="price-big">${euro(p.preis)}</p><p class="lead">${esc(p.text)}</p>
      <div class="lines"><div class="line">${icon('house')}<span class="t"><span>Laden</span><b>${esc(p.laden)} (Demo)</b></span></div>
      <div class="line">${icon('truck')}<span class="t"><span>Lieferung nach Hause</span><b>${euro(GEBUEHR.lieferung)}</b></span></div></div>`,
    footer: btn('In den Warenkorb', `add:${p.id}`, { kind: 'btn-orange', ic: 'cart' }),
    acts: { add(id) { addToCart(id); } } };
}, { auth: true });
function cartSums() {
  const items = S.cart.map(c => ({ ...c, p: PRODUKTE.find(p => p.id === c.id) })).filter(c => c.p);
  const sub = items.reduce((a, c) => a + c.p.preis * c.qty, 0);
  const fee = sub ? Math.max(GEBUEHR.marktMin, Math.round(sub * GEBUEHR.marktProzent / 100)) : 0;
  const del = sub ? GEBUEHR.lieferung : 0;
  return { items, sub, fee, del, total: sub + fee + del };
}
route(/^\/warenkorb$/, () => {
  const c = cartSums(), mine = S.settings.address;
  return { title: 'Warenkorb', back: true, nav: !c.items.length,
    body: `<h1>Ihr Warenkorb</h1>
      ${!c.items.length ? `<div class="card center"><p class="big">Ihr Warenkorb ist leer.</p>${btn('Zum Marktplatz', '', { go: '/markt' })}</div>` : `
      ${c.items.map(x => `<article class="card"><div class="product"><span class="pic">${icon(x.p.icon)}</span><span class="t"><b>${esc(x.p.name)}</b><span>${euro(x.p.preis)} pro Stück</span></span></div>
        <div class="qty"><button type="button" class="btn btn-outline" data-act="less:${x.id}">1 weniger</button><output aria-live="polite" aria-label="Anzahl ${esc(x.p.name)}">${x.qty}</output><button type="button" class="btn btn-outline" data-act="more:${x.id}">1 mehr</button></div>
        ${btn('Entfernen', `remove:${x.id}`, { kind: 'btn-link', ic: 'trash' })}</article>`).join('')}
      <section class="card card-soft price" aria-label="Preis">
        <div class="p"><span>Waren</span><b>${euro(c.sub)}</b></div>
        <div class="p"><span>Lieferung nach Hause</span><b>${euro(c.del)}</b></div>
        <div class="p"><span>Servicegebühr (${GEBUEHR.marktProzent} %)</span><b>${euro(c.fee)}</b></div>
        <div class="p sum"><span>Gesamtpreis</span><span>${euro(c.total)}</span></div></section>
      <div class="card"><b>Lieferadresse</b>${mine ? `<span>${esc(addrText(mine))}</span>${btn('Adresse ändern', '', { go: '/konto/adresse', kind: 'btn-link' })}` : `<span>Noch keine Adresse hinterlegt.</span>${btn('Adresse eingeben', '', { go: '/konto/adresse', kind: 'btn-outline', ic: 'house' })}`}</div>
      ${errors.addr ? `<div class="errbox" tabindex="-1" id="errbox">${fieldErr('addr')}</div>` : ''}
      <div class="card card-orange"><p><b>Demo:</b> Es wird nichts bestellt und nichts bezahlt.</p></div>`}`,
    footer: c.items.length ? btn('Zahlungspflichtig bestellen', 'order', { kind: 'btn-green' }) : '',
    acts: {
      more(id) { S.cart.find(x => x.id === id).qty += 1; save('cart'); render({ keep: true }); },
      less(id) { const x = S.cart.find(y => y.id === id); if (x.qty > 1) { x.qty -= 1; save('cart'); render({ keep: true }); } else this.remove(id); },
      async remove(id) {
        const i = await dialog({ title: 'Aus dem Warenkorb entfernen?', buttons: [{ label: 'Ja, entfernen', kind: 'btn-warn' }, { label: 'Nein', kind: 'btn-outline' }], warn: true });
        if (i === 0) { S.cart = S.cart.filter(x => x.id !== id); save('cart'); render({ keep: true }); }
      },
      async order() {
        if (!mine) { errors.addr = 'Bitte geben Sie zuerst Ihre Lieferadresse ein.'; return render({ keep: true, focusError: true }); }
        const i = await dialog({ title: 'Jetzt verbindlich bestellen?', html: `<p class="lead">Gesamtpreis: <b>${euro(c.total)}</b></p><p>Lieferung an: ${esc(addrText(mine))}</p><p class="hint">Demo – es wird nichts bezahlt.</p>`,
          buttons: [{ label: `Ja, für ${euro(c.total)} bestellen`, kind: 'btn-green' }, { label: 'Nein, noch nicht', kind: 'btn-outline' }] });
        if (i !== 0) return;
        const now = new Date(), t = clock(now);
        const o = { id: newId(), kind: 'markt', title: c.items.map(x => `${x.qty} × ${x.p.name}`).join(', '), items: c.items.map(x => ({ id: x.id, qty: x.qty })), from: null, to: mine,
          day: 'morgen', dateText: dayText('morgen'), timeText: 'Lieferung 12 bis 16 Uhr', ankunft: '14:00', preis: c.sub, service: c.fee, total: c.total,
          status: 1, times: [t, t], cancelled: false, pin: String(1000 + Math.floor(Math.random() * 9000)), created: now.toISOString() };
        S.orders.unshift(o); save('orders'); S.cart = []; save('cart');
        go(`/erfolg/${o.id}`, { reset: true });
      },
    } };
}, { auth: true });

/* 13. Hilfe und Support */
route(/^\/hilfe$/, () => ({ title: 'Hilfe & Support', nav: true,
  body: `<h1>Hilfe & Support</h1><p class="lead">Wie können wir Ihnen helfen?</p>
    <div class="lines">
      ${S.settings.assistant ? `<a class="line" href="#/assistent">${robot('robot-s')}<span class="t"><b>Assistent fragen</b><span>${assistMode.ki ? 'KI – antwortet sofort' : 'Einfache Hilfe ohne KI'}</span></span>${icon('chevron', 'chev')}</a>` : ''}
      <a class="line" href="#/hilfe/chat">${icon('chat')}<span class="t"><b>Chat mit dem BringMove-Team</b><span>Menschen antworten (in der Demo: Beispiel)</span></span>${icon('chevron', 'chev')}</a>
      <button type="button" class="line" data-act="phone">${icon('phone')}<span class="t"><b>Telefon</b><span>Telefonische Hilfe ist noch nicht verfügbar</span></span>${icon('chevron', 'chev')}</button>
      <a class="line" href="mailto:${KONTAKT.mail}">${icon('mail')}<span class="t"><b>E-Mail</b><span>${KONTAKT.mail}</span></span>${icon('chevron', 'chev')}</a>
      <a class="line" href="#/hilfe/fragen">${icon('help')}<span class="t"><b>Häufige Fragen</b><span>Die wichtigsten Antworten</span></span>${icon('chevron', 'chev')}</a>
    </div>`,
  footer: btn('Zum Support-Chat', '', { go: '/hilfe/chat', ic: 'forward' }),
  acts: { phone() { info('Telefon noch nicht verfügbar', 'Eine Telefon-Hotline gibt es noch nicht. Schreiben Sie uns im Chat oder per E-Mail. Wir antworten so schnell wie möglich.'); } } }), { auth: true });

route(/^\/hilfe\/fragen$/, () => ({ title: 'Häufige Fragen', back: true, nav: true,
  body: `<h1>Häufige Fragen</h1><div class="lines">${FRAGEN.map((q, i) => `<button type="button" class="faq-q" aria-expanded="${form.faq === i}" aria-controls="faq-${i}" data-act="faq:${i}">${icon(form.faq === i ? 'x' : 'help')}<span>${esc(q.f)}</span></button>${form.faq === i ? `<p class="faq-a" id="faq-${i}">${esc(q.a)}</p>` : ''}`).join('')}</div>`,
  acts: { faq(i) { form.faq = form.faq === +i ? -1 : +i; render({ keep: true }); } } }), { auth: true });

route(/^\/hilfe\/chat$/, () => ({ title: 'Support-Chat', back: true,
  body: `<h1>Chat mit dem BringMove-Team</h1><span class="badge badge-orange">Demo – hier antwortet noch niemand echt</span>
    <div class="msgs" aria-live="polite">${[{ role: 'team', text: 'Guten Tag! Schreiben Sie uns Ihre Frage. Wir antworten so schnell wie möglich.' }, ...S.support].map(m => msgHtml(m.role === 'me' ? 'me' : 'ai', m.text, m.role === 'me' ? '' : 'BringMove-Team')).join('')}</div>`,
  footer: `<div class="composer" style="padding:0;grid-template-columns:1fr;grid-template-areas:'in' 'send'">${`<label class="sr" for="f-sup">Ihre Nachricht</label><input id="f-sup" data-bind="form.sup" value="${esc(form.sup || '')}" placeholder="Ihre Nachricht …" maxlength="300">`}<button type="button" class="send" data-act="send">${icon('send')}Senden</button></div>`,
  acts: {
    send() {
      const v = (form.sup || '').trim(); if (!v) return $('#f-sup').focus();
      S.support.push({ role: 'me', text: v }, { role: 'team', text: 'Demo-Antwort: Danke für Ihre Nachricht. In der echten App antwortet hier ein Mensch aus dem BringMove-Team, meist innerhalb weniger Minuten.' });
      save('support'); form.sup = ''; render({ keep: true });
    },
  },
  mount() { if (S.support.length) document.querySelector('.msgs')?.lastElementChild?.scrollIntoView({ block: 'nearest' }); } }), { auth: true });

/* 14. Mein Konto und Einstellungen */
const sw = (key, label) => `<button type="button" class="switch" role="switch" aria-checked="${!!S.settings[key]}" aria-label="${esc(label)}" data-act="toggle:${key}">${S.settings[key] ? 'An' : 'Aus'}</button>`;
route(/^\/konto$/, () => ({ title: 'Mein Konto', nav: true,
  body: `<h1>Mein Konto</h1>
    <div class="card"><b class="big">${esc(greetName())}</b><span class="muted">${esc(S.account.email)}</span></div>
    <h2>Schriftgröße</h2>
    <div class="fonts" role="radiogroup" aria-label="Schriftgröße">${[['normal', 'Normal', '1.1rem'], ['gross', 'Groß', '1.4rem'], ['sehrgross', 'Sehr groß', '1.7rem']].map(([id, l, fs]) =>
      `<button type="button" class="choice" role="radio" aria-checked="${S.settings.font === id}" data-act="font:${id}"><b style="font-size:${fs}">Aa</b><span>${l}</span></button>`).join('')}</div>
    <h2>Einstellungen</h2>
    <div class="lines">
      <div class="setting">${icon('contrast')}<span class="t"><b>Kontrastmodus</b><span>Schwarz auf Weiß, dicke Ränder</span></span>${sw('contrast', 'Kontrastmodus')}</div>
      <div class="setting">${icon('speaker')}<span class="t"><b>Vorlesefunktion</b><span>Knopf „Seite vorlesen“ auf jeder Seite</span></span>${sw('speak', 'Vorlesefunktion')}</div>
      <div class="setting">${icon('bell')}<span class="t"><b>Benachrichtigungen</b><span>Demo: wird nur gespeichert</span></span>${sw('notify', 'Benachrichtigungen')}</div>
      <div class="setting">${robot('robot-s')}<span class="t"><b>Assistent anzeigen</b><span>Freiwillig, auf Start und in der Hilfe</span></span>${sw('assistant', 'Assistent anzeigen')}</div>
    </div>
    <div class="lines">
      <a class="line" href="#/konto/adresse">${icon('pin')}<span class="t"><b>Meine Adresse</b><span>${esc(addrText(S.settings.address) || 'Noch nicht hinterlegt')}</span></span>${icon('chevron', 'chev')}</a>
      <a class="line" href="#/konto/zahlung">${icon('card')}<span class="t"><b>Zahlungsarten</b><span>In der Demo: keine</span></span>${icon('chevron', 'chev')}</a>
      <a class="line" href="#/konto/datenschutz">${icon('shield')}<span class="t"><b>Datenschutz</b><span>Was mit Ihren Daten passiert</span></span>${icon('chevron', 'chev')}</a>
    </div>
    ${btn('Abmelden', 'logout', { kind: 'btn-outline', ic: 'logout' })}
    ${btn('Demo zurücksetzen', 'reset', { kind: 'btn-warn', ic: 'refresh' })}`,
  acts: {
    font(id) { S.settings.font = id; save('settings'); render({ keep: true }); },
    toggle(k) { S.settings[k] = !S.settings[k]; save('settings'); render({ keep: true }); },
    async logout() { const i = await dialog({ title: 'Wirklich abmelden?', buttons: [{ label: 'Ja, abmelden' }, { label: 'Nein', kind: 'btn-outline' }] }); if (i === 0) { S.session = false; save('session'); go('/willkommen', { reset: true }); } },
    async reset() { const i = await dialog({ title: 'Demo zurücksetzen?', text: 'Konto, Aufträge und Einstellungen auf diesem Gerät werden gelöscht.', warn: true, buttons: [{ label: 'Ja, alles löschen', kind: 'btn-warn' }, { label: 'Nein', kind: 'btn-outline' }] }); if (i === 0) resetDemo(); },
  } }), { auth: true });
function resetDemo() {
  Object.keys(localStorage).filter(k => k.startsWith(P)).forEach(k => localStorage.removeItem(k));
  try { sessionStorage.removeItem(P + 'stack'); } catch { /* egal */ }
  location.hash = '/willkommen'; location.reload();
}
route(/^\/konto\/adresse$/, () => {
  form.addr ??= { ...(S.settings.address || {}) };
  return { title: 'Meine Adresse', back: true,
    body: `<h1>Meine Adresse</h1><p class="lead">Für Lieferungen und als Vorschlag beim Bestellen.</p>
      ${input('street', 'Straße und Hausnummer', form.addr.street, { hint: 'Zum Beispiel: Musterstraße 12', auto: 'street-address', bind: 'form.addr.street' })}
      ${input('zip', 'Postleitzahl', form.addr.zip, { mode: 'numeric', max: 5, auto: 'postal-code', bind: 'form.addr.zip' })}
      ${input('city', 'Ort', form.addr.city, { auto: 'address-level2', bind: 'form.addr.city' })}`,
    footer: btn('Speichern', 'save', { kind: 'btn-green' }),
    acts: {
      save() {
        const a = form.addr; errors = {};
        if (!/\d/.test(a.street || '') || (a.street || '').trim().length < 4) errors.street = 'Bitte geben Sie Straße und Hausnummer ein.';
        if (!/^\d{5}$/.test((a.zip || '').trim())) errors.zip = 'Die Postleitzahl hat 5 Ziffern.';
        if ((a.city || '').trim().length < 2) errors.city = 'Bitte geben Sie den Ort ein.';
        if (Object.keys(errors).length) return render({ keep: true, focusError: true });
        S.settings.address = { street: a.street.trim(), zip: a.zip.trim(), city: a.city.trim() }; save('settings'); delete form.addr;
        info('Gespeichert', 'Ihre Adresse ist gespeichert.').then(back);
      },
    } };
}, { auth: true });
route(/^\/konto\/zahlung$/, () => ({ title: 'Zahlungsarten', back: true, nav: true,
  body: `<h1>Zahlungsarten</h1><div class="card card-orange"><p><b>In der Demo wird nichts bezahlt.</b></p><p>In der echten App bezahlen Sie beim Buchen sicher über BringMove. Der Kurier bekommt sein Geld erst nach der Übergabe.</p></div>` }), { auth: true });
route(/^\/konto\/datenschutz$/, () => ({ title: 'Datenschutz', back: true, nav: true,
  body: `<h1>Datenschutz</h1>
    <div class="card"><b>In dieser Demo</b><p>Ihre Angaben bleiben nur in diesem Browser auf diesem Gerät. Nichts geht an BringMove oder an Anbieter.</p></div>
    <div class="card"><b>Assistent</b><p>${assistMode.ki ? 'Wenn Sie dem KI-Assistenten schreiben, wird Ihre Nachricht zur Beantwortung an den KI-Dienst Anthropic (Claude) gesendet. Bitte keine Passwörter oder Bankdaten eingeben.' : 'Die einfache Hilfe arbeitet ohne KI direkt auf Ihrem Gerät.'}</p>
    <p>Die Spracheingabe nutzt den Dienst Ihres Browsers (zum Beispiel Google oder Apple).</p></div>` }), { auth: true });

/* Assistent (KI oder einfache Hilfe) */
function msgHtml(who, text, label = '') {
  return `<div class="msg ${who}">${who === 'ai' && label !== 'BringMove-Team' ? robot('robot-s') : ''}<div class="bubble">${label ? `<span class="who">${esc(label)}</span>` : ''}<span>${esc(text)}</span></div></div>`;
}
let assistBusy = false, listening = false, recog = null;
function assistContext() {
  const d = S.draft;
  const ctx = {
    heute: dayText('heute'),
    gebuehren: { service: euro(GEBUEHR.service), markt: `${GEBUEHR.marktProzent} % (mindestens ${euro(GEBUEHR.marktMin)})`, lieferung_markt: euro(GEBUEHR.lieferung) },
    groessen: GROESSEN.map(g => ({ id: g.id, label: g.label, text: g.text })),
    transport_arten: TRANSPORT_ARTEN.map(a => ({ id: a.id, label: a.label })),
    montage_arten: MONTAGE_ARTEN.map(m => ({ id: m.id, label: m.label, ab_gesamt: Math.min(...HELFER.map(h => m.preis + h.aufschlag)) + GEBUEHR.service })),
    produkte: PRODUKTE.map(p => ({ name: p.name, preis: euro(p.preis), laden: p.laden, worte: p.worte })),
    entwurf: null, angebote_vorschau: null,
    auftraege: S.orders.slice(0, 5).map(o => ({ nr: o.id, was: o.title, termin: `${o.dateText}, ${o.timeText}`, stand: o.cancelled ? 'storniert' : STATUS[o.kind][o.status], ankunft: o.status === 2 ? o.ankunft : '', gesamt: euro(o.total), abgeschlossen: o.cancelled || o.status >= 3 })),
    warenkorb: cartSums().items.map(x => `${x.qty} × ${x.p.name}`),
    letzteFrage: S.chat.length ? (S.chat[S.chat.length - 1].frage || '') : '',
  };
  if (d && d.kind) {
    ctx.entwurf = { art_typ: d.kind, art: d.art || '', groesse: d.size || '', tragehilfe: d.help || '', abholung: addrText(d.from), ziel: addrText(d.to), tag: d.day || '', zeit: d.time || '' };
    if (d.offer) { const o = offersFor(d).find(x => x.id === d.offer); if (o) ctx.entwurf.gewaehltes_angebot = { anbieter: o.name + ' (Demo)', gesamt: euro(o.total) }; }
    if ((d.kind === 'transport' && d.art && d.size) || (d.kind === 'montage' && d.art)) {
      const list = offersFor({ ...d, help: d.help || 'nein' }).map(o => o.total);
      ctx.angebote_vorschau = { von: euro(Math.min(...list)), bis: euro(Math.max(...list)), fuer: d.kind === 'montage' ? (MONTAGE_ARTEN.find(m => m.id === d.art)?.label || '') : `${GROESSEN.find(g => g.id === d.size)?.label}, ${d.help === 'ja' ? 'mit' : 'ohne'} Tragehilfe` };
    }
  }
  return ctx;
}
function actionButton(m) {
  const a = m.action;
  if (a === 'fill_transport') return btn('Anfrage öffnen und prüfen', `apply:${m.i}`, { ic: 'truck' });
  if (a === 'fill_montage') return btn('Montagehilfe öffnen und prüfen', `apply:${m.i}`, { kind: 'btn-green', ic: 'wrench' });
  if (a === 'search_market') return btn(m.market_query ? `Im Marktplatz: ${m.market_query}` : 'Zum Marktplatz', `apply:${m.i}`, { kind: 'btn-orange', ic: 'cart' });
  if (a === 'open_order') return btn('Auftrag ansehen', `apply:${m.i}`, { ic: 'list' });
  if (a === 'open_orders') return btn('Meine Aufträge', `apply:${m.i}`, { ic: 'list' });
  if (a === 'open_support_chat') return btn('Mit einem Menschen schreiben', `apply:${m.i}`, { kind: 'btn-outline', ic: 'headset' });
  if (a === 'open_help') return btn('Hilfe öffnen', `apply:${m.i}`, { kind: 'btn-outline', ic: 'help' });
  if (a === 'open_settings') return btn('Einstellungen öffnen', `apply:${m.i}`, { kind: 'btn-outline', ic: 'settings' });
  return '';
}
const EXAMPLES = ['Ich möchte einen Schrank transportieren lassen.', 'Was kostet mich das insgesamt?', 'Ich brauche jemanden, der meine Waschmaschine anschließt.', 'Wo ist mein Fahrer?', 'Ich möchte Blumen kaufen.'];
route(/^\/assistent(?:\/(sprechen))?$/, mode => {
  const last = S.chat[S.chat.length - 1];
  return { title: 'Assistent', back: true, help: false,
    body: `<section class="ai-card" aria-labelledby="ai-h"><div class="top">${robot()}<div class="stack" style="gap:.25rem">${aiTag()}<h1 id="ai-h" style="font-size:1.35rem">BringMove-Assistent</h1><span>Ich bin für Sie da.</span></div></div>
        <p class="hint">${assistMode.ki ? 'Antworten kommen von einer KI (Claude von Anthropic) und können Fehler enthalten.' : 'Diese einfache Hilfe arbeitet mit festen Regeln, ohne KI.'} Ich fülle nur vor – buchen und bezahlen können nur Sie selbst.</p>
        <div class="row" style="justify-content:space-between"><b>Antworten vorlesen</b>${sw('speakAnswers', 'Antworten vorlesen')}</div></section>
      <div class="msgs" aria-live="polite" id="msgs">
        ${msgHtml('ai', 'Guten Tag! Sagen oder schreiben Sie mir, was Sie brauchen.', 'Assistent')}
        ${S.chat.map((m, i) => m.role === 'user' ? msgHtml('me', m.text) : `<div class="msg ai">${robot('robot-s')}<div class="bubble"><span class="who">${m.mode === 'ki' ? 'KI-Assistent' : 'Einfache Hilfe'}</span><span>${esc(m.text)}</span>
          ${m.action !== 'none' ? actionButton({ ...m, i }) : ''}${btn('Vorlesen', `say:${i}`, { kind: 'btn-link', ic: 'speaker' })}</div></div>`).join('')}
        ${assistBusy ? `<p class="typing">Der Assistent schreibt …</p>` : ''}
      </div>
      ${!S.chat.length ? `<h2>Zum Ausprobieren</h2><div class="suggest">${EXAMPLES.map((e, i) => btn(e, `ex:${i}`, { kind: 'btn-outline' })).join('')}</div>`
        : last && last.role !== 'user' && last.suggestions?.length ? `<h2 class="sr">Antwortvorschläge</h2><div class="suggest">${last.suggestions.map((s, i) => btn(s, `sug:${i}`, { kind: 'btn-outline' })).join('')}</div>` : ''}
      ${S.chat.length ? btn('Gespräch löschen', 'clear', { kind: 'btn-link', ic: 'trash' }) : ''}
      ${listening ? `<p class="listening" role="status">Ich höre zu … Sprechen Sie jetzt.</p>` : ''}`,
    footer: `<div class="composer" style="padding:0">
        <button type="button" class="mic" data-act="mic" aria-pressed="${listening}">${icon(listening ? 'stop' : 'mic')}<span>${listening ? 'Stopp' : 'Sprechen'}</span></button>
        <label class="sr" for="f-ask">Ihre Frage</label><input id="f-ask" data-bind="form.ask" value="${esc(form.ask || '')}" placeholder="Oder tippen Sie Ihre Frage …" maxlength="300" enterkeyhint="send">
        <button type="button" class="send" data-act="send">${icon('send')}Senden</button></div>
      ${btn('Zurück zur App', '', { go: '/start', kind: 'btn-link', attrs: 'data-act="home"' })}`,
    mount() { const m = $('#msgs'); if (m && S.chat.length) m.lastElementChild?.scrollIntoView({ block: 'nearest' }); if (mode === 'sprechen' && !listening && !assistAutoMic) { assistAutoMic = true; acts.mic(); } },
    acts: {
      home() { go('/start', { reset: true }); },
      send() { sendAsk((form.ask || '').trim()); },
      ex(i) { sendAsk(EXAMPLES[+i]); },
      sug(i) { sendAsk(last.suggestions[+i]); },
      say(i) { speak(S.chat[+i].text); },
      toggle(k) { S.settings[k] = !S.settings[k]; save('settings'); render({ keep: true }); },
      async clear() { const i = await dialog({ title: 'Gespräch löschen?', buttons: [{ label: 'Ja, löschen', kind: 'btn-warn' }, { label: 'Nein', kind: 'btn-outline' }] }); if (i === 0) { S.chat = []; save('chat'); render(); } },
      apply(i) { applyAssistant(S.chat[+i]); },
      mic() { toggleMic(); },
    } };
}, { auth: true });
let assistAutoMic = false;
async function sendAsk(text) {
  if (!text || assistBusy) { if (!text) $('#f-ask')?.focus(); return; }
  const ctx = assistContext();
  const history = S.chat.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text }));
  S.chat.push({ role: 'user', text }); save('chat'); form.ask = ''; assistBusy = true; render({ keep: true });
  const ans = await askAssistant(text, history, ctx);
  assistBusy = false;
  S.chat.push({ role: 'assistant', text: ans.reply || 'Entschuldigung, das hat nicht geklappt. Bitte versuchen Sie es noch einmal.', mode: ans.mode, action: ans.action, suggestions: ans.suggestions, frage: ans.frage || '',
    fields: { art: ans.art, size: ans.size, help: ans.help, montage_art: ans.montage_art, day: ans.day, time: ans.time, from_street: ans.from_street, from_zip: ans.from_zip, from_city: ans.from_city, to_street: ans.to_street, to_zip: ans.to_zip, to_city: ans.to_city }, market_query: ans.market_query, order_nr: ans.order_nr });
  S.chat = S.chat.slice(-30); save('chat');
  if (here().startsWith('/assistent')) render({ keep: true });
  if (S.settings.speakAnswers) speak(ans.reply);
}
/** Übernimmt einen Vorschlag – nur nach Tipp. Bucht nie: führt in die Anfrage, wo jeder Schritt geprüft wird. */
function applyAssistant(m) {
  // Angaben aus den vorigen Antworten desselben Gesprächsfadens (z. B. erst „Schrank“, dann „Ja, Tragehilfe“) zusammenführen
  const f = {};
  for (const x of S.chat.slice(0, S.chat.indexOf(m) + 1)) {
    if (x.role === 'user' || !x.fields) continue;
    if (x.action !== m.action) { for (const k in f) delete f[k]; continue; }
    for (const [k, v] of Object.entries(x.fields)) if (v) f[k] = v;
  }
  const addr = (p) => (f[p + '_street'] || f[p + '_zip'] || f[p + '_city']) ? { street: f[p + '_street'] || '', zip: f[p + '_zip'] || '', city: f[p + '_city'] || '' } : null;
  const merge = (d, k, v) => { if (v) d[k] = v; };
  if (m.action === 'fill_transport' || m.action === 'fill_montage') {
    const kind = m.action === 'fill_montage' ? 'montage' : 'transport';
    if (!S.draft || S.draft.kind !== kind) S.draft = { kind };
    const d = S.draft; d.fromAssistant = true; delete d.offer;
    if (kind === 'transport') { merge(d, 'art', f.art); merge(d, 'size', f.size); merge(d, 'help', f.help); const fr = addr('from'), to = addr('to'); if (fr) d.from = { ...(d.from || {}), ...Object.fromEntries(Object.entries(fr).filter(([, v]) => v)) }; if (to) d.to = { ...(d.to || {}), ...Object.fromEntries(Object.entries(to).filter(([, v]) => v)) }; }
    else { merge(d, 'art', f.montage_art); const fr = addr('from'); if (fr) d.from = { ...(d.from || {}), ...Object.fromEntries(Object.entries(fr).filter(([, v]) => v)) }; }
    merge(d, 'day', f.day); merge(d, 'time', f.time);
    save('draft');
    return go(`/${kind}/art`);
  }
  if (m.action === 'search_market') { form.q = m.market_query || ''; return go(m.market_query ? `/markt?q=${encodeURIComponent(m.market_query)}` : '/markt'); }
  if (m.action === 'open_order') { const o = S.orders.find(x => x.id === m.order_nr) || S.orders.find(x => !x.cancelled && x.status < 3); return go(o ? `/auftrag/${o.id}` : '/auftraege'); }
  if (m.action === 'open_orders') return go('/auftraege');
  if (m.action === 'open_support_chat') return go('/hilfe/chat');
  if (m.action === 'open_help') return go('/hilfe');
  if (m.action === 'open_settings') return go('/konto');
}
async function toggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (listening && recog) { recog.stop(); return; }
  if (!SR) { info('Spracheingabe nicht möglich', 'Ihr Browser unterstützt die Spracheingabe leider nicht. Bitte tippen Sie Ihre Frage in das Feld unten.'); return; }
  if (!S.settings.micInfo) {
    const i = await dialog({ title: 'Spracheingabe einschalten?', text: 'Ihr Browser wandelt Ihre Sprache in Text um. Dafür nutzt er einen Dienst des Herstellers, zum Beispiel Google oder Apple. Sie sehen den Text, bevor er gesendet wird.', buttons: [{ label: 'Ja, einschalten', icon: 'mic' }, { label: 'Nein, lieber tippen', kind: 'btn-outline' }] });
    if (i !== 0) { $('#f-ask')?.focus(); return; }
    S.settings.micInfo = true; save('settings');
  }
  recog = new SR(); recog.lang = 'de-DE'; recog.interimResults = true; recog.maxAlternatives = 1;
  let finalText = '';
  recog.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript; finalText = t; form.ask = t; const el = $('#f-ask'); if (el) el.value = t; };
  recog.onerror = e => { listening = false; render({ keep: true }); if (e.error === 'not-allowed' || e.error === 'service-not-allowed') info('Mikrofon gesperrt', 'Bitte erlauben Sie das Mikrofon in den Einstellungen Ihres Browsers. Oder tippen Sie Ihre Frage.'); else if (e.error === 'no-speech') info('Nichts gehört', 'Ich habe nichts gehört. Tippen Sie noch einmal auf „Sprechen“ und sprechen Sie dann.'); };
  recog.onend = () => { listening = false; render({ keep: true }); if (finalText.trim()) info('Habe ich das richtig verstanden?', finalText.trim()).then(() => { $('#f-ask')?.focus(); }); };
  listening = true; render({ keep: true });
  try { recog.start(); } catch { listening = false; render({ keep: true }); }
}

/* ---------- Darstellung ---------- */
let acts = {};
const GLOBAL_ACTS = {
  pick(arg) { const [k, v] = arg.split('='); form[k] = v; delete errors[k]; render({ keep: true }); },
  back() { back(); },
  async cancelFlow() { if (await confirmDiscard()) go('/start', { reset: true }); },
  newFlow(kind, el, e) { e.preventDefault(); if (S.draft && S.draft.kind && S.draft.kind !== kind) { S.draft = null; } if (!S.draft) newDraft(kind); go(`/${kind}/art`); },
  readPage() { const m = $('main'); speak(m ? m.innerText.replace(/\s+/g, ' ').slice(0, 1500) : ''); },
};
function applySettings() {
  document.documentElement.dataset.font = S.settings.font;
  document.documentElement.dataset.contrast = S.settings.contrast ? '1' : '0';
}
function render({ keep = false, focusError = false } = {}) {
  applySettings();
  const path = here();
  lastPath = path;
  if (!path.startsWith('/assistent')) assistAutoMic = false;
  let r = null, params = [];
  for (const x of ROUTES) { const m = path.match(x.re); if (m) { r = x; params = m.slice(1); break; } }
  if (!r) return go(loggedIn() ? '/start' : '/willkommen', { replace: true });
  if (r.opts.auth && !loggedIn()) return go('/willkommen', { reset: true });
  if (r.opts.guest && loggedIn()) return go('/start', { reset: true });
  const s = r.fn(...params);
  if (!s) return go('/start', { replace: true });
  if (s.redirect) return go(s.redirect, { replace: true });
  const focusKey = keep && document.activeElement ? (document.activeElement.dataset.act || document.activeElement.id) : null;
  const y = window.scrollY;
  acts = s.acts || {};
  const readBtn = S.settings.speak && loggedIn() ? btn('Seite vorlesen', 'readPage', { kind: 'btn-outline', ic: 'speaker' }) : '';
  const bottom = (s.footer ? `<div class="footer">${s.footer}</div>` : '') + (s.nav ? navBar(path) : '');
  document.getElementById('app').innerHTML = `<div class="demo" role="note">DEMO – keine echten Aufträge, kein echtes Geld</div>${header(s)}
    <main id="main" tabindex="-1">${readBtn}${s.body}</main>${bottom ? `<div class="bottom">${bottom}</div>` : ''}`;
  document.title = `${s.title || 'BringMove'} – BringMove Senioren (Demo)`;
  if (focusError) { const e = $('#errbox') || $('[aria-invalid="true"]'); if (e) { e.focus(); e.scrollIntoView({ block: 'center' }); } }
  else if (keep) { window.scrollTo(0, y); const el = focusKey && (document.querySelector(`[data-act="${CSS.escape(focusKey)}"]`) || document.getElementById(focusKey)); if (el) el.focus({ preventScroll: true }); }
  else { window.scrollTo(0, 0); const h = $('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
  if (s.mount) s.mount();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !document.getElementById('app').contains(el)) return;
  const [name, ...rest] = el.dataset.act.split(':');
  const fn = acts[name] || GLOBAL_ACTS[name];
  if (fn) { e.preventDefault(); fn.call(acts, rest.join(':'), el, e); }
});
document.addEventListener('input', e => { const b = e.target.dataset && e.target.dataset.bind; if (b) bindValue(b, e.target.value); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('input')) return;
  e.preventDefault();
  const f = $('.footer [data-act]') || $('.footer .send');
  if (e.target.id === 'f-ask') acts.send?.(); else if (e.target.id === 'f-sup') acts.send?.(); else if (e.target.id === 'f-q') acts.search?.(); else if (f) f.click();
});

/* Start */
(async function boot() {
  if (!location.hash) location.replace('#' + (loggedIn() ? '/start' : '/willkommen'));
  render();
  await checkAssistMode();
  render({ keep: true });
})();
