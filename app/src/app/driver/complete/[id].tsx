/* Feier-Screen nach abgeschlossener Fahrt: Konfetti, Haken, Verdienst zählt hoch */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Button, Card, IconFill, Loading, T } from '@/components/ui';
import { Confetti, CountUp, FadeIn, SuccessCheck } from '@/components/anim';
import { C, F } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { get, post, type Earnings } from '@/lib/api';
import { money, short } from '@/lib/format';

export default function RideComplete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const week = useQuery({ queryKey: ['earnings', 0], queryFn: () => get<Earnings>('/driver/earnings') });
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { run } = useAction();
  const [stars, setStars] = useState(0);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const t = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 700);
    return () => clearTimeout(t);
  }, []);
  const o = q.data;
  if (!o) return <View style={{ flex: 1, backgroundColor: '#fff' }}><Loading /></View>;
  const e = o.earning ?? { price: o.price ?? 0, fee: 0, net: o.price ?? 0 };
  const direct = o.settlement === 'direct';
  const rated = !!o.myRating || stars > 0;
  const rate = async (n: number) => { setStars(n); await run(() => post(`/orders/${id}/rating`, { stars: n })); };
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
      <Confetti width={width} height={height} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 20, justifyContent: 'center', gap: 6, paddingVertical: 12 }}>
        <SuccessCheck size={height < 720 ? 80 : 104} />
        <FadeIn delay={500}><T w="extrabold" size={30} color={C.navy} center style={{ letterSpacing: -0.6, lineHeight: 36 }}>Fahrt abgeschlossen!</T></FadeIn>
        <FadeIn delay={620}><T size={16} color={C.muted} center>{o.title} · {short(o.pickup.district)} → {short(o.drop.district)}</T></FadeIn>
        <FadeIn delay={800} style={{ alignSelf: 'stretch', marginTop: 18 }}>
          <Card padded style={{ alignItems: 'center', gap: 4 }}>
            <T size={14} color={C.muted}>{direct ? 'Vereinbarter Lieferpreis' : 'Dein Verdienst'}</T>
            <CountUp value={e.net} delay={900} duration={1300} format={n => `${direct ? '' : '+'}${money(n)}`} style={{ fontFamily: F.extrabold, fontSize: height < 720 ? 38 : 44, color: C.green, letterSpacing: -1 }} />
            {direct ? <T size={14} center>{`Den rechnest du direkt mit ${o.customer?.name ?? 'dem Auftraggeber'} ab, falls noch nicht geschehen. BringMove behält nichts ein.`}</T> : <View style={{ alignSelf: 'stretch', gap: 6, marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T color={C.muted}>Auftragspreis</T><T>{money(e.price)}</T></View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T color={C.muted}>Vermittlungsprovision</T><T>−{money(e.fee)}</T></View>
            </View>}
          </Card>
        </FadeIn>
        {week.data && <FadeIn delay={1100} style={{ alignSelf: 'stretch' }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.soft, borderRadius: 16, padding: 14 }}>
            <IconFill name="info" size={22} /><T style={{ flex: 1 }}>Diese Woche: <T w="bold">{money(week.data.week.total)}</T> aus {week.data.week.rides} Fahrt{week.data.week.rides === 1 ? '' : 'en'}</T></View>
        </FadeIn>}
        <FadeIn delay={1250} style={{ alignItems: 'center', gap: 6, marginTop: 10 }}>
          <T w="semibold" color={C.navy}>{rated ? 'Danke für deine Bewertung!' : `Wie war es mit ${o.customer?.name ?? 'dem Kunden'}?`}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>{[1, 2, 3, 4, 5].map(n => <Pressable key={n} disabled={rated} onPress={() => rate(n)} accessibilityRole="button" accessibilityLabel={n === 1 ? "1 Stern" : `${n} Sterne`}><IconFill name="star" size={34} color={n <= (stars || o.myRating?.stars || 0) ? C.star : C.starOff} /></Pressable>)}</View>
        </FadeIn>
      </ScrollView>
      <FadeIn delay={1400} style={{ paddingHorizontal: 20, gap: 4 }}>
        <Button label="Nächsten Auftrag finden" onPress={() => router.replace('/driver')} />
        <Button label="Einnahmen ansehen" kind="link" onPress={() => router.replace('/driver/earnings')} />
      </FadeIn>
    </View>
  );
}
