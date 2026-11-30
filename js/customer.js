/* BringMove – Kunden-Ansicht */
const SCREENS = {};
const first = () => S.customer.first;

function greet() {
  return `<section class="greet"><h1>Hallo, ${first()}!</h1><h2>Was möchtest du heute transportieren lassen?</h2>
    <p>Geprüfte Fahrer aus Darmstadt bringen deine Sachen zu dir.</p></section>`;
}
function heroCard() {
  return `<section class="card hero"><img class="hero-img" src="${IMG('hero')}" alt="Grauer Sessel">
    <div class="pad"><h3 class="h3">Neuen Transport anfragen</h3><p class="muted">Dein Gegenstand soll abgeholt werden?</p>
    ${btn('Transport anfragen', 'new-request')}<p class="center small mt">Unverbindlich anfragen und<br>Fahrerangebote vergleichen.</p></div></section>`;
}
function compactNew(withImg) {
  if (withImg) return `<section class="card newmini"><img src="${IMG('sesselbig')}" alt=""><div><h4>Neuen Transport anfragen</h4><p>Dein Gegenstand soll abgeholt werden?</p>${btn('Transport anfragen', 'new-request', { cls: 'sm' })}</div></section>`;
  return `<section class="card pad center"><h4 class="h4">Neuen Transport anfragen</h4><p class="muted sm-t">Dein Gegenstand soll abgeholt werden?</p>${btn('Transport anfragen', 'new-request', { cls: 'mt-s' })}</section>`;
}
function howItWorks(collapsible = true) {
  const open = !collapsible || S.customer.howOpen;
  return `<section class="soft how${open ? ' open' : ''}">
    <button class="how-h" data-a="${collapsible ? 'toggle-how' : 'noop'}">${icFill('info', 22, 'blue')}<span>So funktioniert BringMove</span>${collapsible ? ic(open ? 'up' : 'down', 20) : ''}</button>
    ${open ? numSteps(['Fahrer machen<br>Angebote', 'Du<br>vergleichst', 'Du<br>entscheidest'], 2, true) : ''}</section>`;
}
function protectInfo() {
  if (S.customer.infoDismissed) return '';
  return `<button class="info soft-b tap" data-a="modal-protect">${icFill('info', 24, 'blue')}<div class="b">So schützt BringMove<br>deine Übergabe</div><span class="iconbtn sm" data-a="dismiss-info" aria-label="Schließen">${ic('x', 22)}</span></button>`;
}
function pastPreview() {
  const past = myPastOrders();
  if (!past.length) return '';
  return `<div class="sec-h"><h3>Vergangene Aufträge</h3><button class="link" data-a="go" data-screen="c.past">Alle anzeigen ${ic('right', 14)}</button></div>${pastCard(past[0])}`;
}
function pastCard(o, again = false) {
  const d = o.driver ? DRIVERS[o.driver] : null;
  const st = o.status === 'delivered' ? chip('Abgeschlossen', 'green') : chip('Storniert', 'grey');
  const caseOpen = S.cases.some(c => c.orderId === o.id && c.step < 4);
  return `<article class="card past" data-a="go" data-screen="c.order" data-p-id="${o.id}">${thumb(o.img, 'lg')}
    <div class="past-b"><h4>${esc(o.title)}</h4>
      <div class="ln">${ic('cal', 16)}${dmy(o.deliveredAt || o.win.date)}</div>
      <div class="ln">${ic('route', 16)}<span>${esc(o.pickup.district)} →<br>${esc(o.drop.district)}</span></div>
      ${d ? `<div class="ln">${ic('users', 16)}${d.name}</div>` : ''}
      <div class="chips">${st}${caseOpen ? chip('Problem/Klärung', 'orange', true) : ''}</div>
      ${o.rating?.customer ? `<div class="ln">${stars(o.rating.customer, 17)}</div>` : ''}
      ${again ? `<button class="link sm-l" data-a="request-again" data-id="${o.id}">Ähnlichen Transport erneut anfragen</button>` : ''}
    </div></article>`;
}
function requestCard(o) {
  const n = pendingOffers(o).length;
  return `<article class="card req" data-a="go" data-screen="${n ? 'c.offers' : 'c.order'}" data-p-id="${o.id}">${thumb(o.img, 'lg')}
    <div class="req-b">${n ? chip('Angebote eingegangen', 'green', true) : chip('Warte auf Angebote', 'blue', true)}
      <h4>${esc(o.title)}</h4><div class="ln">${ic('clock', 17)}Anfrage ${ago(o.createdAt)}</div>
      <div class="ln">${ic('users', 17)}${n} Fahrerangebot${n === 1 ? '' : 'e'} ${n ? 'erhalten' : 'bisher'}</div></div>
      ${ic('right', 20, 'chev')}</article>`;
}

