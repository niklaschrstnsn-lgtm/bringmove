/* Reservierungen im eigenen Laden (als Seite shops/desk und als Punkt in der Leiste des Laden-Bereichs): zurücklegen, ablehnen, als abgeholt markieren */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, ErrorText, Field, Loading, Screen, Segmented, Sheet, T } from '@/components/ui';
import { ReservationCard } from './ReservationCard';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { type Reservation } from '@/lib/shops';

export function ShopDesk({ header }: { header: ReactNode }) {
  const { token } = useSession(), { run, busy, error, setError } = useAction();
  const [tab, setTab] = useState<'now' | 'old'>('now'), [no, setNo] = useState<Reservation | null>(null), [answer, setAnswer] = useState('');
  const q = useQuery({ queryKey: ['shop-desk'], queryFn: () => get<Reservation[]>('/shop/reservations'), enabled: !!token, refetchInterval: 15_000 });
  if (!q.data) return <Screen header={header}>{q.isError || !token ? <Empty icon="alert" title="Nicht verfügbar" text="Dafür brauchst du einen Laden." /> : <Loading />}</Screen>;
  const set = (r: Reservation, status: string, title: string, more = {}) => run(() => post(`/shop/reservations/${r.id}`, { status, ...more }), { title });
  const list = q.data.filter(r => ['open', 'ready'].includes(r.status) === (tab === 'now'));
  return <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching} gap={16}>
    <Segmented options={[{ value: 'now', label: 'Aktuell' }, { value: 'old', label: 'Erledigt' }]} value={tab} onChange={setTab} />
    {list.length ? list.map((r, i) => <ReservationCard key={r.id} r={r} first={!i}>
      {r.status === 'open' && <View style={{ flexDirection: 'row', gap: 10 }}><Button small label="Liegt bereit" loading={busy} onPress={() => void set(r, 'ready', 'Der Kunde weiß Bescheid')} style={{ flex: 1 }} /><Button small label="Geht nicht" kind="outline" onPress={() => { setError(null); setAnswer(''); setNo(r); }} style={{ flex: 1 }} /></View>}
      {r.status === 'ready' && <Button small label="Abgeholt" kind="outline" loading={busy} onPress={() => void set(r, 'done', 'Als abgeholt markiert')} />}
    </ReservationCard>) : <Empty icon="inbox" title={tab === 'now' ? 'Keine offenen Reservierungen' : 'Noch nichts erledigt'} text={tab === 'now' ? 'Neue Reservierungen bekommst du als Mitteilung.' : 'Hier stehen abgeholte, abgelehnte und abgelaufene Reservierungen der letzten 90 Tage.'} />}
    <Sheet visible={!!no} onClose={() => setNo(null)} title="Reservierung ablehnen" actions={<Button label="Reservierung ablehnen" loading={busy} onPress={async () => { if (no && await set(no, 'declined', 'Reservierung abgelehnt', { answer })) setNo(null); }} />}>
      <Field label="Grund (freiwillig)" value={answer} onChangeText={setAnswer} multiline placeholder="z. B. Heute ausverkauft" /><T size={13.5} color={C.muted}>Der Kunde sieht deine Antwort.</T><ErrorText>{error}</ErrorText>
    </Sheet>
  </Screen>;
}
