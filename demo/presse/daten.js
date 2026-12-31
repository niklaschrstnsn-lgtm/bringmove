/* Presse-Demo: legt beim Öffnen erfundene Beispieldaten im Browser an. Läuft nur hier, nie in der App oder auf dem Server.
 * Konten und Abläufe laufen über dasselbe Backend wie die App; nur Prüfungen und Zeitpunkte werden direkt eingetragen. */
window.PresseDaten = async function (bilder) {
  const demo = window.BringMoveDemo, H = 3600e3, TAG = 24 * H;
  await demo.reset();
  const sql = (q, p) => window.__BM_DB.run(q, p);
  const wert = (q, p) => { const st = window.__BM_DB.prepare(q); try { st.bind(p || []); return st.step() ? st.getAsObject() : null; } finally { st.free(); } };
  const ruf = async (m, url, token, body) => {
    const r = await demo.request(m, '/api' + url, token ? { Authorization: 'Bearer ' + token } : {}, body);
    if (r.status >= 400) throw new Error(m + ' ' + url + ': ' + JSON.stringify(r.body));
    return r.body;
  };
  let nr = 0;
  const konto = async (role, first, last, extra) => {
    const r = await ruf('POST', '/auth/register', null, { role, firstName: first, lastName: last, email: 'demo' + (++nr) + '@beispiel.example', password: 'Demo!Beispiel1' + nr, phone: '0152 ' + (30000000 + nr), acceptTerms: true, ...extra });
    sql('UPDATE users SET email_verified = 1, phone_verified = 1 WHERE id = ?', [r.user.id]);
    return { t: r.token, id: r.user.id };
  };
  const kurier = async (first, last, modes, auto) => {
    const k = await konto('driver', first, last);
    sql("UPDATE users SET identity_status = 'verified', birth_date = '01.01.1990', bio = ? WHERE id = ?", ['Ich bin in Darmstadt und Umgebung unterwegs und gehe sorgfältig mit deinen Sachen um.', k.id]);
    sql("INSERT OR IGNORE INTO drivers (user_id) VALUES (?)", [k.id]);
    sql("UPDATE drivers SET verification = 'verified', selfie_status = 'ok', last_selfie_at = ?, online = 1, modes = ?, trade_status = 'registered', vehicle_type = ?, vehicle_plate = ?, vehicle_area = ?, base_zip = '64283', radius_km = 25 WHERE user_id = ?",
      [Date.now(), modes, auto ? 'Transporter' : null, auto ? 'DA-BM ' + (100 + nr) : null, auto ? 'ca. 2,9 m × 1,7 m' : null, k.id]);
    return k;
  };
  const foto = (k, name) => { const id = 'up_demo_' + (++nr), file = 'demo-' + nr + '.webp'; window.__BM_FILES[file] = bilder + name; sql('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', [id, k.id, file, 'image/webp', Date.now()]); return id; };

  const kunde = await konto('customer', 'Lena', 'Beispiel'), paul = await konto('customer', 'Paul', 'Muster'), sara = await konto('customer', 'Sara', 'Muster');
  const jonas = await kurier('Jonas', 'Beispiel', 'car', true), mira = await kurier('Mira', 'Muster', 'cargobike,car', true), cem = await kurier('Cem', 'Muster', 'car', true);

  const datum = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(Date.now() + n * TAG);
  const anfrage = (k, bild, o) => ruf('POST', '/orders', k.t, { category: 'Möbel', size: 'M', weight: 'medium', pickupStreet: 'Musterstraße 12', pickupZip: '64285', dropStreet: 'Beispielweg 5', dropZip: '64283', date: datum(1), slot: '10:00–12:00', photoIds: [foto(k, bild)], ...o });
  const bieten = async (k, o, price, message) => { await ruf('POST', '/orders/' + o.id + '/offer', k.t, { price, carryTo: 'flat', ...(message ? { message } : {}) }); };
  const buchen = async (k, o) => { const l = await ruf('GET', '/orders/' + o.id + '/offers', k.t); return ruf('POST', '/orders/' + o.id + '/offers/' + l[0].id + '/accept', k.t, { withdrawalConsent: true }); };
  const abholen = async (f, o) => { const c = wert('SELECT pickup_code c FROM orders WHERE id = ?', [o.id]).c; await ruf('POST', '/orders/' + o.id + '/arrive-pickup', f.t, { early: true }); await ruf('POST', '/orders/' + o.id + '/confirm-pickup', f.t, { code: c, photoIds: [foto(f, o.bild), foto(f, o.bild)] }); };
  const liefern = async (k, f, o) => { await ruf('POST', '/orders/' + o.id + '/arrive-dropoff', f.t); const c = (await ruf('POST', '/orders/' + o.id + '/reveal-code', k.t)).deliveryCode; await ruf('POST', '/orders/' + o.id + '/confirm-delivery', f.t, { code: c, photoIds: [foto(f, o.bild), foto(f, o.bild)] }); };

  // 1. Schon geliefert und bewertet (vor einer Woche)
  const alt = await anfrage(kunde, 'k-sessel.webp', { title: 'Blauer Sessel', date: datum(2), slot: '16:00–18:00' }); alt.bild = 'k-sessel.webp';
  await bieten(jonas, alt, 28); await buchen(kunde, alt); await abholen(jonas, alt); await liefern(kunde, jonas, alt);
  await ruf('POST', '/orders/' + alt.id + '/rating', kunde.t, { stars: 5, comment: 'Pünktlich und freundlich, der Sessel kam heil an.' });
  sql('UPDATE orders SET win_date = ?, created_at = created_at - ?, confirmed_at = confirmed_at - ?, pickup_at = pickup_at - ?, delivered_at = delivered_at - ? WHERE id = ?', [datum(-7), 7 * TAG, 7 * TAG, 7 * TAG, 7 * TAG, alt.id]);
  sql("DELETE FROM notifications", []);

  // 2. Gerade unterwegs zur Kundin, mit freigegebenem Live-Standort
  const live = await anfrage(kunde, 'k-waschmaschine.webp', { title: 'Waschmaschine', category: 'Elektrogeräte', size: 'L', weight: 'heavy', date: datum(1), slot: '08:00–10:00', dropZip: '64289' }); live.bild = 'k-waschmaschine.webp';
  await bieten(jonas, live, 45); await buchen(kunde, live); await abholen(jonas, live);
  const teilen = await ruf('GET', '/driver/location-sharing', jonas.t);
  await ruf('POST', '/orders/' + live.id + '/location-sharing', jonas.t, { share: true, version: teilen.consent.version });
  sql('UPDATE orders SET win_date = ? WHERE id = ?', [datum(0), live.id]);

  // 3. Offene Anfrage mit drei Angeboten
  const sofa = await anfrage(kunde, 'k-sofa.webp', { title: 'Graues Sofa', size: 'L', helpers: 1, date: datum(1), slot: '14:00–16:00' });
  await bieten(mira, sofa, 49, 'Ich komme mit Decken und Gurten.'); await bieten(cem, sofa, 55, 'Ich bringe eine zweite Person mit.'); await bieten(jonas, sofa, 52, 'Passt gut in meinen Transporter.');

  // 4. Aufträge, auf die der Kurier bieten kann
  await anfrage(paul, 'k-tisch.webp', { title: 'Esstisch aus Holz', dropZip: '64297', slot: '16:00–18:00' });
  await anfrage(sara, 'k-fernseher.webp', { title: 'Fernseher 55 Zoll', category: 'Elektrogeräte', pickupZip: '64291', date: datum(2) });
  await anfrage(paul, 'k-fahrrad.webp', { title: 'Herrenfahrrad', category: 'Sonstiges', dropZip: '64287', date: datum(3), slot: '12:00–14:00' });

  // 5. Marktplatz
  const inserat = (k, bild, o) => ruf('POST', '/market/items', k.t, { description: 'Gut erhalten, aus einem Nichtraucherhaushalt.', category: 'moebel', condition: 'good', priceType: 'negotiable', zip: '64285', size: 'M', pickup: true, bringmove: true, imageIds: [foto(k, bild)], ...o });
  await inserat(paul, 'k-tisch.webp', { title: 'Esstisch aus Holz, 160 cm', price: 120, size: 'L' });
  await inserat(sara, 'fahrrad.webp', { title: 'Trekkingrad, 28 Zoll', price: 180, category: 'fahrrad', zip: '64283' });
  await inserat(paul, 'k-bett.webp', { title: 'Bett mit Lattenrost, 160 × 200', price: 150, size: 'L', zip: '64289' });
  await inserat(sara, 'k-fernseher.webp', { title: 'Fernseher, 55 Zoll', price: 160, category: 'elektronik', zip: '64287' });
  await inserat(paul, 'k-sessel.webp', { title: 'Sessel zu verschenken', price: 0, priceType: 'free', zip: '64283' });
  await inserat(kunde, 'k-handy.webp', { title: 'Handy mit Ladekabel', price: 90, category: 'elektronik', size: 'S', zip: '64283' });

  // 6. Gruppen
  for (const k of [paul, sara, kunde, mira, jonas]) for (const g of ['darmstadt', 'verschenken-darmstadt', 'bessungen']) await ruf('POST', '/groups/' + g + '/join', k.t, { adult: true });
  const beitrag = (k, g, o) => ruf('POST', '/groups/' + g + '/posts', k.t, o);
  const p1 = await beitrag(sara, 'darmstadt', { kind: 'help', title: 'Wer hilft beim Umzug?', text: 'Am Samstag ziehe ich innerhalb von Darmstadt um. Es geht nur um ein paar Kisten und ein Regal. Kuchen gibt es auch!' });
  const p2 = await beitrag(paul, 'verschenken-darmstadt', { kind: 'gift', title: 'Sessel zu verschenken', text: 'Der blaue Sessel sucht ein neues Zuhause. Ihr könnt ihn abholen oder bringen lassen.', photoIds: [foto(paul, 'k-sessel.webp')] });
  const p3 = await beitrag(mira, 'darmstadt', { kind: 'offer', title: 'Fahrt nach Eberstadt', text: 'Ich fahre morgen mit dem Lastenrad nach Eberstadt und habe noch Platz für kleine Sachen.' });
  for (const [k, p] of [[paul, p1], [mira, p1], [sara, p2], [mira, p2], [paul, p3]]) await ruf('POST', '/group-posts/' + p.id + '/like', k.t, { on: true });
  await ruf('POST', '/group-posts/' + p1.id + '/replies', paul.t, { text: 'Ich habe Samstagvormittag Zeit und helfe gern beim Tragen.' });

  // 7. Geschäft mit fertiger Webseite, Laden und Artikeln
  const laden = await konto('shop', 'Berta', 'Beispiel');
  await ruf('PUT', '/market/business', laden.t, { name: 'Blumenhaus Beispiel', legalForm: 'Einzelunternehmen', street: 'Musterweg 1', zip: '64283', city: 'Darmstadt', email: 'laden@beispiel.example', phone: '06151 0000000', representative: 'Berta Beispiel, Inhaberin', smallBusiness: true, withdrawal: 'Beispieltext für die Widerrufsbelehrung. '.repeat(5), confirm: true });
  const zeit = [['09:00', '18:00']];
  await ruf('PUT', '/shop/mine', laden.t, { name: 'Blumenhaus Beispiel', category: 'flowers', about: 'Frische Sträuße und Topfpflanzen aus Darmstadt.', hours: { mo: zeit, di: zeit, mi: zeit, do: zeit, fr: zeit, sa: [['09:00', '14:00']] }, delivery: true });
  for (const [name, price] of [['Bunter Strauß', '24,90'], ['Rosenstrauß', '29,90'], ['Sonnenblumen, 5 Stück', '14,50']]) await ruf('POST', '/shop/articles', laden.t, { name, price });
  await ruf('POST', '/local/sample', laden.t);
  const spalten = window.__BM_DB.exec("SELECT name FROM pragma_table_info('local_sites')")[0].values.map(v => v[0]);
  for (const s of spalten) if (!['id', 'user_id', 'slug'].includes(s)) sql(`UPDATE local_sites SET "${s}" = replace("${s}", 'Blumenhaus Müller', 'Blumenhaus Beispiel') WHERE typeof("${s}") = 'text' AND "${s}" LIKE '%Blumenhaus Müller%'`);

  for (const l of window.__BM_DB.exec('SELECT id, slug FROM local_sites')[0].values) sql('UPDATE local_sites SET slug = ? WHERE id = ?', [l[1].replace('mueller', 'beispiel'), l[0]]);
  // Das Musterlogo trägt einen anderen Namen: ohne Logo zeigt die Seite den Namen des Geschäfts
  for (const s of spalten) sql(`UPDATE local_sites SET "${s}" = json_set("${s}", '$.logo', NULL) WHERE typeof("${s}") = 'text' AND "${s}" LIKE '{%"logo"%'`);
  // Offene Anfragen sind schon ein paar Stunden alt
  sql("UPDATE orders SET created_at = created_at - ? WHERE status = 'open'", [3 * H]);

  return { tokens: { kunde: kunde.t, kurier: jonas.t, geschaeft: laden.t },
    /** Codes der laufenden Aufträge, damit man die Übergabe allein durchspielen kann */
    codes() {
      const st = window.__BM_DB.prepare("SELECT title, status, pickup_code p, delivery_code d FROM orders WHERE driver_id = ? AND status IN ('confirmed','at_pickup','in_transit','at_dropoff') ORDER BY confirmed_at");
      const out = []; try { st.bind([jonas.id]); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); }
      return out.map(o => ({ titel: o.title, art: ['confirmed', 'at_pickup'].includes(o.status) ? 'Abholcode' : 'Übergabe-Code', code: ['confirmed', 'at_pickup'].includes(o.status) ? o.p : o.d }));
    } };
};
