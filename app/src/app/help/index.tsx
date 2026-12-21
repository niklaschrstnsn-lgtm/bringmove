import { useState } from 'react';
import { TextInput, View, Platform } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Icon, Info, Row, List, Screen, SectionHeader, T } from '@/components/ui';
import { C, F } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { get, type Case } from '@/lib/api';
import { FAQ, FAQ_ICONS, FaqItem } from '@/lib/faq';
import { openLegal, useTermsLive } from '@/lib/legal';

export const CASE_STEPS = ['Eingegangen', 'Wird geprüft', 'Rückfrage erforderlich', 'In Prüfung', 'Abgeschlossen'];
export default function Help() {
  const { token, me } = useSession();
  const termsLive = useTermsLive();
  const [q, setQ] = useState('');
  const cases = useQuery({ queryKey: ['cases'], queryFn: () => get<Case[]>('/cases'), enabled: !!token });
  const hits = q.trim() ? Object.values(FAQ).flat().filter(([a, b]) => (a + b).toLowerCase().includes(q.trim().toLowerCase())) : [];
  return (
    <Screen header={<HeaderSub title="Hilfe" />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.soft, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 }}>
        <Icon name="search" size={22} /><TextInput value={q} onChangeText={setQ} placeholder="Wie können wir helfen?" placeholderTextColor={C.muted} style={[{ flex: 1, fontFamily: F.regular, fontSize: 17, color: C.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} /></View>
      {q.trim() ? (hits.length ? hits.map(([a, b]) => <FaqItem key={a} q={a} a={b} />) : <T size={13} color={C.muted} center>Keine Treffer. Melde dich gern direkt beim Support.</T>) :
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{Object.keys(FAQ).map(k => (
          <Card key={k} onPress={() => router.push(`/help/${encodeURIComponent(k)}`)} style={{ flexGrow: 1, flexBasis: '45%', minHeight: 118, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12 }}>
            <Icon name={FAQ_ICONS[k]} size={36} color={C.blue} /><T w="semibold" size={16} color={C.navy} center>{k.replace(' & ', ' &\n')}</T></Card>))}</View>}
      <Info tone="grey"><T w="bold" size={16}>Bei Gefahr sofort 110 wählen.</T></Info>
      <Button label="Problem melden" onPress={() => router.push('/problem')} />
      {token && <Button label="Chat mit dem Support" kind="outline" onPress={() => router.push(`/chat/${encodeURIComponent(`support:${me?.id}`)}`)} />}
      {!!cases.data?.length && <><SectionHeader title="Deine Fälle" /><List>{cases.data.map(c => <Row key={c.id} icon="doc" label={<View><T w="semibold">Fall-Nr. {c.id}</T><T size={13} color={C.muted}>{c.orderTitle} · {CASE_STEPS[c.step]}</T></View>} onPress={() => router.push(`/case/${c.id}`)} />)}</List></>}
      {/* Rechtliches: von der Startseite aus über „Hilfe“ mit zwei Tipps erreichbar */}
      <SectionHeader title="Rechtliches" />
      <List>
        <Row icon="doc" label="Impressum" onPress={() => openLegal('impressum')} />
        <Row icon="shield" label="Datenschutzerklärung" onPress={() => openLegal('datenschutz')} />
        {termsLive && <Row icon="doc" label="AGB" onPress={() => openLegal('agb')} />}
      </List>
    </Screen>
  );
}
