/* BringMove Senioren-Demo – Beispieldaten.
 * Alles hier ist DEMO: erfundene Anbieter, Läden und Produkte, damit sich die Abläufe durchspielen lassen.
 * In der App steht überall sichtbar „Demo“. Es gibt keine Verbindung zum echten BringMove-Server. */
'use strict';

/** Gebühren wie im echten Geschäftsmodell (Stand 22.12.2026, docs/DECISIONS.md) – nicht hier ändern. */
const GEBUEHR = {
  service: 299,            // Servicegebühr BringMove je Transport/Montage (Kunde)
  marktProzent: 5,         // Marktplatz: Servicegebühr Käufer 5 %
  marktMin: 50,            // … mindestens 0,50 €
  lieferung: 490,          // Demo: Lieferung vom Laden nach Hause
};

const TRANSPORT_ARTEN = [
  { id: 'pakete', label: 'Pakete & Kleines', kurz: 'Paket', icon: 'package', text: 'Briefe, Pakete, Taschen' },
  { id: 'moebel', label: 'Möbel & Gegenstände', kurz: 'Möbel', icon: 'sofa', text: 'Stuhl, Kommode, Schrank' },
  { id: 'gross', label: 'Große Transporte', kurz: 'Großer Transport', icon: 'truck', text: 'Mehrere Möbel, Umzug' },
];
const GROESSEN = [
  { id: 'klein', label: 'Klein', text: 'bis 1 m³ – passt in einen Kofferraum', faktor: 0.75 },
  { id: 'mittel', label: 'Mittel', text: 'bis 3 m³ – z. B. ein Schrank', faktor: 1 },
  { id: 'gross', label: 'Groß', text: 'ab 3 m³ – mehrere Möbel', faktor: 1.6 },
];
const MONTAGE_ARTEN = [
  { id: 'aufbauen', label: 'Möbel aufbauen', icon: 'wrench', text: 'Schrank, Regal, Bett', preis: 3991 },
  { id: 'abbauen', label: 'Möbel abbauen', icon: 'hammer', text: 'Vor dem Umzug', preis: 3491 },
  { id: 'geraete', label: 'Geräte anschließen', icon: 'plug', text: 'Waschmaschine, Spülmaschine', preis: 4491 },
  { id: 'anbringen', label: 'Lampen & Bilder anbringen', icon: 'image', text: 'Bohren und aufhängen', preis: 2991 },
];
const ZEITEN = [
  { id: 'vormittag', label: 'Vormittags', text: '8 bis 12 Uhr', ankunft: '10:30' },
  { id: 'nachmittag', label: 'Nachmittags', text: '12 bis 16 Uhr', ankunft: '14:30' },
  { id: 'abend', label: 'Abends', text: '16 bis 20 Uhr', ankunft: '18:00' },
];

/** Demo-Anbieter. Preis = Lieferpreis bei Größe „Mittel“ ohne Tragehilfe (Kunde zahlt + 2,99 €). */
const KURIERE = [
  { id: 'k1', name: 'M. Weber', bewertung: 4.8, anzahl: 124, preis: 2191, fahrzeug: 'Transporter' },
  { id: 'k2', name: 'S. Becker', bewertung: 4.9, anzahl: 210, preis: 2491, fahrzeug: 'Transporter' },
  { id: 'k3', name: 'F. Müller', bewertung: 4.8, anzahl: 98, preis: 2691, fahrzeug: 'Kombi mit Anhänger' },
];
const HELFER = [
  { id: 'h1', name: 'K. Schmitt', bewertung: 4.9, anzahl: 76, aufschlag: 0, fahrzeug: 'mit Werkzeug' },
  { id: 'h2', name: 'A. Yilmaz', bewertung: 4.8, anzahl: 143, aufschlag: 300, fahrzeug: 'mit Werkzeug' },
  { id: 'h3', name: 'J. Hoffmann', bewertung: 4.7, anzahl: 51, aufschlag: 500, fahrzeug: 'mit Werkzeug' },
];

/** Marktplatz: Demo-Läden aus der Region */
const PRODUKTE = [
  { id: 'p1', name: 'Kaffeemaschine', preis: 7990, icon: 'coffee', laden: 'Demo-Haushaltswaren', text: 'Filterkaffee für bis zu 10 Tassen. Große, gut fühlbare Tasten.', worte: ['kaffee', 'maschine', 'kaffeemaschine'] },
  { id: 'p2', name: 'Blumenstrauß', preis: 1990, icon: 'flower', laden: 'Demo-Blumenladen', text: 'Bunter Strauß der Saison, frisch gebunden.', worte: ['blume', 'blumen', 'strauss', 'strauß', 'rosen'] },
  { id: 'p3', name: 'Leselampe', preis: 3490, icon: 'lamp', laden: 'Demo-Haushaltswaren', text: 'Helles, warmes Licht zum Lesen. Mit großem Schalter.', worte: ['lampe', 'licht', 'leselampe'] },
  { id: 'p4', name: 'Kuscheldecke', preis: 2990, icon: 'blanket', laden: 'Demo-Textilhaus', text: 'Weiche Decke, 150 × 200 cm, waschbar.', worte: ['decke', 'kuscheldecke', 'wolldecke'] },
  { id: 'p5', name: 'Telefon mit großen Tasten', preis: 4990, icon: 'phone', laden: 'Demo-Elektro', text: 'Laut, mit großen Tasten und Notruf-Taste.', worte: ['telefon', 'handy', 'tasten'] },
  { id: 'p6', name: 'Frühstückskorb', preis: 2490, icon: 'basket', laden: 'Demo-Bäckerei', text: 'Brötchen, Butter, Marmelade und Kaffee für zwei.', worte: ['frühstück', 'fruehstueck', 'brot', 'brötchen', 'korb', 'essen'] },
];

const FRAGEN = [
  { f: 'Wie bestelle ich einen Transport?', a: 'Tippen Sie auf der Startseite auf „Transport & Kurier“. Danach beantworten Sie kurze Fragen. Vor dem Buchen sehen Sie den Gesamtpreis.' },
  { f: 'Was kostet ein Transport?', a: 'Den Lieferpreis legt der Kurier fest. Dazu kommen 2,99 € Servicegebühr. Den Gesamtpreis sehen Sie immer vor dem Buchen.' },
  { f: 'Kann ich einen Auftrag stornieren?', a: 'Ja, solange der Kurier noch nicht unterwegs ist. Sie bekommen dann den vollen Betrag zurück.' },
  { f: 'Was ist der Übergabe-Code?', a: 'Das ist eine Zahl mit 4 Ziffern. Sie sagen sie dem Kurier erst, wenn alles in Ordnung ist. So ist die Lieferung bestätigt.' },
  { f: 'Wer sind die Kuriere?', a: 'Kuriere aus Ihrer Region. BringMove prüft Ausweis und Selfie. In der Demo sind alle Kuriere erfunden.' },
  { f: 'Wie mache ich die Schrift größer?', a: 'Tippen Sie unten auf „Mein Konto“ und dann auf „Schriftgröße“.' },
];

/** Antwortzeiten der Demo-Sprechstunde: keine echte Telefonnummer, solange es keine Hotline gibt. */
const KONTAKT = { mail: 'bringmove@gmail.com' };
