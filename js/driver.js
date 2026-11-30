/* BringMove – Fahrer-Ansicht */
const PRICE_HINT = { S: [12, 18], M: [18, 26], L: [28, 40] };

function dGreet() {
  return `<section class="greet d"><h1>Hallo, ${S.driver.first}!</h1><h2>Bereit für deine nächste Fahrt?</h2><p>Neue Transportanfragen in deiner Nähe.</p></section>`;
}
function overview() {
  return `<section class="soft pad ov">${icFill('info', 24, 'blue')}<div><h4>Deine Übersicht</h4><p>Abgeschlossene Fahrten: <b>${S.driver.completed}</b></p>
    <p class="small">Verdienst und Auszahlungen siehst du hier, sobald Zahlungen aktiviert sind.</p></div></section>`;
}
function onlineSeg() {
  const on = S.driver.online;
  return `<div class="seg big"><button class="${on ? 'on' : ''}" data-a="set-online" data-v="1"><i class="sdot ${on ? 'g' : ''}"></i>Online</button><button class="${!on ? 'on' : ''}" data-a="set-online" data-v="0"><i class="sdot"></i>Offline</button></div>`;
}
function jobCard(o) {
  const isNew = Date.now() - o.createdAt < 20 * MIN && !offerOf(o, ME_DRIVER);
  const n = pendingOffers(o).length;
  const mine = offerOf(o, ME_DRIVER);
  return `<article class="card job" data-a="go" data-screen="d.job" data-p-id="${o.id}"><div class="job-img">${thumb(o.img, 'lg')}${isNew ? '<span class="new">Neu</span>' : ''}</div>
    <div class="job-b"><h4>${esc(o.title)}</h4><p class="small">Größe ${o.size} • ${ago(o.createdAt).replace('vor', 'vor')} eingestellt</p>
      <div class="ln sm">${ic('pin', 15)}<span>${esc(o.pickup.district)} →<br>${esc(o.drop.district)}</span></div>
      <div class="ln sm">${ic('clock', 15)}${dayLabel(o.win.date)} · ${o.win.slot} Uhr</div>
      <div class="ln sm">${ic('users', 15)}${n} Angebot${n === 1 ? '' : 'e'}${mine && mine.status === 'pending' ? ` · <b class="green-t">Dein Angebot: ${money(mine.price)}</b>` : ''}</div></div>${ic('right', 20, 'chev')}</article>`;
}
function offerStatusChip(f) {
  return { pending: chip('Angebot abgegeben', 'green', true), rejected: chip('Nicht ausgewählt', 'grey'), expired: chip('Abgelaufen', 'grey'), withdrawn: chip('Zurückgezogen', 'grey'), accepted: chip('Angenommen', 'green') }[f.status];
}
function myOfferRow({ o, f }) {
  return `<article class="card offrow" data-a="go" data-screen="d.job" data-p-id="${o.id}">${thumb(o.img)}<div><h4>${esc(o.title)}</h4><b>${money(f.price)}</b></div>${offerStatusChip(f)}</article>`;
}
function activeRideCard(o) {
  const lbl = { confirmed: 'Auf dem Weg zur Abholung', at_pickup: 'Am Abholort', in_transit: 'Auf dem Weg zum Lieferort', at_dropoff: 'Am Lieferort' }[o.status];
  const toDrop = ['in_transit', 'at_dropoff'].includes(o.status);
  const addr = toDrop ? o.drop : o.pickup;
  return `<section class="card ride"><div class="ride-h">${chip(lbl, 'blue-t', true)}</div>
    <div class="drv">${thumb(o.img, 'xl')}<div><h3>${esc(o.title)}</h3><div class="ln sm">${ic('pin', 15, 'blue')}<span>${esc(addr.street)},<br>${esc(addr.district)}</span></div></div></div>
    <div class="pad-s">${btn(`Fahrt öffnen ${ic('right', 18)}`, 'tab', { data: { tab: 'ride' } })}</div></section>`;
}
function locationCard() {
  return `<section class="task"><div class="task-k">${ic('pinOff', 34, 'orange')}<h3 class="task-t m0">Standortfreigabe<br>erforderlich</h3></div>
    <p class="task-p">Ohne Standortfreigabe kann die Fahrt nicht weitergehen. Bitte erlaube den Zugriff auf deinen Standort in den Einstellungen.</p></section>
    ${btn('Einstellungen öffnen', 'grant-location')}<button class="link center-b" data-a="problem" data-id="${driverRide()?.id || ''}">Problem melden</button>${btn('Navigation starten', 'noop', { kind: 'grey', disabled: true })}`;
}

