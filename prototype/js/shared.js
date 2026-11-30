/* BringMove – gemeinsame Screens (Profil, Hilfe, Chat, Benachrichtigungen, Login) */

/* ---------- Benachrichtigungen ---------- */
SCREENS['s.notifs'] = () => {
  const role = S.role;
  const list = S.notifs.filter(n => n.role === role);
  const item = n => {
    const icon = n.icon?.startsWith('img:') ? thumb(n.icon.slice(4), 'nimg') : `<span class="nicon ${n.tone || ''}">${n.icon === 'info' ? icFill('info', 44, 'slate') : n.icon === 'alert' ? icFill('alert', 30, 'orange') : ic(n.icon === 'box' ? 'box' : n.icon || 'bell', 26)}</span>`;
    return `<button class="notif${n.read ? '' : ' unread'}${n.tone === 'orange' ? ' orange' : ''}" data-a="open-notif" data-id="${n.id}">${icon}
      <div><h4>${esc(n.title)}</h4><p>${esc(n.text)}</p><div class="nfoot"><span class="small">${ago(n.at)}</span>${n.linkLabel ? `<span class="link">${esc(n.linkLabel)}</span>` : ''}</div></div>${n.link ? ic('right', 20, 'chev') : ''}</button>`;
  };
  const unread = list.filter(n => !n.read), read = list.filter(n => n.read);
  let b = '';
  if (unread.length) b += `<div class="nsec">${'<i class="cdot"></i>'}Neu</div>` + unread.map(item).join('');
  if (read.length) b += `<div class="nsec plain">Gelesen</div>` + read.map(item).join('');
  if (!list.length) b += empty(ic('bell', 44, 'navy-l'), 'Keine Benachrichtigungen', 'Hier erscheinen Updates zu deinen Aufträgen.');
  b += `<p class="center small mt">${icFill('info', 16, 'muted')} Gelesene Meldungen bleiben<br>90 Tage sichtbar.</p>`;
  return { head: headSub('Benachrichtigungen', { right: unread.length ? `<button class="link" data-a="read-all">Alle als gelesen</button>` : '' }), body: b, cls: 'flush' };
};

/* ---------- Chat ---------- */
SCREENS['s.chats'] = () => {
  const role = S.role;
  if ((role === 'customer' ? S.customer.auth : S.driver.auth) !== 'user') return { head: `<header class="hd"><div class="hd-title big">Nachrichten</div></header>`, body: empty(ic('msg', 44, 'navy-l'), 'Melde dich an', 'Nachrichten mit Fahrern siehst du nach der Anmeldung.') };
  const list = chatsFor(role);
  const b = list.length ? list.map(c => {
    const o = c.orderId ? order(c.orderId) : null; const last = c.msgs.at(-1);
    const title = c.id === 'c-support' ? 'BringMove Support' : c.roles ? c.title : role === 'customer' ? (o?.driver ? DRIVERS[o.driver].name : c.title) : 'Niklas B.';
    const pic = c.id === 'c-support' ? `<span class="av blue">${ic('headset', 22)}</span>` : o ? thumb(o.img, 'chatimg') : `<span class="av">?</span>`;
    const un = c.unread[role] || 0;
    return `<button class="chatrow${un ? ' unread' : ''}" data-a="go" data-screen="s.chat" data-p-id="${c.id}">${pic}<div><div class="cr-h"><h4>${esc(title)}</h4><span class="small">${last ? ago(last.at) : ''}</span></div>
      <p>${o ? `<b>${esc(o.title)}:</b> ` : ''}${esc(last ? (last.from === role ? 'Du: ' : '') + last.text : '')}</p></div>${un ? `<span class="badge static">${un}</span>` : ''}</button>`;
  }).join('') : empty(ic('msg', 44, 'navy-l'), 'Noch keine Nachrichten', 'Sobald ein Auftrag bestätigt ist, kannst du hier schreiben.');
  return { head: `<header class="hd"><div class="hd-title big">Nachrichten</div><div class="hd-r">${bell(role)}</div></header>`, body: b, cls: 'flush' };
};
SCREENS['s.chat'] = p => {
  const role = S.role; const c = S.chats.find(x => x.id === p.id); if (!c) return SCREENS['s.chats']();
  c.unread[role] = 0;
  const o = c.orderId ? order(c.orderId) : null;
  const title = c.id === 'c-support' ? 'BringMove Support' : c.roles ? c.title : role === 'customer' ? (o?.driver ? DRIVERS[o.driver].name : c.title) : 'Niklas B. (Kunde)';
  const canWrite = c.id === 'c-support' || (o && RIDE.includes(o.status));
  const msgs = c.msgs.map(m => m.from === 'system' ? `<div class="msys">${esc(m.text)}</div>`
    : `<div class="msg ${m.from === role ? 'me' : ''}"><p>${esc(m.text)}</p><span>${hm(m.at)}</span></div>`).join('');
  const b = `${o ? `<div class="chatctx">${thumb(o.img)}<div><b>${esc(o.title)}</b><br><span class="small">${winLabel(o)}</span></div></div>` : ''}<div class="msgs">${msgs || '<p class="center small mt">Schreib die erste Nachricht.</p>'}</div>`;
  const quick = role === 'customer' ? ['Bin zu Hause.', 'Bitte bei Schneider klingeln.', 'Danke!'] : ['Bin in 10 Min. da.', 'Stehe vor der Tür.', 'Bin am Lieferort.'];
  const foot = canWrite ? `<div class="quick">${quick.map(q => `<button class="slot" data-a="chat-quick" data-id="${c.id}" data-v="${q}">${q}</button>`).join('')}</div>
    <form class="composer" data-submit="chat-send" data-id="${c.id}"><input id="chat-input" placeholder="Nachricht schreiben …" autocomplete="off"><button class="iconbtn circle blue-b" aria-label="Senden">${ic('send', 20)}</button></form>`
    : `<p class="center small">Dieser Chat ist abgeschlossen.</p>`;
  return { head: headSub(esc(title)), body: b, tabs: false, foot, cls: 'chat' };
};

