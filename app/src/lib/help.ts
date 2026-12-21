/**
 * Inhalte des Hilfe-Bereichs (Hub → „Ich bin Kunde“ / „Ich bin Kurier“ → Thema, „Häufige Fragen“).
 * Texte beschreiben nur, was die App heute tatsächlich kann. Bei Änderungen an Abläufen hier mitziehen.
 */
import type { IconName } from '@/components/Icon';

export type HelpTopic = { title: string; icon: IconName; text: string; items: [string, string][] };

export const HELP_TOPICS: Record<string, HelpTopic> = {
  /* ---------- Kunden ---------- */
  anfrage: {
    title: 'Transport anfragen', icon: 'box', text: 'So stellst du eine Anfrage und bekommst Angebote.',
    items: [
      ['Wie stelle ich eine Anfrage?', 'Tippe unten auf „Anfragen“ und dann auf „Transport anfragen“. In vier Schritten gibst du an, was transportiert wird, wo es abgeholt und wohin es geliefert wird und wann. Zum Schluss legst du deinen Wunschpreis fest und veröffentlichst die Anfrage.'],
      ['Online gekauft? Link einfügen', 'Hast du etwas auf Kleinanzeigen, eBay, Vinted, markt.de oder dem Facebook Marketplace gekauft, füge den Link ein. Wir schlagen dir daraus Bezeichnung, Kategorie und Größe vor. Die Anzeige selbst wird nicht abgerufen – du kannst alles ändern.'],
      ['Ist die Anfrage verbindlich?', 'Nein. Verbindlich wird es erst, wenn du ein Angebot auswählst und auf „Zahlungspflichtig buchen“ tippst.'],
      ['Was darf transportiert werden?', 'Fast alles, was sicher transportiert werden kann. Nicht erlaubt sind Gefahrstoffe, Waffen, Tiere und verderbliche Lebensmittel. Für den Gegenstand und seinen Wert bist du selbst verantwortlich.'],
      ['Wer sieht meine Adresse?', 'Kuriere sehen vor der Buchung nur den Stadtteil. Die genaue Adresse sieht nur der Kurier, den du gebucht hast.'],
    ],
  },
  angebote: {
    title: 'Angebote & Auswahl', icon: 'check', text: 'Wie du Angebote vergleichst und den passenden Kurier wählst.',
    items: [
      ['Wie bekomme ich Angebote?', 'Passende Kuriere aus deiner Nähe sehen deine Anfrage. Sie nehmen sie zu deinem Wunschpreis an oder schicken dir ein Gegenangebot. Du bekommst eine Benachrichtigung, sobald ein Angebot da ist.'],
      ['Worauf sollte ich achten?', 'Jedes Angebot zeigt den Gesamtpreis, die Bewertungen und abgeschlossenen Fahrten des Kuriers, womit er kommt (zu Fuß, Fahrrad, Lastenrad oder Auto) und wie viele Helfer dabei sind.'],
      ['Mit wem schließe ich den Vertrag?', 'Der Beförderungsvertrag kommt direkt zwischen dir und dem Kurier zustande. BringMove vermittelt nur den Kontakt.'],
      ['Kann ich dem Kurier vorher schreiben?', 'Ja, nach der Buchung über den Chat im Auftrag. Bitte tauscht keine Telefonnummern oder Bankdaten im Chat aus.'],
    ],
  },
  zahlung: {
    title: 'Zahlung & Gebühren', icon: 'card', text: 'Alle Infos zu Preisen und Zahlungen.',
    items: [
      ['Was kostet ein Transport?', 'Du zahlst den vereinbarten Lieferpreis plus 2,00 € Servicepauschale für BringMove. Den Gesamtpreis siehst du vor dem Buchen – es kommen keine weiteren Kosten dazu.'],
      ['Wann bezahle ich?', 'Beim Buchen wird der Betrag vorgemerkt. Freigegeben wird er erst, wenn du die Übergabe mit deinem Code bestätigt hast.'],
      ['Kann ich bar bezahlen?', 'Nein. Der Lieferpreis wird immer über die App bezahlt. Ein Trinkgeld nach der Lieferung ist freiwillig.'],
      ['Kann ich stornieren?', 'Bis zur Abholung kannst du kostenlos stornieren. Die Vormerkung wird dann wieder freigegeben.'],
      ['Gibt es einen Beleg?', 'Ja. Nach der Lieferung findest du den Beleg im Auftrag unter Aufträge → Vergangen.'],
      ['Testphase', 'Solange BringMove in der Testphase ist, laufen alle Zahlungen als Testzahlung. Es wird kein echtes Geld bewegt.'],
    ],
  },
  sicherheit: {
    title: 'Sicherheit & Vertrauen', icon: 'shield', text: 'Alles rund um Sicherheit, Prüfungen und Datenschutz.',
    items: [
      ['Wie werden Kuriere geprüft?', 'Jeder Kurier reicht Ausweis und ein Live-Selfie ein, bei Fahrten mit dem Auto auch Führerschein und Fahrzeugdaten. Unser Team prüft die Unterlagen von Hand, bevor ein Kurier Aufträge sehen kann.'],
      ['Wozu sind Abhol- und Übergabe-Code?', 'Der Verkäufer bekommt einen Abholcode, du einen Übergabe-Code. Der Kurier gibt den jeweiligen Code vor Ort ein. So ist sicher, dass der richtige Gegenstand an die richtige Person geht.'],
      ['Gibt es Fotos?', 'Ja. Der Kurier macht bei Abholung und Lieferung Pflichtfotos vom Gegenstand. Sie helfen, wenn später etwas zu klären ist.'],
      ['Sind meine Daten sicher?', 'Prüfunterlagen liegen in einem geschützten Bereich, den nur berechtigte Teammitglieder sehen. Ausweis-Rückseite und Führerschein werden 30 Tage nach der Freigabe automatisch gelöscht. Deine Daten kannst du jederzeit unter Profil → „Datenschutz & meine Daten“ abrufen.'],
      ['Jemand verhält sich falsch', 'Im Auftrag, im Kurierprofil und im Chat kannst du Nutzer melden. Unser Team sieht sich jede Meldung an. Bei Gefahr wähle sofort 110.'],
    ],
  },
  /* ---------- Kuriere ---------- */
  auftraege: {
    title: 'Aufträge & Angebote', icon: 'car', text: 'Wie du passende Aufträge findest und dein Angebot abgibst.',
    items: [
      ['Wie finde ich Aufträge?', 'Geh auf der Startseite online. Unter „Aufträge“ siehst du Anfragen, die zu deinen Transportarten, deinen Zeiten und deinem Umkreis passen. Über den Umkreis-Knopf kannst du auch alle Aufträge im Servicegebiet anzeigen.'],
      ['Annehmen oder Gegenangebot?', 'Mit „Auftrag annehmen“ bietest du zum Wunschpreis des Kunden an. Mit „Gegenangebot senden“ schlägst du deinen eigenen Preis vor. Vor dem Absenden siehst du, was du ausgezahlt bekommst. Der Kunde entscheidet, welches Angebot er bucht.'],
      ['Muss ich Aufträge annehmen?', 'Nein. Du entscheidest selbst, wann und welche Aufträge du übernimmst. Wer Aufträge ablehnt, hat keine Nachteile.'],
      ['Wie läuft die Fahrt ab?', 'Unter „Meine Fahrt“ siehst du Abholort, Navigation und Chat. Bei der Abholung gibst du den Code des Verkäufers ein und machst zwei Fotos, bei der Lieferung den Übergabe-Code des Kunden.'],
    ],
  },
  pruefung: {
    title: 'Dein Profil & Prüfung', icon: 'check', text: 'So wirst du geprüft und freigeschaltet.',
    items: [
      ['Was brauche ich?', 'Du musst mindestens 18 Jahre alt sein. Du reichst Ausweis und ein Live-Selfie ein. Fährst du mit dem Auto, kommen Führerschein und Fahrzeugdaten dazu.'],
      ['Wie lange dauert die Prüfung?', 'Unser Team prüft deine Unterlagen von Hand. Den Stand siehst du jederzeit auf deiner Startseite. Fehlt etwas, sagen wir dir genau, was.'],
      ['Brauche ich ein Gewerbe?', 'Du handelst auf eigene Rechnung und kümmerst dich selbst um Gewerbeanmeldung, Steuern und Versicherung, falls sie nötig sind. Wer regelmäßig mit Gewinnabsicht liefert, braucht in der Regel ein Kleingewerbe – das ist online in etwa 10 Minuten angemeldet.'],
      ['Kann ich meine Transportart ändern?', 'Ja, unter Profil → Transportarten. Kommt das Auto dazu, prüfen wir Führerschein und Fahrzeug neu.'],
    ],
  },
  auszahlung: {
    title: 'Auszahlungen', icon: 'wallet', text: 'Infos zu deinen Verdiensten und Auszahlungen.',
    items: [
      ['Was verdiene ich?', 'Du bekommst den vereinbarten Lieferpreis abzüglich 8 % Vermittlungsprovision. Trinkgeld bekommst du vollständig. Vor jedem Angebot siehst du deine Auszahlung.'],
      ['Wann wird ausgezahlt?', 'Dein Verdienst wird gutgeschrieben, sobald die Übergabe mit dem Code bestätigt ist. Ab 10 € kannst du unter Profil → „Verdienst & Auszahlungen“ eine Auszahlung beantragen.'],
      ['Testphase', 'In der Testphase ist dein Verdienst Testgeld. Echte Auszahlungen starten erst, wenn die Zahlung über BringMove freigeschaltet ist.'],
      ['Steuern', 'Deine Einnahmen versteuerst du selbst. Plattformen sind gesetzlich verpflichtet, Umsätze ab einer bestimmten Grenze an das Finanzamt zu melden.'],
    ],
  },
  regeln: {
    title: 'Sicherheit & Regeln', icon: 'shield', text: 'Unsere Richtlinien für einen sicheren und fairen Ablauf.',
    items: [
      ['Grundregeln', 'Sei pünktlich und freundlich. Transportiere nur, was sicher geht und zu deiner Transportart passt. Halte dich an die Verkehrsregeln.'],
      ['Verspätung oder Problem', 'Schlag dem Kunden in der App eine neue Zeit vor. Passt etwas nicht, melde das Problem im Auftrag, bevor du losfährst.'],
      ['Daten der Kunden', 'Adressen und Telefonnummern nutzt du nur für den Auftrag. Fotos zeigen nur den Gegenstand – keine Personen, Hausnummern oder Kennzeichen.'],
      ['Jemand verhält sich falsch', 'In „Meine Fahrt“ und im Chat kannst du Kunden melden. Bei Gefahr wähle sofort 110.'],
    ],
  },
};

