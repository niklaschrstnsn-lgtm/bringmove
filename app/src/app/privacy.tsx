import { Card, HeaderSub, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
const S = [['Was Fahrer sehen', 'Vor der Bestätigung nur Stadtteil, Größe, Zeitfenster und Fotos. Die genaue Abholadresse nach deiner Bestätigung, die Lieferadresse erst nach bestätigter Abholung.'],
  ['Pflichtfotos', 'Fotos zeigen nur den Gegenstand – keine Personen, Hausnummern oder Kennzeichen. Sie dienen ausschließlich der Klärung von Schäden.'],
  ['Standort', 'Der Standort von Fahrern wird nur während einer aktiven Fahrt übertragen, damit Kunden die Ankunftszeit sehen.'],
  ['Speicherdauer', 'Gelesene Benachrichtigungen bleiben 90 Tage sichtbar. Ausweisdaten werden nach der Prüfung nur als Prüfergebnis gespeichert.']];
export default function Privacy() {
  return <Screen header={<HeaderSub title="Datenschutz" />}><Card padded style={{ gap: 6 }}>{S.map(([h, t]) => <T key={h}><T w="bold" color={C.navy}>{h}{'\n'}</T>{t}</T>)}</Card></Screen>;
}