SCREENS['d.home'] = () => {
  const D = S.driver;
  if (D.auth !== 'user') {
    return { head: headMain('driver'), body: `<section class="greet d"><h1>Willkommen bei<br>BringMove!</h1><h2>Verdiene etwas dazu mit<br>deinen Fahrten.</h2><p class="ink">Werde geprüfter BringMove-Fahrer und entscheide selbst, welche Aufträge du übernimmst.</p></section>
      ${btn('Jetzt Fahrer werden', 'go', { data: { screen: 'd.onboard' } })}<button class="link center-b" data-a="go" data-screen="s.login" data-p-role="driver">Ich habe schon ein Konto</button>
      <section class="soft feats"><div>${ic('shield', 30, 'blue')}<span>Geprüft<br>und sicher</span></div><div>${ic('car', 30, 'navy')}<span>Aufträge<br>selbst<br>auswählen</span></div><div>${ic('pin', 30, 'navy')}<span>Nur in<br>Darmstadt<br>und Umgebung</span></div></section>` };
  }
  if (D.verif === 'rejected') return { head: headMain('driver'), body: `<div class="state">${icFill('info', 104, 'slate')}<h2>Deine Fahrerprüfung<br>wurde nicht bestätigt</h2>
      <div class="soft pad center ink">Grund: ${esc(D.rejectReason)}</div><p class="center ink lg">Du kannst deine Unterlagen<br>einmal erneut einreichen.</p>
      ${btn('Unterlagen erneut einreichen', 'go', { data: { screen: 'd.onboard', 'p-resubmit': '1' } })}<button class="link center-b" data-a="go" data-screen="s.help">Hilfe kontaktieren</button></div>` };
  if (D.verif === 'suspended') return { head: headMain('driver'), body: `<div class="state">${ic('lock', 96, 'slate fillish')}<h2>Dein Fahrerkonto ist<br>vorübergehend gesperrt</h2>
      <p class="center ink lg">Wegen einer offenen Klärung kannst du aktuell keine neuen Aufträge annehmen.</p>
      ${info(`<b class="lg">Fall-Nr. ${D.caseId}</b><br>Status: In Prüfung durch den Support`, { cls: 'soft-b' })}
      ${btn('Fall ansehen', 'go', { data: { screen: 's.case', 'p-id': D.caseId } })}<button class="link center-b" data-a="go" data-screen="s.help">Hilfe kontaktieren</button></div>` };
  const verList = () => `<div class="sec-h"><h3>Verifizierung</h3></div><section class="card pad">
      <div class="vrow">${icFill('ok', 24, 'green')}<span>Ausweis – <b class="green-t">Geprüft</b></span></div>
      <div class="vrow">${D.selfie === 'ok' ? icFill('ok', 24, 'green') : icFill('pending', 24, 'muted')}<span>Live-Selfie – ${D.selfie === 'ok' ? '<b class="green-t">Geprüft</b>' : D.selfie === 'checking' ? 'Wird geprüft …' : 'Prüfung ausstehend'}</span></div>
      <div class="vrow">${ic('cal', 22, 'muted')}<span>Letzte Selfie-Prüfung: ${D.lastSelfie}</span></div></section>`;
  const offline = (t) => `<section class="soft pad center off">${ic('lock', 30, 'navy')}<h3>Offline</h3><p>${t}</p></section>`;
  if (D.verif === 'pending') {
    return { head: headMain('driver'), body: dGreet() + `<section class="card pad outline-b"><h3 class="h4 row-h">${ic('clock', 30, 'blue')} Deine Prüfung läuft</h3>
      <p class="ink">Wir prüfen gerade deinen Ausweis und deine Fahrzeugdaten. Das dauert meist <b>1–2 Werktage</b>.</p><hr>
      <div class="vrow">${icFill('ok', 24, 'green')}<span>Ausweis hochgeladen</span></div><div class="vrow">${icFill('ok', 24, 'green')}<span>Live-Selfie aufgenommen</span></div>
      <div class="vrow">${icFill('pending', 24, 'slate')}<span>Fahrzeugdaten in Prüfung</span></div></section>${offline('Online gehen ist nach erfolgreicher Prüfung möglich.')}` };
  }
  if (D.selfie !== 'ok') {
    return { head: headMain('driver'), body: `${task({ icon: 'shieldFace', kicker: '', title: 'Live-Selfie erforderlich', text: 'Bevor du online gehst, bestätige bitte kurz, dass du es bist.', btn: D.selfie === 'due' ? btn('Selfie aufnehmen', 'go', { data: { screen: 'd.selfie' } }) : `<div class="waiting">${'<span class="spin"></span>'}Selfie wird geprüft …</div>` })}
      ${offline('Online gehen ist nach der Prüfung wieder möglich.')}${verList()}` };
  }
  const r = driverRide();
  let b = '';
  if (r) {
    if (!D.location) return { head: headMain('driver'), body: `<section class="card ride sm">${chip('Auf dem Weg zur Abholung', 'blue-t', true)}<div class="drv">${thumb(r.img, 'lg')}<div><h4>${esc(r.title)}</h4><div class="ln sm">${ic('pin', 15, 'blue')}<span>${esc(r.pickup.street)},<br>${esc(r.pickup.district)}</span></div></div></div></section>${locationCard()}` };
    b += dGreet();
    if (r.status === 'at_pickup') b += task({ title: 'Abholung bestätigen', text: 'Du bist am Abholort. Lass dir den Code des Verkäufers geben und mache die Pflichtfotos.', btn: btn('Abholung starten', 'go', { data: { screen: 'd.pickup', 'p-id': r.id } }), link: `<button class="link center-b" data-a="problem" data-id="${r.id}">Problem melden</button>` });
    if (r.status === 'at_dropoff') b += task({ title: 'Übergabe bestätigen', text: 'Du bist am Lieferort. Lass dir den 6-stelligen Übergabe-Code geben und mache die Pflichtfotos.', btn: btn('Übergabe starten', 'go', { data: { screen: 'd.drop', 'p-id': r.id } }), link: `<button class="link center-b" data-a="problem" data-id="${r.id}">Problem melden</button>` });
    if (r.delay?.status === 'pending') b += info(`Neue Ankunftszeit ${r.delay.time} Uhr gesendet – wartet auf Bestätigung des Kunden.`, { cls: 'soft-b' });
    b += `<div class="sec-h"><h3>Meine aktive Fahrt</h3></div>` + activeRideCard(r);
    const offs = myOffers().filter(x => x.o.id !== r.id).slice(0, 3);
    if (offs.length) b += `<div class="sec-h"><h3>Meine Angebote</h3><button class="link" data-a="go-orders" data-seg="offers">Alle anzeigen ${ic('right', 14)}</button></div>` + offs.map(myOfferRow).join('');
    return { head: headMain('driver'), body: b };
  }
  b += dGreet();
  if (!D.online) {
    b += onlineSeg() + `<section class="soft pad center offbig">${ic('wifiOff', 64, 'navy')}<h3>Du bist offline und<br>erhältst keine neuen Anfragen.</h3>${btn('Online gehen', 'set-online', { data: { v: '1' } })}</section>` + overview();
    return { head: headMain('driver'), body: b };
  }
  const jobs = marketOrders().filter(o => !(offerOf(o, ME_DRIVER)?.status === 'withdrawn'));
  b += onlineSeg() + `<div class="sec-h"><h3>Neue Aufträge</h3></div>`;
  if (!jobs.length) b += `<section class="card pad center">${boxSearchArt()}<h3 class="h4">Aktuell keine neuen Anfragen</h3><p class="muted">Wir benachrichtigen dich, sobald neue Aufträge in deiner Nähe eingehen.</p>${btn('Aufträge aktualisieren', 'refresh-jobs')}</section>`;
  else b += jobs.slice(0, 3).map(jobCard).join('') + `<button class="link center-b" data-a="go-orders" data-seg="near">Alle Aufträge anzeigen ${ic('right', 14)}</button>`;
  b += overview();
  return { head: headMain('driver'), body: b };
};

