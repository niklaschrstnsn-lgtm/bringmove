/* Support-Assistent ohne KI (Roadmap „KI-freie Support-Hilfe“, Freigabe Eigentümer 23.12.2026).
 * Feste Regeln: Thema wählen oder kurz schreiben → Antwort mit echten Daten aus dem eigenen Auftrag bzw. Konto
 * und passenden Knöpfen in die App. Der Assistent ändert nie etwas (kein Stornieren, kein Buchen, keine Zahlung) –
 * Knöpfe öffnen nur die Seite, auf der das mit der gewohnten Rückfrage geht.
 * Übergabe an einen Mitarbeiter: jederzeit per Knopf, automatisch bei Schaden, Zahlungsproblem, Betrug, Unfall,
 * Gefahr. Die Übergabe landet als Nachricht im Support-Chat (`support:<uid>`), die Konsole zeigt Thema und Dringlichkeit
 * (Tabelle `support_handovers`). Keine Nicht-ASCII-Zeichen in Regex (Browser-Demo): Umlaute als \u00e4 usw. */
import type { FastifyInstance } from 'fastify';
import { all, one, run, id, now, tx, type Row } from './db.ts';
import { dayLabel, fail, money, str } from './domain.ts';
import { isShopAccount } from './shopaccount.ts';
import { requireAuth } from './auth.ts';
import { postMessage } from './messaging.ts';
import { hitsFor, recordHit, throttle } from './ratelimit.ts';
import { sendSafe, templates } from './email.ts';
import { canDrive } from './team.ts';
import { serviceCents } from './pricing.ts';
import { balance } from './payouts.ts';
import { classifyCase } from './triage.ts';
import { config } from './config.ts';
import { isDirect } from './directpay.ts';
import { pickupIssueOpen } from './issues.ts';

export type BotAction = { label: string; kind: 'open' | 'topic' | 'human'; to?: string; topic?: string; orderId?: string };
export type BotOrder = { id: string; title: string; label: string };
export type BotReply = { topic: string; text: string[]; actions: BotAction[]; orders?: BotOrder[]; handover?: boolean; urgent?: boolean; done?: boolean };
type Priority = 'urgent' | 'high' | 'normal';

/** Themen je Rolle, in der Reihenfolge der Knöpfe. `handover` = sofort an einen Mitarbeiter (mit Dringlichkeit).
 *  `hidden` = kein eigener Knopf, wird nur aus dem geschriebenen Text erkannt (Antworten in INFO). */
