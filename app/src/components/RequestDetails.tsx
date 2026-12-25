/* Anfrage verfeinern: Schnellwahl, Art des Möbelstücks, Haken, Übergabeort, Zugangshinweise, Ansprechpartner.
 * Alles freiwillig; der Server prüft dieselben Regeln (backend/src/details.ts). */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Check, ChoiceChips, Field, Icon, Label, Row, T } from '@/components/ui';
import type { Order } from '@/lib/api';
import { C, R } from '@/lib/theme';

export type Details = {
  furnitureType?: string; fragile?: boolean; sensitive?: boolean; packed?: boolean;
  pickupPlace?: string; dropPlace?: string; dropPlaceNote?: string;
  pickupAccess?: string; dropAccess?: string; dropContactName?: string; dropContactPhone?: string;
};
export const FURNITURE = ['Sofa', 'Schrank', 'Bett', 'Tisch', 'Stuhl', 'Kommode', 'Regal', 'Küche', 'Sonstige Möbel'];
/** Größe, die zum Möbelstück passt (Vorschlag; „Sonstige Möbel“ wählt der Kunde selbst) */
export const FURNITURE_SIZE: Record<string, 'M' | 'L'> = { Sofa: 'L', Schrank: 'L', Bett: 'L', Küche: 'L', Tisch: 'M', Stuhl: 'M', Kommode: 'M', Regal: 'M' };
export const PICKUP_PLACES: Record<string, string> = { flat: 'Aus der Wohnung', curb: 'Vor dem Gebäude', shop: 'Aus einem Geschäft', storage: 'Aus einem Lager' };
export const DROP_PLACES: Record<string, string> = { door: 'Bis zur Haustür', flat: 'In die Wohnung', other: 'Anderer Übergabeort' };

/** Schnellwahl für alles außer Möbel: füllt Bezeichnung, Kategorie und Größe aus (alles bleibt änderbar) */
export const QUICK = [
  { label: 'Waschmaschine', title: 'Waschmaschine', category: 'Elektrogeräte', size: 'L' },
  { label: 'Kühlschrank', title: 'Kühlschrank', category: 'Elektrogeräte', size: 'L' },
  { label: 'Fernseher', title: 'Fernseher', category: 'Elektrogeräte', size: 'M' },
  { label: 'Umzugskartons', title: 'Umzugskartons', category: 'Kartons & Kisten', size: 'S' },
  { label: 'Fahrrad', title: 'Fahrrad', category: 'Fahrrad & Sport', size: 'M' },
] as const;
const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
/** Darf die Bezeichnung überschrieben werden? Nur, wenn sie leer ist oder selbst aus einer Auswahl stammt */
export const autoTitle = (t: string) => !t.trim() || FURNITURE.includes(t) || QUICK.some(q => q.title === t);

export function QuickTiles({ maxSize, title, onPick }: { maxSize?: string; title: string; onPick: (q: (typeof QUICK)[number]) => void }) {
  const list = QUICK.filter(q => !maxSize || RANK[q.size] <= RANK[maxSize]);
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map(q => { const on = q.title === title;
    return <Pressable key={q.label} accessibilityRole="button" accessibilityLabel={`Schnellwahl ${q.label}`} onPress={() => onPick(q)}
      style={{ minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: R.field, borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, backgroundColor: on ? C.soft : '#fff' }}>
      <T w="medium" size={14} color={C.navy}>{q.label}</T></Pressable>; })}</View>;
}