function boxSearchArt() {
  return `<svg width="150" height="96" viewBox="0 0 150 96" aria-hidden="true"><path d="M20 40 50 26l30 14v30L50 84 20 70z" fill="#5b8cff"/><path d="M20 40l30 14 30-14" fill="none" stroke="#fff" stroke-width="2"/><path d="M50 54v30" stroke="#3f6fe8" stroke-width="2"/>
    <path d="M52 22 76 11l24 11v24L76 57 52 46z" fill="#8fb0ff"/><path d="M52 22l24 11 24-11M76 33v24" fill="none" stroke="#fff" stroke-width="2"/>
    <circle cx="104" cy="52" r="20" fill="#eaf0ff" stroke="#0b1f5b" stroke-width="6"/><path d="m118 66 16 16" stroke="#0b1f5b" stroke-width="8" stroke-linecap="round"/></svg>`;
}

/* ---------- Aufträge-Tab ---------- */
SCREENS['d.orders'] = p => {
  const seg = p.seg || S.form.dseg || 'near';
  const segs = [['near', 'In der Nähe'], ['offers', 'Meine Angebote'], ['history', 'Meine Fahrten']];
  let b = `<div class="seg tabs3">${segs.map(([k, l]) => `<button class="${seg === k ? 'on' : ''}" data-a="set-dseg" data-v="${k}">${l}</button>`).join('')}</div>`;
  let title = 'Transportaufträge<br>in deiner Nähe', sub = 'Darmstadt und Umgebung';
  if (seg === 'near') {
    const sorts = { new: 'Neueste zuerst', time: 'Frühestes Zeitfenster', price: 'Geringster Warenwert' };
    b += `<button class="sortbtn" data-a="cycle-sort">${sorts[S.driver.sort]} ${ic('down', 16)}</button>`;
    if (!S.driver.online) b += info('Du bist offline. Geh online, um Angebote abzugeben.', { cls: 'soft-b' });
    const jobs = marketOrders();
    b += jobs.length ? jobs.map(jobListRow).join('') : empty(boxSearchArt(), 'Aktuell keine neuen Anfragen', 'Wir benachrichtigen dich, sobald neue Aufträge eingehen.');
  } else if (seg === 'offers') {
    title = 'Meine Angebote'; sub = 'Abgegebene Angebote und ihr Status';
    const offs = myOffers();
    b += offs.length ? offs.map(myOfferRow).join('') : empty(ic('euro', 40, 'navy-l'), 'Noch keine Angebote', 'Gib unter „In der Nähe“ dein erstes Angebot ab.');
  } else {
    title = 'Meine Fahrten'; sub = `${S.driver.completed} abgeschlossene Fahrten`;
    const f = S.form.dfilter || 'Alle';
    let list = driverHistory();
    if (f === 'Abgeschlossen') list = list.filter(o => o.status === 'delivered');
    if (f === 'Storniert') list = list.filter(o => o.status === 'cancelled');
    if (f === 'Problem/Klärung') list = list.filter(o => S.cases.some(c => c.orderId === o.id));
    b += `<div class="filters">${['Alle', 'Abgeschlossen', 'Storniert', 'Problem/Klärung'].map(x => `<button class="fchip${f === x ? ' on' : ''}" data-a="set-dfilter" data-v="${x}">${x}</button>`).join('')}</div>`;
    b += list.length ? list.map(o => `<article class="card past">${thumb(o.img, 'lg')}<div class="past-b"><h4>${esc(o.title)}</h4><div class="ln b">${dmy(o.deliveredAt || o.win.date)}</div><div class="ln">${short(o.pickup.district)} → ${short(o.drop.district)}</div>
      <div class="chips">${o.status === 'delivered' ? chip('Abgeschlossen', 'green') : chip('Storniert', 'grey')}${o.price && o.status === 'delivered' ? `<b class="ml">${money(o.price)}</b>` : ''}</div>${o.rating?.driver ? `<div class="ln">${stars(o.rating.driver, 17)}</div>` : ''}</div></article>`).join('') : empty(ic('wheel', 40, 'navy-l'), 'Keine Fahrten', 'Für diesen Filter gibt es keine Fahrten.');
  }
  return { head: `<header class="hd sub tall"><div class="hd-t"><div class="hd-title">${title}</div><div class="hd-subt">${sub}</div></div><div class="hd-r">${bell('driver')}</div></header>`, body: b };
};
function jobListRow(o) {
  const n = pendingOffers(o).length; const isNew = Date.now() - o.createdAt < 20 * MIN && !offerOf(o, ME_DRIVER);
  const mine = offerOf(o, ME_DRIVER);
  return `<article class="card jrow" data-a="go" data-screen="d.job" data-p-id="${o.id}">${thumb(o.img, 'lg')}<div><h4>${esc(o.title)} · ${o.size}</h4>
    <p>${short(o.pickup.district)} → ${short(o.drop.district)}</p><p>${dayLabel(o.win.date).replace('Heute', 'Heute').split(',')[0]} ${o.win.slot}</p>
    <p class="small">${ago(o.createdAt)} · ${n} Angebot${n === 1 ? '' : 'e'}${mine?.status === 'pending' ? ' · <b class="green-t">Dein Angebot</b>' : ''}</p></div>${isNew ? '<span class="new tr">Neu</span>' : ''}</article>`;
}