/* ---------- Profil ---------- */
SCREENS['s.profile'] = () => {
  const role = S.role;
  const head = `<header class="hd"><div class="brand">${ic('wheel', 26, 'blue')}<span>Profil</span></div><div class="hd-r">${(role === 'customer' ? S.customer.auth : S.driver.auth) === 'user' ? bell(role) + `<span class="avatar">${role === 'customer' ? 'N' : 'J'}</span>` : ''}</div></header>`;
  if ((role === 'customer' ? S.customer.auth : S.driver.auth) !== 'user') return { head, body: empty(ic('user', 44, 'navy-l'), 'Nicht angemeldet', 'Melde dich an, um dein Profil zu sehen.', btn('Anmelden', 'go', { data: { screen: 's.login', 'p-role': role } })) };
  const menu = `<section class="card list menu">${row(null, 'Passwort', null, { a: 'go', data: { screen: 's.password' } })}${row(null, 'Benachrichtigungen', null, { a: 'go', data: { screen: 's.notifSettings' } })}
    ${row(null, 'Sicherheit & Sitzungen', null, { a: 'go', data: { screen: 's.security' } })}${row(null, 'Hilfe', null, { a: 'go', data: { screen: 's.help' } })}
    ${row(null, 'Datenschutz', null, { a: 'go', data: { screen: 's.privacy' } })}${row(null, 'Abmelden', null, { a: 'logout' })}${row(null, '<span class="red-t">Konto löschen</span>', null, { a: 'delete-account' })}</section>`;
  if (role === 'customer') {
    const C = S.customer;
    const b = `<div class="pavatar">NB</div><h3 class="h4">Persönliche Daten</h3>
      <section class="card list"><div class="row lockd">${ic('lock', 22, 'navy')}<div><b>${C.first} ${C.last}</b><br><span class="small">Änderung nur über den Support</span></div></div>
      <div class="row">${ic('userPlus', 20)}<span class="row-l">${C.middle ? esc(C.middle) : 'Zweiter Vorname (optional)'}</span><button class="link" data-a="go" data-screen="s.edit" data-p-f="middle">${C.middle ? 'Ändern' : 'Hinzufügen'}</button></div>
      <div class="row">${ic('mail', 20)}<span class="row-l">${esc(C.email)}</span><button class="link" data-a="go" data-screen="s.edit" data-p-f="email">Ändern</button></div>
      <div class="row">${ic('phone', 20)}<span class="row-l">${esc(C.phone)}</span><button class="link" data-a="go" data-screen="s.edit" data-p-f="phone">Ändern</button></div></section>
      <h3 class="h4">Gespeicherte Adressen (optional)</h3>
      <section class="card list">${C.addresses.map(a => `<div class="row top">${icFill('pin', 22, 'blue')}<div class="row-l"><b>${esc(a.label)}</b><br>${esc(a.street)},<br>${esc(a.district)}</div><button class="link" data-a="go" data-screen="s.address" data-p-id="${a.id}">Ändern</button></div>`).join('')}</section>
      ${C.addresses.length < 3 ? `<button class="addbtn" data-a="go" data-screen="s.address" data-p-id="new">${ic('plus', 20)} ${C.addresses.some(a => a.label === 'Lieferadresse') ? 'Adresse' : 'Lieferadresse'} hinzufügen</button>` : ''}${menu}`;
    return { head, body: b };
  }
  const D = S.driver;
  const b = `<div class="pavatar">JM</div><h3 class="h4">Persönliche Daten</h3>
    <section class="card list"><div class="row lockd">${ic('lock', 22, 'navy')}<div><b>${D.first} ${D.last}</b><br><span class="small">Änderung nur über den Support</span></div></div>${row('cal', 'Geburtsdatum', D.birth)}</section>
    <h3 class="h4">Fahrzeug</h3><section class="card list">${row('car', 'Fahrzeugtyp', esc(D.vehicle.type))}${row('expand', 'Ladefläche', esc(D.vehicle.area))}${row('id', 'Kennzeichen', esc(D.vehicle.plate))}
    <button class="link right-b" data-a="go" data-screen="s.vehicle">${ic('pencil', 16)} Bearbeiten</button></section>
    ${info('Änderungen an Fahrzeugtyp oder Kennzeichen lösen eine kurze Neuprüfung aus.', { cls: 'soft-b' })}
    <h3 class="h4">Verifizierung</h3><section class="card pad">
    <div class="vrow">${D.verif === 'verified' || D.verif === 'pending' ? icFill('ok', 22, 'green') : icFill('alert', 22, 'orange')}<span>Ausweis – ${D.verif === 'rejected' ? '<b class="orange-t">Nicht bestätigt</b>' : '<b class="green-t">Geprüft</b>'}</span></div>
    <div class="vrow">${D.selfie === 'ok' ? icFill('ok', 22, 'green') : icFill('pending', 22, 'muted')}<span>Live-Selfie – ${D.selfie === 'ok' ? '<b class="green-t">Geprüft</b>' : 'Prüfung ausstehend'}</span></div>
    <div class="vrow">${D.verif === 'pending' ? icFill('pending', 22, 'muted') : icFill('ok', 22, 'green')}<span>Fahrzeugdaten – ${D.verif === 'pending' ? 'In Prüfung' : '<b class="green-t">Geprüft</b>'}</span></div>
    <div class="vrow">${ic('cal', 20, 'muted')}<span>Letzte Selfie-Prüfung: ${D.lastSelfie}</span></div></section>
    <div class="sec-h"><h3>Bewertungen</h3><button class="link" data-a="go" data-screen="s.reviews" data-p-driver="jonas">Alle anzeigen ${ic('right', 14)}</button></div>${menu}`;
  return { head, body: b };
};
SCREENS['s.edit'] = p => {
  const C = S.customer; const labels = { middle: 'Zweiter Vorname', email: 'E-Mail-Adresse', phone: 'Handynummer' };
  if (S.form.editFor !== p.f) { S.form.editFor = p.f; S.form.editVal = p.f === 'phone' ? '' : C[p.f]; }
  const hint = { email: 'Wir senden dir einen Bestätigungslink an die neue Adresse.', phone: 'Du erhältst einen Bestätigungscode per SMS.', middle: 'Optional. Erscheint nicht für Fahrer.' }[p.f];
  return { head: headSub(labels[p.f]), body: `<label class="field"><span class="field-b"><span class="field-l">${labels[p.f]}</span><input data-f="editVal" value="${esc(S.form.editVal)}" ${p.f === 'phone' ? 'type="tel" placeholder="+49 151 12345678"' : p.f === 'email' ? 'type="email"' : ''}></span></label>
    ${S.form.editErr ? `<p class="ferr">${S.form.editErr}</p>` : ''}${info(hint, { tone: 'grey', cls: 'soft-b' })}${btn('Speichern', 'save-edit', { data: { f: p.f } })}`, tabs: false };
};
SCREENS['s.address'] = p => {
  const a = S.customer.addresses.find(x => x.id === p.id);
  if (S.form.addrFor !== p.id) { S.form.addrFor = p.id; S.form.aStreet = a?.street || ''; S.form.aZip = a?.zip || ''; S.form.aLabel = a?.label || (S.customer.addresses.some(x => x.label === 'Lieferadresse') ? 'Weitere Adresse' : 'Lieferadresse'); }
  const f = S.form;
  return { head: headSub(a ? 'Adresse ändern' : 'Adresse hinzufügen'), body: `
    <label class="field"><span class="field-b"><span class="field-l">Bezeichnung</span><input data-f="aLabel" value="${esc(f.aLabel)}"></span></label>
    <label class="field"><span class="field-i">${ic('pin', 24)}</span><span class="field-b"><span class="field-l">Straße und Hausnummer</span><input data-f="aStreet" value="${esc(f.aStreet)}"></span></label>
    <label class="field"><span class="field-b"><span class="field-l">PLZ</span><input data-f="aZip" inputmode="numeric" value="${esc(f.aZip)}"></span></label>
    ${f.addrErr ? `<p class="ferr">${f.addrErr}</p>` : ''}${btn('Speichern', 'save-address', { data: { id: p.id } })}${a ? `<button class="link center-b red-t" data-a="del-address" data-id="${a.id}">Adresse löschen</button>` : ''}`, tabs: false };
};
SCREENS['s.vehicle'] = () => {
  const v = S.driver.vehicle; if (!S.form.vInit) Object.assign(S.form, { vInit: 1, vType: v.type, vPlate: v.plate, vArea: v.area });
  return { head: headSub('Fahrzeug bearbeiten'), body: `
    <label class="field sel"><span class="field-i">${ic('car', 24)}</span><span class="field-b"><span class="field-l">Fahrzeugtyp</span><select data-f="vType">${['Kleinwagen', 'Kombi', 'Van', 'Transporter'].map(t => `<option${S.form.vType === t ? ' selected' : ''}>${t}</option>`).join('')}</select></span>${ic('down', 22, 'field-c')}</label>
    <label class="field"><span class="field-i">${ic('expand', 24)}</span><span class="field-b"><span class="field-l">Ladefläche</span><input data-f="vArea" value="${esc(S.form.vArea)}"></span></label>
    <label class="field"><span class="field-i">${ic('id', 24)}</span><span class="field-b"><span class="field-l">Kennzeichen</span><input data-f="vPlate" value="${esc(S.form.vPlate)}"></span></label>
    ${info('Änderungen an Fahrzeugtyp oder Kennzeichen lösen eine kurze Neuprüfung aus. Währenddessen kannst du nicht online gehen.', { cls: 'soft-b' })}${btn('Speichern', 'save-vehicle')}`, tabs: false };
};
SCREENS['s.password'] = () => ({ head: headSub('Passwort ändern'), body: `
  <label class="field"><span class="field-i">${ic('lock', 24)}</span><span class="field-b"><span class="field-l">Aktuelles Passwort</span><input type="password" data-f="pw0" value="${esc(S.form.pw0 || '')}"></span></label>
  <label class="field"><span class="field-i">${ic('lock', 24)}</span><span class="field-b"><span class="field-l">Neues Passwort</span><input type="password" data-f="pw1" value="${esc(S.form.pw1 || '')}"></span></label>
  <p class="small">Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.</p>${S.form.pwErr ? `<p class="ferr">${S.form.pwErr}</p>` : ''}${btn('Passwort speichern', 'save-password')}`, tabs: false });