export const CUSTOMER_TOPICS = ['anfrage', 'angebote', 'zahlung', 'sicherheit'];
export const COURIER_TOPICS = ['auftraege', 'pruefung', 'auszahlung', 'regeln'];

/** „Häufige Fragen“ – die wichtigsten Antworten auf einen Blick. */
export const TOP_FAQ: [string, string][] = [
  ['Wie funktioniert BringMove?', 'Du stellst eine Transportanfrage mit Wunschpreis. Geprüfte Kuriere aus deiner Nähe nehmen sie an oder machen ein Gegenangebot. Du wählst ein Angebot, der Kurier holt ab und liefert. Mit deinem Übergabe-Code bestätigst du, dass alles angekommen ist.'],
  ['Was kostet die Nutzung?', 'Registrieren und Anfragen ist kostenlos. Wenn du buchst, zahlst du den vereinbarten Lieferpreis plus 2,00 € Servicepauschale. Den Gesamtpreis siehst du vor dem Buchen.'],
  ['Wie finde ich einen Kurier?', 'Du musst nicht suchen: Sobald du eine Anfrage veröffentlichst, sehen sie passende Kuriere in deiner Nähe und melden sich mit einem Angebot.'],
  ['Wie wird ein Kurier geprüft?', 'Ausweis und Live-Selfie, beim Auto auch Führerschein und Fahrzeug. Unser Team prüft alles von Hand, bevor ein Kurier Aufträge sehen kann.'],
  ['Sind meine Daten sicher?', 'Kuriere sehen vor der Buchung nur den Stadtteil. Prüfunterlagen liegen geschützt und werden teilweise nach 30 Tagen gelöscht. Deine Daten kannst du jederzeit im Profil abrufen.'],
  ['Was passiert bei Problemen?', 'Melde das Problem direkt im Auftrag oder über „Kontakt aufnehmen“ und füge Fotos hinzu. Unser Team kümmert sich darum und du siehst den Stand unter „Deine Fälle“.'],
  ['Wie kann ich meine Bestellung stornieren?', 'Öffne den Auftrag unter „Aufträge“ und tippe auf „Auftrag stornieren“ (vor der Buchung: „Anfrage zurückziehen“). Bis zur Abholung ist das kostenlos.'],
];

/** Anliegen im Kontaktformular. */
export const CONTACT_REASONS = ['Frage zu einem Auftrag', 'Zahlung & Gebühren', 'Konto & Anmeldung', 'Kurier werden & Prüfung', 'Technisches Problem', 'Lob & Feedback', 'Sonstiges'] as const;

/** Alle Fragen für die Suche im Hub. */
export function helpSearch(q: string): [string, string][] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const all: [string, string][] = [...TOP_FAQ, ...Object.values(HELP_TOPICS).flatMap(t => t.items)];
  const seen = new Set<string>();
  return all.filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(s) && !seen.has(a) && !!seen.add(a));
}
