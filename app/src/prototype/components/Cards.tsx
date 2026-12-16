/* Karten des Prototyps: Angebote, Preisaufstellung, Geschäfte, Anbieter, Ablauf-Zeitleiste */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Card, Chip, IconFill, Stars, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { money, hm } from '@/lib/format';
import type { Offer, Line } from '../ai/proposals';
import type { Shop } from '../data/shops';
import { MODES, type Provider } from '../data/providers';
import { customerStatus, finished, type Order, type Who } from '../store';
import { IconBubble } from './Proto';
import { PIcon } from './ProtoIcon';

export const eta = (min: number) => (min >= 60 ? `ca. ${Math.floor(min / 60)} Std. ${min % 60 ? `${min % 60} Min.` : ''}`.trim() : `ca. ${min} Min.`);
export const km = (n: number) => `${n.toLocaleString('de-DE')} km`;

export function Kicker({ children, color = C.blue }: { children: string; color?: string }) {
  return <T w="bold" size={11.5} color={color} style={{ letterSpacing: 0.6 }}>{children.toUpperCase()}</T>;
}

/** Preisaufstellung: Positionen + Gesamtpreis */
export function PriceBreakdown({ lines, total, budget }: { lines: Line[]; total: number; budget?: number | null }) {
  return (
    <View style={{ gap: 6 }}>
      {lines.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><T size={14.5}>{l.label}</T>{l.note ? <T size={12.5} color={C.muted}>{l.note}</T> : null}</View>
          <T w="medium" size={14.5} color={l.open ? C.muted : undefined}>{l.open ?? money(l.amount)}</T>
        </View>
      ))}
      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 2 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>{lines.some(l => l.open) ? 'Gesamt (ohne noch offene Gebühr)' : 'Gesamt'}</T>
        <T w="extrabold" size={20} color={C.navy}>{money(total)}</T>
      </View>
      {budget != null && <T size={13} color={total <= budget ? C.green : C.orange}>{total <= budget ? `Im Budget – ${money(budget - total)} unter deinen ${money(budget)}` : `${money(total - budget)} über deinem Budget von ${money(budget)}`}</T>}
    </View>
  );
}

/** Ein Angebot / Paket (Kundensicht) */
export function OfferCard({ o, onPress, cta = 'Auswählen' }: { o: Offer; onPress?: () => void; cta?: string }) {
  const rec = o.badges.includes('Empfehlung');
  return (
    <Card onPress={onPress} accessibilityLabel={`${o.title}, ${money(o.total)}`} style={[{ padding: 14, gap: 10 }, rec && { borderColor: C.blue, borderWidth: 2 }]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {o.badges.map(b => <Chip key={b} label={b} tone={b === 'Empfehlung' ? 'blue' : b === 'Günstigste' || b === 'Am schnellsten' ? 'green' : 'grey'} dot={b !== 'Günstigste' && b !== 'Am schnellsten'} />)}
        {o.overBudget && <Chip label="Über Budget" tone="orange" dot />}
        {o.inBudget && !o.overBudget && <Chip label="Im Budget" tone="green" />}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="bold" size={16.5} color={C.navy}>{o.title}</T>
          <T size={13.5} color={C.muted}>{o.subtitle}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T w="extrabold" size={21} color={C.navy}>{money(o.total)}</T>
          <T size={12} color={C.muted}>{o.estimate ? 'Schätzung, gesamt' : 'gesamt'}</T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        {o.etaMin > 0 && !o.slot && <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><PIcon name="clock" size={15} color={C.slate} /><T size={13}>{eta(o.etaMin)}</T></View>}
        {o.slot && <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><PIcon name="cal" size={15} color={C.slate} /><T size={13}>{o.slot}</T></View>}
        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><IconFill name="star" size={15} color={C.star} /><T size={13}>{o.rating.toLocaleString('de-DE')}</T></View>
        {o.mode && <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><PIcon name={MODES[o.mode].icon} size={15} color={C.slate} /><T size={13}>{MODES[o.mode].label}</T></View>}
      </View>
      {onPress && <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}><T w="semibold" size={14.5} color={C.blue}>{cta}</T><PIcon name="right" size={16} color={C.blue} /></View>}
    </Card>
  );
}