/* ---------- Auftragsdetails & Angebot ---------- */
SCREENS['d.job'] = p => {
  const o = order(p.id); if (!o) return SCREENS['d.home']();
  const mine = offerOf(o, ME_DRIVER);
  const n = pendingOffers(o).length;
  const [lo, hi] = PRICE_HINT[o.size] || [15, 25];
  if (S.form.priceFor !== o.id) { S.form.priceFor = o.id; S.form.price = mine ? mine.price : Math.round((lo + hi) / 2 * 2) / 2; }
  const price = S.form.price;
  const taken = o.status !== 'open';
  let b = `<div class="jobhero"><img src="${IMG(o.img)}" alt=""></div>
    <div class="job-title"><h1 class="wt sm">${esc(o.title)}</h1><span class="sizebadge">Größe ${o.size}</span></div>
    <p class="muted">${esc(o.cat)} · ${ago(o.createdAt)} eingestellt · ${n} Angebot${n === 1 ? '' : 'e'}</p>
    <section class="card list">${row('pin', 'Abholung', `${esc(o.pickup.district)}<br><span class="small">Genaue Adresse nach Bestätigung</span>`)}${row('flag', 'Lieferung', esc(o.drop.district))}
    ${row('clock', 'Zeitfenster', `${dayLabel(o.win.date)}<br>${o.win.slot} Uhr`)}${row('euro', 'Warenwert', money(o.value))}${o.notes ? row('doc', 'Hinweise', esc(o.notes)) : ''}</section>`;
  if (taken) {
    b += info(o.driver === ME_DRIVER ? 'Du hast diesen Auftrag erhalten.' : mine?.status === 'rejected' ? 'Der Kunde hat sich für ein anderes Angebot entschieden.' : 'Dieser Auftrag ist nicht mehr verfügbar.', { tone: 'grey', cls: 'soft-b' });
    if (o.driver === ME_DRIVER && RIDE.includes(o.status)) b += btn('Zur Fahrt', 'tab', { data: { tab: 'ride' } });
    return { head: headSub('Auftrag'), body: b };
  }
  if (mine?.status === 'pending') b += `<section class="soft pad">${chip('Angebot abgegeben', 'green', true)}<p class="mt-s ink">Dein Angebot: <b>${money(mine.price)}</b> · ${ago(mine.at || Date.now())}</p><p class="small">Der Kunde vergleicht die Angebote. Du wirst benachrichtigt.</p></section>`;
  if (!S.driver.online) {
    b += info('Du bist offline. Geh online, um ein Angebot abzugeben.', { cls: 'soft-b' }) + btn('Online gehen', 'set-online', { data: { v: '1' } });
  } else {
    b += `<div class="sec-h"><h3>${mine?.status === 'pending' ? 'Angebot ändern' : 'Dein Angebot'}</h3><span class="small">Empfohlen: ${lo}–${hi} €</span></div>
      <section class="card pad priceset"><button class="iconbtn circle" data-a="price-step" data-d="-0.5" aria-label="Weniger">−</button><div class="pval">${money(price)}</div><button class="iconbtn circle" data-a="price-step" data-d="0.5" aria-label="Mehr">${ic('plus', 20)}</button></section>
      <div class="tagrow">${[lo, (lo + hi) / 2, hi].map(v => Math.round(v * 2) / 2).map(v => `<button class="slot${price === v ? ' on' : ''}" data-a="price-set" data-v="${v}">${money(v)}</button>`).join('')}</div>
      ${info('Dein Preis gilt für Abholung und Lieferung. Der Kunde sieht deinen Namen, deine Bewertung und dein Fahrzeug.', { cls: 'soft-b' })}`;
  }
  return { head: headSub('Auftrag'), body: b, foot: S.driver.online ? btn(mine?.status === 'pending' ? 'Angebot aktualisieren' : 'Angebot abgeben', 'submit-offer', { data: { id: o.id } }) + (mine?.status === 'pending' ? `<button class="link center-b" data-a="withdraw-offer" data-id="${o.id}">Angebot zurückziehen</button>` : '') : '' };
};