SCREENS['s.security'] = () => ({ head: headSub('Sicherheit & Sitzungen'), body: `
  <section class="card list">${row(null, 'Passwort ändern', null, { a: 'go', data: { screen: 's.password' } })}</section>
  <h3 class="h4">Aktive Sitzungen</h3><section class="card list">${S.sessions.map(s => `<div class="row top"><i class="sdot ${s.current ? 'g' : ''} mt-d"></i><div class="row-l"><b>${esc(s.device)}</b><br><span class="small">${esc(s.sub)}</span></div>${s.current ? chip('Aktiv', 'green', true) : `<button class="link" data-a="end-session" data-id="${s.id}">Abmelden</button>`}</div>`).join('')}</section>
  ${S.sessions.length > 1 ? btn('Von allen Geräten abmelden', 'end-all', { kind: 'outline' }) : info('Du bist nur auf diesem Gerät angemeldet.', { tone: 'grey', cls: 'soft-b' })}` });
SCREENS['s.notifSettings'] = () => {
  const active = S.role === 'customer' ? !!myActiveOrder() : !!driverRide();
  return { head: headSub('Benachrichtigungen'), body: `
  <h3 class="h4">Optional</h3><div class="trow"><span>Auftrags- und Angebotsupdates</span>${toggle(S.settings.updates, 'toggle-setting', { k: 'updates' })}</div>
  <div class="trow"><span>Zeitkritische Erinnerungen</span>${toggle(S.settings.reminders, 'toggle-setting', { k: 'reminders' })}</div>
  <h3 class="h4">Immer aktiv</h3><div class="trow">${ic('lock', 18, 'navy')}<span>Probleme und Stornierungen</span>${toggle(true, '', {}, true)}</div>
  <div class="trow">${ic('lock', 18, 'navy')}<span>Sicherheitsrelevante Schritte</span>${toggle(true, '', {}, true)}</div>
  ${info('Diese Meldungen kannst du nicht abschalten. In der App bleiben alle Meldungen sichtbar.', { cls: 'soft-b' })}
  <h3 class="h4">Konto</h3><section class="card list">${row(null, 'Konto löschen', null, { a: 'delete-account' })}</section>
  ${active ? info('Konto löschen ist nicht möglich, solange ein Auftrag läuft. Schließe zuerst deinen aktiven Auftrag ab.', { cls: 'soft-b' }) : ''}` };
};
SCREENS['s.privacy'] = () => ({ head: headSub('Datenschutz'), body: `<section class="card pad prose"><h4>Was Fahrer sehen</h4><p>Vor der Bestätigung nur Stadtteil, Größe, Zeitfenster und Fotos. Die genaue Abholadresse nach deiner Bestätigung, die Lieferadresse erst nach bestätigter Abholung.</p>
  <h4>Pflichtfotos</h4><p>Fotos zeigen nur den Gegenstand – keine Personen, Hausnummern oder Kennzeichen. Sie dienen ausschließlich der Klärung von Schäden.</p>
  <h4>Speicherdauer</h4><p>Gelesene Benachrichtigungen bleiben 90 Tage sichtbar. Ausweisdaten werden nach der Prüfung nur als Prüfergebnis gespeichert.</p></section>
  ${btn('Meine Daten anfordern', 'toast', { kind: 'outline', data: { msg: 'Anfrage gesendet – du erhältst deine Daten per E-Mail.' } })}` });

