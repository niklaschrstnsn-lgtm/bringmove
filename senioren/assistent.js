/* BringMove Senioren-Demo – Assistent
 *
 * Zwei Betriebsarten, immer sichtbar gekennzeichnet:
 *  - „KI“: Antworten kommen von Claude (Anthropic) über den eigenen Demo-Server (server.mjs, Route /api/assistent).
 *    Nur aktiv, wenn der Server läuft UND dort Zugangsdaten hinterlegt sind. Der Schlüssel liegt nie im Browser.
 *  - „Einfache Hilfe (ohne KI)“: feste Regeln mit Stichwörtern, hier in dieser Datei. Wird nie als KI ausgegeben.
 *
 * Sicherheitsregeln (für beide Arten, durchgesetzt in app.js):
 *  - Der Assistent füllt höchstens den Entwurf einer Anfrage vor und schlägt Seiten vor – jeweils erst nach Tipp auf einen Knopf.
 *  - Er bucht, bestellt und bezahlt nie. Buchen geht nur über die Übersicht mit Gesamtpreis und ausdrücklicher Bestätigung.
 *  - Preise, Anbieter und Auftragsstände nennt er nur aus dem Kontext, den die App mitschickt (keine eigenen Zahlen).
 */
'use strict';

/** Erlaubte Werte – gleiche Liste wie im Server-Schema (server.mjs). */
const ASSIST = {
  actions: ['none', 'fill_transport', 'fill_montage', 'search_market', 'open_order', 'open_orders', 'open_help', 'open_support_chat', 'open_settings'],
  art: ['', 'pakete', 'moebel', 'gross'],
  size: ['', 'klein', 'mittel', 'gross'],
  help: ['', 'ja', 'nein'],
  montage_art: ['', 'aufbauen', 'abbauen', 'geraete', 'anbringen'],
  day: ['', 'heute', 'morgen', 'uebermorgen'],
  time: ['', 'vormittag', 'nachmittag', 'abend'],
};
const ASSIST_TEXT_FIELDS = ['from_street', 'from_zip', 'from_city', 'to_street', 'to_zip', 'to_city', 'market_query', 'order_nr'];

/** Bringt jede Antwort (KI oder Regel) in eine sichere, feste Form. Unbekanntes wird verworfen. */
function cleanAnswer(a) {
  const out = { reply: '', suggestions: [], action: 'none' };
  if (!a || typeof a !== 'object') return out;
  out.reply = String(a.reply || '').slice(0, 700).trim();
  out.suggestions = (Array.isArray(a.suggestions) ? a.suggestions : []).map(s => String(s).slice(0, 60).trim()).filter(Boolean).slice(0, 3);
  out.action = ASSIST.actions.includes(a.action) ? a.action : 'none';
  for (const k of ['art', 'size', 'help', 'montage_art', 'day', 'time']) out[k] = ASSIST[k].includes(a[k]) ? a[k] : '';
  for (const k of ASSIST_TEXT_FIELDS) out[k] = String(a[k] || '').slice(0, 80).trim();
  if (!/^\d{5}$/.test(out.from_zip)) out.from_zip = '';
  if (!/^\d{5}$/.test(out.to_zip)) out.to_zip = '';
  return out;
}

const norm = s => ' ' + String(s).toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
const euroA = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
const capital = s => s.replace(/(^|[\s-])([a-zäöü])/g, (m, a, b) => a + b.toUpperCase());

