/* Marktplatz: öffentliches Verkäuferprofil (Vorname + Initial, Abzeichen, Bewertungen, aktive Inserate) */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, Empty, ErrorText, Field, HeaderSub, LinkBtn, Loading, Radio, Screen, Sheet, Stars, T } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/hooks';
import { useMarketMeta } from '@/lib/market';
import { Badge, ItemGrid } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { get, post, type BusinessInfo, type MarketCard, type MarketSeller } from '@/lib/api';
import { Impressum } from '@/components/BusinessInfo';
import { dmy, rating } from '@/lib/format';

type Profile = { seller: MarketSeller; businessInfo: BusinessInfo | null; items: MarketCard[]; reviews: { stars: number; comment: string | null; at: number; name: string; as: string }[] };

export default function SellerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['market-seller', id], queryFn: () => get<Profile>(`/market/sellers/${id}`) });
  const { token, me } = useSession();
  const meta = useMarketMeta();
  const { run, busy, error, setError } = useAction();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  if (q.isError) return <Screen header={<HeaderSub title="Verkäufer" />}><Empty icon="user" title="Profil nicht verfügbar" text={q.error instanceof Error ? q.error.message : 'Dieses Profil gibt es nicht (mehr).'} /></Screen>;
  if (!q.data) return <Screen header={<HeaderSub title="Verkäufer" />}><Loading /></Screen>;
  const { seller: s, items, reviews } = q.data;
  const report = async () => { if (await run(() => post('/market/reports', { targetType: 'user', targetId: s.id, reason, details }), { title: 'Danke für deine Meldung', text: 'Unser Team prüft das Konto.' })) { setReporting(false); setReason(''); setDetails(''); } };
  return (
    <Screen header={<HeaderSub title="Verkäufer" />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Avatar initials={s.initials} size={72} />
        <T w="extrabold" size={24} color={C.navy}>{s.business ?? s.name}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{s.rating != null ? <><Stars value={s.rating} /><T color={C.muted}>{rating(s.rating)} · {s.ratingCount} Bewertung{s.ratingCount === 1 ? '' : 'en'}</T></> : <T color={C.muted}>Noch keine Bewertungen</T>}</View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          {s.business && <Badge label="Händler" tone="orange" />}{s.phoneVerified && <Badge label="Telefon bestätigt" tone="green" />}{s.identityVerified && <Badge label="Identität geprüft" tone="green" />}
          <Badge label={`${s.sales} Verkauf${s.sales === 1 ? '' : 'e'}`} tone="grey" /><Badge label={`Dabei seit ${dmy(s.memberSince)}`} tone="grey" />
        </View>
      </View>
      {q.data.businessInfo && <Impressum b={q.data.businessInfo} />}
      <T w="bold" size={18} color={C.navy}>Aktive Inserate ({items.length})</T>
      {items.length ? <ItemGrid items={items} onOpen={i => router.push(`/market/item/${i.id}`)} /> : <Empty icon="tag" title="Keine aktiven Inserate" text="Gerade bietet diese Person nichts an." />}
      {reviews.length > 0 && <T w="bold" size={18} color={C.navy}>Bewertungen</T>}
      {reviews.map((r, n) => <Card key={n} padded style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Stars value={r.stars} size={14} /><T size={13} color={C.muted}>{r.name} ({r.as}) · {dmy(r.at)}</T></View>
        {r.comment ? <T>{r.comment}</T> : null}
      </Card>)}
      {token && me?.id !== s.id && <LinkBtn label="Verkäufer melden" icon="flag" color={C.muted} size={14} onPress={() => { setError(null); setReporting(true); }} />}
      <Sheet visible={reporting} onClose={() => setReporting(false)} title="Verkäufer melden"
        actions={<><Button label="Meldung senden" disabled={!reason} loading={busy} onPress={report} /><Button label="Abbrechen" kind="link" onPress={() => setReporting(false)} /></>}>
        {Object.entries(meta.data?.reportReasons ?? {}).filter(([k]) => k !== 'duplicate' && k !== 'contact').map(([k, l]) => <Radio key={k} label={l} on={reason === k} onPress={() => setReason(k)} />)}
        <Field label="Was ist los? (optional)" value={details} onChangeText={setDetails} multiline />
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </Screen>
  );
}