/* ---------- Meine Fahrt ---------- */
SCREENS['d.ride'] = () => {
  const o = driverRide();
  const head = `<header class="hd">${'<div class="brand">' + ic('wheel', 26, 'blue') + '<span>Fahrerbereich</span></div>'}<div class="hd-r">${bell('driver')}${avatar('J')}</div></header>`;
  if (!o) return { head, body: empty(ic('wheel', 54, 'navy-l'), 'Keine aktive Fahrt', 'Sobald ein Kunde dein Angebot annimmt, findest du die Fahrt hier.', btn('Aufträge ansehen', 'go-orders', { data: { seg: 'near' } })) };
  if (!S.driver.location) return { head, body: `<section class="card ride sm">${chip('Auf dem Weg zur Abholung', 'blue-t', true)}<div class="drv">${thumb(o.img, 'lg')}<div><h4>${esc(o.title)}</h4><div class="ln sm">${ic('pin', 15, 'blue')}<span>${esc(o.pickup.street)},<br>${esc(o.pickup.district)}</span></div></div></div></section>${locationCard()}` };
  const toDrop = ['in_transit', 'at_dropoff'].includes(o.status);
  const flow = `<div class="flow"><span class="fstep ${toDrop ? 'done' : 'cur'}">${toDrop ? ic('check', 18) : ic('pin', 16)}</span><i class="${toDrop ? 'on' : ''}"></i><span class="fstep truck ${o.status === 'at_dropoff' ? 'cur' : ''}">${ic('truck', 26)}</span></div><div class="flowl"><span>Abholung</span><span>Lieferung</span></div>`;
  let b = '';
  const actions = `<div class="minirow"><button class="mini" data-a="go" data-screen="d.delay" data-p-id="${o.id}">${ic('clock', 20)}Verspätung<br>melden</button><button class="mini" data-a="problem" data-id="${o.id}">${ic('warn', 20)}Problem<br>melden</button>${['confirmed', 'at_pickup'].includes(o.status) ? `<button class="mini" data-a="driver-cancel" data-id="${o.id}">${ic('x', 20)}Fahrt<br>stornieren</button>` : ''}</div>`;
  if (!toDrop) {
    b += `<section class="card pad confirm2">${o.status === 'confirmed' ? chip('Auftrag bestätigt', 'green big wide') : chip('Am Abholort', 'blue-t big wide', true)}${flow}</section>
      <article class="card req">${thumb(o.img, 'xl')}<div class="req-b"><h3>${esc(o.title)}</h3><p class="ink">Größe ${o.size}<br>${o.win.slot} Uhr</p><div class="ln">${ic('users', 16)}${o.offers.length} Angebot${o.offers.length === 1 ? '' : 'e'}</div><div class="price sm">${money(o.price)}</div></div></article>
      ${o.delay?.status === 'pending' ? info(`Neue Zeit ${o.delay.time} Uhr gesendet – wartet auf Bestätigung.`, { cls: 'soft-b' }) : o.delay?.status === 'accepted' ? info(`Neue Ankunftszeit ${o.delay.time} Uhr bestätigt.`, { cls: 'soft-b' }) : o.delay?.status === 'declined' ? info('Der Kunde hat die neue Zeit abgelehnt. Es gilt das vereinbarte Zeitfenster.', { tone: 'grey', cls: 'soft-b' }) : ''}
      <section class="card list addr"><div class="row">${icFill('pin', 24, 'blue')}<div><b>Abholung</b><br>${esc(o.pickup.street)},<br>${o.pickup.zip} ${esc(o.pickup.district)}${o.pickup.seller ? `<br><span class="small">Verkäufer: ${esc(o.pickup.seller)} · ${esc(o.pickup.sellerPhone || '')}</span>` : ''}</div></div>
      <div class="row">${ic('truck', 24, 'blue')}<div><b>Lieferung</b><br>${esc(o.drop.district)}<br><span class="small">Die vollständige Lieferadresse siehst du nach bestätigter Abholung.</span></div></div></section>
      ${o.status === 'confirmed' ? btn('Navigation starten', 'go', { data: { screen: 'd.nav', 'p-id': o.id } }) + btn('Ich bin am Abholort', 'arrive-pickup', { kind: 'outline', data: { id: o.id } }) : btn('Abholung bestätigen', 'go', { data: { screen: 'd.pickup', 'p-id': o.id } })}
      ${btn('Chat mit Kunde', 'open-chat', { kind: 'outline', data: { id: o.id } })}${actions}`;
  } else {
    b += `<section class="card pad confirm2">${chip(o.status === 'at_dropoff' ? 'Am Lieferort' : 'Auf dem Weg zum Lieferort', 'blue-t big wide', true)}${flow}</section>
      ${chip(`Abholung bestätigt · ${hm(o.pickupAt)} Uhr`, 'green big wide')}
      <h3 class="h3 mt">Lieferung</h3><p class="ink lg">${esc(o.drop.street)},<br>${o.drop.zip} ${esc(o.drop.district)}</p>${o.notes ? `<p class="small">${ic('doc', 14)} ${esc(o.notes)}</p>` : ''}
      ${o.status === 'in_transit' ? btn('Navigation starten', 'go', { data: { screen: 'd.nav', 'p-id': o.id } }) : btn('Übergabe bestätigen', 'go', { data: { screen: 'd.drop', 'p-id': o.id } })}
      ${btn('Chat mit Kunde', 'open-chat', { kind: 'outline', data: { id: o.id } })}
      <section class="soft dropnote">${icFill('pin', 26, 'blue')}<div><b>Am Lieferort:</b><br>Lass dir den 6-stelligen Übergabe-Code geben und mache die Pflichtfotos.</div><div class="minimap">${mapSVG({ progress: 1, car: false, seed: 3 })}</div></section>
      ${o.status === 'in_transit' ? btn('Ich bin am Lieferort', 'arrive-drop', { kind: 'outline', data: { id: o.id } }) : ''}${actions}`;
  }
  return { head, body: b };
};