const TOPICS: Record<string, { label: string; roles: ('customer' | 'driver' | 'shop')[]; handover?: Priority; hidden?: boolean }> = {
  where: { label: 'Wo ist mein Kurier?', roles: ['customer'] },
  cancel: { label: 'Auftrag stornieren', roles: ['customer'] },
  payment: { label: 'Bezahlung & Gebühren', roles: ['customer'] },
  ride: { label: 'Meine Lieferfahrt', roles: ['driver'] },
  payout: { label: 'Verdienst & Auszahlung', roles: ['driver'] },
  verification: { label: 'Prüfung meines Kontos', roles: ['driver'] },
  account: { label: 'Anmeldung & Konto', roles: ['customer', 'driver', 'shop'] },
  damage: { label: 'Schaden oder Problem bei der Übergabe', roles: ['customer', 'driver'], handover: 'high' },
  payment_problem: { label: 'Problem mit einer Zahlung', roles: ['customer', 'driver'], handover: 'high' },
  safety: { label: 'Betrug, Unfall oder Gefahr', roles: ['customer', 'driver', 'shop'], handover: 'urgent' },
  other: { label: 'Etwas anderes', roles: ['customer', 'driver', 'shop'], handover: 'normal' },
  rude: { label: 'Beschwerde', roles: ['customer', 'driver', 'shop'], handover: 'normal', hidden: true },
  cantdo: { label: 'Gebuchte Fahrt klappt nicht', roles: ['driver'], handover: 'high', hidden: true },
  thanks: { label: 'Danke', roles: ['customer', 'driver', 'shop'], hidden: true },
  how: { label: 'So funktioniert BringMove', roles: ['customer', 'driver'], hidden: true },
  offers: { label: 'Noch keine Angebote', roles: ['customer'], hidden: true },
  change: { label: 'Termin oder Angaben ändern', roles: ['customer'], hidden: true },
  code: { label: 'Codes', roles: ['customer', 'driver'], hidden: true },
  carry: { label: 'Hilfe beim Tragen', roles: ['customer', 'driver'], hidden: true },
  items: { label: 'Was wird transportiert?', roles: ['customer', 'driver'], hidden: true },
  safe: { label: 'Sicherheit', roles: ['customer', 'driver'], hidden: true },
  private: { label: 'Privat oder mit Gewerbe', roles: ['driver'], hidden: true },
  bid: { label: 'Angebot abgeben', roles: ['driver'], hidden: true },
  rate: { label: 'Bewerten', roles: ['customer', 'driver'], hidden: true },
  become: { label: 'Kurier werden', roles: ['customer'], hidden: true },
  insured: { label: 'Versicherung', roles: ['customer', 'driver'], hidden: true },
  area: { label: 'Wo gibt es BringMove?', roles: ['customer', 'driver', 'shop'], hidden: true },
  notify: { label: 'Benachrichtigungen', roles: ['customer', 'driver', 'shop'], hidden: true },
  tech: { label: 'App funktioniert nicht richtig', roles: ['customer', 'driver', 'shop'], hidden: true },
  delete: { label: 'Konto löschen', roles: ['customer', 'driver', 'shop'], hidden: true },
  late: { label: 'Verspätung melden', roles: ['driver'], hidden: true },
  absent: { label: 'Niemand öffnet', roles: ['driver'], hidden: true },
  unpaid: { label: 'Kunde zahlt nicht', roles: ['driver'], hidden: true },
  nojobs: { label: 'Aufträge finden', roles: ['driver'], hidden: true },
  vehicle: { label: 'Fahrzeug oder Transportart ändern', roles: ['driver'], hidden: true },
  shop_hours: { label: 'Öffnungszeiten', roles: ['shop'], hidden: true },
  shop_edit: { label: 'Laden bearbeiten', roles: ['shop'], hidden: true },
  shop_plan: { label: 'Kosten und Abos', roles: ['shop'], hidden: true },
};
/** Kurze feste Antworten. Nur, was es in der App wirklich gibt (gleiche Aussagen wie app/src/lib/help.ts). */
const open = (label: string, to: string): BotAction => ({ label, kind: 'open', to });
const INFO: Record<string, (role: 'customer' | 'driver' | 'shop') => { text: string[]; actions?: BotAction[] }> = {
  thanks: () => ({ text: ['Gern geschehen! Schreib einfach, wenn noch etwas ist.'] }),
  how: r => r === 'driver'
    ? { text: ['Du siehst Aufträge in deiner Nähe und schickst ein Angebot mit deinem eigenen Preis. Bucht der Kunde dich, holst du ab und lieferst.', 'Bei der Abholung gibst du den Abholcode ein, bei der Übergabe den Code des Kunden.'], actions: [open('Aufträge ansehen', '/driver/orders'), open('Hilfe für Kuriere', '/help/kurier')] }
    : { text: ['Du stellst eine Anfrage: was, von wo, wohin und wann. Kuriere aus deiner Region schicken dir Angebote mit ihrem Preis, und du wählst eins aus.', 'Die Anfrage kostet nichts und ist nicht verbindlich. Verbindlich wird es erst, wenn du ein Angebot buchst.'], actions: [open('Transport anfragen', '/customer/request'), open('Häufige Fragen', '/help/faq')] },
  offers: () => ({ text: ['Passende Kuriere in deiner Nähe sehen deine Anfrage und legen ihren Preis selbst fest. Das kann etwas dauern, und wir können kein Angebot garantieren.', 'Sobald eins da ist, bekommst du eine Benachrichtigung. Fotos und ein anderer Tag helfen oft.'], actions: [open('Meine Aufträge', '/customer/orders')] }),
  change: () => ({ text: ['Solange du noch kein Angebot gebucht hast, änderst du deine Anfrage selbst: Auftrag öffnen und auf „Anfrage bearbeiten“ tippen.', 'Ist schon ein Kurier gebucht, hilft dir ein Mitarbeiter weiter. Bis zur Abholung kannst du auch kostenlos stornieren.'], actions: [open('Meine Aufträge', '/customer/orders')] }),
  code: r => r === 'driver'
    ? { text: ['Den Abholcode bekommst du beim Abholen vom Verkäufer, den Übergabe-Code bei der Lieferung vom Kunden.', 'Klappt der richtige Code nicht, schreib „Mitarbeiter“. Dann hilft dir jemand aus unserem Team.'], actions: [open('Lieferfahrt öffnen', '/driver/ride')] }
    : { text: ['Den Übergabe-Code findest du in deinem gebuchten Auftrag. Nenne ihn dem Kurier erst, wenn du alles bekommen hast.', 'Den Abholcode bekommt der Verkäufer. Hat er keine SMS bekommen, steht der Code bei dir im Auftrag zum Weiterschicken.'], actions: [open('Meine Aufträge', '/customer/orders')] },
  carry: r => r === 'driver'
    ? { text: ['Du trägst nur, was du im Angebot zusagst: bis in die Wohnung, bis zur Haustür oder gar nicht. Rechne das Tragen in deinen Preis ein, vor Ort darfst du nichts nachverlangen.'] }
    : { text: ['Gib in der Anfrage an, dass du Hilfe beim Tragen brauchst und welches Stockwerk es ist. Im Angebot steht dann, ob und wie weit der Kurier trägt und wie viele Helfer dabei sind.', 'Extra kostet das nichts: Der Kurier rechnet es in seinen Lieferpreis ein.'], actions: [open('Transport anfragen', '/customer/request')] },
  items: r => ({ text: ['Transportiert wird fast alles, was sicher zu bewegen ist, zum Beispiel Möbel, Geräte oder Kartons. Nicht erlaubt sind Gefahrstoffe, Waffen, Tiere und verderbliche Lebensmittel.',
    r === 'driver' ? 'Du entscheidest selbst, was in dein Fahrzeug passt.' : 'Größe und Gewicht gibst du in der Anfrage an. Die Kuriere entscheiden danach, ob es bei ihnen passt.'], actions: r === 'driver' ? [] : [open('Transport anfragen', '/customer/request')] }),
  safe: () => ({ text: ['Jeder Kurier reicht Ausweis und ein Live-Selfie ein, beim Auto auch Fahrzeugdaten. Unser Team sieht das von Hand durch, bevor ein Kurier Aufträge sehen kann.', 'Dazu gibt es Codes und Fotos bei Abholung und Übergabe. Deine genaue Adresse sieht nur der Kurier, den du gebucht hast.'], actions: [open('Mehr zur Sicherheit', '/help/thema/sicherheit')] }),
  private: () => ({ text: ['Privat ohne Gewerbe gehen gelegentliche Lieferungen bis 250 € im Kalenderjahr, mit dem Auto, dem Rad oder zu Fuß. Deinen Stand siehst du im Profil.', 'Wer regelmäßig liefert, braucht ein eigenes Gewerbe. Um Gewerbe, Steuern und Versicherung kümmerst du dich selbst.'], actions: [open('Profil öffnen', '/driver/profile')] }),
  bid: () => ({ text: ['Öffne unter „Aufträge“ eine Anfrage, stell deinen Preis ein und tippe auf „Angebot abgeben“. Den Preis legst du selbst fest.', 'Der Kunde entscheidet, welches Angebot er bucht.'], actions: [open('Aufträge ansehen', '/driver/orders')] }),
  rate: r => ({ text: ['Bewerten kannst du nach der Übergabe direkt im abgeschlossenen Auftrag.'], actions: [r === 'driver' ? open('Lieferfahrten ansehen', '/driver/orders') : open('Meine Aufträge', '/customer/orders')] }),
  become: () => ({ text: ['Kurier wirst du über eine Registrierung als Kurier. Du musst mindestens 18 sein und reichst Ausweis und ein Live-Selfie ein, beim Auto auch Fahrzeugdaten.'], actions: [open('Hilfe für Kuriere', '/help/kurier')] }),
  insured: r => r === 'driver'
    ? { text: ['Um deine Versicherung kümmerst du dich selbst. Private Versicherungen decken bezahlte Lieferungen oft nicht ab. Frag deine Versicherung, bevor du das erste Mal lieferst.'] }
    : { text: ['Den Vertrag über die Lieferung schließt du direkt mit dem Kurier. Um seine Versicherung kümmert sich jeder Kurier selbst, BringMove vermittelt nur den Kontakt.', 'Ist schon etwas beschädigt? Dann schreib „Schaden“, und ein Mitarbeiter meldet sich.'] },
  area: () => ({ text: ['BringMove startet in Darmstadt und Umgebung. Danach kommen weitere Städte dazu.'] }),
  notify: () => ({ text: ['Mitteilungen und Ton stellst du unter „Benachrichtigungen“ ein. Dort siehst du auch, ob dieses Gerät Mitteilungen erlaubt.'], actions: [open('Benachrichtigungen öffnen', '/settings')] }),
  tech: () => ({ text: ['Schließ BringMove einmal ganz und öffne es neu. Prüfe auch, ob du Internet hast.', 'Bleibt das Problem, schreib „Mitarbeiter“. Dann kümmert sich jemand aus unserem Team darum.'] }),
  delete: r => ({ text: ['Dein Konto löschst du im Profil oder dort unter „Einstellungen“, ganz unten mit „Konto löschen“. Du wirst vorher noch einmal gefragt.'], actions: [open('Profil öffnen', r === 'driver' ? '/driver/profile' : r === 'shop' ? '/shop/mine' : '/customer/profile')] }),
  late: () => ({ text: ['Öffne deine Lieferfahrt und tippe auf „Verspätung melden“. Der Kunde sieht die neue Zeit sofort.'], actions: [open('Lieferfahrt öffnen', '/driver/ride')] }),
  absent: () => ({ text: ['Schick im Auftrags-Chat „Niemand öffnet.“ und warte kurz.', 'Meldet sich niemand, melde das Problem in deiner Lieferfahrt. Oder schreib hier „Mitarbeiter“.'], actions: [open('Lieferfahrt öffnen', '/driver/ride')] }),
  unpaid: () => ({ text: config.directPay
    ? ['Gib den Gegenstand noch nicht heraus und tippe im Auftrag auf „Problem melden“.', 'BringMove hat kein Geld vom Kunden und kann es dir nicht auszahlen. Unser Team hilft aber bei der Klärung: Schreib „Mitarbeiter“.']
    : ['Der Kunde bezahlt über BringMove, bevor du losfährst. Nimm kein Bargeld an.', 'Stimmt etwas nicht, schreib „Mitarbeiter“.'], actions: [open('Problem melden', '/problem')] }),
  nojobs: () => ({ text: ['Geh auf der Startseite online. Unter „Aufträge“ steht oben, was zu deinen Transportarten, Zeiten und deinem Umkreis passt.', 'Ist nichts dabei, vergrößere dein Einsatzgebiet oder deine Zeiten. Manchmal gibt es gerade einfach keine Aufträge.'], actions: [open('Aufträge ansehen', '/driver/orders'), open('Einsatzgebiet ändern', '/driver/area')] }),
  vehicle: () => ({ text: ['Das änderst du unter „Transportarten“. Ein neues Auto prüfen wir zuerst.'], actions: [open('Transportarten öffnen', '/driver/modes')] }),
  shop_hours: () => ({ text: ['Deine Öffnungszeiten änderst du unter „Mein Laden“ → „Profil und Öffnungszeiten“.'], actions: [open('Mein Laden öffnen', '/shop/mine')] }),
  shop_edit: () => ({ text: ['Dein Profil, Adresse und Impressum änderst du unter „Mein Laden“.', 'Neue Angaben sieht unser Team kurz durch. Den Stand siehst du auch dort.'], actions: [open('Mein Laden öffnen', '/shop/mine')] }),
  shop_plan: () => ({ text: ['Dein Eintrag bei BringMove ist kostenlos. Daraus wird nicht von selbst ein Abo.', 'Hast du Fragen zu einem Abo oder einer Rechnung, schreib „Mitarbeiter“.'] }),
};
export const topicLabel = (t: string | null | undefined) => (t && TOPICS[t]?.label) || 'Allgemeines Anliegen';
const roleOf = (role: string): 'customer' | 'driver' | 'shop' => (role === 'driver' || role === 'shop' ? role : 'customer');
const topicsFor = (role: string) => Object.entries(TOPICS).filter(([, t]) => t.roles.includes(roleOf(role)));
const topicButtons = (role: string): BotAction[] => topicsFor(role).filter(([, t]) => !t.hidden).map(([k, t]) => ({ label: t.label, kind: 'topic', topic: k }));
const HUMAN: BotAction = { label: 'Mit einem Mitarbeiter sprechen', kind: 'human' };

