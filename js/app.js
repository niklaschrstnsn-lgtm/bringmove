/* BringMove – Router, Aktionen, Demo-Steuerung */
const ROOT = {
  customer: { home: 'c.home', orders: 'c.orders', messages: 's.chats', profile: 's.profile' },
  driver: { home: 'd.home', orders: 'd.orders', ride: 'd.ride', messages: 's.chats', profile: 's.profile' },
};
let MODAL = null, TOAST = null, toastTimer = null, SILENT = false, lastKey = '';
const $app = document.getElementById('app');
const $demo = document.getElementById('demo');

const ui = () => S.ui[S.role];
const cur = () => ui().stack.at(-1) || { name: ROOT[S.role][ui().tab] || (S.role === 'customer' ? 'c.home' : 'd.home'), p: {} };

function commit() { saveState(); render(); }
function go(name, p = {}, keep = false) { if (!keep) S.form = {}; ui().stack.push({ name, p }); commit(); scrollTop(); }
function replace(name, p = {}) { const st = ui().stack; if (st.length) st[st.length - 1] = { name, p }; else st.push({ name, p }); commit(); scrollTop(); }
function back() { S.form = {}; ui().stack.pop(); commit(); scrollTop(); }
function tab(t) { S.form = {}; ui().tab = t; ui().stack = []; commit(); scrollTop(); }
function scrollTop() { const m = $app.querySelector('.scroll'); if (m) m.scrollTop = 0; }
function toast(text, title) { showToast({ title: title || text, text: title ? text : '' }); }
function showToast(t) {
  if (SILENT) return;
  TOAST = t; renderToast();
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { TOAST = null; renderToast(); }, 4200);
}
toastHook = n => showToast({ title: n.title, text: n.text, notif: n.id });
function modal(m) { MODAL = m; render(); }

/* ---------- Rendern ---------- */
function render() {
  const sc = cur();
  const fn = SCREENS[sc.name] || SCREENS[S.role === 'customer' ? 'c.home' : 'd.home'];
  let r;
  try { r = fn(sc.p || {}); } catch (e) { console.error(e); r = { head: headSub('Fehler'), body: `<p class="ferr">${esc(e.message)}</p>` }; }
  const key = S.role + '|' + sc.name + '|' + JSON.stringify(sc.p || {});
  const old = $app.querySelector('.scroll'); const top = old && key === lastKey ? old.scrollTop : 0;
  const focus = document.activeElement && $app.contains(document.activeElement) ? document.activeElement : null;
  const fsel = focus ? (focus.dataset.f ? `[data-f="${focus.dataset.f}"]` : focus.id ? '#' + focus.id : null) : null;
  const caret = focus && 'selectionStart' in focus ? focus.selectionStart : null;
  $app.innerHTML = `<div class="statusbar"><b>9:41</b><span class="island"></span><span class="sb-r">${sbIcons()}</span></div>
    ${r.head || ''}<main class="scroll ${r.cls || ''}">${r.body}</main>
    ${r.foot ? `<div class="foot">${r.foot}</div>` : ''}${r.tabs === false ? '' : tabbar(S.role)}
    <div id="toast"></div>${MODAL ? modalHTML() : ''}<div class="homebar"></div>`;
  const m = $app.querySelector('.scroll'); if (m) m.scrollTop = top;
  if (fsel) { const el = $app.querySelector(fsel); if (el) { el.focus(); try { if (caret != null) el.setSelectionRange(caret, caret); } catch (e) {} } }
  lastKey = key;
  renderToast(); renderDemo();
  if (sc.name === 's.chat') { const ms = $app.querySelector('.scroll'); ms.scrollTop = ms.scrollHeight; saveState(); }
}
function sbIcons() {
  return `<svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
    <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.2c2.4 0 4.6.9 6.2 2.5l1.3-1.3A10.6 10.6 0 0 0 8 .4 10.6 10.6 0 0 0 .5 3.4l1.3 1.3A8.8 8.8 0 0 1 8 2.2zm0 3.6c1.4 0 2.7.5 3.7 1.4L13 5.9A7.2 7.2 0 0 0 8 4a7.2 7.2 0 0 0-5 1.9l1.3 1.3c1-.9 2.3-1.4 3.7-1.4zM8 9.4l2.2-2.2a3.3 3.3 0 0 0-4.4 0z"/></svg>
    <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.5-1 1.5-2s-.7-1.7-1.5-2z" opacity=".5"/></svg>`;
}
function renderToast() {
  const el = document.getElementById('toast'); if (!el) return;
  el.innerHTML = TOAST ? `<button class="toast" data-a="${TOAST.notif ? 'open-notif' : 'hide-toast'}" data-id="${TOAST.notif || ''}">${icFill('info', 22, 'blue')}<div><b>${esc(TOAST.title)}</b>${TOAST.text ? `<br><span>${esc(TOAST.text)}</span>` : ''}</div></button>` : '';
}
function modalHTML() {
  const m = MODAL;
  return `<div class="overlay" data-a="modal-close"></div><div class="modal" role="dialog" aria-modal="true"><div class="grab"></div>${m.icon || ''}<h3>${m.title}</h3>${m.bodyFn || m.body ? `<div class="mbody">${m.bodyFn ? m.bodyFn() : m.body}</div>` : ''}
    <div class="mact">${(m.actions || [{ label: 'Verstanden', a: 'modal-close' }]).map(x => btn(x.label, x.a, { kind: x.kind || 'primary', data: x.data || {} })).join('')}</div></div>`;
}

/* ---------- Validierung für Buttons ---------- */
const REQ = {
  chk: () => S.form.chk1 && S.form.chk2,
  stars: () => !!S.form.stars,
  'confirm-pickup': () => (S.form.pcode || '').length === 6 && (S.form.pphotos || []).filter(Boolean).length >= 2 && (S.form.pcodeTries || 0) < 3,
  'confirm-drop': () => (S.form.dcode || '').length === 6 && (S.form.dphotos || []).filter(Boolean).length >= 2 && (S.form.dcodeTries || 0) < 3,
};
function refreshReq() { $app.querySelectorAll('[data-req]').forEach(b => { const f = REQ[b.dataset.req]; if (f) b.disabled = !f(); }); }