/* ---------- Navigation ---------- */
SCREENS['d.nav'] = p => {
  const o = order(p.id); if (!o) return SCREENS['d.ride']();
  const toDrop = o.status === 'in_transit';
  const a = toDrop ? o.drop : o.pickup;
  const b = `<div class="mapfull">${mapSVG({ progress: toDrop ? 0.55 : 0.3, seed: toDrop ? 11 : 5 })}</div>
    <section class="card pad sheet-card"><span class="small">${toDrop ? 'Lieferung' : 'Abholung'} · ca. ${toDrop ? '12' : '9'} Min. · ${toDrop ? '4,1' : '2,6'} km</span><h3 class="h4">${esc(a.street)}</h3><p class="muted">${a.zip} ${esc(a.district)}</p>
    ${btn(toDrop ? 'Ich bin am Lieferort' : 'Ich bin am Abholort', toDrop ? 'arrive-drop' : 'arrive-pickup', { data: { id: o.id } })}</section>`;
  return { head: headSub('Navigation'), body: b, cls: 'track' };
};

/* ---------- Abholung / Übergabe bestätigen ---------- */
function confirmScreen(o, kind) {
  const isPick = kind === 'pickup';
  const key = isPick ? 'pcode' : 'dcode';
  const phKey = isPick ? 'pphotos' : 'dphotos';
  const photos = S.form[phKey] || [];
  const nPh = photos.filter(Boolean).length;
  const tries = S.form[key + 'Tries'] || 0;
  const locked = tries >= 3;
  const ok = (S.form[key] || '').length === 6 && nPh >= 2 && !locked;
  const tile = (i, label) => photos[i] ? `<button class="ptile done" data-a="take-photo" data-k="${phKey}" data-i="${i}"><img src="${IMG(i === 0 ? o.img : 'detail')}" alt=""><span class="pcheck">${icFill('ok', 26, 'green')}</span><b>${label}</b></button>`
    : `<button class="ptile" data-a="take-photo" data-k="${phKey}" data-i="${i}">${ic('camera', 40, 'blue')}<span>Foto aufnehmen</span><b>${label}</b></button>`;
  const b = `${chip(isPick ? 'Am Abholort' : 'Am Lieferort', 'blue-t big wide', true)}
    <h2 class="h3 mt">${isPick ? 'Code des Verkäufers eingeben' : 'Übergabe-Code des Kunden eingeben'}</h2>
    ${codeInput(key, S.form[key + 'Err'])}${S.form[key + 'Err'] ? `<p class="ferr">${locked ? 'Zu viele Fehlversuche. Bitte kontaktiere den Support.' : `Der Code stimmt nicht. Noch ${3 - tries} Versuch${3 - tries === 1 ? '' : 'e'}.`}</p>` : ''}
    <h2 class="h3 mt">Pflichtfotos (2)</h2><div class="ptiles">${tile(0, 'Gegenstand<br>gesamt')}${tile(1, 'Zustand / Details')}</div>
    ${info('Bitte nur den Gegenstand fotografieren – keine Personen, Hausnummern oder Kennzeichen.', { cls: 'soft-b' })}
    ${btn(isPick ? 'Abholung bestätigen' : 'Übergabe bestätigen', isPick ? 'confirm-pickup' : 'confirm-drop', { data: { id: o.id }, disabled: !ok, req: 'confirm-' + kind })}
    <button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>`;
  return { head: headSub(isPick ? 'Abholung bestätigen' : 'Übergabe bestätigen', { right: bell('driver') }), body: b, tabs: false };
}
SCREENS['d.pickup'] = p => { const o = order(p.id); if (!o || o.status !== 'at_pickup') return SCREENS['d.ride'](); return confirmScreen(o, 'pickup'); };
SCREENS['d.drop'] = p => {
  const o = order(p.id); if (!o) return SCREENS['d.ride']();
  if (o.status === 'delivered') return { head: headSub('Fahrt abgeschlossen'), body: `<div class="success">${icFill('ok', 72, 'green')}<h2>Übergabe bestätigt</h2><p>${esc(o.title)} ist angekommen. ${money(o.price)} wurden deiner Übersicht gutgeschrieben.</p></div>${btn('Zur Startseite', 'tab', { data: { tab: 'home' } })}`, tabs: false };
  if (o.status !== 'at_dropoff') return SCREENS['d.ride']();
  return confirmScreen(o, 'drop');
};