/* ---------- Login ---------- */
SCREENS['s.login'] = p => {
  const role = p.role || S.role; const f = S.form;
  if (f.loginFor !== role) { f.loginFor = role; f.lEmail = role === 'customer' ? S.customer.email : 'jonas.meier@mail.de'; f.lPw = '••••••••••'; }
  return { head: headSub('Anmelden'), body: `<div class="logo">${logoSVG()}<span>BringMove</span></div>
    <p class="center ink">${role === 'customer' ? 'Melde dich an, um Transporte anzufragen.' : 'Melde dich im Fahrerbereich an.'}</p>
    <label class="field"><span class="field-i">${ic('mail', 24)}</span><span class="field-b"><span class="field-l">E-Mail</span><input type="email" data-f="lEmail" value="${esc(f.lEmail)}"></span></label>
    <label class="field"><span class="field-i">${ic('lock', 24)}</span><span class="field-b"><span class="field-l">Passwort</span><input type="password" data-f="lPw" value="${esc(f.lPw)}"></span></label>
    ${f.loginErr ? `<p class="ferr">${f.loginErr}</p>` : ''}
    ${btn('Anmelden', 'do-login', { data: { role, publish: p.publish || '' } })}
    <button class="link center-b" data-a="do-register" data-role="${role}" data-publish="${p.publish || ''}">Noch kein Konto? Registrieren</button>
    <p class="center small">Demo: Zugangsdaten sind bereits ausgefüllt.</p>`, tabs: false };
};
function logoSVG() {
  return `<svg width="64" height="44" viewBox="0 0 64 44" aria-hidden="true"><path d="M2 14h14M6 21h10M2 28h14" stroke="#1351e8" stroke-width="4" stroke-linecap="round"/><path d="M40 2 60 12v20L40 42 20 32V12z" fill="#1351e8"/><path d="M20 12l20 10 20-10M40 22v20" stroke="#fff" stroke-width="2.5" fill="none"/><path d="M30 7l20 10" stroke="#8fb0ff" stroke-width="3"/></svg>`;
}

