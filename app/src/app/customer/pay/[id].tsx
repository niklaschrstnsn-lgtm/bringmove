/* Rückkehrseite nach der Bezahlseite von Mollie (Schritt 4, Eigentümer 22.12.2026).
 * Fragt den Stand beim Server nach (der Server fragt Mollie selbst) – bestätigt ist die Buchung erst nach „paid“. */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, IconFill, Info, Loading, Screen, T } from '@/components/ui';
import { TestPay } from '@/components/Legal';
import { C } from '@/lib/theme';
import { post, type Checkout } from '@/lib/api';
import { openMollie } from '@/lib/mollie';
import { money } from '@/lib/format';

type State = { checkout: Checkout | null; orderStatus: string };
const MAX_TRIES = 24; // ca. eine Minute, danach Benachrichtigung abwarten
const settled = (s?: State) => !!s?.checkout && s.checkout.status !== 'open';

export default function PayReturn() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Zählt die Nachfragen, damit nach etwa einer Minute ein ruhiger Hinweis kommt statt endlosem Warten
  const [tries, setTries] = useState(0);
  const q = useQuery({
    queryKey: ['checkout', id], queryFn: async () => { const r = await post<State>(`/orders/${id}/checkout/sync`); setTries(t => t + 1); return r; },
    refetchInterval: query => (settled(query.state.data) || query.state.dataUpdateCount >= MAX_TRIES ? false : 2500),
  });
  const s = q.data, c = s?.checkout;
  // Nach der Zahlung: Übersicht als Grundlage, darüber der Auftrag (Zurück führt nicht wieder zu den Angeboten)
  const toOrder = () => { router.dismissTo('/customer' as any); router.push(`/customer/order/${id}` as any); };
  const toOffers = () => router.dismissTo(`/customer/offers/${id}` as any);
  const header = <HeaderSub title="Zahlung" onBack={toOrder} />;
  if (!s) return <Screen header={header}><Loading /><T center>Zahlung wird geprüft …</T></Screen>;
  if (c?.status === 'paid' && s.orderStatus !== 'open') return <Screen header={header} footer={<Button label="Auftrag ansehen" onPress={toOrder} />}>
    <View style={{ alignItems: 'center', gap: 10, paddingTop: 30 }}><IconFill name="ok" size={64} color={C.green} />
      <T w="extrabold" size={28} color={C.navy} center>Bezahlt – deine Buchung steht</T>
      <T size={16} center>{money(c.amount)} sind bezahlt. Der Kurier sieht jetzt Adresse und Kontakt. Der Anteil des Kuriers wird erst nach deinem Übergabe-PIN freigegeben.</T></View>
    {c.test && <TestPay />}
  </Screen>;
  if (c && ['refund_pending', 'refunded'].includes(c.status)) return <Screen header={header} footer={<Button label="Andere Angebote ansehen" onPress={toOffers} />}>
    <T w="extrabold" size={28} color={C.navy}>Buchung nicht möglich</T>
    <Info icon="alert">Das Angebot war beim Bezahlen nicht mehr verfügbar. Du bekommst den vollen Betrag zurück und kannst ein anderes Angebot wählen.</Info>
  </Screen>;
  if (c && ['canceled', 'expired', 'failed'].includes(c.status)) return <Screen header={header} footer={<Button label="Zurück zu den Angeboten" onPress={toOffers} />}>
    <T w="extrabold" size={28} color={C.navy}>Zahlung nicht abgeschlossen</T>
    <Info>{c.status === 'canceled' ? 'Du hast die Zahlung abgebrochen.' : c.status === 'expired' ? 'Die Zahlung ist abgelaufen.' : 'Die Zahlung hat nicht geklappt.'} Es wurde nichts gebucht. Du kannst es noch einmal versuchen oder ein anderes Angebot wählen.</Info>
  </Screen>;
  const waitedLong = tries >= MAX_TRIES;
  return <Screen header={header} footer={<>{c?.url && <Button label="Zur Bezahlseite zurück" kind="outline" onPress={() => openMollie(c.url!)} />}<Button label="Zum Auftrag" kind="link" onPress={toOrder} /></>}>
    <Card padded style={{ alignItems: 'center', gap: 10 }}>
      <Loading />
      <T w="bold" size={20} color={C.navy} center>Zahlung wird geprüft …</T>
      <T size={15} center color={C.muted}>{waitedLong ? 'Wir warten noch auf die Bestätigung von Mollie. Du bekommst eine Benachrichtigung, sobald die Zahlung da ist.' : 'Das dauert meist nur wenige Sekunden. Gebucht ist erst, wenn die Zahlung bestätigt ist.'}</T>
    </Card>
  </Screen>;
}