/* ---------- Verspätung melden ---------- */
SCREENS['d.delay'] = p => {
  const o = order(p.id); if (!o) return SCREENS['d.ride']();
  const end = o.win.slot.match(/(\d\d):(\d\d)$/) || ['', '12', '00'];
  const base = Number(end[1]) * 60 + Number(end[2]);
  const add = S.form.delayAdd ?? 30;
  const t = base + add; const time = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  const opts = [15, 30, 45, 60, 90].map(m => { const x = base + m; return [m, `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')} Uhr`]; });
  const b = `<article class="card req">${thumb(o.img, 'lg')}<div class="req-b"><b class="ink lg">Vereinbartes Zeitfenster:<br>${o.win.slot} Uhr</b></div></article>
    <h3 class="h5 mt">Neue Ankunftszeit</h3>
    <label class="field sel tight"><span class="field-b"><select data-f="delayAdd" data-num="1">${opts.map(([m, l]) => `<option value="${m}"${m === add ? ' selected' : ''}>${l}</option>`).join('')}</select></span>${ic('down', 22, 'field-c')}</label>
    <div class="tagrow">${[15, 30, 60].map(m => `<button class="slot${add === m ? ' on' : ''}" data-a="set-form" data-k="delayAdd" data-v="${m}" data-num="1">+${m} Min.</button>`).join('')}</div>
    <h3 class="h5 mt">Grund (optional)</h3><label class="field tight"><span class="field-b"><input data-f="delayReason" value="${esc(S.form.delayReason || '')}" placeholder="z. B. Stau auf der B3."></span></label>
    ${info('Der Kunde muss die neue Zeit bestätigen. Bis dahin gilt das vereinbarte Zeitfenster.', { cls: 'soft-b' })}
    ${btn('Neue Zeit senden', 'send-delay', { data: { id: o.id, time } })}`;
  return { head: headSub('Verspätung melden'), body: b, tabs: false };
};