export function ShopCard({ s, km: dist, onPress, compact }: { s: Shop; km?: number; onPress?: () => void; compact?: boolean }) {
  return (
    <Card onPress={onPress} accessibilityLabel={s.name} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, ...(compact ? { width: 236 } : {}) }}>
      <IconBubble name={s.icon} size={48} color="#fff" bg={s.color} />
      <View style={{ flex: 1, gap: 1 }}>
        <T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{s.name}</T>
        <T size={13} color={C.muted} numberOfLines={1}>{s.district}{dist != null ? ` · ${km(dist)}` : ''} · {s.open}</T>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={s.rating} size={13} /><T size={12.5} color={C.muted}>{s.rating.toLocaleString('de-DE')} ({s.reviews})</T></View>
      </View>
      {onPress && !compact && <PIcon name="right" size={18} />}
    </Card>
  );
}

export function ProviderRow({ pr, right, sub }: { pr: Provider; right?: ReactNode; sub?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Avatar initials={pr.initials} color={pr.color} size={44} />
      <View style={{ flex: 1, gap: 1 }}>
        <T w="bold" size={15.5} color={C.navy}>{pr.name}</T>
        <T size={13} color={C.muted}>{sub ?? pr.title}</T>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Stars value={pr.rating} size={12} /><T size={12.5} color={C.muted}>{pr.rating.toLocaleString('de-DE')} · {pr.done} erledigt</T></View>
      </View>
      {right}
    </View>
  );
}

const WHO_LABEL: Record<Who, string> = { shop: 'Geschäft', driver: 'Fahrer', provider: 'Anbieter', seller: 'Verkäufer' };
/** Ablauf einer Bestellung als senkrechte Zeitleiste */
export function Timeline({ o, highlight }: { o: Order; highlight?: Who }) {
  const items = [{ key: 'placed', label: 'Bestellt von Sophie', who: null as Who | null, done: o.createdAt }, ...o.steps.map(s => ({ key: s.key, label: s.done ? s.past : s.label, who: s.who as Who | null, done: s.done }))];
  return (
    <View style={{ gap: 0 }}>
      {items.map((it, i) => {
        const last = i === items.length - 1;
        const mine = highlight && it.who === highlight;
        return (
          <View key={it.key} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              {it.done ? <IconFill name="ok" size={22} color={C.green} /> : <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: mine ? C.blue : C.grey, backgroundColor: '#fff', marginTop: 1 }} />}
              {!last && <View style={{ width: 2, flex: 1, minHeight: 18, backgroundColor: it.done ? '#A7D9B6' : C.line }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 12 }}>
              <T w={it.done ? 'semibold' : 'regular'} size={14.5} color={it.done ? C.navy : C.muted}>{it.label}</T>
              <T size={12} color={C.muted}>{it.who ? WHO_LABEL[it.who] : 'Kundin'}{it.done ? ` · ${hm(it.done)} Uhr` : mine ? ' · deine Aufgabe' : ''}</T>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function StatusChip({ o }: { o: Order }) {
  const done = finished(o);
  return <Chip label={customerStatus(o)} tone={done ? 'green' : 'blue'} dot={!done} />;
}

/** Auswahl als anklickbare Kachel (z. B. Schnellantwort) */
export function Pill({ label, onPress, on, icon }: { label: string; onPress: () => void; on?: boolean; icon?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: on ? C.blue : '#CBD6F2', backgroundColor: on ? C.blue : '#fff', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 }, pressed && { opacity: 0.8 }]}>
      {icon ? <PIcon name={icon} size={16} color={on ? '#fff' : C.blue} /> : null}
      <T w="semibold" size={14} color={on ? '#fff' : C.navy}>{label}</T>
    </Pressable>
  );
}