SCREENS['c.home'] = () => {
  if (S.customer.auth !== 'user') return guestHome();
  let b = greet();
  const o = myActiveOrder();
  const ur = unratedDelivered();
  if (!S.customer.regDone) {
    b += `<section class="soft pad center reg">${icFill('info', 26, 'blue')}<h3 class="h4">Registrierung abschließen</h3>
      <p>Bestätige noch deine Identität,<br>damit du Transporte anfragen kannst.</p>${numSteps(['', '', ''], S.customer.regStep - 1)}
      <p class="small">${S.customer.regStep} von 3 Schritten erledigt</p>${btn('Jetzt abschließen', 'go', { data: { screen: 'c.verify' } })}</section>
      <section class="card pad newtruck">${ic('truck', 34, 'blue')}<div><h4>Neuen Transport anfragen</h4><p>Dein Gegenstand soll abgeholt werden?</p></div>${btn('Transport anfragen', 'new-request', { cls: 'full' })}</section>
      ${howItWorks(false)}`;
    return { head: headMain('customer'), body: b };
  }
  if (o && o.delay?.status === 'pending') b += delayTask(o);
  if (o) {
    const d = o.driver ? DRIVERS[o.driver] : null;
    const pend = pendingOffers(o);
    if (o.status === 'open' && o.reopened) {
      const best = pend.slice().sort((a, b) => a.price - b.price)[0];
      b += task({ title: 'Fahrer hat storniert –<br>deine Anfrage ist wieder offen', text: pend.length ? `Für deinen ${esc(o.title.toLowerCase().startsWith('grauer') ? 'grauen Sessel' : o.title)} ist noch ${pend.length} gültiges Angebot verfügbar: ${money(best.price)}.` : 'Fahrer in deiner Nähe wurden erneut informiert. Neue Angebote erscheinen hier.',
        btn: pend.length ? btn('Angebote vergleichen', 'go', { data: { screen: 'c.offers', 'p-id': o.id } }) : '', link: `<button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>` });
      b += `<article class="card req" data-a="go" data-screen="c.order" data-p-id="${o.id}">${thumb(o.img, 'lg')}<div class="req-b"><h4>${esc(o.title)}</h4>${chip('Wieder offen', 'blue-t', true)}${routeLine(o)}</div></article>`;
    } else if (o.status === 'open' && pend.length) {
      b += task({ icon: 'alert', title: 'Vergleiche deine<br>Fahrerangebote', text: `Für deinen ${o.title === 'Grauer Sessel' ? 'grauen Sessel' : esc(o.title)} ${pend.length === 1 ? 'ist 1 Angebot' : `sind ${pend.length} Angebote`} eingegangen.`, btn: btn('Angebote vergleichen', 'go', { data: { screen: 'c.offers', 'p-id': o.id } }) });
      b += compactNew(true) + `<p class="center small">Unverbindlich anfragen und<br>Fahrerangebote vergleichen.</p>`;
    } else if (o.status === 'open') {
      b += compactNew(false) + requestCard(o) + howItWorks(true);
    } else if (o.status === 'confirmed') {
      b += `<section class="card pad confirm">${chip('Auftrag bestätigt', 'green big')}
        <div class="drv">${thumb(o.img, 'xl')}<div><h3>${d.name}</h3><div class="rate">${stars(d.rating, 17)} <span>${rating(d.rating)}</span></div><div class="price">${money(o.price)}</div></div></div>
        <hr><div class="ln lg">${ic('clock', 24)}<div><b>Abholzeitfenster</b><br>${winLabel(o)}</div></div>
        <div class="ln lg">${ic('pin', 24)}<div>${esc(o.pickup.district)} →<br>${esc(o.drop.district)}</div></div>
        ${btn('Auftrag ansehen', 'go', { data: { screen: 'c.order', 'p-id': o.id } })}
        <button class="link center-b" data-a="open-chat" data-id="${o.id}">${ic('chat', 20)} Nachricht an ${d.name.split(' ')[0]}</button></section>`;
    } else if (o.status === 'at_pickup') {
      b += `<section class="card pad">${statusSteps(['Bestätigt', 'Abholung', 'Unterwegs', 'Zustellung'], 1)}</section>
        <section class="soft pad drvhere">${ic('car', 30, 'navy')}<div><h3>${d.name} ist am Abholort</h3><p>Der Verkäufer bestätigt die Abholung mit seinem Code, ${d.name.split(' ')[0]} macht Pflichtfotos.</p></div></section>
        <article class="card req" data-a="go" data-screen="c.order" data-p-id="${o.id}">${thumb(o.img, 'lg')}<div class="req-b"><h4>${esc(o.title)}</h4><p class="routep">${esc(o.pickup.district)} →<br>${esc(o.drop.district)}</p><div class="price sm">${money(o.price)}</div></div></article>`;
    } else if (o.status === 'in_transit') {
      const prog = Math.min(0.95, 0.15 + (Date.now() - o.inTransitAt) / (18 * MIN) * 0.8);
      b += `<section class="card transit"><div class="transit-h">${ic('truck', 34, 'blue')}<h3>Lieferung unterwegs</h3></div>
        <p class="center">Ankunft voraussichtlich</p><div class="eta">${hm(pickupEta(o))} Uhr</div>
        <div class="mapbox" data-a="go" data-screen="c.track" data-p-id="${o.id}">${mapSVG({ progress: prog })}</div>
        <div class="pad-s">${btn('Live-Standort anzeigen', 'go', { data: { screen: 'c.track', 'p-id': o.id } })}</div></section>`;
    } else if (o.status === 'at_dropoff') {
      b += protectInfo() + task({ title: 'Übergabe bestätigen', text: `${d.name} ist am Lieferort.`, extra: '<div class="dots6"><i></i><i></i><i></i><i></i><i></i><i></i></div>',
        btn: btn('Code anzeigen', 'go', { data: { screen: 'c.code', 'p-id': o.id } }),
        link: `${info('Zeige den Code erst, wenn du deinen Gegenstand geprüft hast.', { cls: 'plain sm' })}<button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>` });
      b += pastPreview();
    }
  } else if (ur) {
    b += task({ icon: 'task', title: `Wie war dein Transport<br>mit ${DRIVERS[ur.driver].name}?`, text: `${esc(ur.title)} wurde zugestellt. Deine Bewertung hilft anderen Kunden.`, btn: btn('Jetzt bewerten', 'go', { data: { screen: 'c.rate', 'p-id': ur.id } }) });
    b += compactNew(false) + pastPreview();
  } else {
    b += heroCard();
    if (!myPastOrders().length) b += `<section class="soft pad center">${ic('box', 44, 'navy-l')}<h3 class="h4">Noch keine aktiven Aufträge</h3><p class="muted">Sobald du einen Transport anfragst,<br>siehst du ihn hier.</p></section>`;
    else b += protectInfo() + pastPreview();
  }
  return { head: headMain('customer'), body: b };
};

