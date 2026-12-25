/** Freiwilliges Trinkgeld nach der Lieferung – geht zu 100 % an den Kurier (Backend tips.ts). */
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ChoiceChips, Field, Icon, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { post, type Order } from '@/lib/api';

export function TipCard({ o, test }: { o: Order; test?: boolean }) {
  const [pick, setPick] = useState<string>('3');
  const [own, setOwn] = useState('');
  const { run, busy, error } = useAction();
  const name = o.driver?.name ?? 'dein Kurier';
  if (o.tip) return <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="heart" size={24} color={C.accent} />
    <T style={{ flex: 1 }}>Danke! Du hast <T w="bold">{money(o.tip.amount)}</T> Trinkgeld gegeben – das bekommt {name} vollständig.</T></Card>;
  const amount = pick === 'own' ? Number(own.replace(',', '.')) : Number(pick);
  const ok = Number.isFinite(amount) && amount >= 1 && amount <= 50;
  return (
    <Card padded style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="heart" size={22} color={C.accent} /><T w="bold" size={17} color={C.navy}>Trinkgeld geben</T></View>
      <T size={14} color={C.muted}>Freiwillig – geht zu 100 % an {name}, ohne Abzug.</T>
      <ChoiceChips options={[{ value: '2', label: '2 €' }, { value: '3', label: '3 €' }, { value: '5', label: '5 €' }, { value: 'own', label: 'Eigener Betrag' }]} value={pick} onChange={setPick} />
      {pick === 'own' && <Field icon="euro" label="Betrag in € (1–50)" value={own} onChangeText={setOwn} keyboardType="decimal-pad" />}
      {!!error && <T size={13.5} color={C.red}>{error}</T>}
      <Button label={ok ? `${money(amount)} Trinkgeld geben` : 'Trinkgeld geben'} why="Wähle einen Betrag zwischen 1 und 50 €." disabled={!ok} loading={busy}
        onPress={() => run(() => post(`/orders/${o.id}/tip`, { amount }), { title: 'Danke für dein Trinkgeld!', text: `${name} bekommt es vollständig.` })} />
      {test && <T size={12.5} color={C.muted}>Testmodus: Es wird kein echtes Geld bewegt.</T>}
    </Card>
  );
}
