/* BringMove – Datenmodell, Geschäftslogik und Simulation */
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const STORE_KEY = 'bringmove.v5';

const DRIVERS = {
  jonas: { id: 'jonas', name: 'Jonas M.', full: 'Jonas Meier', rating: 4.8, rides: 37, vehicle: 'Kombi' },
  murat: { id: 'murat', name: 'Murat A.', full: 'Murat Aydin', rating: 4.7, rides: 21, vehicle: 'Transporter' },
  lena:  { id: 'lena',  name: 'Lena K.',  full: 'Lena Kraus', rating: 4.9, rides: 54, vehicle: 'Kleintransporter' },
};
const ME_DRIVER = 'jonas';

const CATEGORIES = ['Möbel', 'Elektrogeräte', 'Kartons & Kisten', 'Fahrrad & Sport', 'Sonstiges'];
const SIZES = {
  S: { label: 'Klein (z. B. Karton)', short: 'S' },
  M: { label: 'Mittel (z. B. Stuhl)', short: 'M' },
  L: { label: 'Groß (z. B. Waschmaschine)', short: 'L' },
};
const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
const DISTRICTS = {
  '64283': 'Darmstadt-Mitte', '64285': 'Darmstadt-Bessungen', '64287': 'Darmstadt-Ost',
  '64289': 'Darmstadt-Kranichstein', '64291': 'Darmstadt-Arheilgen', '64293': 'Darmstadt-Nord',
  '64295': 'Darmstadt-West', '64297': 'Darmstadt-Eberstadt', '64347': 'Griesheim', '64319': 'Pfungstadt',
};
const PROHIBITED = /(gefahr|benzin|gas|tier|hund|katze|lebensmittel|waffe|munition|feuerwerk|medikament)/i;

const rnd6 = () => String(Math.floor(100000 + Math.random() * 900000));
const uid = (p = 'id') => p + Math.random().toString(36).slice(2, 8);
const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();