/* ---------- Hilfe ---------- */
const FAQ = {
  'Anfrage & Angebote': [['Wie funktioniert eine Anfrage?', 'Du beschreibst deinen Gegenstand, gibst Abhol- und Lieferadresse an und wählst ein Zeitfenster. Geprüfte Fahrer aus Darmstadt machen dir Angebote – du vergleichst und entscheidest.'], ['Ist die Anfrage verbindlich?', 'Nein. Erst wenn du ein Angebot annimmst, wird der Auftrag verbindlich.'], ['Was ist erlaubt?', 'Gegenstände bis 100 € Warenwert. Nicht erlaubt: Gefahrstoffe, Tiere, Lebensmittel, Waffen.']],
  'Abholung & Lieferung': [['Wofür ist der Abholcode?', 'Der Verkäufer erhält per SMS einen 6-stelligen Code. Der Fahrer gibt ihn bei der Abholung ein – so ist sicher, dass der richtige Gegenstand übergeben wurde.'], ['Wann zeige ich meinen Übergabecode?', 'Erst wenn du deinen Gegenstand geprüft hast. Mit dem Code bestätigst du die Übergabe.'], ['Was passiert bei Verspätung?', 'Der Fahrer schlägt eine neue Zeit vor. Bis du sie bestätigst, gilt das vereinbarte Zeitfenster.']],
  'Bezahlung': [['Wann bezahle ich?', 'Zahlungen werden in Kürze aktiviert. Der angenommene Preis ist ein Festpreis inkl. Abholung und Lieferung.'], ['Gibt es Stornogebühren?', 'Bis zur Abholung kannst du kostenlos stornieren.']],
  'Konto & Sicherheit': [['Wie werden Fahrer geprüft?', 'Ausweis, Live-Selfie und Fahrzeugdaten werden geprüft. Regelmäßige Selfie-Prüfungen stellen sicher, dass der richtige Fahrer unterwegs ist.'], ['Kann ich meinen Namen ändern?', 'Aus Sicherheitsgründen nur über den Support.']],
  'Schäden & Probleme': [['Mein Gegenstand ist beschädigt', 'Melde das Problem direkt in der App und füge Fotos hinzu. Die Pflichtfotos von Abholung und Lieferung helfen bei der Klärung.'], ['Der Fahrer ist nicht erschienen', 'Melde ein Problem. Deine Anfrage wird wieder geöffnet und du kannst ein anderes Angebot wählen.']],
  'Bewertungen': [['Wann sind Bewertungen sichtbar?', 'Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.'], ['Werden Kommentare geprüft?', 'Ja, Kommentare werden vor der Veröffentlichung geprüft.']],
};
const FAQ_ICONS = { 'Anfrage & Angebote': 'chat', 'Abholung & Lieferung': 'truck', 'Bezahlung': 'card', 'Konto & Sicherheit': 'shield', 'Schäden & Probleme': 'warn', 'Bewertungen': 'star' };
SCREENS['s.help'] = () => {
  const q = (S.form.helpQ || '').trim().toLowerCase();
  let res = '';
  if (q) {
    const hits = Object.entries(FAQ).flatMap(([cat, l]) => l.filter(([a, b]) => (a + b).toLowerCase().includes(q)).map(x => [cat, ...x]));
    res = `<div class="faqres">${hits.length ? hits.map(([c, a, b]) => `<details class="card faq"><summary>${esc(a)}${ic('down', 18)}</summary><p>${esc(b)}</p></details>`).join('') : '<p class="center small">Keine Treffer. Melde dich gern direkt beim Support.</p>'}</div>`;
  }
  const b = `<label class="search">${ic('search', 22)}<input data-f="helpQ" data-live="1" value="${esc(S.form.helpQ || '')}" placeholder="Wie können wir helfen?"></label>${res}
    ${q ? '' : `<div class="hgrid">${Object.keys(FAQ).map(k => `<button class="card htile" data-a="go" data-screen="s.faq" data-p-cat="${k}">${ic(FAQ_ICONS[k], 36, 'blue')}<span>${k.replace(' & ', ' &<br>')}</span></button>`).join('')}</div>`}
    ${info('<b>Bei Gefahr sofort<br>110 wählen.</b>', { tone: 'grey', cls: 'soft-b' })}
    ${btn('Problem melden', 'problem', { data: { id: '' } })}${btn('Chat mit dem Support', 'go', { kind: 'outline', data: { screen: 's.chat', 'p-id': 'c-support' } })}
    ${S.cases.filter(c => c.role === S.role).length ? `<div class="sec-h"><h3>Deine Fälle</h3></div>${S.cases.filter(c => c.role === S.role).map(c => row('doc', `Fall-Nr. ${c.id}<br><span class="small">${esc(c.title)} · ${['Eingegangen', 'Wird geprüft', 'Rückfrage erforderlich', 'In Prüfung', 'Abgeschlossen'][c.step]}</span>`, null, { a: 'go', data: { screen: 's.case', 'p-id': c.id } })).join('')}` : ''}`;
  return { head: headSub('Hilfe'), body: b };
};
SCREENS['s.faq'] = p => ({ head: headSub(p.cat), body: (FAQ[p.cat] || []).map(([a, b], i) => `<details class="card faq"${i === 0 ? ' open' : ''}><summary>${esc(a)}${ic('down', 18)}</summary><p>${esc(b)}</p></details>`).join('') + btn('Problem melden', 'problem', { kind: 'outline', data: { id: '' } }) });

