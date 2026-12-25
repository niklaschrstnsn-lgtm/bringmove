/**
 * Inhalte des Hilfe-Bereichs (Hub → „Ich bin Kunde“ / „Ich bin Kurier“ → Thema, „Häufige Fragen“).
 * Texte beschreiben nur, was die App heute tatsächlich kann. Bei Änderungen an Abläufen hier mitziehen.
 */
import { COMMISSION_PERCENT, DIRECT_MODEL, PLATFORM_MODEL, SERVICE_FEE_TEXT } from './fees';
import type { IconName } from '@/components/Icon';

export type HelpTopic = { title: string; icon: IconName; text: string; items: [string, string][] };

const PLATFORM_TOPICS: Record<string, HelpTopic> = {
  /* ---------- Kunden ---------- */
  anfrage: {
    title: 'Transport anfragen', icon: 'box', text: 'So stellst du eine Anfrage und bekommst Angebote.',
    items: [
      ['Wie stelle ich eine Anfrage?', 'Tippe unten auf „Anfragen“ und dann auf „Transport anfragen“. In vier Schritten gibst du an, was transportiert wird, wo es abgeholt und wohin es geliefert wird und wann. Zum Schluss siehst du einen unverbindlichen Richtwert und veröffentlichst die Anfrage.'],
      ['Online gekauft? Link einfügen', 'Hast du etwas auf Kleinanzeigen, eBay, Vinted, markt.de oder dem Facebook Marketplace gekauft, füge den Link ein. Wir schlagen dir daraus Bezeichnung, Kategorie und Größe vor. Die Anzeige selbst wird nicht abgerufen – du kannst alles ändern.'],
      ['Ist die Anfrage verbindlich?', 'Nein. Verbindlich wird es erst, wenn du ein Angebot auswählst und auf „Zahlungspflichtig buchen“ tippst.'],
      ['Was darf transportiert werden?', 'Fast alles, was sicher transportiert werden kann. Nicht erlaubt sind Gefahrstoffe, Waffen, Tiere und verderbliche Lebensmittel. Für den Gegenstand und seinen Wert bist du selbst verantwortlich.'],
      ['Wer sieht meine Adresse?', 'Kuriere sehen vor der Buchung nur den Stadtteil. Die genaue Adresse sieht nur der Kurier, den du gebucht hast.'],
    ],
  },
  angebote: {
    title: 'Angebote & Auswahl', icon: 'check', text: 'Wie du Angebote vergleichst und den passenden Kurier wählst.',
    items: [
      ['Wie bekomme ich Angebote?', 'Passende Kuriere aus deiner Nähe sehen deine Anfrage. Sie schicken dir Angebote mit ihrem eigenen Preis, und du wählst aus. Du bekommst eine Benachrichtigung, sobald ein Angebot da ist.'],
      ['Worauf sollte ich achten?', 'Jedes Angebot zeigt den Lieferpreis, die Bewertungen und abgeschlossenen Lieferfahrten des Kuriers, womit er kommt (zu Fuß, Fahrrad, Lastenrad oder Auto) und wie viele Helfer dabei sind. Hast du Hilfe beim Tragen gewünscht, steht dort auch, ob und wie weit der Kurier trägt.'],
      ['Kostet das Tragen extra?', 'Nein, es gibt keinen Zuschlag. Der Kurier rechnet das Tragen in seinen Lieferpreis ein und sagt im Angebot, ob er bis in die Wohnung, bis zur Haustür oder gar nicht trägt. Was im gebuchten Angebot steht, ist vereinbart.'],
      ['Mit wem schließe ich den Vertrag?', 'Der Vertrag über die Lieferung kommt ausschließlich direkt zwischen dir und dem Kurier zustande. BringMove vermittelt lediglich den Kontakt.'],
      ['Kann ich dem Kurier vorher schreiben?', 'Ja. Nach der Buchung schreibst du ihm frei im Chat oder tippst fertige Nachrichten an, zum Beispiel „Bin zu Hause.“ oder „Bitte klingeln.“. Vor der Buchung stellst du bei Kurier-Angeboten fertige Fragen. Bankdaten und Absprachen an BringMove vorbei werden nicht zugestellt. Bei Problemen hilft unser Support.'],
    ],
  },
  zahlung: {
    title: 'Zahlung & Gebühren', icon: 'card', text: 'Alle Infos zu Preisen und Zahlungen.',
    items: [
      ['Was kostet ein Transport?', `Den Lieferpreis legt der Kurier fest. Dazu kommen einmalig ${SERVICE_FEE_TEXT} Servicegebühr. Den Gesamtpreis siehst du vor dem Buchen aufgeschlüsselt.`],
      ['Wann bezahle ich?', 'Beim Buchen. Der Anteil des Kuriers wird erst freigegeben, wenn die Übergabe mit deinem Code bestätigt ist.'],
      ['Kann ich den Kurier bar bezahlen?', 'Nein, bezahlt wird nur über BringMove. Bittet dich jemand um Barzahlung oder Überweisung, melde es bitte. Ein Trinkgeld kannst du nach der Übergabe in der App geben. Es ist freiwillig und geht zu 100 % an den Kurier.'],
      ['Kann ich stornieren?', 'Bis zur Abholung kannst du kostenlos stornieren. Du bekommst dann den vollen Betrag zurück, auch die Servicegebühr. Einen Grund kannst du freiwillig angeben, den sieht nur unser Team.'],
      ['Gibt es einen Beleg?', 'Ja. Nach der Lieferung findest du den Beleg im Auftrag unter Aufträge → Vergangen.'],
      ['Testzahlung', 'Zurzeit sind alle Zahlungen Testzahlungen. Es wird kein echtes Geld eingezogen, und Kuriere bekommen über BringMove noch nichts ausgezahlt.'],
    ],
  },
  sicherheit: {
    title: 'Sicherheit & Vertrauen', icon: 'shield', text: 'Alles rund um Sicherheit, Prüfungen und Datenschutz.',
    items: [
      ['Wie werden Kuriere geprüft?', 'Jeder Kurier reicht Ausweis und ein Live-Selfie ein, bei Lieferfahrten mit dem Auto auch Fahrzeugdaten. Unser Team prüft die Unterlagen von Hand, bevor ein Kurier Aufträge sehen kann. Den Führerschein bestätigt der Kurier selbst, wir prüfen ihn nicht. Versicherung und Steuern verantwortet jeder Kurier selbst.'],
      ['Wozu sind Abhol- und Übergabe-Code?', 'Der Verkäufer bekommt einen Abholcode, du einen Übergabe-Code. Der Kurier gibt den jeweiligen Code vor Ort ein. So ist sicher, dass der richtige Gegenstand an die richtige Person geht.'],
      ['Gibt es Fotos?', 'Ja. Der Kurier macht bei Abholung und Lieferung Pflichtfotos vom Gegenstand. Sie helfen, wenn später etwas zu klären ist.'],
      ['Sind meine Daten sicher?', 'Prüfunterlagen liegen in einem geschützten Bereich, den nur berechtigte Teammitglieder sehen. Die Ausweis-Rückseite wird 30 Tage nach der Freigabe automatisch gelöscht. Deine Daten kannst du jederzeit unter Profil → „Datenschutz & meine Daten“ abrufen.'],
      ['Jemand verhält sich falsch', 'Mit „Nutzer/Auftrag melden“ im Auftrag, im Kurierprofil und bei Kurier-Angeboten oder mit der Fahne im Chat meldest du Nutzer und Aufträge. Unser Team sieht sich jede Meldung an. Bei Gefahr wähle sofort 110.'],
    ],
  },
  /* ---------- Kuriere ---------- */
  auftraege: {
    title: 'Aufträge & Angebote', icon: 'car', text: 'Wie du passende Aufträge findest und dein Angebot abgibst.',
    items: [
      ['Wie finde ich Aufträge?', 'Geh auf der Startseite online. Unter „Aufträge“ steht oben, was zu deinen Transportarten, deinen Zeiten und deinem Umkreis passt. Darunter siehst du unter „Weitere Aufträge“ alle übrigen und was dir dafür fehlt, zum Beispiel ein größeres Auto. Benachrichtigt wirst du nur bei passenden Aufträgen.'],
      ['Wie gebe ich ein Angebot ab?', 'Öffne die Anfrage, stell deinen Preis ein und tippe auf „Angebot abgeben“. Deinen Preis legst du immer selbst fest, unsere Richtwerte sind unverbindlich. Der Kunde entscheidet, welches Angebot er bucht.'],
      ['Kann ich ein geliehenes Auto nutzen?', 'Ja, wenn du es im Profil einträgst und wir das Fahrzeug geprüft haben. Vorher kannst du Aufträge fürs Auto ansehen, aber nicht anbieten. Kläre mit dem Besitzer und der Versicherung, dass du damit liefern darfst.'],
      ['Wie funktioniert ein Festpreis-Angebot?', 'Als gewerblicher Kurier legst du unter „Meine Festpreis-Angebote“ fest, womit du lieferst: Auto, Lastenrad, Fahrrad oder zu Fuß. Für jede Transportart kannst du ein eigenes Angebot anlegen. Wechselst du das Auto, pausiert das Angebot, bis du ein neues Foto aufgenommen hast.'],
      ['Muss ich tragen?', 'Nur, wenn du es im Angebot zusagst. Wünscht der Kunde Tragehilfe, wählst du: bis in die Wohnung, bis zur Haustür oder gar nicht. Rechne das Tragen in deinen Preis ein, vor Ort darfst du nichts nachverlangen.'],
      ['Muss ich Aufträge annehmen?', 'Nein. Du entscheidest selbst, wann und welche Aufträge du übernimmst. Wer Aufträge ablehnt, hat keine Nachteile: keine Sperre, keine schlechtere Platzierung.'],
      ['Wie läuft die Lieferfahrt ab?', 'Unter „Lieferfahrt“ siehst du Abholort, Navigation und Chat. Bei der Abholung gibst du den Code des Verkäufers ein und machst zwei Fotos, bei der Lieferung den Übergabe-Code des Kunden.'],
    ],
  },
  pruefung: {
    title: 'Dein Profil & Prüfung', icon: 'check', text: 'So wirst du geprüft und freigeschaltet.',
    items: [
      ['Was brauche ich?', 'Du musst mindestens 18 Jahre alt sein. Du reichst Ausweis und ein Live-Selfie ein. Fährst du mit dem Auto, kommen Fahrzeugdaten dazu. Deinen Führerschein bestätigst du nur, hochladen musst du ihn nicht.'],
      ['Wie lange dauert die Prüfung?', 'Unser Team prüft deine Unterlagen von Hand. Den Stand siehst du jederzeit auf deiner Startseite. Fehlt etwas, sagen wir dir genau, was.'],
      ['Brauche ich ein Gewerbe?', 'Gelegentliche Lieferungen gehen privat, bis 250 € im Kalenderjahr, mit dem Auto, dem Rad oder zu Fuß. Deinen Stand siehst du im Profil. Ist die Grenze erreicht, geht es ab 1. Januar oder mit Gewerbe weiter. Wer regelmäßig und mit Gewinnabsicht liefert, braucht ein eigenes Kleingewerbe und handelt auf eigene Rechnung. Um Gewerbe, Steuern und Versicherung kümmerst du dich selbst.'],
      ['Kann ich meine Transportart ändern?', 'Ja, unter Profil → Transportarten. Kommt das Auto dazu, prüfen wir dein Fahrzeug.'],
    ],
  },
  auszahlung: {
    title: 'Preise & Auszahlung', icon: 'wallet', text: 'Wie du Preise vereinbarst und dein Geld bekommst.',
    items: [
      ['Was bekomme ich?', PLATFORM_MODEL],
      ['Wie komme ich an mein Geld?', 'Hinterlege unter „Meine Einnahmen“ dein Auszahlungskonto. E-Mail-Adresse und Handynummer müssen bestätigt sein. Nach bestätigter Übergabe steht dein Verdienst dort bereit, und du kannst die Auszahlung beantragen. Wann das Geld auf deinem Konto ankommt, hängt von der Zahlungsart und dem Zahlungsanbieter ab. Zurzeit sind alle Zahlungen Testzahlungen: Es wird noch kein echtes Geld ausgezahlt.'],
      ['Wo sehe ich meine Lieferfahrten?', 'Unter Profil → „Meine Einnahmen“ stehen deine abgeschlossenen Lieferfahrten mit Lieferpreis, Provision und Auszahlung, dazu die Summen je Kalenderjahr.'],
      ['Steuern', 'Deine Einnahmen versteuerst du selbst. BringMove kann gesetzlich verpflichtet sein, deine Jahressummen an das Bundeszentralamt für Steuern zu melden.'],
    ],
  },
  regeln: {
    title: 'Sicherheit & Regeln', icon: 'shield', text: 'Unsere Richtlinien für einen sicheren und fairen Ablauf.',
    items: [
      ['Grundregeln', 'Sei pünktlich und freundlich. Transportiere nur, was sicher geht und zu deiner Transportart passt. Halte dich an die Verkehrsregeln.'],
      ['Verspätung oder Problem', 'Schlag dem Kunden in der App eine neue Zeit vor. Passt etwas nicht, melde das Problem im Auftrag, bevor du losfährst.'],
      ['Daten der Kunden', 'Adressen und Telefonnummern nutzt du nur für den Auftrag. Fotos zeigen nur den Gegenstand – keine Personen, Hausnummern oder Kennzeichen.'],
      ['Jemand verhält sich falsch', 'Mit „Nutzer/Auftrag melden“ in der Anfrage und in „Lieferfahrt“ meldest du Aufträge und Kunden. Bei Gefahr wähle sofort 110.'],
    ],
  },
};

