import { SERVICE_FEE_TEXT } from './fees';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, Icon, T } from '@/components/ui';
import { C } from './theme';

const PLATFORM_FAQ: Record<string, [string, string][]> = {
  'Anfrage & Angebote': [['Wie funktioniert eine Anfrage?', 'Du beschreibst deinen Gegenstand, gibst Abhol- und Lieferadresse an und wählst ein Zeitfenster. Kuriere aus deiner Region machen dir Angebote – du vergleichst und entscheidest.'], ['Ist die Anfrage verbindlich?', 'Nein. Erst wenn du ein Angebot annimmst, wird der Auftrag verbindlich.'], ['Was ist erlaubt?', 'Fast alles, was ins Fahrzeug passt – ohne Obergrenze beim Warenwert. BringMove vermittelt nur; für den Gegenstand und seinen Wert bist du selbst verantwortlich. Nicht erlaubt: Gefahrstoffe, Tiere, Lebensmittel, Waffen.']],
  'Abholung & Lieferung': [['Wofür ist der Abholcode?', 'Der Verkäufer erhält per SMS einen 6-stelligen Code – oder, wenn er keine Handynummer angeben möchte, schickst du ihm den Code aus der App selbst (z. B. im Kleinanzeigen-Chat). Der Kurier gibt ihn bei der Abholung ein – so ist sicher, dass der richtige Gegenstand übergeben wurde.'], ['Wann zeige ich meinen Übergabe-Code?', 'Erst wenn du deinen Gegenstand geprüft hast. Mit dem Code bestätigst du die Übergabe.'], ['Was passiert bei Verspätung?', 'Der Kurier schlägt eine neue Zeit vor. Bis du sie bestätigst, gilt das vereinbarte Zeitfenster.']],
  'Bezahlung': [['Wann bezahle ich?', `Beim Buchen zahlst du den Gesamtpreis (Lieferpreis plus ${SERVICE_FEE_TEXT} Servicegebühr). Der Anteil des Kuriers wird erst nach der bestätigten Übergabe freigegeben.`], ['Gibt es Stornogebühren?', 'Bis zur Abholung kannst du kostenlos stornieren. Du bekommst dann den vollen Betrag zurück.']],
  'Konto & Sicherheit': [['Wie werden Kuriere geprüft?', 'Ausweis und Live-Selfie werden geprüft, bei Lieferungen mit dem Auto auch Fahrzeugdaten. Regelmäßige Selfie-Prüfungen stellen sicher, dass der richtige Kurier unterwegs ist.'], ['Kann ich meinen Namen ändern?', 'Aus Sicherheitsgründen nur über den Support.']],
  'Schäden & Probleme': [['Mein Gegenstand ist beschädigt', 'Melde das Problem direkt in der App und füge Fotos hinzu. Die Pflichtfotos von Abholung und Lieferung helfen bei der Klärung.'], ['Der Kurier ist nicht erschienen', 'Melde ein Problem. Storniert der Kurier, wird deine Anfrage wieder geöffnet und du kannst ein anderes Angebot wählen.']],
  'Bewertungen': [['Wann sind Bewertungen sichtbar?', 'Bewertungen werden freigegeben, sobald beide bewertet haben oder nach 14 Tagen.'], ['Werden Kommentare geprüft?', 'Kommentare prüfen wir nicht vorab. Verstößt einer gegen unsere Regeln, melde ihn. Unser Team sieht ihn sich an und kann ihn ausblenden.']],
};
export const faqFor = (direct: boolean) => direct ? { ...PLATFORM_FAQ, 'Bezahlung': [['Wann bezahle ich?', 'Bei der Übergabe, direkt an den Kurier. BringMove selbst ist für dich kostenlos.'], ['Gibt es Stornogebühren?', 'Nein. Bis zur Abholung kannst du kostenlos stornieren.']] as [string, string][] } : PLATFORM_FAQ;
export const FAQ_ICONS: Record<string, any> = { 'Anfrage & Angebote': 'chat', 'Abholung & Lieferung': 'truck', 'Bezahlung': 'card', 'Konto & Sicherheit': 'shield', 'Schäden & Probleme': 'warn', 'Bewertungen': 'star' };
export function FaqItem({ q, a, open: initial }: { q: string; a: string; open?: boolean }) {
  const [open, setOpen] = useState(!!initial);
  return <Card><Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, padding: 14, paddingHorizontal: 16 }}><T w="semibold" color={C.navy} style={{ flex: 1 }}>{q}</T><Icon name={open ? 'up' : 'down'} size={18} /></Pressable>
    {open && <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}><T>{a}</T></View>}</Card>;
}