function seedState() {
  const now = Date.now();
  const orders = [
    // Vergangene Aufträge des Kunden
    { id: 'o-esstisch-k', owner: 'me', title: 'Kleiner Esstisch', img: 'tisch', cat: 'Möbel', size: 'M', value: 80,
      pickup: { street: 'Luisenplatz 4', zip: '64283', district: 'Darmstadt-Mitte' },
      drop: { street: 'Heidelberger Landstraße 210', zip: '64297', district: 'Darmstadt-Eberstadt' },
      win: { date: at(2026, 11, 9), slot: '14:00–16:00' }, status: 'delivered', createdAt: at(2026, 11, 8, 18),
      deliveredAt: at(2026, 11, 9, 15, 20), driver: 'murat', price: 19.5,
      offers: [{ id: 'f1', driver: 'murat', price: 19.5, status: 'accepted', at: at(2026, 11, 8, 19) }],
      rating: { customer: 4, driver: 5 } },
    { id: 'o-regal-k', owner: 'me', title: 'Regal', img: 'regal', cat: 'Möbel', size: 'M', value: 40,
      pickup: { street: 'Wilhelm-Leuschner-Straße 31', zip: '64347', district: 'Griesheim' },
      drop: { street: 'Bartningstraße 12', zip: '64289', district: 'Darmstadt-Kranichstein' },
      win: { date: at(2026, 10, 28), slot: '16:00–18:00' }, status: 'cancelled', cancelledBy: 'customer', createdAt: at(2026, 10, 27, 10),
      offers: [] },
    // Fahrer-Historie (andere Kunden)
    { id: 'o-buecher', owner: 'other', title: 'Bücherregal', img: 'regal', cat: 'Möbel', size: 'M', value: 60,
      pickup: { street: 'Elisabethenstraße 20', zip: '64283', district: 'Darmstadt-Mitte' },
      drop: { street: 'Pfungstädter Straße 8', zip: '64297', district: 'Darmstadt-Eberstadt' },
      win: { date: at(2026, 11, 12), slot: '10:00–12:00' }, status: 'delivered', createdAt: at(2026, 11, 11), deliveredAt: at(2026, 11, 12, 11, 5),
      driver: 'jonas', price: 21, offers: [{ id: 'f2', driver: 'jonas', price: 21, status: 'accepted' }], rating: { customer: 4, driver: 5 }, customer: 'Sabine R.' },
    { id: 'o-kommode', owner: 'other', title: 'Kommode', img: 'kommode', cat: 'Möbel', size: 'L', value: 90,
      pickup: { street: 'Am Löwentor 3', zip: '64347', district: 'Griesheim' },
      drop: { street: 'Grundstraße 7', zip: '64289', district: 'Darmstadt-Kranichstein' },
      win: { date: at(2026, 11, 3), slot: '12:00–14:00' }, status: 'cancelled', cancelledBy: 'customer', createdAt: at(2026, 11, 2),
      driver: 'jonas', price: 24, offers: [{ id: 'f3', driver: 'jonas', price: 24, status: 'accepted' }], customer: 'Tom S.' },
    // Offene Aufträge auf dem Markt (für Fahrer sichtbar)
    { id: 'o-esstisch', owner: 'other', title: 'Kleiner Esstisch', img: 'tisch', cat: 'Möbel', size: 'M', value: 70,
      pickup: { street: 'Rheinstraße 40', zip: '64283', district: 'Darmstadt-Mitte' },
      drop: { street: 'Heidelberger Landstraße 95', zip: '64297', district: 'Darmstadt-Eberstadt' },
      win: { date: now, slot: '14:00–16:00' }, status: 'open', createdAt: now - 35 * MIN,
      offers: [{ id: 'f4', driver: 'jonas', price: 18, status: 'pending', at: now - 20 * MIN }, { id: 'f5', driver: 'lena', price: 21, status: 'pending', at: now - 10 * MIN }], customer: 'Anna W.' },
    { id: 'o-wasch', owner: 'other', title: 'Waschmaschine', img: 'wasch', cat: 'Elektrogeräte', size: 'L', value: 100,
      pickup: { street: 'Hofgasse 2', zip: '64347', district: 'Griesheim' },
      drop: { street: 'Jägertorstraße 30', zip: '64289', district: 'Darmstadt-Kranichstein' },
      win: { date: now + DAY, slot: '08:00–10:00' }, status: 'open', createdAt: now - 3 * HOUR,
      offers: [{ id: 'f6', driver: 'murat', price: 32, status: 'pending' }], notes: '2. OG, kein Aufzug', customer: 'Peter L.' },
    { id: 'o-kartons', owner: 'other', title: 'Umzugskartons (5 Stück)', img: 'kartons', cat: 'Kartons & Kisten', size: 'S', value: 30,
      pickup: { street: 'Sandstraße 14', zip: '64285', district: 'Darmstadt-Bessungen' },
      drop: { street: 'Eberstädter Straße 5', zip: '64319', district: 'Pfungstadt' },
      win: { date: now + 2 * DAY, slot: '16:00–18:00' }, status: 'open', createdAt: now - 5 * HOUR,
      offers: [{ id: 'f7', driver: 'lena', price: 15, status: 'pending' }, { id: 'f8', driver: 'murat', price: 17, status: 'pending' }, { id: 'f9', driver: 'jonas', price: 20, status: 'rejected' }], customer: 'Mia F.' },
    { id: 'o-regal-x', owner: 'other', title: 'Regal', img: 'regal', cat: 'Möbel', size: 'M', value: 35,
      pickup: { street: 'Karlstraße 9', zip: '64283', district: 'Darmstadt-Mitte' },
      drop: { street: 'Mühltalstraße 3', zip: '64297', district: 'Darmstadt-Eberstadt' },
      win: { date: now - DAY, slot: '10:00–12:00' }, status: 'expired', createdAt: now - 2 * DAY,
      offers: [{ id: 'f10', driver: 'jonas', price: 15, status: 'expired' }], customer: 'Ben H.' },
  ];
  return {
    v: 5, role: 'customer',
    customer: {
      auth: 'user', regDone: true, regStep: 3, first: 'Niklas', last: 'Berger', middle: '', email: 'niklas.berger@mail.de', phone: '+49 151 •••• 6789',
      addresses: [{ id: 'a1', label: 'Abholadresse', street: 'Heidelberger Straße 12', zip: '64285', district: 'Darmstadt-Bessungen' }],
      infoDismissed: false, howOpen: false, guestDraft: null,
    },
    driver: {
      auth: 'user', verif: 'verified', selfie: 'ok', online: true, location: true,
      first: 'Jonas', last: 'Meier', birth: '12.03.1994', completed: 12, lastSelfie: '14.11.2026',
      vehicle: { type: 'Kombi', area: 'ca. 1,7 m × 1,0 m', plate: 'DA-BM 204' },
      rejectReason: 'Das Foto deines Ausweises war nicht lesbar.', caseId: 'BM-2048', sort: 'new',
    },
    orders,
    notifs: [
      { id: 'n0', role: 'customer', icon: 'check', title: 'Auftrag abgeschlossen', text: 'Kleiner Esstisch wurde zugestellt.', at: at(2026, 11, 9, 15, 20), read: true },
      { id: 'n1', role: 'driver', icon: 'box', title: 'Neue Transportanfrage in deiner Nähe', text: 'Kleiner Esstisch · Darmstadt-Mitte → Darmstadt-Eberstadt', at: now - 35 * MIN, read: true, link: { screen: 'd.job', p: { id: 'o-esstisch' } } },
    ],
    chats: [
      { id: 'c-support', orderId: null, title: 'BringMove Support', msgs: [
        { from: 'support', text: 'Willkommen bei BringMove! Bei Fragen zu deinem Transport sind wir hier für dich da.', at: now - 2 * DAY },
      ], unread: { customer: 1, driver: 0 } },
      { id: 'c-murat', orderId: 'o-esstisch-k', title: 'Murat A.', msgs: [
        { from: 'driver', name: 'Murat A.', text: 'Bin in 10 Minuten am Abholort.', at: at(2026, 11, 9, 14, 10) },
        { from: 'customer', text: 'Super, danke!', at: at(2026, 11, 9, 14, 11) },
        { from: 'driver', name: 'Murat A.', text: 'Tisch ist zugestellt. Schönen Tag noch!', at: at(2026, 11, 9, 15, 21) },
      ], unread: { customer: 0, driver: 0 }, roles: ['customer'] },
    ],
    cases: [
      { id: 'BM-2048', role: 'driver', orderId: null, title: 'Kontoprüfung', type: 'Offene Klärung', desc: 'Ein Kunde hat eine Abweichung bei der Übergabe gemeldet.', step: 1, question: null, history: [{ at: now - DAY, text: 'Fall eröffnet' }, { at: now - DAY + 2 * HOUR, text: 'Prüfung durch den Support gestartet' }] },
    ],
    sessions: [
      { id: 's1', device: 'iPhone 15 · Darmstadt', sub: 'Dieses Gerät', current: true },
      { id: 's2', device: 'Chrome auf Windows · Darmstadt', sub: 'zuletzt aktiv vor 2 Tagen' },
    ],
    settings: { updates: true, reminders: true },
    ui: { customer: { tab: 'home', stack: [] }, driver: { tab: 'home', stack: [] } },
    sim: { offline: false },
    form: {},
  };
}

