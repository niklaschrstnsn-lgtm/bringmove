/* Feier-Screen nach abgeschlossener Fahrt: Konfetti, Haken, Verdienst zählt hoch */
import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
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
import { ratingTags } from '@/lib/reasons';
import { RatingTags, StarPicker } from '@/components/RatingTags';

export default function RideComplete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrder(id);
  const week = useQuery({ queryKey: ['earnings', 0], queryFn: () => get<Earnings>('/driver/earnings') });
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { run, busy } = useAction();
  const [stars, setStars] = useState(0), [tags, setTags] = useState<string[]>([]), [sent, setSent] = useState(false);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const t = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 700);
    return () => clearTimeout(t);
  }, []);
  const o = q.data;
  if (!o) return <View style={{ flex: 1, backgroundColor: C.white }}><Loading /></View>;
  const e = o.earning ?? { price: o.price ?? 0, fee: 0, net: o.price ?? 0 };
  const rated = !!o.myRating || sent;
  const pickStars = (n: number) => { setStars(n); setTags(tags.filter(t => ratingTags('customer', n).includes(t))); };
  const rate = async () => { if (await run(() => post(`/orders/${id}/rating`, { stars, comment: tags.join(' · ') }))) setSent(true); };
  return (
    <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
      <Confetti width={width} height={height} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 20, justifyContent: 'center', gap: 6, paddingVertical: 12 }}>
        <SuccessCheck size={height < 720 ? 80 : 104} />
        <FadeIn delay={500}><T w="bold" size={22} color={C.navy} center>Lieferfahrt abgeschlossen!</T></FadeIn>
        <FadeIn delay={620}><T size={16} color={C.muted} center>{o.title} · {short(o.pickup.district)} → {short(o.drop.district)}</T></FadeIn>
        <FadeIn delay={800} style={{ alignSelf: 'stretch', marginTop: 18 }}>
          <Card padded style={{ alignItems: 'center', gap: 4 }}>
            <T size={14} color={C.muted}>Dein Verdienst</T>
            <CountUp value={e.net} delay={900} duration={1300} format={n => `+${money(n)}`} style={{ fontFamily: F.extrabold, fontSize: height < 720 ? 38 : 44, color: C.green, letterSpacing: -1 }} />
            <View style={{ alignSelf: 'stretch', gap: 6, marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T color={C.muted}>Lieferpreis</T><T>{money(e.price)}</T></View>
              {!e.fee ? <T size={13.5} color={C.muted}>Direkt vom Kunden, ohne Abzug.</T> : <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T color={C.muted}>Provision BringMove{week.data ? ` (${week.data.feePercent} %)` : ''}</T><T>−{money(e.fee)}</T></View>}
            </View>
          </Card>
        </FadeIn>
        {week.data && <FadeIn delay={1100} style={{ alignSelf: 'stretch' }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.soft, borderRadius: 14, padding: 14 }}>
            <IconFill name="info" size={22} /><T style={{ flex: 1 }}>Diese Woche: <T w="bold">{money(week.data.week.total)}</T> aus {week.data.week.rides} Lieferfahrt{week.data.week.rides === 1 ? '' : 'en'}</T></View>
        </FadeIn>}
        <FadeIn delay={1250} style={{ alignSelf: 'stretch', alignItems: 'center', gap: 6, marginTop: 10 }}>
          <T w="semibold" color={C.navy}>{rated ? 'Danke für deine Bewertung!' : `Wie war es mit ${o.customer?.name ?? 'dem Kunden'}?`}</T>
          <StarPicker value={o.myRating?.stars ?? stars} onChange={pickStars} size={34} disabled={rated} />
          {!rated && !!stars && <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 6 }}><RatingTags about="customer" stars={stars} value={tags} onChange={setTags} /><Button label="Bewertung abgeben" kind="outline" loading={busy} onPress={rate} /></View>}
        </FadeIn>
      </ScrollView>
      <FadeIn delay={1400} style={{ paddingHorizontal: 20, paddingTop: 10, gap: 4 }}>
        <Button label="Nächsten Auftrag finden" onPress={() => router.replace('/driver')} />
        <Button label="Verdienst ansehen" kind="link" onPress={() => router.replace('/driver/earnings')} />
      </FadeIn>
    </View>
  );
}