/** Freitext → Thema. Reihenfolge zählt: Gefahr zuerst, dann der Wunsch nach einem Menschen, dann die Themen (spezielle vor allgemeinen).
 *  Ein Treffer gilt nur, wenn es das Thema für die Rolle gibt, sonst geht es mit der nächsten Zeile weiter. */
const WORDS: [string, RegExp][] = [
  ['safety', /(betrug|betrogen|bedroh|polizei|gestohlen|diebstahl|unfall|verletz|gewalt|bel\u00e4stig|notfall)/i],
  ['human', /(mitarbeiter|mensch|\bchef|echte[nr]? person|jemand(em|en)? (sprechen|reden|schreiben)|anruf|ruf(en|t)? .*(an|zur\u00fcck)\b|telefon(?!nummer)|hilft (mir )?(leider )?nicht|nicht geholfen)/i],
  ['start', /^\W*((hallo|hi|hey|moin|servus|guten (tag|morgen|abend))\W*)?((ich )?(brauche |bitte )?(eure |deine |ihre )?(hilfe( bitte)?|(bitte )?helfen sie mir|(kannst du|k\u00f6nnen sie) mir helfen)|(ich habe |hab )?(mal )?(eine |ne )?(kurze )?frage)?\W*$/i],
  ['thanks', /^\W*(ok(ay)?|super|alles klar|vielen dank|danke( sch\u00f6n| dir| euch)?|dankesch\u00f6n)(\W+(danke|vielen dank))?\W*$/i],
  ['rude', /(unfreundlich|unversch\u00e4mt|frech|beleidig|beschimpf|beschwer|respektlos)/i],
  // Kurier: Probleme rund um eine gebuchte Fahrt
  ['unpaid', /(zahlt (mir )?nicht|nicht bezahlt|will nicht (be)?zahlen|kein geld (bekommen|dabei))/i],
  ['cantdo', /(panne|reifen|(auto|wagen|rad|transporter) (ist |geht )?(kaputt|defekt)|bin krank|absag|storn|(kann|schaffe) .*nicht .*(machen|fahren|kommen|liefern|abholen|schaffen)|schaffe .*nicht|(adresse|stra\u00dfe|hausnummer) .*(falsch|stimmt nicht)|passt nicht (in|ins|rein|hinein))/i],
  ['late', /(versp\u00e4t|zu sp\u00e4t|sp\u00e4ter (da|kommen)|im stau)/i],
  ['absent', /(niemand|keiner) (da|\u00f6ffnet|macht auf|zu ?hause)|(macht|\u00f6ffnet) .*nicht|nicht (da|zu ?hause|erreichbar)|meldet sich nicht|geht nicht (ans|ran)/i],
  ['nojobs', /(kein(e|en)?|wo (sind|finde ich)( die)?|wie (bekomme|finde) ich) .*(auftrag|auftr\u00e4ge|fahrten)/i],
  ['vehicle', /((fahrzeug|auto|wagen|kennzeichen|transportart).*(\u00e4nder|wechsel|tausch|eintrag|hinzu)|mit dem (fahrrad|rad|lastenrad|roller)|(neues|anderes) (auto|fahrzeug|kennzeichen))/i],
  ['damage', /(besch\u00e4digt|kaputt|schaden(?!ersatz)|zerkratzt|zerbrochen|kratzer|macke|delle|riss\b|gebrochen|fehlt|verloren|falsch geliefert|nicht angekommen)/i],
  ['payment_problem', /(doppelt|abgebucht|falsch berechnet|erstatt|geld (zur\u00fcck|wieder)|zahlung (ist )?fehlgeschlagen|zu viel (geld )?(be)?zahlt|(will|verlangt|m\u00f6chte) .*(mehr|extra|vorher|vorab) .*(geld|bezahl|zahl)|mehr geld|vorkasse|im voraus)/i],
  ['delete', /((konto|account|profil|meine daten).*l\u00f6sch|l\u00f6sch.*(konto|account|profil|meine daten))/i],
  ['cancel', /(storn|absag|zur\u00fcckziehen|abbrechen|nicht mehr brauch|brauche .*(doch nicht|nicht mehr|keinen? .*mehr)|doch (nicht|kein(e|en)?)\b|hat sich erledigt|(auftrag|anfrage).*l\u00f6sch)/i],
  ['private', /(privat|250|ohne gewerbe|nebenbei|wie ?viel .*verdien|steuer)/i],
  ['bid', /(angebot .*(ab|mach|\u00e4nder|zur\u00fcck)|(mein|einen) preis|gebot)/i],
  ['payout', /(auszahl|werde ich bezahlt|verdienst|iban|bankkonto|mein geld|einnahmen)/i],
  ['verification', /(pr\u00fcfung|gepr\u00fcft|ausweis|selfie|f\u00fchrerschein|freigabe|freigeschaltet|gewerbe)/i],
  // Geschäfte
  ['shop_hours', /(\u00f6ffnungszeit|ge\u00f6ffnet|geschlossen|feiertag|urlaub)/i],
  ['shop_plan', /(\babo|tarif|\bplus\b|business|kost|preis|rechnung)/i],
  ['shop_edit', /(bild|foto|logo|artikel|produkt|angebot|beschreibung|adresse|impressum|sichtbar|laden|seite)/i],
  // Kunde
  ['offers', /(kein(e|en)? .*angebot|noch kein(e|en)? kurier|niemand meldet|keiner meldet|meldet sich kein|wann kommen .*angebote)/i],
  ['insured', /(versicher|haftet|haftung|haftpflicht|schadenersatz|wer zahlt bei)/i],
  ['become', /(kurier werden|werde ich kurier|als kurier|selbst fahren|geld verdienen)/i],
  ['account', /(passwort|anmeld|login|einloggen|einlogg|konto|e-?mail|handynummer|telefonnummer|sms|best\u00e4tigungs(code|link|mail)|registrier|gesperrt|datenschutz|meine daten|profilbild)/i],
  ['code', /(\bcode|\bpin\b|abholcode|\u00fcbergabe-?(code|pin))/i],
  ['carry', /(trag(en|e|t)\b|tragehilfe|schlepp|helfer|stockwerk|etage|aufzug|treppe|\bstock\b)/i],
  ['where', /((kurier|fahrer|bote|niemand|keiner|sofa|paket|sachen) .*(\bda\b|kommt|komme|gekommen|erschienen|angekommen)|(wo|wann) .*(kurier|fahrer|bote)|warte (seit|schon|immer|noch)|nicht erschienen|kommt (heute|noch)|geht nicht (ans|ran)|(schon|bereits) abgeholt|wo (ist|bleibt|bleiben|sind)|wann kommt|kommt (der|mein|nicht)|status|unterwegs|ankunft|versp\u00e4t|zu sp\u00e4t|nicht (gekommen|da)\b|meldet sich nicht|wie lange .*(noch|kurier|liefer)|lieferung verfolgen)/i],
  ['change', /(\u00e4nder|anpass|verschieb|verleg|ander(er|en|e|es) (tag|termin|uhrzeit|zeit|datum)|sp\u00e4ter abholen|neuer termin|vertippt|falsch(e|en|er|es)? (adresse|stra\u00dfe|hausnummer|plz|postleitzahl|angabe|datum|tag|termin|gr\u00f6\u00dfe|foto|bild|eingegeben))/i],
  ['items', /(darf ich|was darf|erlaubt|verboten|\btier|wie (gro\u00df|schwer)|zu (gro\u00df|schwer)|gewicht|was (kann|k\u00f6nnt|transportiert)|kann ich .*(liefern|transportieren|bringen|abholen)|transportiert ihr)/i],
  ['safe', /(sicher|vertrau|trauen|seri\u00f6s|wer sind die kuriere)/i],
  ['rate', /(bewert|sterne)/i],
  ['area', /(liefert ihr|liefert bringmove|welche (st\u00e4dte|orte|region)|welcher stadt|in meiner stadt|gibt es (euch|bringmove)|wo (seid ihr|gibt es euch)|auch (nach|in) [a-z]|einsatzgebiet|liefergebiet)/i],
  ['notify', /(mitteilung|benachrichtig|push|\bton\b|klingelt)/i],
  ['tech', /(funktioniert (die app |das )?nicht|app (geht|l\u00e4dt|startet) nicht|geht nicht|h\u00e4ngt|l\u00e4dt (ewig|langsam)|abgest\u00fcrzt|st\u00fcrzt|fehlermeldung|fehler|l\u00e4dt nicht|bildschirm|\bbug\b)/i],
  ['how', /(wie (funktioniert|geht|l\u00e4uft|stelle|starte|bestelle|buche)|was ist bringmove|was macht bringmove|anleitung|wie lange dauert)/i],
  ['where', /(lieferung|abholung)/i],
  ['ride', /(lieferfahrt|fahrt|navigation|\bnavi\b|adresse|wohin|abholort|lieferort)/i],
  ['payment', /(zahl|kost|umsonst|gratis|wie ?viel|quittung|preis|geb\u00fchr|rechnung|beleg|trinkgeld|\bbar\b|paypal|\u00fcberweis|teuer)/i],
];
export function topicFromText(text: string, role: string): string | null {
  const exact = topicsFor(role).find(([, d]) => d.label.toLowerCase() === text.trim().toLowerCase()); // angetippter Vorschlag im Support-Chat
  if (exact) return exact[0];
  for (const [k, re] of WORDS) {
    if (!re.test(text)) continue;
    if (k === 'human' || k === 'start') return k;
    if (TOPICS[k].roles.includes(roleOf(role))) return k;
    if (roleOf(role) !== 'shop' && (k === 'ride' || k === 'where')) return roleOf(role) === 'driver' ? 'ride' : 'where';
  }
  return null;
}