const WORTE = {
  klein: ['paket', 'pakete', 'brief', 'tasche', 'koffer', 'karton', 'kiste', 'paeckchen'],
  mittel: ['schrank', 'kommode', 'sofa', 'couch', 'sessel', 'tisch', 'bett', 'regal', 'waschmaschine', 'kuehlschrank', 'fernseher', 'stuhl', 'stuehle', 'moebel', 'moebelstueck'],
  gross: ['umzug', 'wohnung', 'mehrere moebel', 'ganze kueche', 'viele moebel'],
  montageVerb: ['anschliessen', 'anschliesst', 'aufbauen', 'aufbaut', 'abbauen', 'abbaut', 'montieren', 'montiert', 'montage', 'aufhaengen', 'aufhaengt', 'bohren', 'anbringen', 'installieren', 'reparieren'],
  geraet: ['waschmaschine', 'spuelmaschine', 'geschirrspueler', 'trockner', 'geraet'],
  preis: ['preis', 'kost', 'teuer', 'gebuehr', 'insgesamt', 'bezahlen', 'euro', 'zahlen', 'billig', 'guenstig'],
  status: ['wo ist', 'wo bleibt', 'wann kommt', 'fahrer', 'kurier', 'status', 'unterwegs', 'angekommen', 'mein auftrag', 'meine lieferung', 'lieferung'],
  markt: ['kaufen', 'einkaufen', 'markt', 'marktplatz', 'laden', 'geschaeft', 'bestellen'],
  mensch: ['mitarbeiter', 'mensch', 'support', 'anrufen', 'telefon', 'beschwerde', 'beraten'],
  storno: ['stornieren', 'storno', 'absagen', 'abbestellen', 'zuruecknehmen'],
  einstellung: ['schrift', 'groesser', 'kontrast', 'vorlesen', 'einstellung', 'lesen', 'brille'],
  danke: ['danke', 'dankeschoen', 'vielen dank'],
  gruss: ['hallo', 'guten tag', 'guten morgen', 'guten abend', 'moin', 'gruess'],
  ja: ['ja', 'jawohl', 'gerne', 'gern', 'bitte', 'genau', 'richtig'],
  nein: ['nein', 'nicht noetig', 'brauche ich nicht', 'nee', 'kein', 'keine'],
  transport: ['transport', 'transportieren', 'bringen', 'abholen', 'liefern', 'fahren', 'kurier', 'umziehen'],
};
/** Wortanfang genügt (z. B. „kost“ trifft „kostet“). t ist mit Leerzeichen umrahmt. */
const hasAny = (t, list) => list.some(w => t.includes(' ' + w));
const firstHit = (t, list) => list.find(w => t.includes(' ' + w));

