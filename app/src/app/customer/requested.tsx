/* Erfolgsseite nach dem Veröffentlichen (Vorlage des Eigentümers, 23.12.2026). Davor läuft knapp 3 Sekunden die Suchanimation (Searching.tsx). Zeigt nur, was wirklich passiert:
 * Die Nummer ist dieselbe wie später auf dem Beleg (backend/src/receipts.ts), erledigt ist nur der erste Schritt. */
import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import { Button, Icon, Screen, T } from '@/components/ui';
import { reachText, SearchIntro } from '@/components/Searching';
import { PushCard } from '@/components/PushCard';
import { C, R } from '@/lib/theme';
import { get, type Order } from '@/lib/api';
import { useSession } from '@/lib/session';

const STEPS = ['Du bekommst Angebote', 'Du vergleichst und buchst'];

export default function Requested() {
  const { id = '', zip, n } = useLocalSearchParams<{ id?: string; zip?: string; n?: string }>();
  const notified = n && /^\d+$/.test(n) ? Number(n) : null, [searching, setSearching] = useState(true);
  const { showToast } = useSession();
  const o = useQuery({ queryKey: ['order', id], queryFn: () => get<Order>(`/orders/${id}`), enabled: !!id });
  const number = o.data ? `BM-${new Date(o.data.createdAt).getFullYear()}-${id.replace(/^o_/, '').slice(0, 8).toUpperCase()}` : '…';
  const copy = async () => {
    try { await (globalThis as any).navigator.clipboard.writeText(number); showToast({ title: 'Auftragsnummer kopiert' }); }
    catch { showToast({ title: 'Kopieren nicht möglich', text: `Deine Auftragsnummer: ${number}` }); }
  };
  if (searching) return <Screen><SearchIntro zip={zip} n={notified} onDone={() => setSearching(false)} /></Screen>;
  const steps = [reachText(notified), ...STEPS];
  return (
    <Screen footer={<Button label="Zur Übersicht" onPress={() => router.dismissTo('/customer')} />}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 36 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.greenDot, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={40} color="#fff" strokeWidth={2.6} /></View>
        <T accessibilityRole="header" w="bold" size={24} color={C.navy} center>{'Transportanfrage\nerfolgreich erstellt!'}</T>
        <T center color={C.navySoft}>Deine Anfrage ist online. Sobald ein Kurier ein Angebot macht, siehst du es in der App unter „Aufträge“.</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.card, paddingLeft: 14, paddingVertical: 8 }}>
        <View style={{ flex: 1 }}><T size={13.5} color={C.muted}>Auftragsnummer</T><T w="bold" size={18} color={C.navy}>{number}</T></View>
        <Pressable onPress={copy} disabled={!o.data} accessibilityRole="button" accessibilityLabel="Auftragsnummer kopieren" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="copy" size={22} color={C.blue} /></Pressable>
      </View>
      <View style={{ paddingHorizontal: 10, paddingTop: 4 }}>{steps.map((s, i) => (
        <View key={s} style={{ flexDirection: 'row', gap: 14, minHeight: 42 }}>
          <View style={{ alignItems: 'center', width: 22 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: i ? C.lineStrong : C.blue, backgroundColor: i ? '#fff' : C.blue, alignItems: 'center', justifyContent: 'center' }}>{i ? <T w="semibold" size={12} color={C.muted} style={{ lineHeight: 15 }}>{i + 1}</T> : <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</View>
            {i < steps.length - 1 && <View style={{ flex: 1, width: 1.5, backgroundColor: C.lineStrong }} />}
          </View>
          <T w={i ? 'regular' : 'semibold'} size={15} color={i ? C.navySoft : C.navy} style={{ flex: 1 }}>{s}</T>
        </View>))}</View>
      <PushCard variant="prompt" text="Dein Handy meldet sich, sobald ein Kurier ein Angebot macht – auch wenn BringMove zu ist." />
      <Skyline />
    </Screen>
  );
}

/** Dezente Silhouette von Darmstadt wie in der Vorlage: links Häuser, in der Mitte das Schloss, rechts der Hochzeitsturm mit seinen fünf Bögen */
function Skyline() {
  return <View aria-hidden style={{ marginHorizontal: -20, marginTop: 8, height: 96 }}>
    <Svg width="100%" height="100%" viewBox="0 0 400 96" preserveAspectRatio="xMidYMax slice">
      <Path fill="#E3ECFC" d="M0 96V74h18v-8l12-8 12 8v8h16V62h26v12h14V58l10-7 10 7v16h12V56h22V40l4-3v-9l4-9 4 9v9l4 3v16h26V46l6-8 6 8v10h24V40l4-3v-8l4-8 4 8v8l4 3v34h16v-8l11-8 11 8v8h16V22c0-5 5-5 5 0v-6c0-6 6-6 6 0v-5c0-7 7-7 7 0v5c0-6 6-6 6 0v6c0-5 5-5 5 0v52h13V62h20v-6l9-7 9 7v18h17v22z" />
    </Svg></View>;
}