function guestHome() {
  const d = S.customer.guestDraft;
  let b = `<section class="greet"><h1>Willkommen bei<br>BringMove!</h1><p class="ink">Dein Gegenstand. Ein Fahrer aus Darmstadt.<br>Fahrer machen dir Angebote, du wählst aus.</p></section>`;
  if (d) {
    b += `<section class="card saved"><div class="saved-h">${icFill('ok', 24)}Deine Anfrage ist gespeichert</div>
      <div class="drv pad-x">${thumb(d.photos?.[0] || imgFor(d), 'xl')}<div><h3>${esc(d.title)}</h3><p>${esc(DISTRICTS[d.pZip] || 'Darmstadt')} →<br>${esc(DISTRICTS[d.dZip] || 'Darmstadt')}</p></div></div>
      <p class="center ink pad-x">Zum Veröffentlichen melde dich an.<br>Deine Angaben bleiben erhalten.</p>
      <div class="pad-s">${btn('Anmelden und veröffentlichen', 'go', { data: { screen: 's.login', 'p-publish': '1' } })}</div></section>
      <button class="link center-b" data-a="edit-draft">Anfrage weiter bearbeiten</button>`;
  } else b += heroCard();
  b += howItWorks(false);
  return { head: headMain('customer'), body: b };
}

function delayTask(o) {
  const d = DRIVERS[o.driver];
  return task({ icon: 'clock', kicker: 'Deine nächste Aufgabe', title: `${d.name} verspätet sich`, text: `Neue Ankunftszeit: <b>${o.delay.time} Uhr</b> statt ${o.win.slot} Uhr${o.delay.reason ? `<br>Grund: ${esc(o.delay.reason)}` : ''}`,
    btn: btn('Antworten', 'go', { data: { screen: 'c.delay', 'p-id': o.id } }) });
}