/** Solange sich beide direkt bezahlen (lib/fees.ts), ersetzen diese Themen die Texte oben */
const DIRECT_TOPICS: Record<string, HelpTopic> = {
  zahlung: {
    title: 'Bezahlen', icon: 'card', text: 'Was es kostet und wie du bezahlst.',
    items: [
      ['Was kostet ein Transport?', 'Nur den Lieferpreis, den der Kurier selbst festlegt. BringMove ist für dich kostenlos, es gibt keine Servicegebühr.'],
      ['Wann und wie bezahle ich?', 'Du zahlst direkt an den Kurier, wenn er dir den Gegenstand übergibt. Womit er sich bezahlen lässt, zum Beispiel bar, steht beim Angebot und im Auftrag. Gib ihm danach deinen Übergabe-Code.'],
      ['Soll ich im Voraus bezahlen?', 'Nein. Verlangt jemand Geld vor der Übergabe, zahle nicht und melde es uns.'],
      ['Was, wenn beim Bezahlen etwas schiefgeht?', 'BringMove nimmt kein Geld an. Wir können deshalb nichts zurückhalten oder erstatten. Melde das Problem im Auftrag, dann hilft dir unser Team bei der Klärung.'],
      ['Kann ich Trinkgeld geben?', 'Ja, direkt an den Kurier. Es ist freiwillig.'],
      ['Kann ich stornieren?', 'Bis zur Abholung kannst du kostenlos stornieren. Einen Grund kannst du freiwillig angeben, den sieht nur unser Team.'],
      ['Gibt es einen Beleg?', 'Ja. Nach der Lieferung findest du den Beleg im Auftrag unter Aufträge → Vergangen.'],
    ],
  },
  auszahlung: {
    title: 'Preise & Bezahlung', icon: 'wallet', text: 'Wie du Preise vereinbarst und dein Geld bekommst.',
    items: [
      ['Was bekomme ich?', DIRECT_MODEL],
      ['Womit können Kunden mich bezahlen?', 'Das stellst du unter „Meine Einnahmen“ ein: bar, PayPal oder Überweisung. Kunden sehen es schon bei deinem Angebot.'],
      ['Der Kunde zahlt nicht. Was tun?', 'Gib den Gegenstand noch nicht heraus und tippe auf „Problem melden“. BringMove hat kein Geld vom Kunden und kann es dir nicht auszahlen, unser Team hilft aber bei der Klärung.'],
      ['Wo sehe ich meine Lieferfahrten?', 'Unter Profil → „Meine Einnahmen“ stehen deine abgeschlossenen Lieferfahrten mit Lieferpreis, dazu die Summen je Kalenderjahr.'],
      ['Steuern', 'Deine Einnahmen versteuerst du selbst, auch Bargeld. BringMove kann gesetzlich verpflichtet sein, deine Jahressummen an das Bundeszentralamt für Steuern zu melden.'],
    ],
  },
};
export const helpTopics = (direct: boolean): Record<string, HelpTopic> => direct ? { ...PLATFORM_TOPICS, ...DIRECT_TOPICS } : PLATFORM_TOPICS;