/* ---------- Fahrer werden / Unterlagen ---------- */
SCREENS['d.onboard'] = p => {
  const st = S.form.ob || 1; const f = S.form;
  if (!f.obInit) Object.assign(f, { obInit: 1, obFirst: 'Jonas', obLast: 'Meier', obBirth: '12.03.1994', obId: [], obSelfie: false, obType: 'Kombi', obPlate: 'DA-BM 204', obArea: 'ca. 1,7 m × 1,0 m' });
  const steps = `<div class="wsteps">${[1, 2, 3, 4].map(i => `<span class="ws${i < st ? ' done' : i === st ? ' cur' : ''}">${i < st ? ic('check', 18) : i}</span>`).join('<i></i>')}</div>`;
  const inp = (k, l, icn) => `<label class="field"><span class="field-i">${ic(icn, 24)}</span><span class="field-b"><span class="field-l">${l}</span><input data-f="${k}" value="${esc(f[k])}"></span></label>`;
  let b = steps, ok = true;
  if (st === 1) { b += `<h1 class="wt">Persönliche Daten</h1><p class="wsub">Wie im Ausweis angegeben.</p>${inp('obFirst', 'Vorname', 'user')}${inp('obLast', 'Nachname', 'user')}${inp('obBirth', 'Geburtsdatum', 'cal')}${info('Du musst mindestens 18 Jahre alt sein und einen gültigen Führerschein besitzen.', { cls: 'soft-b' })}`; ok = f.obFirst && f.obLast && /^\d\d\.\d\d\.\d{4}$/.test(f.obBirth); }
  if (st === 2) { b += `<h1 class="wt">Ausweis hochladen</h1><p class="wsub">${p.resubmit ? 'Achte auf gutes Licht und keine Spiegelungen.' : 'Vorder- und Rückseite deines Ausweises.'}</p><div class="ptiles">${['Vorderseite', 'Rückseite'].map((l, i) => `<button class="ptile${f.obId.includes(i) ? ' done' : ''}" data-a="ob-id" data-i="${i}">${f.obId.includes(i) ? `${ic('id', 44, 'blue')}<span class="pcheck">${icFill('ok', 26, 'green')}</span>` : ic('camera', 40, 'blue')}<span>${f.obId.includes(i) ? 'Aufgenommen' : 'Foto aufnehmen'}</span><b>${l}</b></button>`).join('')}</div>`; ok = f.obId.length === 2; }
  if (st === 3) { b += `<h1 class="wt">Live-Selfie</h1><p class="wsub">Wir gleichen dein Gesicht mit dem Ausweisfoto ab.</p><div class="selfie${f.obSelfie ? ' done' : ''}"><div class="oval"></div>${f.obSelfie ? `<span class="pcheck big">${icFill('ok', 48, 'green')}</span>` : ''}</div>${f.obSelfie ? '' : btn('Selfie aufnehmen', 'ob-selfie')}`; ok = f.obSelfie; }
  if (st === 4) { b += `<h1 class="wt">Fahrzeug</h1><p class="wsub">Damit Kunden wissen, was du transportieren kannst.</p>
    <label class="field sel"><span class="field-i">${ic('car', 24)}</span><span class="field-b"><span class="field-l">Fahrzeugtyp</span><select data-f="obType">${['Kleinwagen', 'Kombi', 'Van', 'Transporter'].map(t => `<option${f.obType === t ? ' selected' : ''}>${t}</option>`).join('')}</select></span>${ic('down', 22, 'field-c')}</label>
    ${inp('obPlate', 'Kennzeichen', 'id')}${inp('obArea', 'Ladefläche', 'expand')}`; ok = f.obPlate && f.obPlate.length >= 5; }
  return { head: headSub(p.resubmit ? 'Unterlagen einreichen' : 'Fahrer werden', { sub: `Schritt ${st} von 4`, backA: 'ob-back' }), body: b, tabs: false, foot: btn(st < 4 ? 'Weiter' : 'Zur Prüfung einreichen', 'ob-next', { disabled: !ok, arrow: st < 4 }) };
};
SCREENS['d.selfie'] = () => {
  const b = `<h1 class="wt">Live-Selfie</h1><p class="wsub">Halte dein Gesicht in den Rahmen und schau in die Kamera.</p><div class="selfie"><div class="oval"></div></div>
    ${btn('Selfie aufnehmen', 'take-selfie')}${info('Das Selfie wird nur zur Prüfung deiner Identität verwendet und danach gelöscht.', { tone: 'grey', cls: 'soft-b' })}`;
  return { head: headSub('Live-Selfie'), body: b, tabs: false };
};