/** Eingeklappter Abschnitt für freiwillige Angaben: eine Zeile mit dünner Linie, zeigt Gewähltes an. Bei Fehlern immer offen. */
export function More({ title, summary, force, start, children }: { title: string; summary?: string; force?: boolean; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!!start);
  const on = open || !!force;
  return <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
    <Pressable onPress={() => setOpen(!on)} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: on }} aria-expanded={on} style={{ minHeight: 52, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><T w="semibold" size={15.5} color={C.navy}>{title}</T><T size={13} color={C.muted}>{summary || 'Optional'}</T></View>
      <View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><Icon name="down" size={20} color={C.navy} /></View>
    </Pressable>
    {on && <View style={{ gap: 12, paddingBottom: 16 }}>{children}</View>}
  </View>;
}

/** Schritt 1: Art des Möbelstücks */
export function FurnitureChips({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  return <View style={{ gap: 8 }}><Label>Was für ein Möbelstück?</Label>
    <ChoiceChips options={FURNITURE.map(f => ({ value: f, label: f }))} value={value ?? ''} onChange={v => onChange(value === v ? undefined : v)} /></View>;
}
export const handlingLine = (d: Details) => [d.fragile && 'Zerbrechlich', d.sensitive && 'Empfindlich', d.packed && 'Gut verpackt'].filter(Boolean).join(' · ');
export function Handling({ d, onChange }: { d: Details; onChange: (d: Details) => void }) {
  return <View>
    <Check on={!!d.fragile} onPress={() => onChange({ ...d, fragile: !d.fragile })} label="Zerbrechlich (z. B. Glas, Spiegel, Keramik)" />
    <Check on={!!d.sensitive} onPress={() => onChange({ ...d, sensitive: !d.sensitive })} label="Empfindlich (z. B. Polster, Lack, Elektronik)" />
    <Check on={!!d.packed} onPress={() => onChange({ ...d, packed: !d.packed })} label="Gut verpackt" />
  </View>;
}

/** Schritt 2: Abholort und Zugangshinweis */
export function PickupDetails({ d, onChange, errors }: { d: Details; onChange: (d: Details) => void; errors: Record<string, string> }) {
  return <More title="Übergabeort und Zugang" force={!!errors.pickupAccess} summary={[d.pickupPlace && PICKUP_PLACES[d.pickupPlace], d.pickupAccess?.trim()].filter(Boolean).join(' · ')}>
    <ChoiceChips options={Object.entries(PICKUP_PLACES).map(([value, label]) => ({ value, label }))} value={d.pickupPlace ?? ''} onChange={v => onChange({ ...d, pickupPlace: d.pickupPlace === v ? undefined : v })} />
    <Field icon="doc" label="Zugang bei der Abholung (optional)" value={d.pickupAccess ?? ''} onChangeText={(v: string) => onChange({ ...d, pickupAccess: v })} placeholder="z. B. Hinterhaus, Klingel unten links" error={errors.pickupAccess} />
    <T size={13} color={C.muted}>Den Zugangshinweis sieht der Kurier erst nach der Buchung, wie die genaue Adresse.</T>
  </More>;
}

/** Schritt 3: Übergabeort, Zugangshinweis, Ansprechpartner am Lieferort */
export function DropDetails({ d, onChange, errors }: { d: Details; onChange: (d: Details) => void; errors: Record<string, string> }) {
  return <More title="Übergabeort, Zugang und Ansprechpartner" force={!!(errors.dropPlaceNote || errors.dropAccess || errors.dropContactPhone)} summary={[d.dropPlace && DROP_PLACES[d.dropPlace], d.dropAccess?.trim(), d.dropContactName?.trim()].filter(Boolean).join(' · ')}>
    <ChoiceChips options={Object.entries(DROP_PLACES).map(([value, label]) => ({ value, label }))} value={d.dropPlace ?? ''} onChange={v => onChange({ ...d, dropPlace: d.dropPlace === v ? undefined : v })} />
    {d.dropPlace === 'other' && <Field label="Übergabeort" value={d.dropPlaceNote ?? ''} onChangeText={(v: string) => onChange({ ...d, dropPlaceNote: v })} placeholder="z. B. Garage im Hof" error={errors.dropPlaceNote} />}
    <Field icon="doc" label="Zugang bei der Lieferung (optional)" value={d.dropAccess ?? ''} onChangeText={(v: string) => onChange({ ...d, dropAccess: v })} placeholder="z. B. Tor-Code, Aufzug im Seitenflügel" error={errors.dropAccess} />
    <Field icon="user" label="Ansprechpartner vor Ort (optional)" value={d.dropContactName ?? ''} onChangeText={(v: string) => onChange({ ...d, dropContactName: v })} placeholder="Falls du nicht selbst da bist" />
    {!!d.dropContactName?.trim() && <Field icon="phone" label="Telefon des Ansprechpartners (optional)" value={d.dropContactPhone ?? ''} onChangeText={(v: string) => onChange({ ...d, dropContactPhone: v })} keyboardType="phone-pad" error={errors.dropContactPhone} />}
    <T size={13} color={C.muted}>Zugangshinweis und Ansprechpartner sieht der Kurier erst nach der Abholung, wie die Lieferadresse.</T>
  </More>;
}

/** Fehler im Formular (dieselben Grenzen wie im Backend) */
export function detailErrors(d: Details | undefined, step: number): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d) return e;
  if (step === 2 && (d.pickupAccess ?? '').trim().length > 200) e.pickupAccess = 'Bitte höchstens 200 Zeichen.';
  if (step === 3) {
    if (d.dropPlace === 'other' && (d.dropPlaceNote ?? '').trim().length < 3) e.dropPlaceNote = 'Bitte beschreibe kurz den Übergabeort.';
    if ((d.dropPlaceNote ?? '').trim().length > 120) e.dropPlaceNote = 'Bitte höchstens 120 Zeichen.';
    if ((d.dropAccess ?? '').trim().length > 200) e.dropAccess = 'Bitte höchstens 200 Zeichen.';
    const p = (d.dropContactPhone ?? '').replace(/\D/g, '');
    if (d.dropContactName?.trim() && d.dropContactPhone?.trim() && p.length < 9) e.dropContactPhone = 'Bitte gib eine gültige Telefonnummer an.';
  }
  return e;
}