export const CUSTOMER_TOPICS = ['anfrage', 'angebote', 'zahlung', 'sicherheit'];
export const COURIER_TOPICS = ['auftraege', 'pruefung', 'auszahlung', 'regeln'];

/** „Häufige Fragen“ – die wichtigsten Antworten auf einen Blick. */
const PLATFORM_FAQ: [string, string][] = [
  ['Wie funktioniert BringMove?', 'Du stellst eine Transportanfrage. Kuriere aus deiner Region schicken dir Angebote mit ihrem Preis. Du wählst ein Angebot, der Kurier holt ab und liefert. Mit deinem Übergabe-Code bestätigst du, dass alles angekommen ist.'],
  ['Was kostet die Nutzung?', `Registrieren und Anfragen ist kostenlos. Wenn du buchst, zahlst du den Lieferpreis des Kuriers plus ${SERVICE_FEE_TEXT} Servicegebühr. Kuriere zahlen ${COMMISSION_PERCENT} % Provision vom Lieferpreis.`],
  ['Wie finde ich einen Kurier?', 'Du musst nicht suchen: Sobald du eine Anfrage veröffentlichst, sehen sie passende Kuriere in deiner Nähe und melden sich mit einem Angebot.'],
  ['Wie wird ein Kurier geprüft?', 'Ausweis und Live-Selfie, beim Auto auch das Fahrzeug. Unser Team prüft alles von Hand, bevor ein Kurier Aufträge sehen kann.'],
  ['Sind meine Daten sicher?', 'Kuriere sehen vor der Buchung nur den Stadtteil. Prüfunterlagen liegen geschützt und werden teilweise nach 30 Tagen gelöscht. Deine Daten kannst du jederzeit im Profil abrufen.'],
  ['Was passiert bei Problemen?', 'Melde das Problem direkt im Auftrag oder über „Kontakt aufnehmen“ und füge Fotos hinzu. Unser Team kümmert sich darum und du siehst den Stand unter „Deine Fälle“.'],
  ['Wie kann ich meine Bestellung stornieren?', 'Öffne den Auftrag unter „Aufträge“ und tippe auf „Auftrag stornieren“ (vor der Buchung: „Anfrage zurückziehen“). Bis zur Abholung ist das kostenlos, und du bekommst den vollen Betrag zurück.'],
];

