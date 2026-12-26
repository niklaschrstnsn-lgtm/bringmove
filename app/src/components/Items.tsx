/* Mehrere Gegenstände in einem Transport (backend/src/items.ts): Liste bearbeiten, anzeigen und beim Abholen/Übergeben abhaken */
import { Pressable, View } from 'react-native';
import { Button, Card, ChoiceChips, Field, Icon, IconFill, T } from './ui';
import { C, paint } from '@/lib/theme';
import { sizeName } from '@/lib/format';

export type ItemIn = { name: string; quantity: number; size: string };
export type OrderItem = ItemIn & { id: string; pickedUp: boolean; delivered: boolean };
export const MAX_ITEMS = 10, MAX_QTY = 20;
const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };

export const piecesIn = (list: { quantity: number }[]) => list.reduce((s, x) => s + x.quantity, 0);
export const largestSize = (list: { size: string }[]) => list.reduce((m, x) => (RANK[x.size] > RANK[m] ? x.size : m), list[0]?.size ?? 'M');
/** Gleicher Titel wie im Backend: „Sofa + 3 weitere“, „3 × Stuhl“ */
export function itemsTitle(list: ItemIn[]): string {
  const first = list[0];
  if (!first) return '';
  const rest = piecesIn(list) - first.quantity, name = first.name.trim() || 'Gegenstand';
  const head = first.quantity > 1 ? `${first.quantity} × ${name}` : name;
  return (rest > 0 ? `${head} + ${rest} weitere` : head).slice(0, 80);
}
export const itemLine = (i: ItemIn) => `${i.quantity} × ${i.name.trim() || 'Gegenstand'} (${sizeName(i.size)})`;

/** Eingabe der Positionen im Anfrage-Formular */
export function ItemsEditor({ items, onChange, maxSize, errors }: { items: ItemIn[]; onChange: (v: ItemIn[]) => void; maxSize?: string; errors?: Record<number, string> }) {
  const sizes = (['XS', 'S', 'M', 'L'] as const).filter(s => !maxSize || RANK[s] <= RANK[maxSize]).map(s => ({ value: s as string, label: sizeName(s) }));
  const put = (i: number, patch: Partial<ItemIn>) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  return <View style={{ gap: 12 }}>
    {items.map((it, i) => <Card key={i} style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T w="bold" size={15} color={C.navy} style={{ flex: 1 }}>{`Gegenstand ${i + 1}`}</T>
        {items.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`Gegenstand ${i + 1} entfernen`} hitSlop={10} onPress={() => onChange(items.filter((_, k) => k !== i))}>
          <T w="semibold" size={14} color={C.red}>Entfernen</T></Pressable>}
      </View>
      <Field label="Bezeichnung" value={it.name} onChangeText={v => put(i, { name: v })} placeholder="z. B. Stuhl, Umzugskarton" error={errors?.[i]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <T size={15} style={{ flex: 1 }}>Anzahl</T>
        <Pressable accessibilityRole="button" accessibilityLabel={`Anzahl Gegenstand ${i + 1} verringern`} disabled={it.quantity <= 1} onPress={() => put(i, { quantity: it.quantity - 1 })}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', opacity: it.quantity <= 1 ? 0.4 : 1 }}><T w="bold" size={20} color={C.navy}>−</T></Pressable>
        <T w="bold" size={18} color={C.navy} style={{ minWidth: 28, textAlign: 'center' }} accessibilityLabel={`Anzahl ${it.quantity}`}>{it.quantity}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={`Anzahl Gegenstand ${i + 1} erhöhen`} disabled={it.quantity >= MAX_QTY} onPress={() => put(i, { quantity: it.quantity + 1 })}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', opacity: it.quantity >= MAX_QTY ? 0.4 : 1 }}><T w="bold" size={20} color={C.navy}>+</T></Pressable>
      </View>
      <ChoiceChips options={sizes} value={it.size} onChange={v => put(i, { size: v })} />
    </Card>)}
    {items.length < MAX_ITEMS && <Button label="Weiteren Gegenstand hinzufügen" kind="outline" onPress={() => onChange([...items, { name: '', quantity: 1, size: sizes[Math.min(1, sizes.length - 1)]?.value ?? 'S' }])} />}
    <T size={13} color={C.muted}>{`Bis zu ${MAX_ITEMS} verschiedene Gegenstände, alle vom selben Abholort zum selben Lieferort. Die Größe des Auftrags richtet sich nach dem größten Teil.`}</T>
  </View>;
}

/** Anzeige für Kunde und Fahrer; mit `stage` zusätzlich der Abhak-Stand */
export function ItemsList({ items, stage }: { items: { pieces: number; list: OrderItem[] }; stage?: 'pickup' | 'delivery' }) {
  return <View style={{ gap: 6 }}>
    {items.list.map(i => { const done = stage === 'pickup' ? i.pickedUp : stage === 'delivery' ? i.delivered : false;
      return <View key={i.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {stage ? (done ? <IconFill name="ok" size={18} color={C.green} /> : <Icon name="box" size={18} color={C.muted} />) : <Icon name="box" size={18} color={C.muted} />}
        <T size={14.5} style={{ flex: 1 }}>{itemLine(i)}</T>
      </View>; })}
  </View>;
}

/** Fahrer: jede Position beim Abholen bzw. bei der Übergabe abhaken */
export function ItemsChecklist({ list, checked, onToggle, stage }: { list: OrderItem[]; checked: string[]; onToggle: (id: string) => void; stage: 'pickup' | 'delivery' }) {
  return <View style={{ gap: 8 }}>
    {list.map(i => { const on = checked.includes(i.id);
      return <Pressable key={i.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${itemLine(i)} ${stage === 'pickup' ? 'eingeladen' : 'übergeben'}`} onPress={() => onToggle(i.id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.blue : C.line, backgroundColor: on ? paint('#F2F6FF') : C.card }}>
        {on ? <IconFill name="ok" size={24} color={C.blue} /> : <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: C.line }} />}
        <T w="medium" size={15.5} color={C.navy} style={{ flex: 1 }}>{itemLine(i)}</T>
      </Pressable>; })}
  </View>;
}