let S;
function loadState() {
  try { const raw = localStorage.getItem(STORE_KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 5) return s; } } catch (e) {}
  return seedState();
}
function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }
S = loadState();

/* ---------- Abfragen ---------- */
const order = id => S.orders.find(o => o.id === id);
const ACTIVE = ['open', 'confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
const RIDE = ['confirmed', 'at_pickup', 'in_transit', 'at_dropoff'];
function myActiveOrder() {
  // aktueller Auftrag des Kunden: aktiv, sonst zuletzt zugestellt & noch nicht bewertet
  const act = S.orders.filter(o => o.owner === 'me' && ACTIVE.includes(o.status)).sort((a, b) => b.createdAt - a.createdAt);
  return act[0] || null;
}
function unratedDelivered() { return S.orders.find(o => o.owner === 'me' && o.status === 'delivered' && o.rating && o.rating.customer == null) || null; }
function myPastOrders() { return S.orders.filter(o => o.owner === 'me' && ['delivered', 'cancelled'].includes(o.status)).sort((a, b) => (b.deliveredAt || b.createdAt) - (a.deliveredAt || a.createdAt)); }
function pendingOffers(o) { return (o.offers || []).filter(f => f.status === 'pending'); }
function driverRide() { return S.orders.find(o => o.driver === ME_DRIVER && RIDE.includes(o.status)) || null; }
function marketOrders() {
  return S.orders.filter(o => o.status === 'open' && !(o.offers || []).some(f => f.driver === ME_DRIVER && ['withdrawn'].includes(f.status) && o.owner !== 'me'))
    .sort((a, b) => S.driver.sort === 'price' ? (a.value - b.value) : S.driver.sort === 'time' ? (a.win.date - b.win.date) : b.createdAt - a.createdAt);
}
function myOffers() {
  return S.orders.filter(o => (o.offers || []).some(f => f.driver === ME_DRIVER) && !(o.driver === ME_DRIVER && o.status !== 'open'))
    .map(o => ({ o, f: o.offers.find(f => f.driver === ME_DRIVER) }))
    .sort((a, b) => (b.f.at || 0) - (a.f.at || 0));
}
function driverHistory() { return S.orders.filter(o => o.driver === ME_DRIVER && ['delivered', 'cancelled'].includes(o.status)).sort((a, b) => (b.deliveredAt || b.win.date) - (a.deliveredAt || a.win.date)); }
function unreadNotifs(role) { return S.notifs.filter(n => n.role === role && !n.read).length; }
function chatsFor(role) {
  return S.chats.filter(c => !c.roles || c.roles.includes(role)).filter(c => c.id === 'c-support' || c.msgs.length)
    .sort((a, b) => (b.msgs.at(-1)?.at || 0) - (a.msgs.at(-1)?.at || 0));
}
function unreadChats(role) { return chatsFor(role).reduce((s, c) => s + (c.unread[role] || 0), 0); }
function driverCanWork() { return S.driver.auth === 'user' && S.driver.verif === 'verified' && S.driver.selfie === 'ok'; }
function offerOf(o, driverId) { return (o.offers || []).find(f => f.driver === driverId); }
function acceptedOffer(o) { return (o.offers || []).find(f => f.status === 'accepted'); }
function pickupEta(o) { return (o.inTransitAt || Date.now()) + 18 * MIN; }

/* ---------- Ereignisse / Benachrichtigungen ---------- */
let toastHook = () => {};
function notify(role, n) {
  const item = { id: uid('n'), role, read: false, at: Date.now(), ...n };
  S.notifs.unshift(item);
  if (S.role === role) toastHook(item);
}
function chatFor(o) {
  let c = S.chats.find(c => c.orderId === o.id && !c.roles);
  if (!c) { c = { id: uid('c'), orderId: o.id, title: o.title, msgs: [], unread: { customer: 0, driver: 0 } }; S.chats.push(c); }
  return c;
}
function postChat(o, from, text, system = false) {
  const c = chatFor(o);
  c.msgs.push({ from: system ? 'system' : from, text, at: Date.now() });
  if (!system) { const other = from === 'customer' ? 'driver' : 'customer'; c.unread[other] = (c.unread[other] || 0) + 1; }
}
function log(o, text) { (o.history = o.history || []).push({ at: Date.now(), text }); }

/* ---------- Aktionen Kunde ---------- */
function publishOrder(d) {
  const o = {
    id: uid('o'), owner: 'me', title: d.title.trim(), img: d.photos?.length ? d.photos[0] : imgFor(d), cat: d.cat, size: d.size, value: Number(d.value),
    photos: d.photos || [], pickup: { street: d.pStreet, zip: d.pZip, district: DISTRICTS[d.pZip] || 'Darmstadt', seller: d.seller, sellerPhone: d.sellerPhone },
    drop: { street: d.dStreet, zip: d.dZip, district: DISTRICTS[d.dZip] || 'Darmstadt' }, notes: d.notes || '',
    win: { date: dayStart(d.day), slot: d.slot }, status: 'open', createdAt: Date.now(), offers: [],
    pickupCode: rnd6(), deliveryCode: rnd6(), rating: { customer: null, driver: null }, history: [],
  };
  log(o, 'Anfrage veröffentlicht');
  S.orders.push(o);
  S.customer.guestDraft = null;
  notify('driver', { icon: 'box', title: 'Neue Transportanfrage in deiner Nähe', text: `${o.title} · ${o.pickup.district} → ${o.drop.district}`, link: { screen: 'd.job', p: { id: o.id } }, linkLabel: 'Ansehen' });
  // Drittanbieter-Fahrer gibt nach kurzer Zeit automatisch ein Angebot ab
  setTimeout(() => { const x = order(o.id); if (x && x.status === 'open' && !offerOf(x, 'murat')) { makeOffer(x.id, 'murat', 25); commit(); } }, 7000);
  return o;
}
function imgFor(d) {
  const t = (d.title + ' ' + d.cat).toLowerCase();
  if (/sofa|couch/.test(t)) return 'sofa';
  if (/tisch/.test(t)) return 'tisch';
  if (/wasch|trockner|kühl|elektro/.test(t)) return 'wasch';
  if (/karton|kiste/.test(t)) return 'kartons';
  if (/regal/.test(t)) return 'regal';
  if (/kommode|schrank/.test(t)) return 'kommode';
  return 'sessel';
}
function dayStart(day) { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + (day === 'Morgen' ? DAY : day === 'Übermorgen' ? 2 * DAY : 0); }

function makeOffer(orderId, driverId, price) {
  const o = order(orderId); if (!o || o.status !== 'open') return false;
  let f = offerOf(o, driverId);
  if (f) { f.price = price; f.status = 'pending'; f.at = Date.now(); }
  else { f = { id: uid('f'), driver: driverId, price, status: 'pending', at: Date.now() }; o.offers.push(f); }
  if (o.owner === 'me') {
    const n = pendingOffers(o).length;
    notify('customer', { icon: 'img:' + o.img, title: `Neues Angebot für ${o.title}`, text: `${DRIVERS[driverId].name} bietet ${money(price)} an.`, link: { screen: 'c.offers', p: { id: o.id } }, linkLabel: n > 1 ? 'Angebote vergleichen' : 'Zum Auftrag' });
  }
  log(o, `Angebot von ${DRIVERS[driverId].name}: ${money(price)}`);
  return true;
}
function withdrawOffer(orderId, driverId) {
  const o = order(orderId); const f = o && offerOf(o, driverId); if (!f || f.status !== 'pending') return;
  f.status = 'withdrawn'; log(o, `${DRIVERS[driverId].name} hat das Angebot zurückgezogen`);
}
function acceptOffer(orderId, offerId) {
  const o = order(orderId); if (!o || o.status !== 'open') return false;
  const f = o.offers.find(x => x.id === offerId); if (!f || f.status !== 'pending') return false;
  o.offers.forEach(x => { if (x.status === 'pending') x.status = x === f ? 'accepted' : 'rejected'; });
  o.status = 'confirmed'; o.driver = f.driver; o.price = f.price; o.confirmedAt = Date.now(); o.reopened = false; o.delay = null;
  log(o, `Angebot von ${DRIVERS[f.driver].name} angenommen`);
  postChat(o, 'customer', `Auftrag bestätigt · ${o.title} · ${o.win.slot} Uhr`, true);
  if (f.driver === ME_DRIVER) notify('driver', { icon: 'img:' + o.img, title: 'Dein Angebot wurde angenommen', text: `${o.title} · Abholung ${o.win.slot} Uhr`, link: { tab: 'ride' }, linkLabel: 'Zur Fahrt' });
  o.offers.filter(x => x.status === 'rejected' && x.driver === ME_DRIVER).forEach(() => notify('driver', { icon: 'info', title: 'Angebot nicht ausgewählt', text: `${o.title}: Der Kunde hat sich für ein anderes Angebot entschieden.` }));
  return true;
}
function cancelByCustomer(orderId) {
  const o = order(orderId); if (!o || !['open', 'confirmed'].includes(o.status)) return false;
  const hadDriver = o.driver;
  o.status = 'cancelled'; o.cancelledBy = 'customer'; o.offers.forEach(f => { if (f.status === 'pending') f.status = 'expired'; });
  log(o, 'Vom Kunden storniert');
  if (hadDriver === ME_DRIVER) notify('driver', { icon: 'info', title: 'Auftrag storniert', text: `${o.title} wurde vom Kunden storniert.` });
  return true;
}
function respondDelay(orderId, ok) {
  const o = order(orderId); if (!o?.delay || o.delay.status !== 'pending') return;
  o.delay.status = ok ? 'accepted' : 'declined';
  if (ok) { o.win.slotOld = o.win.slot; o.win.slot = `ab ${o.delay.time}`; log(o, `Neue Ankunftszeit ${o.delay.time} Uhr bestätigt`); }
  else log(o, 'Neue Ankunftszeit abgelehnt');
  notify('driver', { icon: ok ? 'check' : 'info', title: ok ? 'Neue Zeit bestätigt' : 'Neue Zeit abgelehnt', text: ok ? `${o.title}: Ankunft ${o.delay.time} Uhr ist bestätigt.` : `${o.title}: Es gilt das vereinbarte Zeitfenster. Bitte schau in den Chat.`, link: { tab: 'ride' } });
}
function rate(orderId, role, stars, comment) {
  const o = order(orderId); if (!o) return;
  o.rating = o.rating || {}; o.rating[role] = stars; o.rating[role + 'Comment'] = comment;
}

/* ---------- Aktionen Fahrer ---------- */
function arrivePickup(orderId) {
  const o = order(orderId); if (!o || o.status !== 'confirmed') return;
  o.status = 'at_pickup'; o.atPickupAt = Date.now(); log(o, 'Fahrer am Abholort');
  notify('customer', { icon: 'car', title: `${DRIVERS[o.driver].name} ist am Abholort`, text: 'Der Verkäufer bestätigt die Abholung mit seinem Code.', link: { screen: 'c.order', p: { id: o.id } } });
}
function confirmPickup(orderId, code) {
  const o = order(orderId); if (!o || o.status !== 'at_pickup') return 'state';
  if (code !== o.pickupCode) return 'code';
  o.status = 'in_transit'; o.inTransitAt = Date.now(); o.pickupAt = Date.now(); o.delay = o.delay && o.delay.status === 'pending' ? null : o.delay;
  log(o, 'Abholung bestätigt');
  notify('customer', { icon: 'truck', title: 'Dein Gegenstand ist unterwegs', text: `Ankunft voraussichtlich ${hm(pickupEta(o))} Uhr.`, link: { screen: 'c.track', p: { id: o.id } }, linkLabel: 'Live-Standort' });
  return 'ok';
}
function arriveDropoff(orderId) {
  const o = order(orderId); if (!o || o.status !== 'in_transit') return;
  o.status = 'at_dropoff'; o.atDropAt = Date.now(); log(o, 'Fahrer am Lieferort');
  notify('customer', { icon: 'alert', tone: 'orange', title: 'Übergabe bestätigen', text: `${DRIVERS[o.driver].name} ist am Lieferort. Prüfe deinen Gegenstand und zeige dann den Code.`, link: { screen: 'c.code', p: { id: o.id } }, linkLabel: 'Code anzeigen' });
}
function confirmDelivery(orderId, code) {
  const o = order(orderId); if (!o || o.status !== 'at_dropoff') return 'state';
  if (code !== o.deliveryCode) return 'code';
  o.status = 'delivered'; o.deliveredAt = Date.now(); log(o, 'Übergabe bestätigt – Auftrag abgeschlossen');
  if (o.driver === ME_DRIVER) S.driver.completed++;
  notify('customer', { icon: 'check', title: 'Auftrag abgeschlossen', text: `${o.title} wurde zugestellt. Wie war's?`, link: { screen: 'c.rate', p: { id: o.id } }, linkLabel: 'Jetzt bewerten' });
  notify('driver', { icon: 'check', title: 'Fahrt abgeschlossen', text: `${o.title} wurde übergeben. ${money(o.price)} verdient.` });
  return 'ok';
}
function reportDelay(orderId, time, reason) {
  const o = order(orderId); if (!o) return;
  o.delay = { time, reason, status: 'pending', at: Date.now() }; log(o, `Verspätung gemeldet: ${time} Uhr`);
  notify('customer', { icon: 'clock', tone: 'orange', title: `${DRIVERS[o.driver].name} verspätet sich`, text: `Neue Ankunftszeit: ${time} Uhr${reason ? ' · ' + reason : ''}`, link: { screen: 'c.delay', p: { id: o.id } }, linkLabel: 'Antworten' });
}
function cancelByDriver(orderId, reason) {
  const o = order(orderId); if (!o || !['confirmed', 'at_pickup'].includes(o.status)) return;
  const f = acceptedOffer(o); if (f) f.status = 'withdrawn';
  const name = DRIVERS[o.driver].name;
  // abgelehnte Angebote, die noch gültig sind, werden wieder aktiv
  o.offers.forEach(x => { if (x.status === 'rejected') x.status = 'pending'; });
  o.status = 'open'; o.driver = null; o.price = null; o.reopened = true; o.delay = null;
  log(o, `${name} hat storniert${reason ? ' (' + reason + ')' : ''} – Anfrage wieder offen`);
  const n = pendingOffers(o).length;
  notify('customer', { icon: 'info', title: 'Fahrer hat storniert – deine Anfrage ist wieder offen', text: n ? 'Du kannst ein anderes gültiges Angebot auswählen.' : 'Wir informieren dich, sobald neue Angebote eingehen.', link: n ? { screen: 'c.offers', p: { id: o.id } } : null, linkLabel: 'Angebote ansehen' });
}

/* ---------- Support-Fälle ---------- */
function createCase(role, orderId, type, desc) {
  const o = order(orderId);
  const id = 'BM-' + (2049 + S.cases.length + 1);
  const c = { id, role, orderId, title: o ? o.title : 'Allgemein', type, desc, step: 0, question: null, answer: null, history: [{ at: Date.now(), text: 'Meldung eingegangen' }] };
  S.cases.unshift(c);
  setTimeout(() => { const x = S.cases.find(k => k.id === id); if (x && x.step === 0) { x.step = 1; x.history.push({ at: Date.now(), text: 'Prüfung gestartet' }); commit(); } }, 5000);
  return c;
}
function advanceCase(id) {
  const c = S.cases.find(k => k.id === id); if (!c) return;
  if (c.step === 1) { c.step = 2; c.question = c.type === 'Gegenstand beschädigt' ? 'Kannst du ein Foto der gesamten Armlehne nachreichen?' : 'Kannst du uns noch ein paar Details zum Ablauf schildern?'; c.history.push({ at: Date.now(), text: 'Rückfrage vom Support' });
    notify(c.role, { icon: 'headset', tone: 'orange', title: `Rückfrage zu Fall ${c.id}`, text: c.question, link: { screen: 's.case', p: { id: c.id } }, linkLabel: 'Antworten' }); }
  else if (c.step === 3) { c.step = 4; c.history.push({ at: Date.now(), text: 'Fall abgeschlossen' }); notify(c.role, { icon: 'check', title: `Fall ${c.id} abgeschlossen`, text: 'Danke für deine Geduld. Details findest du im Fall.' , link: { screen: 's.case', p: { id: c.id } } }); }
  else if (c.step === 0) { c.step = 1; c.history.push({ at: Date.now(), text: 'Prüfung gestartet' }); }
}

/* ---------- Formatierung ---------- */
function money(n) { return (Number(n) || 0).toFixed(2).replace('.', ',') + ' €'; }
function hm(ts) { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function dmy(ts) { const d = new Date(ts); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; }
function ago(ts) {
  const m = Math.max(0, Math.round((Date.now() - ts) / MIN));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = new Date(ts), y = new Date(Date.now() - DAY);
  if (d.toDateString() === y.toDateString()) return `Gestern, ${hm(ts)}`;
  return dmy(ts);
}
function dayLabel(ts) {
  const d = new Date(ts).toDateString(), t = new Date();
  if (d === t.toDateString()) return 'Heute';
  if (d === new Date(t.getTime() + DAY).toDateString()) return 'Morgen';
  const wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(ts).getDay()];
  return `${wd}, ${dmy(ts).slice(0, 6)}`;
}
function winLabel(o) { return `${dayLabel(o.win.date)}, ${o.win.slot.replace('–', ' – ')} Uhr`; }
function short(district) { return district.replace('Darmstadt-', ''); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