/* ---------- Aktionen ---------- */
const params = ds => { const p = {}; for (const k in ds) if (/^p[A-Z]/.test(k)) p[k[1].toLowerCase() + k.slice(2)] = ds[k]; return p; };
const A = {
  noop() {},
  go: d => go(d.screen, params(d)),
  back: () => back(),
  tab: d => {
    if (S.role === 'driver') {
      const blocked = S.driver.auth !== 'user' || ['rejected', 'suspended'].includes(S.driver.verif);
      if ((d.tab === 'orders' || d.tab === 'ride') && blocked) return toast('Aktuell nicht verfügbar');
      if (d.tab === 'ride' && S.driver.verif !== 'verified') return toast('Erst nach erfolgreicher Prüfung verfügbar');
    }
    tab(d.tab);
  },
  'hide-toast': () => { TOAST = null; renderToast(); },
  'modal-close': () => { MODAL = null; render(); },
  toast: d => toast(d.msg),

  /* Kunde */
  'new-request': () => {
    if (S.customer.auth === 'user' && !S.customer.regDone) return modal({ title: 'Registrierung abschließen', body: '<p>Bestätige zuerst deine Identität, damit du Transporte anfragen kannst.</p>', actions: [{ label: 'Jetzt abschließen', a: 'modal-go', data: { screen: 'c.verify' } }, { label: 'Später', a: 'modal-close', kind: 'link' }] });
    S.role = 'customer'; S.form = {}; ui().stack.push({ name: 'c.new', p: { step: 1 } }); if (S.customer.guestDraft) S.form.req = { ...S.customer.guestDraft }; commit(); scrollTop();
  },
  'modal-go': d => { MODAL = null; go(d.screen, params(d)); },
  'modal-area': () => modal({ title: 'Servicegebiet', body: `<div class="areas"><div class="row">${icFill('pin', 20, 'blue')}<span class="row-l"><b>Darmstadt</b> und Umgebung</span>${chip('Aktiv', 'green', true)}</div>${['Frankfurt am Main', 'Mainz', 'Heidelberg'].map(c => `<div class="row muted">${ic('pin', 20)}<span class="row-l">${c}</span><span class="small">Bald verfügbar</span></div>`).join('')}</div><p class="small">Abholung und Lieferung müssen im Servicegebiet liegen (PLZ 642xx, Griesheim, Pfungstadt).</p>` }),
  'modal-protect': () => modal({ title: 'So schützt BringMove deine Übergabe', body: `<div class="protect">${[['shield', 'Geprüfte Fahrer', 'Ausweis, Live-Selfie und Fahrzeug werden geprüft.'], ['lock', 'Abholcode', 'Der Verkäufer bestätigt die Abholung mit seinem 6-stelligen Code.'], ['camera', 'Pflichtfotos', 'Bei Abholung und Lieferung dokumentiert der Fahrer den Zustand.'], ['check', 'Übergabecode', 'Du zeigst deinen Code erst, wenn du den Gegenstand geprüft hast.'], ['headset', 'Support', 'Bei Problemen meldest du den Fall direkt in der App.']].map(([i, t, x]) => `<div class="prow">${ic(i, 24, 'blue')}<div><b>${t}</b><br>${x}</div></div>`).join('')}</div>` }),
  'modal-photos': () => modal({ title: 'Warum Fotos?', body: '<p>Fotos helfen Fahrern, Größe und Gewicht besser einzuschätzen – so bekommst du passendere Angebote. Bitte nur den Gegenstand fotografieren.</p>' }),
  'dismiss-info': () => { S.customer.infoDismissed = true; commit(); },
  'toggle-how': () => { S.customer.howOpen = !S.customer.howOpen; commit(); },
  'wiz-next': () => {
    const step = S.form.step, r = S.form.req;
    const e = reqErrors(r, step);
    if (Object.keys(e).length) { S.form.showErr = true; render(); const f = $app.querySelector('.field.err, .ferr'); f?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    S.form.showErr = false;
    if (step < 4) { ui().stack.at(-1).p = { step: step + 1 }; commit(); scrollTop(); return; }
    if (S.customer.auth !== 'user') { S.customer.guestDraft = { ...r }; S.form = {}; ui().stack = []; go('s.login', { publish: '1' }); return; }
    if (S.sim.offline && !S.form.netErr) { S.form.netErr = true; render(); return; }
    if (S.form.netErr) { S.form.netErr = false; S.sim.offline = false; }
    const o = publishOrder(r);
    S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); scrollTop();
    toast('Fahrer in deiner Nähe werden informiert.', 'Anfrage veröffentlicht');
  },
  'wiz-back': () => { const st = S.form.step; if (st > 1) { ui().stack.at(-1).p = { step: st - 1 }; S.form.showErr = false; S.form.netErr = false; commit(); scrollTop(); } else back(); },
  'wiz-close': () => modal({ title: 'Anfrage verwerfen?', body: '<p>Deine Eingaben gehen verloren.</p>', actions: [{ label: 'Verwerfen', a: 'wiz-discard' }, { label: 'Weiter bearbeiten', a: 'modal-close', kind: 'outline' }] }),
  'wiz-discard': () => { MODAL = null; tab('home'); },
  'set-req': d => { const r = S.form.req; r[d.k] = d.v; if (d.k === 'day' && !availableSlots(d.v).includes(r.slot)) r.slot = availableSlots(d.v)[0] || ''; commit(); },
  'go-step': d => { ui().stack.at(-1).p = { step: Number(d.step) }; commit(); scrollTop(); },
  'add-photo': () => { const r = S.form.req; const pool = ['sessel2', 'detail', 'sessel', 'sesselbig']; r.photos = r.photos || []; r.photos.push(pool.find(x => !r.photos.includes(x)) || 'sessel'); commit(); },
  'rm-photo': d => { S.form.req.photos.splice(Number(d.i), 1); commit(); },
  'use-saved': () => { const a = S.customer.addresses[0]; Object.assign(S.form.req, { pStreet: a.street, pZip: a.zip }); commit(); },
  'edit-draft': () => { S.form = { req: { ...S.customer.guestDraft } }; ui().stack.push({ name: 'c.new', p: { step: 4 } }); commit(); },
  'request-again': d => {
    const o = order(d.id); const base = defaultReq();
    S.form = { req: { ...base, title: o.title, cat: o.cat, size: o.size, value: String(o.value), photos: [o.img], pStreet: o.pickup.street, pZip: o.pickup.zip, dStreet: o.drop.street, dZip: o.drop.zip, notes: o.notes || '' } };
    ui().stack.push({ name: 'c.new', p: { step: 1 } }); commit(); scrollTop();
  },
  'accept-offer': d => {
    const o = order(d.id), f = o.offers.find(x => x.id === d.offer), dr = DRIVERS[f.driver];
    modal({ title: 'Angebot annehmen?', body: `<p>${dr.name} holt deinen Gegenstand <b>${winLabel(o)}</b> ab.</p><p class="bigprice">${money(f.price)}</p><p class="small">Andere Angebote werden automatisch abgelehnt. Bis zur Abholung kannst du kostenlos stornieren.</p>`,
      actions: [{ label: 'Angebot annehmen', a: 'do-accept', data: d }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] });
  },
  'do-accept': d => { MODAL = null; if (acceptOffer(d.id, d.offer)) { S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); scrollTop(); toast('Du findest alle Details unter „Auftrag ansehen“.', 'Auftrag bestätigt'); } else { commit(); toast('Dieses Angebot ist nicht mehr verfügbar.'); } },
  'cancel-order': d => { const o = order(d.id); modal({ title: o.status === 'open' ? 'Anfrage zurückziehen?' : 'Auftrag stornieren?', body: `<p>${o.status === 'open' ? 'Alle Fahrerangebote verfallen.' : `Bis zur Abholung ist die Stornierung kostenlos. ${DRIVERS[o.driver].name} wird informiert.`}</p>`, actions: [{ label: o.status === 'open' ? 'Zurückziehen' : 'Stornieren', a: 'do-cancel-order', data: d, kind: 'danger' }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] }); },
  'do-cancel-order': d => { MODAL = null; cancelByCustomer(d.id); S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); toast('Storniert'); },
  'reveal-code': d => { order(d.id).codeShown = true; commit(); },
  'delay-ok': d => { respondDelay(d.id, true); commit(); toast('Neue Zeit bestätigt'); },
  'delay-no': d => { respondDelay(d.id, false); const o = order(d.id); postChat(o, 'customer', 'Die neue Zeit passt mir leider nicht. Bitte komm im vereinbarten Zeitfenster.'); const c = chatFor(o); S.form = {}; ui().stack.pop(); go('s.chat', { id: c.id }); },
  'set-stars': d => { S.form.stars = Number(d.n); commit(); },
  'toggle-tag': d => { const t = S.form.tags = S.form.tags || []; const i = t.indexOf(d.v); i < 0 ? t.push(d.v) : t.splice(i, 1); commit(); },
  'submit-rating': d => { rate(d.id, 'customer', S.form.stars, [...(S.form.tags || []), S.form.comment].filter(Boolean).join(' · ')); const o = order(d.id); if (o.rating.driver == null) o.rating.driver = 5; S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); toast('Danke für deine Bewertung!'); },
  'set-filter': d => { S.form.filter = d.v; commit(); },
  'cycle-period': () => { const l = ['Alle Zeiträume', 'Letzte 30 Tage']; S.form.period = l[(l.indexOf(S.form.period || l[0]) + 1) % l.length]; commit(); },
  'verify-id': () => {
    S.customer.regStep = 3; S.customer.regDone = true; S.form = {}; ui().stack = []; ui().tab = 'home';
    if (S.customer.guestDraft) { publishOrder(S.customer.guestDraft); commit(); toast('Deine gespeicherte Anfrage wurde veröffentlicht.', 'Identität bestätigt'); }
    else { commit(); toast('Du kannst jetzt Transporte anfragen.', 'Identität bestätigt'); }
  },
  problem: d => go('s.problem', { id: d.id || '' }),
  'open-chat': d => { const o = order(d.id); const c = chatFor(o); go('s.chat', { id: c.id }); },

  /* Fahrer */
  'set-online': d => {
    const on = d.v === '1';
    if (on && !driverCanWork()) return toast('Online gehen ist erst nach der Prüfung möglich.');
    S.driver.online = on; commit(); toast(on ? 'Du erhältst jetzt neue Anfragen.' : 'Du erhältst keine neuen Anfragen.', on ? 'Du bist online' : 'Du bist offline');
  },
  'go-orders': d => { tab('orders'); S.form.dseg = d.seg; commit(); },
  'set-dseg': d => { S.form.dseg = d.v; commit(); scrollTop(); },
  'set-dfilter': d => { S.form.dfilter = d.v; commit(); },
  'cycle-sort': () => { const l = ['new', 'time', 'price']; S.driver.sort = l[(l.indexOf(S.driver.sort) + 1) % 3]; commit(); },
  'refresh-jobs': () => toast('Aktualisiert – aktuell keine neuen Anfragen.'),
  'grant-location': () => { S.driver.location = true; commit(); toast('Standortfreigabe erteilt'); },
  'price-step': d => { S.form.price = Math.max(5, Math.round((S.form.price + Number(d.d)) * 2) / 2); commit(); },
  'price-set': d => { S.form.price = Number(d.v); commit(); },
  'submit-offer': d => {
    if (!driverCanWork() || !S.driver.online) return toast('Geh online, um Angebote abzugeben.');
    const had = offerOf(order(d.id), ME_DRIVER)?.status === 'pending';
    if (makeOffer(d.id, ME_DRIVER, S.form.price)) { commit(); toast(`${money(S.form.price)} · Der Kunde wird benachrichtigt.`, had ? 'Angebot aktualisiert' : 'Angebot abgegeben'); }
    else { commit(); toast('Dieser Auftrag ist nicht mehr verfügbar.'); }
  },
  'withdraw-offer': d => { withdrawOffer(d.id, ME_DRIVER); commit(); toast('Angebot zurückgezogen'); },
  'arrive-pickup': d => { if (!S.driver.location) return commit(); arrivePickup(d.id); S.form = {}; ui().tab = 'ride'; ui().stack = [{ name: 'd.pickup', p: { id: d.id } }]; commit(); scrollTop(); },
  'arrive-drop': d => { if (!S.driver.location) return commit(); arriveDropoff(d.id); S.form = {}; ui().tab = 'ride'; ui().stack = [{ name: 'd.drop', p: { id: d.id } }]; commit(); scrollTop(); },
  'take-photo': d => { const a = S.form[d.k] = S.form[d.k] || []; a[Number(d.i)] = !a[Number(d.i)]; commit(); },
  'confirm-pickup': d => {
    const res = confirmPickup(d.id, S.form.pcode);
    if (res === 'code') { S.form.pcodeTries = (S.form.pcodeTries || 0) + 1; S.form.pcodeErr = true; S.form.pcode = ''; return commit(); }
    S.form = {}; ui().tab = 'ride'; ui().stack = []; commit(); scrollTop(); toast('Die Lieferadresse ist jetzt freigegeben.', 'Abholung bestätigt');
  },
  'confirm-drop': d => {
    const res = confirmDelivery(d.id, S.form.dcode);
    if (res === 'code') { S.form.dcodeTries = (S.form.dcodeTries || 0) + 1; S.form.dcodeErr = true; S.form.dcode = ''; return commit(); }
    S.form = {}; commit();
  },
  'driver-cancel': d => modal({ title: 'Fahrt stornieren?', bodyFn: () => `<p>Die Anfrage wird für den Kunden wieder geöffnet. Häufige Stornierungen wirken sich auf dein Konto aus.</p><div class="radios">${['Fahrzeug defekt', 'Krankheit / Notfall', 'Gegenstand passt nicht', 'Sonstiges'].map(r => `<button class="radio${(S.form.cancelReason || 'Fahrzeug defekt') === r ? ' on' : ''}" data-a="modal-reason" data-v="${r}"><i></i>${r}</button>`).join('')}</div>`, actions: [{ label: 'Fahrt stornieren', a: 'do-driver-cancel', data: d, kind: 'danger' }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] }),
  'modal-reason': d => { S.form.cancelReason = d.v; render(); },
  'do-driver-cancel': d => { MODAL = null; cancelByDriver(d.id, S.form.cancelReason || 'Fahrzeug defekt'); S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); toast('Der Kunde wurde informiert.', 'Fahrt storniert'); },
  'set-form': d => { S.form[d.k] = d.num ? Number(d.v) : d.v; commit(); },
  'send-delay': d => { reportDelay(d.id, d.time, S.form.delayReason || ''); S.form = {}; ui().stack.pop(); commit(); toast('Der Kunde muss die neue Zeit bestätigen.', 'Neue Zeit gesendet'); },
  'ob-back': () => { if ((S.form.ob || 1) > 1) { S.form.ob--; commit(); } else back(); },
  'ob-next': () => {
    const f = S.form; if ((f.ob || 1) < 4) { f.ob = (f.ob || 1) + 1; commit(); scrollTop(); return; }
    Object.assign(S.driver, { auth: 'user', verif: 'pending', selfie: 'ok', first: f.obFirst, last: f.obLast, birth: f.obBirth, vehicle: { type: f.obType, plate: f.obPlate, area: f.obArea }, online: false });
    S.form = {}; ui().tab = 'home'; ui().stack = []; commit(); toast('Wir prüfen deine Unterlagen – meist in 1–2 Werktagen.', 'Unterlagen eingereicht');
  },
  'ob-id': d => { const a = S.form.obId; const i = Number(d.i); a.includes(i) ? a.splice(a.indexOf(i), 1) : a.push(i); commit(); },
  'ob-selfie': () => { S.form.obSelfie = true; commit(); },
  'take-selfie': () => {
    S.driver.selfie = 'checking'; S.driver.lastSelfie = dmy(Date.now()); S.form = {}; ui().stack = []; commit(); toast('Das dauert nur einen Moment.', 'Selfie wird geprüft');
    setTimeout(() => { if (S.driver.selfie === 'checking') { S.driver.selfie = 'ok'; notify('driver', { icon: 'check', title: 'Live-Selfie bestätigt', text: 'Du kannst wieder online gehen.' }); commit(); } }, 4000);
  },

  /* Gemeinsam */
  'open-notif': d => {
    const n = S.notifs.find(x => x.id === d.id); TOAST = null; if (!n) return renderToast();
    n.read = true;
    if (n.link?.tab) { tab(n.link.tab); return; }
    if (n.link?.screen) { go(n.link.screen, n.link.p || {}); return; }
    commit();
  },
  'read-all': () => { S.notifs.forEach(n => { if (n.role === S.role) n.read = true; }); commit(); },
  'chat-quick': d => sendChat(d.id, d.v),
  logout: () => modal({ title: 'Abmelden?', body: '<p>Du kannst dich jederzeit wieder anmelden.</p>', actions: [{ label: 'Abmelden', a: 'do-logout' }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] }),
  'do-logout': () => { MODAL = null; (S.role === 'customer' ? S.customer : S.driver).auth = 'guest'; tab('home'); },
  'delete-account': () => {
    const active = S.role === 'customer' ? !!myActiveOrder() : !!driverRide();
    if (active) return modal({ title: 'Konto löschen nicht möglich', body: '<p>Solange ein Auftrag läuft, kannst du dein Konto nicht löschen. Schließe zuerst deinen aktiven Auftrag ab.</p>' });
    modal({ title: 'Konto endgültig löschen?', body: '<p>Deine Daten werden gelöscht. Abgeschlossene Aufträge bleiben aus rechtlichen Gründen anonymisiert gespeichert.</p>', actions: [{ label: 'Konto löschen', a: 'do-delete', kind: 'danger' }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] });
  },
  'do-delete': () => { MODAL = null; if (S.role === 'customer') { S.customer.auth = 'guest'; S.customer.guestDraft = null; } else { S.driver.auth = 'guest'; S.driver.verif = 'verified'; } tab('home'); toast('Dein Konto wurde gelöscht.'); },
  'save-edit': d => {
    const v = (S.form.editVal || '').trim();
    if (d.f === 'email' && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) { S.form.editErr = 'Bitte gib eine gültige E-Mail-Adresse ein.'; return commit(); }
    if (d.f === 'phone' && v.replace(/\D/g, '').length < 9) { S.form.editErr = 'Bitte gib eine gültige Handynummer ein.'; return commit(); }
    S.customer[d.f] = d.f === 'phone' ? `+49 ${v.replace(/\D/g, '').replace(/^(49|0)/, '').slice(0, 3)} •••• ${v.replace(/\D/g, '').slice(-4)}` : v;
    back(); toast(d.f === 'email' ? 'Bitte bestätige die neue Adresse über den Link in deinem Postfach.' : 'Gespeichert', d.f === 'email' ? 'Bestätigungslink gesendet' : undefined);
  },
  'save-address': d => {
    const f = S.form;
    if (!/\d/.test(f.aStreet) || f.aStreet.trim().length < 5) { f.addrErr = 'Bitte Straße und Hausnummer angeben.'; return commit(); }
    if (!DISTRICTS[f.aZip]) { f.addrErr = 'Diese PLZ liegt außerhalb des Servicegebiets.'; return commit(); }
    const a = S.customer.addresses.find(x => x.id === d.id);
    const v = { label: f.aLabel || 'Adresse', street: f.aStreet.trim(), zip: f.aZip, district: DISTRICTS[f.aZip] };
    if (a) Object.assign(a, v); else S.customer.addresses.push({ id: uid('a'), ...v });
    back(); toast('Adresse gespeichert');
  },
  'del-address': d => { S.customer.addresses = S.customer.addresses.filter(a => a.id !== d.id); back(); toast('Adresse gelöscht'); },
  'save-vehicle': () => {
    const f = S.form, v = S.driver.vehicle; const recheck = f.vType !== v.type || f.vPlate !== v.plate;
    S.driver.vehicle = { type: f.vType, plate: f.vPlate, area: f.vArea };
    if (recheck) { S.driver.verif = 'pending'; S.driver.online = false; }
    back(); toast(recheck ? 'Neuprüfung gestartet – du wirst benachrichtigt.' : 'Gespeichert');
  },
  'save-password': () => {
    const f = S.form;
    if (!f.pw0) { f.pwErr = 'Bitte gib dein aktuelles Passwort ein.'; return commit(); }
    if (!f.pw1 || f.pw1.length < 10 || !/\d/.test(f.pw1) || !/[^A-Za-z0-9]/.test(f.pw1)) { f.pwErr = 'Das neue Passwort erfüllt die Anforderungen nicht.'; return commit(); }
    back(); toast('Passwort geändert');
  },
  'end-session': d => { S.sessions = S.sessions.filter(s => s.id !== d.id); commit(); toast('Sitzung abgemeldet'); },
  'end-all': () => modal({ title: 'Von allen Geräten abmelden?', body: '<p>Du bleibst nur auf diesem Gerät angemeldet.</p>', actions: [{ label: 'Abmelden', a: 'do-end-all' }, { label: 'Abbrechen', a: 'modal-close', kind: 'link' }] }),
  'do-end-all': () => { MODAL = null; S.sessions = S.sessions.filter(s => s.current); commit(); toast('Alle anderen Sitzungen wurden beendet.'); },
  'toggle-setting': d => { S.settings[d.k] = !S.settings[d.k]; commit(); },
  'do-login': d => {
    const f = S.form;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(f.lEmail || '') || !f.lPw) { f.loginErr = 'E-Mail oder Passwort ist falsch.'; return commit(); }
    if (d.role === 'driver') { S.role = 'driver'; S.driver.auth = 'user'; tab('home'); toast(`Willkommen zurück, ${S.driver.first}!`); return; }
    S.role = 'customer'; S.customer.auth = 'user';
    if (d.publish && S.customer.guestDraft) {
      if (!S.customer.regDone) { tab('home'); return; }
      publishOrder(S.customer.guestDraft); tab('home'); toast('Fahrer in deiner Nähe werden informiert.', 'Anfrage veröffentlicht'); return;
    }
    tab('home'); toast(`Willkommen zurück, ${S.customer.first}!`);
  },
  'do-register': d => {
    if (d.role === 'driver') { S.form = {}; ui().stack = [{ name: 'd.onboard', p: {} }]; commit(); return; }
    Object.assign(S.customer, { auth: 'user', regDone: false, regStep: 2 }); tab('home'); toast('Bestätige noch deine Identität.', 'Konto erstellt');
  },
  'cycle-prob-order': () => {
    const role = S.role; const l = (role === 'customer' ? S.orders.filter(o => o.owner === 'me' && o.status !== 'expired') : S.orders.filter(o => o.driver === ME_DRIVER)).map(o => o.id).concat(['']);
    S.form.probFor = l[(l.indexOf(S.form.probFor) + 1) % l.length]; commit();
  },
  'add-prob-photo': () => { const o = order(S.form.probFor); const p = S.form.probPhotos = S.form.probPhotos || []; p.push(p.length === 0 ? (o?.img || 'sessel') : 'detail'); commit(); },
  'rm-prob-photo': d => { S.form.probPhotos.splice(Number(d.i), 1); commit(); },
  'send-problem': () => {
    const f = S.form; const needPhoto = /beschädigt|Abweichung/.test(f.probType);
    if ((f.probDesc || '').trim().length < 10) { f.probErr = 'Bitte beschreibe das Problem kurz (mind. 10 Zeichen).'; return commit(); }
    if (needPhoto && !(f.probPhotos || []).length) { f.probErr = 'Bitte füge mindestens ein Foto hinzu.'; return commit(); }
    const c = createCase(S.role, f.probFor, f.probType, f.probDesc.trim());
    S.form = {}; replace('s.case', { id: c.id }); toast('Wir melden uns so schnell wie möglich.', `Fall ${c.id} eröffnet`);
  },
  'answer-case': d => {
    const c = S.cases.find(x => x.id === d.id); if (!(S.form.caseAnswer || '').trim()) return toast('Bitte schreibe eine Antwort.');
    c.answer = S.form.caseAnswer.trim(); c.step = 3; c.question = null; c.history.push({ at: Date.now(), text: 'Antwort gesendet' }); S.form = {}; commit(); toast('Antwort gesendet');
    setTimeout(() => { advanceCase(d.id); commit(); }, 8000);
  },
};
function sendChat(id, text) {
  text = (text || '').trim(); if (!text) return;
  const c = S.chats.find(x => x.id === id); const role = S.role;
  c.msgs.push({ from: role, text, at: Date.now() });
  const other = role === 'customer' ? 'driver' : 'customer';
  if (c.id === 'c-support') {
    setTimeout(() => { c.msgs.push({ from: 'support', text: 'Danke für deine Nachricht! Ein Teammitglied meldet sich in Kürze.', at: Date.now() }); c.unread[role]++; commit(); }, 2500);
  } else {
    c.unread[other] = (c.unread[other] || 0) + 1;
    const replies = role === 'customer' ? ['Alles klar, danke für die Info!', 'Passt, bis gleich.', 'Verstanden.'] : ['Super, danke!', 'Alles klar.', 'Danke für die Info!'];
    setTimeout(() => { c.msgs.push({ from: other, text: replies[c.msgs.length % 3], at: Date.now() }); if (cur().name !== 's.chat') c.unread[role]++; commit(); }, 3000);
  }
  commit();
}