/** Für den API-Body: leere Angaben weglassen, Möbel-Art nur bei Möbeln */
export function detailsBody(d: Details | undefined, category: string) {
  if (!d) return null;
  const t = (s?: string) => (s ?? '').trim();
  const out: Details = {
    ...(category === 'Möbel' && d.furnitureType ? { furnitureType: d.furnitureType } : {}),
    ...(d.fragile ? { fragile: true } : {}), ...(d.sensitive ? { sensitive: true } : {}), ...(d.packed ? { packed: true } : {}),
    ...(d.pickupPlace ? { pickupPlace: d.pickupPlace } : {}), ...(d.dropPlace ? { dropPlace: d.dropPlace } : {}),
    ...(d.dropPlace === 'other' && t(d.dropPlaceNote) ? { dropPlaceNote: t(d.dropPlaceNote) } : {}),
    ...(t(d.pickupAccess) ? { pickupAccess: t(d.pickupAccess) } : {}), ...(t(d.dropAccess) ? { dropAccess: t(d.dropAccess) } : {}),
    ...(t(d.dropContactName) ? { dropContactName: t(d.dropContactName), ...(t(d.dropContactPhone) ? { dropContactPhone: t(d.dropContactPhone) } : {}) } : {}),
  };
  return Object.keys(out).length ? out : null;
}

/** Zusammenfassung für Übersicht und Auftragsansicht */
export function detailsLine(d: Details | undefined, category: string): string {
  const b = detailsBody(d, category);
  if (!b) return '';
  return [b.furnitureType, b.fragile && 'zerbrechlich', b.sensitive && 'empfindlich', b.packed && 'gut verpackt',
    b.pickupPlace && `Abholung: ${PICKUP_PLACES[b.pickupPlace]}`, b.dropPlace && `Lieferung: ${DROP_PLACES[b.dropPlace]}${b.dropPlaceNote ? ` (${b.dropPlaceNote})` : ''}`].filter(Boolean).join(' · ');
}

/** Auftragsansicht (Kunde und Kurier): nur, was der Server für diese Rolle mitschickt */
export function DetailRows({ d }: { d: Order['details'] }) {
  if (!d) return null;
  const item = [d.furnitureType, d.fragile && 'zerbrechlich', d.sensitive && 'empfindlich', d.packed && 'gut verpackt'].filter(Boolean).join(' · ');
  const places = [d.pickupPlace && `Abholung: ${d.pickupPlace.label}`, d.dropPlace && `Lieferung: ${d.dropPlace.label}${d.dropPlace.note ? ` (${d.dropPlace.note})` : ''}`].filter(Boolean).join('\n');
  return <>
    {!!item && <Row icon="box" label="Details" value={item} />}
    {!!places && <Row icon="pin" label="Übergabe" value={places} />}
    {!!d.pickupAccess && <Row icon="doc" label="Zugang Abholung" value={d.pickupAccess} />}
    {!!d.dropAccess && <Row icon="doc" label="Zugang Lieferung" value={d.dropAccess} />}
    {d.dropContact && <Row icon="user" label="Ansprechpartner vor Ort" value={`${d.dropContact.name}${d.dropContact.phone ? ` · ${d.dropContact.phone}` : ''}`} />}
  </>;
}
