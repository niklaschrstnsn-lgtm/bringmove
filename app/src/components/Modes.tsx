/* Transportarten (backend/src/modes.ts): Auto, Lastenrad, Fahrrad, zu Fuß – Auswahl und Anzeige */
import { Pressable, View } from 'react-native';
import { Icon, IconFill, T } from './ui';
import { C, paint } from '@/lib/theme';
import { nb } from '@/lib/format';

/** Wortlaut wie im Backend (trade.ts CONFIRMATIONS.license) – dort wird er mit Zeitpunkt gespeichert */
export const LICENSE_TEXT = 'Ich habe einen gültigen Führerschein für das Fahrzeug, mit dem ich Aufträge fahre. Darf ich nicht mehr fahren, nehme ich mit dem Auto keine Aufträge mehr an.';
export type Mode = 'car' | 'cargobike' | 'bike' | 'foot';
export const MODES: Mode[] = ['car', 'cargobike', 'bike', 'foot'];
export const MODE_LABEL: Record<Mode, string> = { car: 'Auto', cargobike: 'Lastenrad', bike: 'Fahrrad', foot: 'Zu Fuß' };
export const MODE_ICON = { car: 'car', cargobike: 'cargobike', bike: 'bike', foot: 'walk' } as const;
/** Was mit der Transportart geht – gleiche Grenzwerte wie MODE_LIMITS im Backend */
export const MODE_HINT: Record<Mode, string> = {
  car: 'Möbel, Geräte, große Stücke – je nach Fahrzeug. Führerschein nötig.',
  cargobike: 'Bis Größe M (z. B. Stuhl, Karton), bis 40\u00A0kg, bis 8\u00A0km.',
  bike: 'Kleines bis Größe S, bis 15\u00A0kg, bis 8\u00A0km.',
  foot: 'Sehr Kleines (passt in einen Rucksack), bis 5\u00A0kg, bis 2\u00A0km.',
};
/** „kommt mit dem Fahrrad“ – für Kunden im Angebot */
export const MODE_COMES: Record<Mode, string> = { car: 'kommt mit dem Auto', cargobike: 'kommt mit dem Lastenrad', bike: 'kommt mit dem Fahrrad', foot: 'kommt zu Fuß' };

export function ModePicker({ value, onChange }: { value: Mode[]; onChange: (v: Mode[]) => void }) {
  return <View style={{ gap: 10 }}>{MODES.map(m => {
    const on = value.includes(m);
    return <Pressable key={m} accessibilityRole="button" accessibilityLabel={MODE_LABEL[m]} accessibilityState={{ selected: on }}
      onPress={() => onChange(on ? value.filter(x => x !== m) : MODES.filter(x => x === m || value.includes(x)))}
      style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.blue : C.line, backgroundColor: on ? paint('#F2F6FF') : C.card }}>
      <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.fill : C.soft }}>
        <Icon name={MODE_ICON[m]} size={24} color={on ? '#fff' : C.navy} /></View>
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17} color={C.navy}>{MODE_LABEL[m]}</T><T size={14}>{MODE_HINT[m]}</T></View>
      {on ? <IconFill name="ok" size={24} color={C.blue} /> : <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: C.line }} />}
    </Pressable>; })}</View>;
}

/** Kleine Zeile „Auto · Fahrrad“ mit Symbolen */
export function ModeLine({ modes, color = C.muted }: { modes: Mode[]; color?: string }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{modes.map(m =>
    <View key={m} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Icon name={MODE_ICON[m]} size={16} color={color} /><T size={14} color={color}>{MODE_LABEL[m]}</T></View>)}</View>;
}

/** Zeile unter dem Fahrernamen: „VW Caddy · DA AB 123“ oder „kommt mit dem Fahrrad“ */
export function vehicleText(d: { vehicle?: string | null; plate?: string | null }, mode?: Mode | null) {
  if (mode && mode !== 'car') return MODE_COMES[mode].replace(/^k/, 'K');
  return [d.vehicle, d.plate ? nb(d.plate) : null].filter(Boolean).join(' · ');
}