/* ---------- Problem melden ---------- */
SCREENS['s.problem'] = p => {
  const role = S.role; const f = S.form;
  const mine = role === 'customer' ? S.orders.filter(o => o.owner === 'me' && o.status !== 'expired') : S.orders.filter(o => o.driver === ME_DRIVER);
  mine.sort((a, b) => (RIDE.includes(b.status) - RIDE.includes(a.status)) || (b.createdAt - a.createdAt));
  if (f.probFor === undefined) f.probFor = p.id || mine[0]?.id || '';
  const o = order(f.probFor);
  const types = role === 'customer' ? ['Gegenstand beschädigt', 'Abweichung von der Beschreibung', 'Fahrer nicht erschienen / zu spät', 'Sonstiges'] : ['Verkäufer nicht erreichbar', 'Gegenstand passt nicht ins Fahrzeug', 'Abweichung von der Beschreibung', 'Sonstiges'];
  f.probType = f.probType || types[0];
  const needPhoto = /beschädigt|Abweichung/.test(f.probType);
  const ph = f.probPhotos || [];
  const b = `<h3 class="h5">Auftrag</h3><button class="field selbtn" data-a="cycle-prob-order">${o ? `${esc(o.title)} · ${dmy(o.deliveredAt || o.win.date)}` : 'Allgemeines Anliegen'}${ic('right', 20)}</button>
    <h3 class="h5">Art des Problems</h3><div class="radios">${types.map(t => `<button class="radio${f.probType === t ? ' on' : ''}" data-a="set-form" data-k="probType" data-v="${t}"><i></i>${t}</button>`).join('')}</div>
    <h3 class="h5">Beschreibung</h3><label class="field area"><span class="field-b"><textarea data-f="probDesc" rows="3" placeholder="Was ist passiert?">${esc(f.probDesc || '')}</textarea></span></label>
    <h3 class="h5">Fotos ${needPhoto ? '<span class="lite">(Pflicht bei Beschädigung)</span>' : '<span class="lite">(optional)</span>'}</h3>
    <div class="photos two">${ph.map((x, i) => `<div class="ph"><img src="${IMG(x)}" alt=""><span class="pcheck">${icFill('ok', 22, 'green')}</span><button class="ph-x" data-a="rm-prob-photo" data-i="${i}">${ic('x', 14)}</button></div>`).join('')}${ph.length < 3 ? `<button class="ph add" data-a="add-prob-photo">${ic('camera', 28, 'blue')}<span>+ Foto<br>hinzufügen</span></button>` : ''}</div>
    ${info('Bitte nur den Gegenstand fotografieren – keine Personen, Hausnummern oder Kennzeichen.', { cls: 'soft-b' })}
    ${f.probErr ? `<p class="ferr">${f.probErr}</p>` : ''}`;
  return { head: headSub('Problem melden'), body: b, foot: btn('Meldung senden', 'send-problem') };
};
SCREENS['s.case'] = p => {
  const c = S.cases.find(x => x.id === p.id); if (!c) return SCREENS['s.help']();
  const labels = ['Eingegangen', 'Wird geprüft', c.step >= 3 ? 'Rückfrage beantwortet' : 'Rückfrage erforderlich', 'Abgeschlossen'];
  const cur = c.step <= 1 ? c.step : c.step === 2 ? 2 : c.step === 3 ? 3 : 4;
  const steps = `<div class="ssteps case">${labels.map((l, i) => { const st = i < cur ? 'done' : i === cur ? (i === 2 ? 'warn' : 'cur') : 'todo';
    return `<div class="sstep ${st}"><span class="snum">${st === 'done' ? ic('check', 16) : st === 'warn' ? '!' : st === 'cur' ? '<i></i>' : ''}</span><span class="slab">${l}</span></div>`; }).join('')}</div>`;
  const b = `<div class="soft casehead">Fall-Nr. ${c.id} · ${esc(c.title)}</div>${steps}
    ${c.step === 2 ? `<section class="task"><div class="task-k">${ic('headset', 30, 'orange')}<div><h4 class="m0">Rückfrage vom Support</h4><p class="task-p m0">${esc(c.question)}</p></div></div></section>
      <label class="field area"><span class="field-b"><textarea data-f="caseAnswer" rows="2" placeholder="Deine Antwort">${esc(S.form.caseAnswer || '')}</textarea></span></label>
      <button class="ph add wide" data-a="toast" data-msg="Foto hinzugefügt">${ic('camera', 22, 'blue')} Foto anhängen</button>${btn('Antworten', 'answer-case', { data: { id: c.id } })}` : ''}
    ${c.step === 4 ? info('Dieser Fall ist abgeschlossen. Danke für deine Geduld!', { cls: 'soft-b' }) : ''}
    ${c.desc ? `<div class="sec-h"><h3>Deine Meldung</h3></div><section class="card pad"><b>${esc(c.type)}</b><p class="ink">${esc(c.desc)}</p></section>` : ''}
    <div class="sec-h"><h3>Verlauf</h3></div><section class="timeline big">${c.history.map(h => `<div class="tl"><i></i><div><b>${dmy(h.at)}, ${hm(h.at)}</b><br>${esc(h.text)}</div></div>`).join('')}</section>`;
  return { head: headSub('Dein Fall'), body: b };
};