/* ---------- Event-Delegation ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.disabled) return;
  e.preventDefault(); e.stopPropagation();
  const fn = A[el.dataset.a] || DEMO_A[el.dataset.a];
  if (fn) fn(el.dataset, el);
});
function setPath(path, v) { const ks = path.split('.'); let o = S.form; while (ks.length > 1) { const k = ks.shift(); o = o[k] = o[k] || {}; } o[ks[0]] = v; }
document.addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('code-box')) return codeType(t, e);
  if (!t.dataset.f) return;
  setPath(t.dataset.f, t.type === 'checkbox' ? t.checked : t.dataset.num ? Number(t.value) : t.value);
  if (t.dataset.live) render(); else refreshReq();
  saveState();
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.dataset.f) return;
  setPath(t.dataset.f, t.type === 'checkbox' ? t.checked : t.dataset.num ? Number(t.value) : t.value);
  if (t.tagName === 'SELECT' || t.type === 'checkbox') { commit(); }
});
document.addEventListener('submit', e => {
  const f = e.target; e.preventDefault();
  if (f.dataset.submit === 'chat-send') { const i = f.querySelector('input'); sendChat(f.dataset.id, i.value); }
});
function codeType(t) {
  const key = t.dataset.code, i = Number(t.dataset.i);
  const digits = t.value.replace(/\D/g, '');
  const arr = (S.form[key] || '').padEnd(6, ' ').split('');
  if (digits.length > 1) { digits.slice(0, 6 - i).split('').forEach((d, k) => arr[i + k] = d); }
  else arr[i] = digits || ' ';
  S.form[key] = arr.join('').replace(/\s+$/, '').replace(/ /g, '');
  if (S.form[key + 'Err']) { S.form[key + 'Err'] = false; }
  const boxes = [...$app.querySelectorAll(`[data-code="${key}"]`)];
  const val = S.form[key];
  boxes.forEach((b, k) => { b.value = val[k] || ''; });
  $app.querySelector('.code')?.classList.remove('err'); $app.querySelector('.code + .ferr')?.remove();
  const next = Math.min(val.length, 5); if (digits) boxes[next]?.focus();
  refreshReq(); saveState();
}
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.classList?.contains('code-box') && e.key === 'Backspace' && !t.value) {
    const prev = $app.querySelector(`[data-code="${t.dataset.code}"][data-i="${Number(t.dataset.i) - 1}"]`);
    if (prev) { prev.value = ''; const key = t.dataset.code; S.form[key] = (S.form[key] || '').slice(0, Number(t.dataset.i) - 1); prev.focus(); refreshReq(); e.preventDefault(); }
  }
  if (e.key === 'Escape' && MODAL) { MODAL = null; render(); }
});

/* ---------- Demo-Steuerung ---------- */
function nextStep() {
  const o = myActiveOrder(); const ur = unratedDelivered();
  if (S.customer.auth !== 'user') return { who: 'customer', text: 'Kunde ist nicht angemeldet. Über „Anmelden“ geht es weiter.', run: () => { S.customer.auth = 'user'; } };
  if (!o && ur) return { who: 'customer', text: `Niklas bewertet ${DRIVERS[ur.driver].name}.`, run: () => rate(ur.id, 'customer', 5, 'Sehr sorgfältig und pünktlich.') };
  if (!o) return { who: 'customer', text: 'Niklas tippt auf „Transport anfragen“ und veröffentlicht eine Anfrage.', run: () => { const r = defaultReq(); publishOrder(r); } };
  if (o.delay?.status === 'pending') return { who: 'customer', text: 'Niklas bestätigt die neue Ankunftszeit.', run: () => respondDelay(o.id, true) };
  switch (o.status) {
    case 'open':
      if (!offerOf(o, ME_DRIVER) || offerOf(o, ME_DRIVER).status === 'withdrawn' && !pendingOffers(o).length) return { who: 'driver', text: 'Jonas sieht die Anfrage unter „Neue Aufträge“ und gibt ein Angebot ab.', run: () => makeOffer(o.id, ME_DRIVER, 22.5) };
      if (pendingOffers(o).length) return { who: 'customer', text: 'Niklas vergleicht die Angebote und nimmt eins an.', run: () => { const f = offerOf(o, ME_DRIVER)?.status === 'pending' ? offerOf(o, ME_DRIVER) : pendingOffers(o)[0]; acceptOffer(o.id, f.id); } };
      return { who: null, text: 'Warte auf neue Fahrerangebote …', run: () => makeOffer(o.id, 'lena', 24) };
    case 'confirmed': return { who: 'driver', text: `${DRIVERS[o.driver].name} fährt zur Abholung und tippt „Ich bin am Abholort“.`, run: () => arrivePickup(o.id) };
    case 'at_pickup': return { who: 'driver', text: `Fahrer gibt den Abholcode ${o.pickupCode} ein und macht 2 Pflichtfotos.`, run: () => confirmPickup(o.id, o.pickupCode) };
    case 'in_transit': return { who: 'driver', text: 'Fahrer erreicht den Lieferort.', run: () => arriveDropoff(o.id) };
    case 'at_dropoff': return { who: 'driver', text: `Niklas zeigt den Übergabecode, der Fahrer gibt ${o.deliveryCode} ein.`, run: () => confirmDelivery(o.id, o.deliveryCode) };
  }
  return { who: null, text: '', run: () => {} };
}
const SCENES = [
  ['Kunde', [['c-guest', 'Gast – Willkommen'], ['c-guest-draft', 'Gast – Anfrage gespeichert'], ['c-reg', 'Registrierung unvollständig'], ['c-empty', 'Startseite ohne Auftrag'], ['c-open', 'Anfrage offen (0 Angebote)'], ['c-offers', 'Angebote eingegangen'], ['c-confirmed', 'Auftrag bestätigt'], ['c-pickup', 'Fahrer am Abholort'], ['c-transit', 'Lieferung unterwegs'], ['c-dropoff', 'Übergabe bestätigen'], ['c-delay', 'Fahrer verspätet sich'], ['c-cancelled', 'Fahrer hat storniert'], ['c-done', 'Zugestellt – bewerten']]],
  ['Fahrer', [['d-guest', 'Gast – Fahrer werden'], ['d-pending', 'Prüfung läuft'], ['d-rejected', 'Prüfung abgelehnt'], ['d-suspended', 'Konto gesperrt'], ['d-selfie', 'Live-Selfie fällig'], ['d-offline', 'Offline'], ['d-online', 'Online mit Aufträgen'], ['d-empty', 'Online ohne Anfragen'], ['d-ride', 'Aktive Fahrt'], ['d-atpickup', 'Am Abholort'], ['d-transit', 'Auf dem Weg zum Lieferort'], ['d-location', 'Standortfreigabe fehlt']]],
];
function scene(key) {
  SILENT = true; MODAL = null; TOAST = null;
  S = seedState();
  const mk = () => { const o = publishOrder(defaultReq()); o.createdAt = Date.now() - 12 * MIN; return o; };
  const steps = ['open', 'offers', 'confirmed', 'pickup', 'transit', 'dropoff', 'done'];
  const lvl = { 'c-open': 0, 'c-offers': 1, 'c-confirmed': 2, 'c-pickup': 3, 'c-transit': 4, 'c-dropoff': 5, 'c-done': 6, 'c-delay': 2, 'c-cancelled': 2, 'd-ride': 2, 'd-atpickup': 3, 'd-transit': 4, 'd-location': 2 }[key];
  if (lvl != null) {
    const o = mk();
    if (lvl >= 1) { makeOffer(o.id, 'murat', 25); makeOffer(o.id, ME_DRIVER, 22.5); }
    if (lvl >= 2) acceptOffer(o.id, offerOf(o, ME_DRIVER).id);
    if (lvl >= 3) arrivePickup(o.id);
    if (lvl >= 4) { confirmPickup(o.id, o.pickupCode); o.inTransitAt = o.pickupAt = Date.now() - 6 * MIN; }
    if (lvl >= 5) arriveDropoff(o.id);
    if (lvl >= 6) confirmDelivery(o.id, o.deliveryCode);
    if (key === 'c-delay') reportDelay(o.id, '12:30', 'Stau auf der B3.');
    if (key === 'c-cancelled') cancelByDriver(o.id, 'Fahrzeug defekt');
    if (key === 'd-location') S.driver.location = false;
    S.notifs.forEach((n, i) => { n.read = i > 1; });
  }
  if (key === 'c-guest') S.customer.auth = 'guest';
  if (key === 'c-guest-draft') { S.customer.auth = 'guest'; S.customer.guestDraft = defaultReq(); }
  if (key === 'c-reg') Object.assign(S.customer, { regDone: false, regStep: 2 });
  if (key === 'd-guest') S.driver.auth = 'guest';
  if (key === 'd-pending') S.driver.verif = 'pending';
  if (key === 'd-rejected') S.driver.verif = 'rejected';
  if (key === 'd-suspended') S.driver.verif = 'suspended';
  if (key === 'd-selfie') S.driver.selfie = 'due';
  if (key === 'd-offline') S.driver.online = false;
  if (key === 'd-empty') S.orders.forEach(o => { if (o.status === 'open') o.status = 'expired'; });
  S.role = key[0] === 'c' ? 'customer' : 'driver';
  SILENT = false; S.form = {}; commit(); scrollTop();
}
const DEMO_A = {
  'demo-role': d => { S.role = d.v; S.form = {}; MODAL = null; TOAST = null; commit(); scrollTop(); },
  'demo-next': () => { const n = nextStep(); SILENT = true; n.run(); SILENT = false; S.form = {}; commit(); toast(n.text, 'Simuliert'); },
  'demo-switch': d => DEMO_A['demo-role']({ v: d.v }),
  'demo-scene': d => { scene(d.v); document.body.classList.remove('demo-open'); },
  'demo-reset': () => { scene('c-empty'); },
  'demo-offline': () => { S.sim.offline = !S.sim.offline; commit(); },
  'demo-delay': () => { const o = driverRide(); if (!o) return toast('Keine aktive Fahrt'); reportDelay(o.id, '12:30', 'Stau auf der B3.'); commit(); toast('Fahrer hat eine Verspätung gemeldet.', 'Simuliert'); },
  'demo-cancel': () => { const o = driverRide(); if (!o || !['confirmed', 'at_pickup'].includes(o.status)) return toast('Nur vor der Abholung möglich'); cancelByDriver(o.id, 'Fahrzeug defekt'); commit(); toast('Fahrer hat storniert.', 'Simuliert'); },
  'demo-location': () => { S.driver.location = !S.driver.location; commit(); },
  'demo-case': () => { const c = S.cases.find(k => k.step < 2 || k.step === 3); if (!c) return toast('Kein offener Fall'); if (c.step === 3) { c.step = 4; c.history.push({ at: Date.now(), text: 'Fall abgeschlossen' }); } else if (c.step === 0) { c.step = 1; c.history.push({ at: Date.now(), text: 'Prüfung gestartet' }); } else advanceCase(c.id); commit(); toast(`Fall ${c.id} aktualisiert`, 'Support'); },
  'demo-approve': () => { S.driver.verif = 'verified'; S.driver.online = true; notify('driver', { icon: 'check', title: 'Prüfung erfolgreich', text: 'Willkommen bei BringMove! Du kannst jetzt online gehen.' }); commit(); },
  'demo-reject': () => { S.driver.verif = 'rejected'; notify('driver', { icon: 'info', title: 'Fahrerprüfung nicht bestätigt', text: S.driver.rejectReason }); commit(); },
  'demo-toggle': () => document.body.classList.toggle('demo-open'),
};
function renderDemo() {
  const n = nextStep();
  const o = myActiveOrder();
  const badge = r => { const c = unreadNotifs(r); return c ? `<span class="dbadge">${c}</span>` : ''; };
  const sel = SCENES.map(([g, l]) => `<div class="dgroup"><h5>${g}</h5><div class="dscenes">${l.map(([k, t]) => `<button data-a="demo-scene" data-v="${k}">${t}</button>`).join('')}</div></div>`).join('');
  $demo.innerHTML = `<div class="dbar"><div class="dseg"><button class="${S.role === 'customer' ? 'on' : ''}" data-a="demo-role" data-v="customer">Kunde · Niklas${badge('customer')}</button><button class="${S.role === 'driver' ? 'on' : ''}" data-a="demo-role" data-v="driver">Fahrer · Jonas${badge('driver')}</button></div>
    <button class="dmore" data-a="demo-toggle">Demo</button></div>
    <div class="dpanel"><div class="dhead"><div><h2>BringMove</h2><p>Klickbarer Prototyp · Kunde und Fahrer teilen sich dieselben Daten.</p></div><button class="dclose" data-a="demo-toggle" aria-label="Schließen">${ic('x', 20)}</button></div>
    <section class="dcard next"><h4>Nächster Schritt</h4><p>${esc(n.text)}</p>
      <div class="drow">${n.who && n.who !== S.role ? `<button class="dbtn" data-a="demo-switch" data-v="${n.who}">Zur ${n.who === 'customer' ? 'Kunden' : 'Fahrer'}-Ansicht</button>` : ''}${n.text ? `<button class="dbtn primary" data-a="demo-next">Simulieren</button>` : ''}</div></section>
    ${o && o.pickupCode ? `<section class="dcard"><h4>Codes für „${esc(o.title)}“</h4><div class="dcodes"><div><span>Abholcode (Verkäufer)</span><b>${o.pickupCode}</b></div><div><span>Übergabecode (Kunde)</span><b>${o.deliveryCode}</b></div></div></section>` : ''}
    <section class="dcard"><h4>Szenen</h4>${sel}</section>
    <section class="dcard"><h4>Ereignisse simulieren</h4><div class="dscenes">
      <button data-a="demo-offline" class="${S.sim.offline ? 'on' : ''}">Verbindungsabbruch beim Absenden: ${S.sim.offline ? 'an' : 'aus'}</button>
      <button data-a="demo-delay">Fahrer meldet Verspätung</button><button data-a="demo-cancel">Fahrer storniert</button>
      <button data-a="demo-location" class="${!S.driver.location ? 'on' : ''}">Standortfreigabe: ${S.driver.location ? 'erteilt' : 'fehlt'}</button>
      <button data-a="demo-case">Support bearbeitet Fall</button>
      ${S.driver.verif === 'pending' ? '<button data-a="demo-approve">Fahrerprüfung genehmigen</button><button data-a="demo-reject">Fahrerprüfung ablehnen</button>' : ''}
    </div></section>
    <button class="dreset" data-a="demo-reset">Alles zurücksetzen</button></div>`;
}

/* periodische Aktualisierung (relative Zeiten, Live-Karte) */
setInterval(() => {
  if (MODAL || (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName))) return;
  const n = cur().name;
  if (['c.home', 'c.track', 'd.home', 'd.orders', 'c.orders', 's.notifs'].includes(n)) render();
}, 15000);

render();