/** Einfache Hilfe ohne KI. ctx = Kontext aus der App (gleiche Daten, die auch die KI bekäme). */
function ruleAnswer(text, ctx) {
  const t = norm(text);
  const a = { reply: '', suggestions: [], action: 'none' };
  const last = ctx.letzteFrage || '';

  // Antwort auf die letzte Rückfrage
  const ja = hasAny(t, ASSIST_WORDS_JA), nein = hasAny(t, WORTE.nein);
  if (last === 'tragen' && (ja || nein) && !hasAny(t, WORTE.preis)) {
    return { ...a, action: 'fill_transport', help: nein ? 'nein' : 'ja',
      reply: nein ? 'In Ordnung, ohne Tragehilfe. Ich habe das vorgemerkt.' : 'Gut, ich habe Tragehilfe vorgemerkt. Der Kurier hilft beim Tragen.',
      suggestions: ['Was kostet das insgesamt?', 'Weiter zur Anfrage'], frage: '' };
  }
  if (hasAny(t, ['weiter zur anfrage', 'anfrage oeffnen', 'formular'])) {
    if (ctx.entwurf) return { ...a, action: ctx.entwurf.art_typ === 'montage' ? 'fill_montage' : 'fill_transport', reply: 'Gern. Tippen Sie auf den Knopf. Dann prüfen Sie jeden Schritt selbst.' };
  }

  // Montage vor Transport (z. B. „Waschmaschine anschließen“)
  if (hasAny(t, WORTE.montageVerb)) {
    let art = 'aufbauen';
    if (hasAny(t, ['anschliessen', 'anschliesst', 'installieren']) || hasAny(t, WORTE.geraet)) art = 'geraete';
    else if (hasAny(t, ['abbauen', 'abbaut'])) art = 'abbauen';
    else if (hasAny(t, ['aufhaengen', 'aufhaengt', 'bohren', 'anbringen', 'lampe', 'bild', 'bilder', 'spiegel'])) art = 'anbringen';
    const m = (ctx.montage_arten || []).find(x => x.id === art);
    return { ...a, action: 'fill_montage', montage_art: art, ...dayTime(t),
      reply: `Dafür gibt es die Montagehilfe „${m ? m.label : art}“. In der Demo kostet das ab ${m ? euroA(m.ab_gesamt) : '–'} insgesamt. Ich habe das vorgemerkt. Wann soll jemand kommen?`,
      suggestions: ['Morgen vormittags', 'Übermorgen nachmittags', 'Weiter zur Anfrage'], frage: 'termin' };
  }

  // Preis
  if (hasAny(t, WORTE.preis)) {
    const e = ctx.entwurf;
    if (e && e.gewaehltes_angebot) return { ...a, reply: `Mit dem Angebot von ${e.gewaehltes_angebot.anbieter} zahlen Sie insgesamt ${e.gewaehltes_angebot.gesamt}. Darin sind ${ctx.gebuehren.service} Servicegebühr enthalten. Gebucht wird erst, wenn Sie selbst bestätigen.` };
    if (ctx.angebote_vorschau) {
      const v = ctx.angebote_vorschau;
      return { ...a, reply: `Für Ihre Angaben (${v.fuer}) liegen die Demo-Angebote bei ${v.von} bis ${v.bis} insgesamt. Darin sind ${ctx.gebuehren.service} Servicegebühr enthalten. Den genauen Preis sehen Sie vor dem Buchen.`, suggestions: ['Weiter zur Anfrage', 'Was ist die Servicegebühr?'] };
    }
    if (hasAny(t, ['servicegebuehr', 'gebuehr'])) return { ...a, reply: `Die Servicegebühr ist ${ctx.gebuehren.service} je Auftrag. Damit bezahlen Sie die Vermittlung durch BringMove. Den Lieferpreis legt der Kurier fest.` };
    if (ctx.auftraege && ctx.auftraege.length) { const o = ctx.auftraege[0]; return { ...a, action: 'open_order', order_nr: o.nr, reply: `Ihr Auftrag „${o.was}“ kostet insgesamt ${o.gesamt}.` }; }
    return { ...a, reply: `Den Lieferpreis legt der Kurier selbst fest. Dazu kommen ${ctx.gebuehren.service} Servicegebühr. Den Gesamtpreis sehen Sie immer vor dem Buchen. Was möchten Sie transportieren lassen?`, suggestions: ['Einen Schrank', 'Ein Paket', 'Einen Umzug'], frage: 'was' };
  }

  // Wo ist mein Kurier / Status
  if (hasAny(t, WORTE.status) && !hasAny(t, WORTE.transport.filter(w => w !== 'kurier'))) {
    const laufend = (ctx.auftraege || []).filter(o => !o.abgeschlossen);
    if (!laufend.length) return { ...a, action: 'open_orders', reply: 'Sie haben gerade keinen laufenden Auftrag. Möchten Sie etwas transportieren lassen?', suggestions: ['Ich möchte etwas transportieren', 'Meine Aufträge ansehen'] };
    const o = laufend[0];
    return { ...a, action: 'open_order', order_nr: o.nr, reply: `Ihr Auftrag „${o.was}“: ${o.stand}.${o.ankunft ? ` Ankunft ca. ${o.ankunft} Uhr.` : ''} Termin: ${o.termin}.` };
  }

  // Marktplatz
  const produkte = ctx.produkte || [];
  const treffer = produkte.filter(p => p.worte.some(w => t.includes(' ' + norm(w).trim())));
  if (hasAny(t, WORTE.markt) || treffer.length) {
    if (treffer.length) {
      const p = treffer[0];
      return { ...a, action: 'search_market', market_query: p.name, reply: `Im Demo-Marktplatz gibt es ${p.name} für ${p.preis} von ${p.laden}. Lieferung nach Hause ist möglich. Bestellen tun nur Sie selbst.`, suggestions: ['Was kostet die Lieferung?', 'Etwas anderes suchen'] };
    }
    return { ...a, action: 'search_market', market_query: '', reply: 'Im Marktplatz finden Sie Dinge aus Läden in Ihrer Nähe. Was möchten Sie kaufen?', suggestions: produkte.slice(0, 3).map(p => p.name), frage: 'produkt' };
  }

  if (hasAny(t, WORTE.storno)) return { ...a, action: 'open_orders', reply: 'Stornieren geht, solange der Kurier noch nicht unterwegs ist. Sie bekommen dann den vollen Betrag zurück. Öffnen Sie dazu den Auftrag.' };
  if (hasAny(t, WORTE.mensch)) return { ...a, action: 'open_support_chat', reply: 'Gern verbinde ich Sie mit dem BringMove-Team. Tippen Sie auf den Knopf.' };
  if (hasAny(t, WORTE.einstellung)) return { ...a, action: 'open_settings', reply: 'Schriftgröße, Kontrast und Vorlesen stellen Sie unter „Mein Konto“ ein.' };

  // Transport
  const groesse = hasAny(t, WORTE.gross) ? 'gross' : hasAny(t, WORTE.klein) ? 'klein' : hasAny(t, WORTE.mittel) ? 'mittel' : '';
  if (groesse || hasAny(t, WORTE.transport)) {
    const art = groesse === 'klein' ? 'pakete' : groesse === 'gross' ? 'gross' : groesse ? 'moebel' : '';
    const ding = firstHit(t, [...WORTE.mittel, ...WORTE.klein, ...WORTE.gross]);
    const r = { ...a, action: 'fill_transport', art, size: groesse, ...dayTime(t), ...cities(t) };
    const g = (ctx.groessen || []).find(x => x.id === groesse);
    if (!art) return { ...r, reply: 'Gern helfe ich beim Transport. Was soll transportiert werden?', suggestions: ['Ein Paket', 'Ein Möbelstück', 'Ein Umzug'], frage: 'was' };
    const was = ding ? capital(ding.replace('ue', 'ü').replace('oe', 'ö').replace('ae', 'ä')) : 'Ihr Gegenstand';
    return { ...r, reply: `Gern. ${was} passt meist zur Größe „${g ? g.label : groesse}“ (${g ? g.text : ''}). Ich habe das vorgemerkt. Brauchen Sie Hilfe beim Tragen?`,
      suggestions: ['Ja, bitte tragen helfen', 'Nein, danke', 'Was kostet das insgesamt?'], frage: 'tragen' };
  }

  if (hasAny(t, WORTE.danke)) return { ...a, reply: 'Gern geschehen! Kann ich noch etwas für Sie tun?' };
  if (hasAny(t, WORTE.gruss)) return { ...a, reply: 'Guten Tag! Sagen Sie mir einfach, was Sie brauchen.', suggestions: ['Ich möchte etwas transportieren', 'Ich brauche Hilfe beim Aufbauen', 'Ich möchte einkaufen'] };

  return { ...a, reply: 'Das habe ich leider nicht verstanden. Möchten Sie etwas transportieren lassen, Hilfe zu Hause oder etwas einkaufen?',
    suggestions: ['Etwas transportieren', 'Hilfe zu Hause', 'Einkaufen'], frage: 'unklar' };
}
const ASSIST_WORDS_JA = WORTE.ja;
function dayTime(t) {
  const day = t.includes(' uebermorgen') ? 'uebermorgen' : t.includes(' morgen ') || t.endsWith(' morgen ') ? 'morgen' : t.includes(' heute') ? 'heute' : '';
  const time = hasAny(t, ['vormittag', 'vormittags', 'morgens', 'frueh']) ? 'vormittag' : hasAny(t, ['nachmittag', 'nachmittags', 'mittags']) ? 'nachmittag' : hasAny(t, ['abend', 'abends']) ? 'abend' : '';
  return { day, time };
}
function cities(t) {
  const m = t.match(/ von ([a-z][a-z ]{1,30}?) nach ([a-z][a-z ]{1,30}?) (?:bringen|transport|fahren|liefern|bitte|$)/) || t.match(/ von ([a-z]+) nach ([a-z]+)/);
  if (!m) return {};
  const fix = s => capital(s.trim().replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü'));
  return { from_city: fix(m[1]), to_city: fix(m[2]) };
}

/** Status des Servers: KI verfügbar? (Ohne Server, z. B. als einzelne Datei, gilt immer „ohne KI“.) */
let assistMode = { ki: false, checked: false, model: '' };
async function checkAssistMode() {
  if (location.protocol === 'file:') { assistMode = { ki: false, checked: true, model: '' }; return assistMode; }
  try {
    const r = await fetch('api/assistent/status', { cache: 'no-store' });
    const j = r.ok ? await r.json() : {};
    assistMode = { ki: !!j.ki, checked: true, model: j.model || '' };
  } catch { assistMode = { ki: false, checked: true, model: '' }; }
  return assistMode;
}

/** Fragt den Assistenten. history = [{role:'user'|'assistant', text}], ctx = App-Kontext. */
async function askAssistant(text, history, ctx) {
  if (assistMode.ki) {
    try {
      const r = await fetch('api/assistent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ history: history.slice(-12), text, kontext: ctx }) });
      if (r.ok) { const j = await r.json(); return { ...cleanAnswer(j), mode: 'ki' }; }
    } catch { /* weiter mit einfacher Hilfe */ }
    const fb = cleanAnswer(ruleAnswer(text, ctx));
    return { ...fb, reply: 'Die KI ist gerade nicht erreichbar. Einfache Hilfe: ' + fb.reply, mode: 'regel', frage: ruleAnswer(text, ctx).frage || '' };
  }
  const raw = ruleAnswer(text, ctx);
  return { ...cleanAnswer(raw), mode: 'regel', frage: raw.frage || '' };
}