/* ---------- Transport anfragen (4 Schritte) ---------- */
function defaultReq() {
  const slots = availableSlots('Heute');
  return { title: 'Grauer Sessel', cat: 'Möbel', size: 'M', value: '65', photos: ['sessel2', 'detail'],
    pStreet: 'Heidelberger Straße 12', pZip: '64285', seller: 'Familie Schneider', sellerPhone: '0151 23456789',
    dStreet: 'Frankfurter Landstraße 88', dZip: '64291', notes: '', day: slots.length ? 'Heute' : 'Morgen', slot: (slots[0] || '10:00–12:00') };
}
function availableSlots(day) {
  if (day !== 'Heute') return SLOTS;
  const h = new Date().getHours();
  return SLOTS.filter(s => parseInt(s.slice(6, 8), 10) - 1 > h);
}
function reqErrors(r, step) {
  const e = {};
  if (step === 1) {
    if (!r.title || r.title.trim().length < 3) e.title = 'Bitte gib eine Bezeichnung ein.';
    else if (PROHIBITED.test(r.title)) e.title = 'Dieser Gegenstand darf nicht transportiert werden.';
    const v = Number(String(r.value).replace(',', '.'));
    if (!r.value || isNaN(v) || v <= 0) e.value = 'Bitte gib den Warenwert an.';
    else if (v > 100) e.value = 'Aktuell sind nur Gegenstände bis 100 € Warenwert möglich.';
  }
  if (step === 2) {
    if (!/\d/.test(r.pStreet || '') || r.pStreet.trim().length < 5) e.pStreet = 'Bitte Straße und Hausnummer angeben.';
    if (!DISTRICTS[r.pZip]) e.pZip = /^\d{5}$/.test(r.pZip || '') ? 'Diese PLZ liegt außerhalb des Servicegebiets.' : 'Bitte gültige PLZ angeben.';
    if ((r.seller || '').trim().length < 2) e.seller = 'Bitte gib den Namen des Verkäufers an.';
    if ((r.sellerPhone || '').replace(/\D/g, '').length < 9) e.sellerPhone = 'Bitte gültige Handynummer angeben.';
  }
  if (step === 3) {
    if (!/\d/.test(r.dStreet || '') || r.dStreet.trim().length < 5) e.dStreet = 'Bitte Straße und Hausnummer angeben.';
    if (!DISTRICTS[r.dZip]) e.dZip = /^\d{5}$/.test(r.dZip || '') ? 'Diese PLZ liegt außerhalb des Servicegebiets.' : 'Bitte gültige PLZ angeben.';
    if (!availableSlots(r.day).includes(r.slot)) e.slot = 'Bitte wähle ein Zeitfenster.';
  }
  return e;
}
function field(key, label, icon, o = {}) {
  const r = S.form.req; const err = S.form.showErr ? reqErrors(r, S.form.step)[key] : null;
  const input = o.options
    ? `<select data-f="req.${key}" id="f-${key}">${o.options.map(([v, l]) => `<option value="${esc(v)}"${String(r[key]) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
    : `<input data-f="req.${key}" id="f-${key}" value="${esc(r[key])}" ${o.type ? `type="${o.type}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} placeholder="${esc(o.ph || '')}" autocomplete="off">`;
  return `<label class="field${err ? ' err' : ''}${o.options ? ' sel' : ''}" for="f-${key}">${icon ? `<span class="field-i">${ic(icon, 26)}</span>` : ''}
    <span class="field-b"><span class="field-l">${label}</span>${input}</span>${o.options ? ic('down', 22, 'field-c') : o.suffix ? `<span class="suffix">${o.suffix}</span>` : ''}</label>
    ${err ? `<p class="ferr">${err}</p>` : ''}`;
}

SCREENS['c.new'] = p => {
  if (!S.form.req) S.form.req = defaultReq();
  const step = S.form.step = p.step || 1; const r = S.form.req;
  const titles = ['Gegenstand', 'Abholung', 'Lieferung & Zeit', 'Übersicht'];
  const stepper = `<div class="wsteps">${[1, 2, 3, 4].map(i => `<span class="ws${i < step ? ' done' : i === step ? ' cur' : ''}">${i < step ? ic('check', 18) : i}</span>`).join('<i></i>')}</div>`;
  let b = stepper;
  if (step === 1) {
    b += `<h1 class="wt">Gegenstand</h1><p class="wsub">Was möchtest du versenden?</p>
      ${field('title', 'Bezeichnung', 'box', { ph: 'z. B. Grauer Sessel' })}
      ${field('cat', 'Kategorie', 'grid', { options: CATEGORIES.map(c => [c, c]) })}
      ${field('size', 'Größe (ca.)', 'expand', { options: Object.entries(SIZES).map(([k, v]) => [k, v.label]) })}
      ${field('value', 'Warenwert <span class="lite">(bis 100 €)</span>', 'euro', { mode: 'decimal', suffix: '€' })}
      <div class="sec-h sm"><h3>Fotos (optional, aber hilfreich)</h3><button class="iconbtn sm blue" data-a="modal-photos">${ic('info', 20)}</button></div>
      <div class="photos">${(r.photos || []).map((ph, i) => `<div class="ph"><img src="${IMG(ph)}" alt=""><button class="ph-x" data-a="rm-photo" data-i="${i}" aria-label="Foto entfernen">${ic('x', 14)}</button></div>`).join('')}
        ${(r.photos || []).length < 3 ? `<button class="ph add" data-a="add-photo">${ic('camera', 24, 'blue')}<span>Fotos<br>hinzufügen</span></button>` : ''}</div>
      ${info('Kleinteile ohne Maße sind erlaubt.<br>Nicht erlaubt: Gefahrstoffe, Tiere, Lebensmittel, Waffen.', { cls: 'soft-b' })}`;
  } else if (step === 2) {
    const saved = S.customer.addresses[0];
    b += `<h1 class="wt">Abholung</h1><p class="wsub">Wo holt der Fahrer den Gegenstand ab?</p>
      ${saved ? `<button class="chipbtn" data-a="use-saved">${icFill('pin', 16, 'blue')} ${esc(saved.street)} verwenden</button>` : ''}
      ${field('pStreet', 'Straße und Hausnummer', 'pin', { ph: 'z. B. Heidelberger Straße 12' })}
      ${field('pZip', 'PLZ', null, { mode: 'numeric', ph: '64285' })}
      ${DISTRICTS[r.pZip] ? `<p class="hint">${ic('check', 16)} ${DISTRICTS[r.pZip]} – im Servicegebiet</p>` : ''}
      <div class="sec-h sm"><h3>Verkäufer</h3></div>
      ${field('seller', 'Name des Verkäufers', 'user')}
      ${field('sellerPhone', 'Handynummer des Verkäufers', 'phone', { type: 'tel', mode: 'tel' })}
      ${info('Der Verkäufer erhält per SMS einen 6-stelligen Abholcode. Erst damit kann der Fahrer die Abholung bestätigen.', { cls: 'soft-b' })}`;
  } else if (step === 3) {
    const av = availableSlots(r.day);
    b += `<h1 class="wt">Lieferung & Zeit</h1><p class="wsub">Wohin soll der Gegenstand gebracht werden?</p>
      ${field('dStreet', 'Straße und Hausnummer', 'flag', { ph: 'z. B. Frankfurter Landstraße 88' })}
      ${field('dZip', 'PLZ', null, { mode: 'numeric', ph: '64291' })}
      ${DISTRICTS[r.dZip] ? `<p class="hint">${ic('check', 16)} ${DISTRICTS[r.dZip]} – im Servicegebiet</p>` : ''}
      ${field('notes', 'Hinweise für den Fahrer (optional)', 'doc', { ph: 'z. B. 2. OG, kein Aufzug' })}
      <div class="sec-h sm"><h3>Abholzeitfenster</h3></div>
      <div class="seg">${['Heute', 'Morgen', 'Übermorgen'].map(d => `<button class="${r.day === d ? 'on' : ''}" data-a="set-req" data-k="day" data-v="${d}">${d}</button>`).join('')}</div>
      <div class="slots">${SLOTS.map(s => `<button class="slot${r.slot === s ? ' on' : ''}" data-a="set-req" data-k="slot" data-v="${s}" ${av.includes(s) ? '' : 'disabled'}>${s}</button>`).join('')}</div>
      ${S.form.showErr && reqErrors(r, 3).slot ? `<p class="ferr">${reqErrors(r, 3).slot}</p>` : ''}`;
  } else {
    const rowE = (icon, l, v, st) => `<button class="sumrow" data-a="go-step" data-step="${st}">${ic(icon, 24, 'navy')}<span><b>${l}</b><br>${v}</span><span class="link">Ändern</span></button>`;
    b += `<h1 class="wt">Übersicht</h1><p class="wsub">Prüfe deine Anfrage.</p>
      ${rowE('box', 'Gegenstand', `${esc(r.title)} · ${esc(r.cat)}`, 1)}
      ${rowE('expand', 'Größe', `${SIZES[r.size].short} · Warenwert ${money(String(r.value).replace(',', '.'))}`, 1)}
      ${rowE('pin', 'Abholung', `${esc(r.pStreet)}, ${esc(DISTRICTS[r.pZip] || '')}`, 2)}
      ${rowE('flag', 'Lieferung', `${esc(r.dStreet)}, ${esc(DISTRICTS[r.dZip] || '')}`, 3)}
      ${rowE('clock', 'Abholzeitfenster', `${r.day}, ${r.slot} Uhr`, 3)}
      ${S.form.netErr ? `<section class="soft pad neterr">${ic('wifiOff', 40, 'navy')}<div><h3>Verbindung unterbrochen</h3><p>Deine Eingaben bleiben gespeichert. Bitte versuche es erneut.</p></div></section>` :
        info('Fahrer sehen vorerst nur den Stadtteil. Die genaue Adresse wird erst nach deiner Bestätigung freigegeben.', { cls: 'soft-b' })}`;
  }
  const guest = S.customer.auth !== 'user';
  const label = step < 4 ? 'Weiter' : S.form.netErr ? 'Erneut versuchen' : guest ? 'Anmelden und veröffentlichen' : 'Anfrage veröffentlichen';
  return {
    head: headSub('Transport anfragen', { sub: `Schritt ${step} von 4`, backA: 'wiz-back', right: `<button class="iconbtn" data-a="wiz-close" aria-label="Abbrechen">${ic('home', 24)}</button>` }),
    body: b, tabs: false, foot: btn(label, 'wiz-next', { arrow: step < 4 && !S.form.netErr }), cls: 'wiz',
  };
};

/* ---------- Angebote vergleichen ---------- */
SCREENS['c.offers'] = p => {
  const o = order(p.id); if (!o) return SCREENS['c.home']();
  const offers = pendingOffers(o).slice().sort((a, b) => a.price - b.price);
  let b = `<article class="card req">${thumb(o.img, 'lg')}<div class="req-b"><h4>${esc(o.title)}</h4><p class="routep">${esc(o.pickup.district)} →<br>${esc(o.drop.district)}</p><div class="ln">${ic('clock', 16)}${winLabel(o)}</div></div></article>`;
  if (o.status !== 'open') b += info('Für diese Anfrage wurde bereits ein Angebot angenommen.', { cls: 'soft-b' });
  else if (!offers.length) b += empty(ic('users', 44, 'navy-l'), 'Noch keine Angebote', 'Fahrer in deiner Nähe wurden informiert.<br>Neue Angebote erscheinen hier.');
  else {
    b += `<div class="sec-h"><h3>${offers.length} Angebot${offers.length > 1 ? 'e' : ''}</h3><span class="small">Günstigstes zuerst</span></div>`;
    b += offers.map((f, i) => { const d = DRIVERS[f.driver]; return `<article class="card offer">
      <div class="offer-h"><span class="av">${d.name.split(' ').map(x => x[0]).join('')}</span><div class="offer-n"><h4>${d.name}</h4>
      <button class="rate tap" data-a="go" data-screen="s.reviews" data-p-driver="${d.id}">${stars(d.rating, 15)} <span>${rating(d.rating)} · ${d.rides} Fahrten</span></button>
      <span class="small">${ic('car', 15)} ${d.vehicle}${i === 0 && offers.length > 1 ? ' · <b class="green-t">Günstigstes Angebot</b>' : ''}</span></div>
      <div class="offer-p">${money(f.price)}</div></div>
      ${btn('Angebot annehmen', 'accept-offer', { data: { id: o.id, offer: f.id } })}</article>`; }).join('');
    b += info('Andere Angebote werden automatisch abgelehnt. Der Preis ist ein Festpreis inkl. Abholung und Lieferung.', { cls: 'soft-b' });
  }
  if (['open'].includes(o.status)) b += `<button class="link center-b red-t" data-a="cancel-order" data-id="${o.id}">Anfrage zurückziehen</button>`;
  return { head: headSub('Fahrerangebote'), body: b };
};

/* ---------- Auftrag ansehen ---------- */
SCREENS['c.order'] = p => {
  const o = order(p.id); if (!o) return SCREENS['c.home']();
  const d = o.driver ? DRIVERS[o.driver] : null;
  const idx = { confirmed: 1, at_pickup: 1, in_transit: 2, at_dropoff: 3, delivered: 4 }[o.status];
  let b = '';
  if (o.delay?.status === 'pending') b += delayTask(o);
  if (idx != null) b += `<section class="card pad">${statusSteps(['Bestätigt', 'Abholung', 'Unterwegs', 'Zustellung'], idx)}</section>`;
  if (o.status === 'open') b += `<section class="soft pad">${chip(o.reopened ? 'Wieder offen' : 'Warte auf Angebote', 'blue-t', true)}<p class="mt-s">${pendingOffers(o).length} Fahrerangebot(e) · veröffentlicht ${ago(o.createdAt)}</p>${pendingOffers(o).length ? btn('Angebote vergleichen', 'go', { data: { screen: 'c.offers', 'p-id': o.id }, cls: 'mt-s' }) : ''}</section>`;
  if (o.status === 'cancelled') b += info(`Dieser Auftrag wurde ${o.cancelledBy === 'customer' ? 'von dir' : ''} storniert.`, { tone: 'grey', cls: 'soft-b' });
  b += `<article class="card req">${thumb(o.img, 'lg')}<div class="req-b"><h4>${esc(o.title)}</h4><p class="small">${esc(o.cat)} · Größe ${o.size} · Warenwert ${money(o.value)}</p>${o.price ? `<div class="price sm">${money(o.price)}</div>` : ''}</div></article>`;
  if (d) b += `<section class="card pad drvcard"><span class="av">${d.name.split(' ').map(x => x[0]).join('')}</span><div><h4>${d.name}</h4><div class="rate">${stars(d.rating, 14)} <span>${rating(d.rating)}</span></div><span class="small">${d.vehicle}${d.id === 'jonas' ? ' · ' + S.driver.vehicle.plate : ''}</span></div>
    ${RIDE.includes(o.status) ? `<button class="iconbtn circle" data-a="open-chat" data-id="${o.id}" aria-label="Nachricht">${ic('chat', 22)}</button>` : ''}</section>`;
  b += `<section class="card list">${row('clock', 'Zeitfenster', winLabel(o).replace(', ', '<br>'))}${row('pin', 'Abholung', `${esc(o.pickup.street)}<br>${esc(o.pickup.district)}`)}${row('flag', 'Lieferung', `${esc(o.drop.street)}<br>${esc(o.drop.district)}`)}${o.notes ? row('doc', 'Hinweise', esc(o.notes)) : ''}</section>`;
  if (['confirmed', 'at_pickup'].includes(o.status)) b += `<section class="card pad"><h4 class="h5">Abholcode für den Verkäufer</h4>${codeShow(o.pickupCode)}<p class="small">Per SMS an ${esc(o.pickup.seller || 'den Verkäufer')} gesendet. ${d.name.split(' ')[0]} braucht ihn bei der Abholung.</p></section>`;
  if (RIDE.includes(o.status)) b += o.status === 'at_dropoff' ? `<section class="card pad"><h4 class="h5">Dein Übergabecode</h4>${btn('Code anzeigen', 'go', { data: { screen: 'c.code', 'p-id': o.id } })}</section>`
    : `<section class="card pad lockrow">${ic('lock', 22, 'muted')}<div><h4 class="h5">Dein Übergabecode</h4><p class="small">Wird freigegeben, sobald ${d.name.split(' ')[0]} am Lieferort ist.</p></div></section>`;
  if (o.status === 'in_transit') b += btn('Live-Standort anzeigen', 'go', { data: { screen: 'c.track', 'p-id': o.id } });
  if (o.history?.length) b += `<div class="sec-h"><h3>Verlauf</h3></div><section class="card pad timeline">${o.history.slice().reverse().map(h => `<div class="tl"><i></i><div><b>${dmy(h.at)}, ${hm(h.at)}</b><br>${esc(h.text)}</div></div>`).join('')}</section>`;
  if (o.status === 'delivered' && o.rating?.customer == null) b += btn('Fahrer bewerten', 'go', { data: { screen: 'c.rate', 'p-id': o.id } });
  b += `<button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>`;
  if (o.status === 'confirmed') b += `<button class="link center-b red-t" data-a="cancel-order" data-id="${o.id}">Auftrag stornieren</button>`;
  if (['delivered', 'cancelled'].includes(o.status)) b += btn('Ähnlichen Transport erneut anfragen', 'request-again', { kind: 'outline', data: { id: o.id } });
  return { head: headSub('Auftrag'), body: b };
};

/* ---------- Übergabe-Code ---------- */
SCREENS['c.code'] = p => {
  const o = order(p.id); if (!o) return SCREENS['c.home']();
  const d = DRIVERS[o.driver];
  if (o.status === 'delivered') return { head: headSub('Übergabe bestätigt'), body: `<div class="success">${icFill('ok', 72, 'green')}<h2>Übergabe abgeschlossen</h2><p>${esc(o.title)} wurde um ${hm(o.deliveredAt)} Uhr zugestellt.</p></div>
      ${o.rating?.customer == null ? btn(`${d.name} bewerten`, 'go', { data: { screen: 'c.rate', 'p-id': o.id } }) : ''}${btn('Zur Startseite', 'tab', { kind: 'link', data: { tab: 'home' } })}` };
  if (o.status !== 'at_dropoff') return { head: headSub('Übergabe'), body: info(`Der Code wird freigegeben, sobald ${d.name} am Lieferort ist.`, { cls: 'soft-b' }) };
  const f = S.form;
  let b;
  if (!o.codeShown) {
    b = `<section class="soft pad center">${icFill('alert', 40, 'orange')}<h3 class="h4">Erst prüfen, dann Code zeigen</h3><p>Mit dem Code bestätigst du, dass du deinen Gegenstand vollständig und unbeschädigt erhalten hast.</p></section>
      <label class="check"><input type="checkbox" data-f="chk1" ${f.chk1 ? 'checked' : ''}><span>Der Gegenstand ist vollständig.</span></label>
      <label class="check"><input type="checkbox" data-f="chk2" ${f.chk2 ? 'checked' : ''}><span>Ich habe keine Schäden festgestellt.</span></label>
      ${btn('Code anzeigen', 'reveal-code', { data: { id: o.id }, req: 'chk', disabled: !(f.chk1 && f.chk2) })}
      <button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>`;
  } else {
    b = `<p class="center ink mt">Nenne ${d.name} diesen Code:</p>${codeShow(o.deliveryCode)}
      <div class="waiting"><span class="spin"></span>Warte auf Bestätigung durch ${d.name.split(' ')[0]} …</div>
      ${info('Mit der Eingabe des Codes ist die Übergabe abgeschlossen. Gib den Code nicht vorab weiter.', { cls: 'soft-b' })}
      <button class="link center-b" data-a="problem" data-id="${o.id}">Problem melden</button>`;
  }
  return { head: headSub('Übergabe bestätigen'), body: b };
};

/* ---------- Live-Standort ---------- */
SCREENS['c.track'] = p => {
  const o = order(p.id); if (!o) return SCREENS['c.home']();
  const d = DRIVERS[o.driver];
  const prog = o.status === 'in_transit' ? Math.min(0.95, 0.15 + (Date.now() - o.inTransitAt) / (18 * MIN) * 0.8) : o.status === 'at_dropoff' || o.status === 'delivered' ? 1 : 0;
  const b = `<div class="mapfull">${mapSVG({ progress: prog })}</div>
    <section class="card pad sheet-card"><div class="transit-h">${ic('truck', 28, 'blue')}<div><span class="small">Ankunft voraussichtlich</span><div class="eta sm">${o.status === 'in_transit' ? hm(pickupEta(o)) + ' Uhr' : o.status === 'at_dropoff' ? 'Am Lieferort' : '–'}</div></div></div>
    <hr><div class="drvcard"><span class="av">${d.name.split(' ').map(x => x[0]).join('')}</span><div><h4>${d.name}</h4><span class="small">${d.vehicle}${d.id === 'jonas' ? ' · ' + S.driver.vehicle.plate : ''}</span></div>
    <button class="iconbtn circle" data-a="open-chat" data-id="${o.id}" aria-label="Nachricht">${ic('chat', 22)}</button></div>
    <p class="small mt-s">${ic('route', 14)} ${esc(o.pickup.district)} → ${esc(o.drop.district)}</p></section>`;
  return { head: headSub('Live-Standort'), body: b, cls: 'track' };
};

/* ---------- Verspätung beantworten ---------- */
SCREENS['c.delay'] = p => {
  const o = order(p.id); if (!o?.delay) return SCREENS['c.home']();
  const d = DRIVERS[o.driver];
  const done = o.delay.status !== 'pending';
  const b = `<article class="card req">${thumb(o.img, 'lg')}<div class="req-b"><h4>${esc(o.title)}</h4><p class="ink">${d.name}</p></div></article>
    <section class="task">${''}<div class="task-k">${ic('clock', 30, 'orange')}<h3 class="task-t m0">${d.name} verspätet sich</h3></div>
    <p class="task-p">Neue Ankunftszeit:<br><b>${o.delay.time} Uhr</b> statt ${o.win.slotOld || o.win.slot} Uhr${o.delay.reason ? `<br>Grund: ${esc(o.delay.reason)}` : ''}</p></section>
    ${done ? info(o.delay.status === 'accepted' ? 'Du hast die neue Zeit bestätigt.' : 'Du hast die neue Zeit abgelehnt. Es gilt das vereinbarte Zeitfenster.', { cls: 'soft-b' }) :
      `${btn('Neue Zeit bestätigen', 'delay-ok', { data: { id: o.id } })}${btn('Ablehnen und Nachricht schreiben', 'delay-no', { kind: 'outline', data: { id: o.id } })}
      ${info('Bis zu deiner Bestätigung gilt das vereinbarte Zeitfenster.', { tone: 'grey', cls: 'soft-b' })}`}`;
  return { head: headSub('Verspätung'), body: b };
};

/* ---------- Bewerten ---------- */
SCREENS['c.rate'] = p => {
  const o = order(p.id); if (!o) return SCREENS['c.home']();
  const d = DRIVERS[o.driver]; const f = S.form;
  const n = f.stars || 0; const tags = f.tags || [];
  const T = ['Pünktlich', 'Sorgfältig', 'Freundlich', 'Gute Kommunikation'];
  const b = `<div class="center mt"><span class="av xl">${d.name.split(' ').map(x => x[0]).join('')}</span><h2 class="h3 mt-s">Wie war dein Transport mit ${d.name}?</h2><p class="muted">${esc(o.title)} · ${dmy(o.deliveredAt || Date.now())}</p></div>
    <div class="starpick">${[1, 2, 3, 4, 5].map(i => `<button data-a="set-stars" data-n="${i}" class="${i <= n ? 'on' : ''}" aria-label="${i} Sterne">${icFill('star', 40)}</button>`).join('')}</div>
    <div class="tagrow">${T.map(t => `<button class="slot${tags.includes(t) ? ' on' : ''}" data-a="toggle-tag" data-v="${t}">${t}</button>`).join('')}</div>
    <label class="field area"><span class="field-b"><span class="field-l">Kommentar (optional)</span><textarea data-f="comment" rows="3" placeholder="Was lief gut?">${esc(f.comment || '')}</textarea></span></label>
    ${btn('Bewertung abgeben', 'submit-rating', { data: { id: o.id }, disabled: !n, req: 'stars' })}
    ${info('Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.', { cls: 'soft-b' })}`;
  return { head: headSub('Bewerten'), body: b, tabs: false };
};

/* ---------- Aufträge / Vergangene Aufträge ---------- */
function pastList() {
  const f = S.form.filter || 'Alle'; const per = S.form.period || 'Alle Zeiträume';
  let list = myPastOrders();
  if (f === 'Abgeschlossen') list = list.filter(o => o.status === 'delivered');
  if (f === 'Storniert') list = list.filter(o => o.status === 'cancelled');
  if (f === 'Problem/Klärung') list = list.filter(o => S.cases.some(c => c.orderId === o.id));
  if (per === 'Letzte 30 Tage') list = list.filter(o => Date.now() - (o.deliveredAt || o.win.date) < 30 * DAY);
  const filters = `<div class="filters">${['Alle', 'Abgeschlossen', 'Storniert', 'Problem/Klärung'].map(x => `<button class="fchip${f === x ? ' on' : ''}" data-a="set-filter" data-v="${x}">${x}</button>`).join('')}
    <button class="fchip" data-a="cycle-period">${per === 'Alle Zeiträume' ? 'Zeitraum' : per} ${ic('down', 14)}</button></div>`;
  return filters + (list.length ? list.map(o => pastCard(o, true)).join('') : empty(ic('box', 40, 'navy-l'), 'Keine Aufträge', 'Für diesen Filter gibt es keine Aufträge.'));
}
SCREENS['c.past'] = () => ({ head: headSub('Vergangene Aufträge'), body: pastList() });
SCREENS['c.orders'] = () => {
  if (S.customer.auth !== 'user') return { head: `<header class="hd"><div class="hd-title big">Aufträge</div></header>`, body: empty(ic('lock', 40, 'navy-l'), 'Melde dich an', 'Um deine Aufträge zu sehen, melde dich an.', btn('Anmelden', 'go', { data: { screen: 's.login' } })) };
  const act = S.orders.filter(o => o.owner === 'me' && ACTIVE.includes(o.status));
  const label = o => ({ open: pendingOffers(o).length ? `${pendingOffers(o).length} Angebote` : 'Warte auf Angebote', confirmed: 'Bestätigt', at_pickup: 'Abholung', in_transit: 'Unterwegs', at_dropoff: 'Übergabe' }[o.status]);
  let b = '';
  if (act.length) b += `<div class="sec-h"><h3>Aktiv</h3></div>` + act.map(o => `<article class="card req" data-a="go" data-screen="${o.status === 'open' && pendingOffers(o).length ? 'c.offers' : 'c.order'}" data-p-id="${o.id}">${thumb(o.img, 'lg')}<div class="req-b">${chip(label(o), 'blue-t', true)}<h4>${esc(o.title)}</h4>${routeLine(o)}</div>${ic('right', 20, 'chev')}</article>`).join('');
  b += `<div class="sec-h"><h3>Vergangene Aufträge</h3></div>` + pastList();
  return { head: `<header class="hd"><div class="hd-title big">Aufträge</div><div class="hd-r">${bell('customer')}</div></header>`, body: b };
};

/* ---------- Registrierung abschließen ---------- */
SCREENS['c.verify'] = () => {
  const st = S.customer.regStep;
  const item = (done, label, sub) => `<div class="vrow">${done ? icFill('ok', 26, 'green') : icFill('pending', 26, 'muted')}<div><b>${label}</b><br><span class="small">${sub}</span></div></div>`;
  const b = `<h1 class="wt">Registrierung abschließen</h1><p class="wsub">Damit nur echte Personen Transporte anfragen.</p>
    <section class="card pad">${item(true, 'E-Mail bestätigt', S.customer.email)}${item(st >= 2, 'Handynummer bestätigt', S.customer.phone)}${item(st >= 3, 'Identität bestätigt', 'Ausweis oder Reisepass')}</section>
    ${st < 3 ? `<section class="soft pad center">${ic('id', 48, 'blue')}<h3 class="h4">Ausweis fotografieren</h3><p>Vorder- und Rückseite. Deine Daten werden verschlüsselt geprüft.</p>${btn('Ausweis fotografieren', 'verify-id')}</section>` : ''}
    ${info('Wir speichern nur, was für die Sicherheit der Übergabe nötig ist.', { tone: 'grey', cls: 'soft-b' })}`;
  return { head: headSub('Identität bestätigen'), body: b, tabs: false };
};