const ACTIVE = `('open','confirmed','at_pickup','in_transit','at_dropoff')`;
const orderLabel = (o: Row) => `${o.title} · ${o.win_date ? dayLabel(o.win_date) : ''}${o.win_slot ? `, ${o.win_slot} Uhr` : ''}`.replace(/ · $/, '');
const firstName = (uid: string | null) => (uid ? one('SELECT first_name FROM users WHERE id = ?', uid)?.first_name ?? 'Dein Kurier' : 'Dein Kurier');
function myOrders(uid: string, role: string) {
  return roleOf(role) === 'driver'
    ? all(`SELECT * FROM orders WHERE (driver_id = ? OR assigned_driver_id = ?) AND status IN ('confirmed','at_pickup','in_transit','at_dropoff') ORDER BY win_date, win_slot`, uid, uid)
    : all(`SELECT * FROM orders WHERE customer_id = ? AND status IN ${ACTIVE} ORDER BY CASE status WHEN 'open' THEN 1 ELSE 0 END, win_date, win_slot`, uid);
}
function ownOrder(uid: string, orderId: string) {
  const o = one('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || (o.customer_id !== uid && !canDrive(o, uid))) fail(404, 'not_found', 'Auftrag nicht gefunden.');
  return o!;
}
const testNote = () => (!config.directPay && config.paymentProvider !== 'stripe' ? ['Hinweis: Zurzeit läuft alles als Testzahlung, es fließt kein echtes Geld.'] : []);

/** Stand eines Auftrags in einfachen Sätzen, für Kunde und Kurier. */
function orderState(o: Row, forDriver: boolean): { text: string[]; actions: BotAction[] } {
  const who = firstName(o.assigned_driver_id ?? o.driver_id);
  const when = o.win_date ? `${dayLabel(o.win_date)} zwischen ${o.win_slot} Uhr` : 'zum vereinbarten Termin';
  const delay = one(`SELECT new_time, status FROM delays WHERE order_id = ? AND status != 'declined' ORDER BY created_at DESC LIMIT 1`, o.id);
  const delayText = delay ? [`Der Kurier hat eine Verspätung gemeldet: neue Zeit ca. ${delay.new_time} Uhr.`] : [];
  const open = forDriver ? { label: 'Lieferfahrt öffnen', kind: 'open' as const, to: '/driver/ride' } : { label: 'Auftrag öffnen', kind: 'open' as const, to: `/customer/order/${o.id}` };
  switch (o.status) {
    case 'open': {
      const n = one(`SELECT COUNT(*) n FROM offers WHERE order_id = ? AND status = 'pending'`, o.id)!.n as number;
      return { text: [`„${o.title}“ ist noch eine offene Anfrage – es ist noch kein Kurier gebucht.`, n ? `Du hast ${n === 1 ? 'ein Angebot' : `${n} Angebote`}. Wähle eins aus, dann steht dein Kurier fest.` : 'Bisher gibt es noch keine Angebote. Sobald ein Kurier ein Angebot macht, bekommst du eine Benachrichtigung.'],
        actions: [n ? { label: 'Angebote ansehen', kind: 'open', to: `/customer/offers/${o.id}` } : open] };
    }
    case 'confirmed': return { text: [forDriver ? `Abholung von „${o.title}“: ${when}.` : o.set_off_at ? `${who} ist auf dem Weg zur Abholung von „${o.title}“.` : `${who} holt „${o.title}“ ${when} ab.`, ...delayText], actions: [open] };
    case 'at_pickup': return { text: [forDriver ? 'Du bist am Abholort. Lass dir den Abholcode nennen.' : `${who} ist gerade am Abholort von „${o.title}“.`, ...delayText], actions: [open] };
    case 'in_transit': return { text: [forDriver ? `„${o.title}“ ist unterwegs zum Lieferort.` : `„${o.title}“ ist unterwegs zu dir. ${who} fährt gerade zum Lieferort.`, ...delayText],
      actions: forDriver ? [open] : [{ label: 'Lieferung verfolgen', kind: 'open', to: `/customer/track/${o.id}` }, open] };
    case 'at_dropoff': return { text: forDriver ? ['Du bist am Lieferort. Der Kunde nennt dir den Übergabe-Code.'] : [`${who} ist am Lieferort. Nenne bei der Übergabe deinen 4-stelligen Übergabe-Code.`],
      actions: forDriver ? [open] : [{ label: 'Übergabe-Code anzeigen', kind: 'open', to: `/customer/code/${o.id}` }, open] };
    default: return { text: [`„${o.title}“ ist abgeschlossen.`], actions: [open] };
  }
}

function cancelState(o: Row): { text: string[]; actions: BotAction[] } {
  const open = { label: 'Zum Auftrag (dort stornieren)', kind: 'open' as const, to: `/customer/order/${o.id}` };
  if (o.status === 'open') return { text: [`Deine Anfrage „${o.title}“ ist noch nicht gebucht. Du kannst sie jederzeit kostenlos zurückziehen.`], actions: [open] };
  if (o.status === 'confirmed') return { text: [`„${o.title}“ kannst du bis zur Abholung kostenlos stornieren.${isDirect(o.id) ? '' : ' Du bekommst den vollen Betrag zurück.'}`, 'Auf der Auftragsseite unten auf „Auftrag stornieren“ tippen – du wirst vorher noch einmal gefragt.'], actions: [open] };
  if (o.status === 'at_pickup' && pickupIssueOpen(o)) return { text: ['Die Abholung war nicht möglich. Du kannst jetzt kostenlos stornieren oder einen neuen Termin wählen.'], actions: [open] };
  return { text: [`„${o.title}“ wurde schon abgeholt. Ab der Abholung ist keine Stornierung mehr möglich.`, 'Gibt es ein Problem? Dann hilft dir ein Mitarbeiter persönlich weiter.'], actions: [HUMAN] };
}

/** Antwort des Assistenten. `topic` aus einem Knopf, `text` aus dem Eingabefeld, `orderId` nach der Auftragswahl. */
export function botReply(uid: string, role: string, input: { topic?: string; text?: string; orderId?: string }): BotReply {
  const u = one('SELECT first_name FROM users WHERE id = ?', uid);
  let topic = input.topic ?? '';
  if (!topic && input.text) {
    const t = topicFromText(input.text, role);
    if (!t) return { topic: 'unknown', text: ['Dazu habe ich leider keine passende Antwort.', 'Wähle ein Thema – oder sprich direkt mit einem Mitarbeiter.'], actions: [...topicButtons(role), HUMAN] };
    if (t === 'human') return { topic: 'other', text: ['Gern verbinde ich dich mit einem Mitarbeiter.', 'Schreib kurz, worum es geht – unser Team antwortet dir im Support-Chat.'], actions: [], handover: true };
    topic = t;
  }
  if (topic === 'start') return { topic, text: [`Hallo${u?.first_name ? ` ${u.first_name}` : ''}! Ich bin der BringMove-Assistent.`, 'Wobei kann ich dir helfen? Wähle ein Thema oder schreib kurz dein Anliegen.'], actions: topicButtons(role) };
  const def = TOPICS[topic];
  if (!def || !def.roles.includes(roleOf(role))) fail(400, 'topic', 'Dieses Thema gibt es nicht.');
  if (def.handover) {
    const intro: Record<string, string[]> = {
      damage: ['Das tut mir leid! Ein Schaden oder ein Problem bei der Übergabe klärt bei uns immer ein Mitarbeiter persönlich.', 'Schreib kurz, was passiert ist. Fotos kannst du über „Problem melden“ am Auftrag schicken.'],
      payment_problem: ['Probleme mit einer Zahlung klärt bei uns immer ein Mitarbeiter persönlich.', 'Schreib kurz, was nicht stimmt – zum Beispiel welcher Betrag und wann.'],
      safety: ['Bei Gefahr bitte sofort die 110 (Polizei) oder 112 (Notruf) wählen.', 'Ich gebe dein Anliegen sofort und als dringend an unser Team weiter. Schreib kurz, was passiert ist.'],
      other: ['Gern verbinde ich dich mit einem Mitarbeiter.', 'Schreib kurz, worum es geht – unser Team antwortet dir im Support-Chat.'],
      rude: ['Das tut mir leid. Eine Beschwerde sieht sich bei uns immer ein Mitarbeiter an.', 'Schreib kurz, was passiert ist.'],
      cantdo: ['Klappt eine gebuchte Fahrt nicht, klärt das sofort ein Mitarbeiter mit dir.', 'Schreib kurz, um welche Fahrt es geht und was los ist.'],
    };
    return { topic, text: intro[topic], actions: [], handover: true, urgent: def.handover === 'urgent' };
  }

  // Themen mit Auftrag: erst den Auftrag wählen, wenn es mehrere gibt
  if (['where', 'cancel', 'ride'].includes(topic)) {
    const orders = myOrders(uid, role);
    if (input.orderId) {
      const o = ownOrder(uid, input.orderId);
      const r = topic === 'cancel' ? cancelState(o) : orderState(o, roleOf(role) === 'driver');
      return { topic, ...r, done: true };
    }
    if (!orders.length) return { topic, done: true,
      text: roleOf(role) === 'driver' ? ['Du hast gerade keine gebuchte Lieferfahrt.', 'Neue Aufträge findest du unter „Aufträge“, sobald du online bist.'] : ['Du hast gerade keinen laufenden Auftrag.', 'Frühere Aufträge findest du unter „Aufträge“ → „Vergangen“.'],
      actions: [roleOf(role) === 'driver' ? { label: 'Aufträge ansehen', kind: 'open', to: '/driver/orders' } : { label: 'Transport anfragen', kind: 'open', to: '/customer/request' }] };
    if (orders.length === 1) { const r = topic === 'cancel' ? cancelState(orders[0]) : orderState(orders[0], roleOf(role) === 'driver'); return { topic, ...r, done: true }; }
    return { topic, text: ['Um welchen Auftrag geht es?'], actions: [], orders: orders.slice(0, 6).map(o => ({ id: o.id, title: o.title, label: orderLabel(o) })) };
  }
  if (topic === 'payment' && config.directPay) return { topic, done: true, text: [
    'BringMove kostet dich nichts. Du zahlst nur den Lieferpreis, und zwar direkt an den Kurier.',
    'Bezahlt wird bei der Übergabe. Wie der Kurier bezahlt werden kann, zum Beispiel bar, steht beim Angebot und im Auftrag. Gib ihm danach deinen Übergabe-Code.',
    'Zahle nichts im Voraus. BringMove nimmt kein Geld an und kann deshalb auch nichts erstatten.'],
    actions: [{ label: 'Meine Aufträge', kind: 'open', to: '/customer/orders' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payment') return { topic, done: true, text: [
    `So bezahlst du: Beim Buchen zahlst du den Lieferpreis des Kuriers plus ${money(serviceCents())} Servicegebühr – alles in einer Zahlung über BringMove.`,
    'Der Kurier bekommt sein Geld erst, wenn du die Übergabe mit deinem Übergabe-Code bestätigt hast. Stornierst du vor der Abholung, bekommst du den vollen Betrag zurück.',
    'Belege findest du am abgeschlossenen Auftrag.', ...testNote()],
    actions: [{ label: 'Meine Aufträge', kind: 'open', to: '/customer/orders' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payout' && config.directPay) return { topic, done: true, text: [
    'Der Kunde bezahlt dich direkt bei der Übergabe. Du bekommst den ganzen Lieferpreis, BringMove zieht nichts ab.',
    'Lass dir das Geld geben, bevor du den Übergabe-Code eingibst. Womit Kunden dich bezahlen können, stellst du unter „Verdienst“ ein.'],
    actions: [{ label: 'Verdienst öffnen', kind: 'open', to: '/driver/earnings' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  if (topic === 'payout') {
    const b = balance(uid);
    return { topic, done: true, text: [
      `Dein Verdienst, der jetzt ausgezahlt werden kann: ${money(b.available)}.`,
      ...(b.held > 0 ? [`${money(b.held)} sind noch zurückgehalten, weil zu diesen Fahrten ein Fall offen ist.`] : []),
      'Dein Verdienst wird freigegeben, sobald die Übergabe mit dem Übergabe-Code bestätigt ist. Die Auszahlung beantragst du unter „Verdienst“.', ...testNote()],
      actions: [{ label: 'Verdienst öffnen', kind: 'open', to: '/driver/earnings' }, { label: 'Problem mit einer Zahlung', kind: 'topic', topic: 'payment_problem' }] };
  }
  if (topic === 'verification') {
    const d = one('SELECT verification, reject_reason FROM drivers WHERE user_id = ?', uid);
    const v = d?.verification ?? 'incomplete';
    const text = v === 'verified' ? ['Dein Konto ist geprüft und freigeschaltet. Du kannst Aufträge annehmen.']
      : v === 'pending' ? ['Deine Unterlagen sind eingereicht und werden gerade von unserem Team geprüft. Du bekommst eine Benachrichtigung, sobald die Prüfung fertig ist.']
      : v === 'rejected' ? ['Deine Prüfung wurde leider nicht freigegeben.', ...(d?.reject_reason ? [`Grund: ${d.reject_reason}`] : []), 'Du kannst deine Unterlagen korrigieren und neu einreichen.']
      : ['Deine Anmeldung als Kurier ist noch nicht vollständig. Geprüft werden Ausweis und Selfie, mit Auto auch das Fahrzeug.'];
    return { topic, done: true, text, actions: v === 'verified' ? [{ label: 'Profil öffnen', kind: 'open', to: '/driver/profile' }] : [{ label: v === 'pending' ? 'Stand ansehen' : 'Anmeldung fortsetzen', kind: 'open', to: '/driver/onboarding' }] };
  }
  if (INFO[topic]) return { topic, done: true, actions: [], ...INFO[topic](roleOf(role)) };
  // account
  return { topic, done: true, text: [
    'Passwort vergessen? Über „Passwort vergessen?“ bekommst du einen Link per E-Mail.',
    'E-Mail oder Handynummer bestätigen, Passwort ändern und deine Daten findest du im Profil.'],
    actions: [{ label: 'Passwort vergessen', kind: 'open', to: '/forgot' }, { label: 'Passwort ändern', kind: 'open', to: '/password' }, { label: 'Datenschutz & meine Daten', kind: 'open', to: '/privacy' }] };
}

/** Übergabe an einen Mitarbeiter: Nachricht in den Support-Chat + Eintrag mit Thema und Dringlichkeit für die Konsole. */
export function handover(uid: string, role: string, b: { topic?: string; orderId?: string; note?: string; steps?: unknown }) {
  const topic = b.topic && TOPICS[b.topic]?.roles.includes(roleOf(role)) ? b.topic : 'other';
  const o = b.orderId ? ownOrder(uid, b.orderId) : null;
  const note = b.note ? str(b as any, 'note', { max: 1000 }) : '';
  throttle('handover:' + uid, 5, 60 * 60_000, 'Du hast schon mehrere Anfragen an unser Team geschickt. Wir melden uns im Support-Chat bei dir.');
  const steps = (Array.isArray(b.steps) ? b.steps : []).filter(s => typeof s === 'string').slice(-8).map(s => String(s).slice(0, 80));
  const order: Priority[] = ['normal', 'high', 'urgent'];
  const base = TOPICS[topic].handover ?? 'normal', tri = note ? classifyCase(topicLabel(topic), note).priority : 'normal';
  const priority = order[Math.max(order.indexOf(base), order.indexOf(tri))];
  const lines = [`Ich möchte mit einem Mitarbeiter sprechen.`, `Thema: ${topicLabel(topic)}`, ...(o ? [`Auftrag: ${o.title} (${o.id})`] : []), ...(note ? [`Nachricht: ${note}`] : []), ...(steps.length ? [`Beim Assistenten angesehen: ${steps.join(', ')}`] : [])];
  const thread = `support:${uid}`;
  tx(() => { postMessage(thread, uid, lines.join('\n')); connect(uid, topic, o?.id ?? null, priority); });
  tellTeam(topic, priority);
  return { thread, priority };
}
/** Eintrag für die Konsole + Hinweis im Chat, dass jetzt das Team dran ist */
function connect(uid: string, topic: string, orderId: string | null, priority: Priority) {
  run('UPDATE support_handovers SET answered_at = ? WHERE user_id = ? AND answered_at IS NULL', now(), uid); // ältere offene Übergabe ersetzt
  run('INSERT INTO support_handovers (id, user_id, topic, order_id, priority, created_at) VALUES (?,?,?,?,?,?)', id('ho'), uid, topic, orderId, priority, now());
  postMessage(`support:${uid}`, null, priority === 'urgent' ? 'Dein Anliegen ist als dringend an unser Team weitergegeben. Bei Gefahr bitte sofort 110 oder 112 wählen.' : 'Dein Anliegen ist an unser Team weitergegeben. Ein Mitarbeiter antwortet dir hier im Chat.', true);
}
/** Kurze Mail an alle aktiven Mitarbeiter, die Chats beantworten dürfen – ohne Namen und Nachricht, nur Thema und Link zur Konsole.
 *  Höchstens eine je Viertelstunde und Dringlichkeit, damit viele Übergaben nicht das Postfach füllen. Läuft im Hintergrund. */
function tellTeam(topic: string, priority: Priority) {
  const key = 'handovermail:' + (priority === 'urgent' ? 'urgent' : 'normal');
  if (hitsFor(key, 15 * 60_000)) return;
  recordHit(key);
  for (const s of all(`SELECT u.email, u.first_name FROM staff s JOIN users u ON u.id = s.user_id WHERE s.active = 1 AND s.staff_role IN ('owner','admin','support') AND u.deleted_at IS NULL`))
    void sendSafe(s.email, 'staffHandover', templates.staffHandover(s.first_name, topicLabel(topic), priority === 'urgent'));
}

/* ---------- Support-Chat: der Assistent antwortet direkt auf die geschriebene Nachricht ---------- */
/** messages.system = 2: Antwort des Assistenten (ältere App-Versionen zeigen sie als Hinweiszeile). Zählt nicht als Antwort des Teams. */
const BOT = 2, HUMAN_MS = 24 * 3600_000;
const UNKNOWN = 'Das habe ich noch nicht verstanden.';
const ASK_HUMAN = 'Mit einem Mitarbeiter sprechen';
/** Wer ist dran? waiting = an das Team übergeben, human = Mitarbeiter hat in den letzten 24 Stunden geschrieben, bot = Assistent */
export function chatState(uid: string): 'bot' | 'waiting' | 'human' {
  if (openHandover(uid)) return 'waiting';
  return one(`SELECT 1 FROM messages WHERE thread = ? AND sender_id IS NULL AND system = 0 AND body NOT LIKE 'Willkommen bei BringMove!%' AND created_at > ? LIMIT 1`, `support:${uid}`, now() - HUMAN_MS) ? 'human' : 'bot';
}
/** Antwort auf eine Nachricht im Support-Chat. Nichts, solange ein Mensch dran ist. Zweimal nicht verstanden → Übergabe. */
export function answerInChat(uid: string, role: string, text: string) {
  if (chatState(uid) !== 'bot') { // ein Mensch ist dran: nur eine neue Gefahr wird noch sofort als dringend weitergegeben
    if (topicFromText(text, role) === 'safety' && openHandover(uid)?.priority !== 'urgent') { connect(uid, 'safety', null, 'urgent'); tellTeam('safety', 'urgent'); }
    return;
  }
  const thread = `support:${uid}`, say = (lines: string[]) => { postMessage(thread, null, lines.join('\n'), BOT); };
  const pass = (topic: string) => {
    const base = TOPICS[topic]?.handover ?? 'normal', tri = classifyCase(topicLabel(topic), text).priority, order: Priority[] = ['normal', 'high', 'urgent'];
    const priority = order[Math.max(order.indexOf(base), order.indexOf(tri))];
    connect(uid, topic, null, priority); tellTeam(topic, priority);
  };
  const r = botReply(uid, role, { text });
  if (r.topic === 'unknown') {
    const last = one('SELECT body, created_at FROM messages WHERE thread = ? AND system = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', thread, BOT);
    if (last?.body.startsWith(UNKNOWN) && last.created_at > now() - 3600_000) return pass('other');
    return say([UNKNOWN, 'Beschreib es bitte mit anderen Worten oder tippe unten auf ein Thema. Möchtest du lieber mit einem Menschen schreiben, tippe auf „Mit einem Mitarbeiter sprechen“.']);
  }
  if (r.handover) { // Schaden, Zahlungsproblem, Gefahr, Wunsch nach einem Menschen: nicht noch einmal nachfragen
    if (topicFromText(text, role) !== 'human' && r.topic !== 'other') say([r.text[0], ...(r.topic === 'damage' ? ['Fotos kannst du über „Problem melden“ am Auftrag schicken.'] : []), 'Schreib gern noch dazu, was unser Team wissen sollte.']);
    return pass(r.topic);
  }
  const lines = r.orders ? r.orders.slice(0, 3).flatMap(o => botReply(uid, role, { topic: r.topic, orderId: o.id }).text) : r.text;
  say(r.topic === 'start' ? [r.text[0], 'Wobei kann ich dir helfen? Schreib einfach, was los ist, oder tippe unten auf ein Thema.'] : [...lines, ...(r.topic === 'thanks' ? [] : ['Hilft dir das nicht? Dann tippe auf „Mit einem Mitarbeiter sprechen“.'])]);
}
/** Knöpfe unter dem Support-Chat: passende Seiten zur letzten Antwort und Themen zum Antippen */
export function chatHelp(uid: string, role: string) {
  const state = chatState(uid);
  if (state !== 'bot') return { state, links: [], quick: [] };
  const [last, before] = all('SELECT sender_id, body, system FROM messages WHERE thread = ? ORDER BY created_at DESC, rowid DESC LIMIT 2', `support:${uid}`);
  const asked = last?.system === BOT && before?.sender_id === uid ? botReply(uid, role, { text: before.body }) : null;
  return { state, links: (asked?.actions ?? []).filter(a => a.kind === 'open').map(a => ({ label: a.label, to: a.to! })), quick: [ASK_HUMAN, ...topicButtons(role).map(b => b.label).filter(l => l !== TOPICS.other.label)] };
}

/** Offene Übergabe eines Nutzers für die Konsole (null = keine oder schon beantwortet) */
export function openHandover(uid: string) {
  const h = one('SELECT * FROM support_handovers WHERE user_id = ? AND answered_at IS NULL ORDER BY created_at DESC LIMIT 1', uid);
  return h ? { topic: h.topic, topicLabel: topicLabel(h.topic), priority: h.priority as Priority, orderId: h.order_id, at: h.created_at } : null;
}
/** Ein Mitarbeiter hat im Support-Chat geantwortet → Übergabe ist angenommen */
export const answerHandover = (uid: string) => run('UPDATE support_handovers SET answered_at = ? WHERE user_id = ? AND answered_at IS NULL', now(), uid);
export const handoversOf = (uid: string) => all('SELECT topic, order_id, priority, created_at, answered_at FROM support_handovers WHERE user_id = ? ORDER BY created_at', uid);

export const supportRole = (a: { userId: string; role: string }) => (isShopAccount(a.userId) ? 'shop' : a.role);
export function registerSupportBotRoutes(app: FastifyInstance) {
  app.post('/api/support/assistant', async req => {
    const a = requireAuth(req); const b = (req.body ?? {}) as Record<string, any>;
    throttle('assistant:' + a.userId, 120, 60 * 60_000, 'Bitte warte einen Moment und versuche es dann erneut.');
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 500) : '';
    return botReply(a.userId, supportRole(a), { topic: typeof b.topic === 'string' ? b.topic : text ? undefined : 'start', text, orderId: typeof b.orderId === 'string' ? b.orderId : undefined });
  });
  app.post('/api/support/handover', async req => {
    const a = requireAuth(req);
    return handover(a.userId, supportRole(a), (req.body ?? {}) as Record<string, any>);
  });
}
