/** Freiwilliges Trinkgeld nach der Lieferung – geht zu 100 % an den Kurier (Backend tips.ts).
 *  Mit Mollie: eigene kleine Zahlung auf der Bezahlseite von Mollie. Gültig erst nach „bezahlt“ – nach der Rückkehr
 *  (?trinkgeld=1) fragt die Karte den Stand beim Server nach, der ihn selbst bei Mollie abfragt. */
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, ChoiceChips, Field, Icon, LinkBtn, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { queryClient } from '@/lib/session';
import { openMollie } from '@/lib/mollie';
import { post, type Order } from '@/lib/api';

type TipState = { tip: Order['tip']; pending: Order['tipPending'] };
const MAX_TRIES = 12; // ca. 30 Sekunden, danach reicht „Stand prüfen“

function TipCheck({ id }: { id: string }) {
  // Nur nach der Rückkehr von Mollie: ein paar Mal nachfragen, bis bezahlt oder abgebrochen
  const [tries, setTries] = useState(0);
  useQuery({
    queryKey: ['tip-sync', id], queryFn: async () => { const r = await post<TipState>(`/orders/${id}/tip/sync`); setTries(t => t + 1); // Auftrag neu laden – aber nicht diese Abfrage selbst (sonst fragt sie endlos weiter)
      if (r.tip || r.pending?.status !== 'open') void queryClient.invalidateQueries({ predicate: x => x.queryKey[0] !== 'tip-sync' }); return r; },
    refetchInterval: q => (q.state.data?.tip || (q.state.data && q.state.data.pending?.status !== 'open') || q.state.dataUpdateCount >= MAX_TRIES ? false : 2500),
  });
  return tries < MAX_TRIES ? <T size={13} color={C.muted}>Zahlung wird geprüft …</T> : null;
}

export function TipCard({ o, test }: { o: Order; test?: boolean }) {
  const { trinkgeld } = useLocalSearchParams<{ trinkgeld?: string }>();
  const [pick, setPick] = useState<string>('3');
  const [own, setOwn] = useState('');
  const { run, busy, error } = useAction();
  const name = o.driver?.name ?? 'dein Kurier';
  if (o.tip) return <Card padded style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="heart" size={24} color={C.accent} />
      <T style={{ flex: 1 }}>Danke! Du hast <T w="bold">{money(o.tip.amount)}</T> Trinkgeld gegeben – das bekommt {name} vollständig.</T></View>
    {o.tip.test && <T size={12.5} color={C.muted}>Testzahlung: Es wurde kein echtes Geld bewegt.</T>}
  </Card>;
  const p = o.tipPending;
  if (p?.status === 'open') return <Card padded style={{ gap: 10 }}>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="heart" size={22} color={C.accent} /><T w="bold" size={17} color={C.navy}>Trinkgeld-Zahlung läuft</T></View>
    <T size={14} color={C.muted}>{money(p.amount)} für {name}. Sobald Mollie die Zahlung bestätigt, ist das Trinkgeld da.</T>
    {trinkgeld ? <TipCheck id={o.id} /> : null}
    {p.url && <Button label="Zahlung fortsetzen" onPress={() => openMollie(p.url!)} />}
    <LinkBtn label="Stand prüfen" onPress={() => run(() => post(`/orders/${o.id}/tip/sync`))} />
    {!!error && <T size={13.5} color={C.red}>{error}</T>}
  </Card>;
  const amount = pick === 'own' ? Number(own.replace(',', '.')) : Number(pick);
  const ok = Number.isFinite(amount) && amount >= 1 && amount <= 50;
  const give = async () => {
    const r = await run(() => post<{ tip?: Order['tip']; checkoutUrl?: string }>(`/orders/${o.id}/tip`, { amount }), undefined);
    if (r?.checkoutUrl) openMollie(r.checkoutUrl);
  };
  return (
    <Card padded style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="heart" size={22} color={C.accent} /><T w="bold" size={17} color={C.navy}>Trinkgeld geben</T></View>
      <T size={14} color={C.muted}>Freiwillig – geht zu 100 % an {name}, ohne Abzug. Die Gebühr des Zahlungsdienstes trägt BringMove.</T>
      {p && p.status !== 'open' && <T size={13.5} color={C.orange}>Die letzte Trinkgeld-Zahlung wurde nicht abgeschlossen. Es wurde nichts abgebucht – du kannst es noch einmal versuchen.</T>}
      <ChoiceChips options={[{ value: '2', label: '2 €' }, { value: '3', label: '3 €' }, { value: '5', label: '5 €' }, { value: 'own', label: 'Eigener Betrag' }]} value={pick} onChange={setPick} />
      {pick === 'own' && <Field icon="euro" label="Betrag in € (1–50)" value={own} onChangeText={setOwn} keyboardType="decimal-pad" />}
      {!!error && <T size={13.5} color={C.red}>{error}</T>}
      <Button label={ok ? `${money(amount)} Trinkgeld geben` : 'Trinkgeld geben'} disabled={!ok} loading={busy} onPress={give} />
      {test && <T size={12.5} color={C.muted}>Testzahlung: Es wird kein echtes Geld bewegt.</T>}
    </Card>
  );
}