const DIRECT_FAQ: Record<string, string> = {
  'Was kostet die Nutzung?': 'Nichts. Registrieren, Anfragen und Buchen ist für Kunden kostenlos, und auch Kuriere zahlen keine Provision. Du zahlst nur den Lieferpreis, und zwar direkt an den Kurier.',
  'Wie kann ich meine Bestellung stornieren?': 'Öffne den Auftrag unter „Aufträge“ und tippe auf „Auftrag stornieren“ (vor der Buchung: „Anfrage zurückziehen“). Bis zur Abholung ist das kostenlos.',
};
export const topFaq = (direct: boolean): [string, string][] => direct ? PLATFORM_FAQ.map(([q, a]) => [q, DIRECT_FAQ[q] ?? a]) : PLATFORM_FAQ;

/** Anliegen im Kontaktformular. */
export const CONTACT_REASONS = ['Frage zu einem Auftrag', 'Zahlung & Gebühren', 'Konto & Anmeldung', 'Kurier werden & Prüfung', 'Technisches Problem', 'Lob & Feedback', 'Sonstiges'] as const;

/** Alle Fragen für die Suche im Hub. */
export function helpSearch(q: string, direct: boolean): [string, string][] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const all: [string, string][] = [...topFaq(direct), ...Object.values(helpTopics(direct)).flatMap(t => t.items)];
  const seen = new Set<string>();
  return all.filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(s) && !seen.has(a) && !!seen.add(a));
}