/* ---------- Bewertungen ---------- */
SCREENS['s.reviews'] = p => {
  const d = DRIVERS[p.driver || 'jonas'];
  const base = [['Lena K.', '09.11.2026', 5, 'Freundlich, Tisch kam heil an.'], ['Tom S.', '02.11.2026', 4, 'Etwas später als geplant, aber gut informiert.'], ['Sabine R.', '28.10.2026', 5, 'Alles bestens, gerne wieder.']];
  const mine = S.orders.filter(o => o.driver === d.id && o.owner === 'me' && o.rating?.customer && o.rating?.driver).map(o => [`${S.customer.first} ${S.customer.last[0]}.`, dmy(o.deliveredAt), o.rating.customer, o.rating.customerComment || '']);
  const list = [...mine, ...(d.id === 'jonas' ? base : base.slice(0, 2))];
  const b = `<div class="revh"><span class="av lg">${d.name.split(' ').map(x => x[0]).join('')}</span><h2>${d.name}</h2></div>
    <div class="revscore"><b>${rating(d.rating)}</b>${stars(d.rating, 30)}</div><p class="center ink">${d.rides} abgeschlossene Fahrten</p>
    <h3 class="h4">Letzte geprüfte Kommentare</h3>${list.map(([n, dt, s, t]) => `<section class="card pad rev"><div class="rev-h"><b>${esc(n)}</b><span>${dt}</span></div>${stars(s, 20)}<p>${esc(t) || '<span class="small">Ohne Kommentar</span>'}</p></section>`).join('')}
    ${info('Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.', { cls: 'soft-b' })}`;
  return { head: headSub('Bewertungen'), body: b };
};
