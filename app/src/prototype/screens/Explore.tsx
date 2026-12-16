/* „Entdecken“: alle Bereiche und Kategorien auf einen Blick, mit Suche über Kategorien, Geschäfte und Inserate. */
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Card, HeaderTitle, T } from '@/prototype/kit/ui';
import { C, F } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { AREAS, AREA_STAGE_NOTE, CATEGORIES, categoriesOf, stageOfArea, stageOfCategory } from '../data/categories';
import { LISTINGS } from '../data/listings';
import { SHOPS } from '../data/shops';
import { IconBubble, ProtoScreen, StageTag } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { ask } from './Home';

function Hit({ icon, title, sub, onPress }: { icon: any; title: string; sub: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
      <IconBubble name={icon} size={40} />
      <View style={{ flex: 1 }}><T w="bold" size={15} color={C.navy} numberOfLines={1}>{title}</T><T size={13} color={C.muted} numberOfLines={1}>{sub}</T></View>
      <PIcon name="right" size={18} />
    </Card>
  );
}

export function Explore() {
  const [q, setQ] = useState('');
  const n = q.trim().toLowerCase();
  const cats = n ? CATEGORIES.filter(c => `${c.label} ${c.text}`.toLowerCase().includes(n)) : [];
  const shops = n ? SHOPS.filter(s => `${s.name} ${s.text} ${s.district}`.toLowerCase().includes(n)) : [];
  const items = n ? LISTINGS.filter(l => `${l.title} ${l.category}`.toLowerCase().includes(n)) : [];
  return (
    <ProtoScreen header={<HeaderTitle title="Entdecken" sub="Alles, was BringMove verbindet" />}>
      <T size={13} color={C.muted}>Die Etiketten zeigen, was zum Marktstart in Darmstadt gehört, was später kommt und was nur das Zielbild zeigt.</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, height: 50 }}>
        <PIcon name="search" size={20} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Suche: Rosen, Sofa, Reinigung …" placeholderTextColor="#8E98B3" accessibilityLabel="Alles durchsuchen"
          style={{ flex: 1, fontFamily: F.medium, fontSize: 16, color: C.ink, outlineStyle: 'none' } as any} />
      </View>
      {n ? (
        <>
          {!cats.length && !shops.length && !items.length && <T color={C.muted}>Nichts gefunden. Beschreib dein Anliegen einfach dem Assistenten.</T>}
          {cats.map(c => <Hit key={c.id} icon={c.icon} title={c.label} sub={c.text} onPress={() => ask(c.seed)} />)}
          {shops.map(s => <Hit key={s.id} icon={s.icon} title={s.name} sub={`${s.district} · ${s.open}`} onPress={() => router.push(p(`/shop/${s.id}`))} />)}
          {items.map(l => <Hit key={l.id} icon={l.icon} title={l.title} sub={`${l.price ? money(l.price) : 'Zu verschenken'} · ${l.district}`} onPress={() => router.push(p(`/item/${l.id}`))} />)}
        </>
      ) : AREAS.map(a => (
        <View key={a.id} style={{ gap: 8 }}>
          <Card onPress={() => router.push(p(a.route))} accessibilityLabel={a.label} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
            <IconBubble name={a.icon} />
            <View style={{ flex: 1, gap: 3 }}><T w="bold" size={16} color={C.navy}>{a.short}</T><T size={13} color={C.muted}>{a.text}</T>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><StageTag stage={stageOfArea(a.id)} small />{AREA_STAGE_NOTE[a.id] && <T size={11.5} color={C.muted}>{AREA_STAGE_NOTE[a.id]}</T>}</View></View>
            <PIcon name="right" size={18} />
          </Card>
          {a.id !== 'market' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 4 }}>
              {categoriesOf(a.id).map(c => (
                <Card key={c.id} onPress={() => ask(c.seed)} accessibilityLabel={c.label} style={{ paddingVertical: 7, paddingHorizontal: 11, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <PIcon name={c.icon} size={15} color={C.blue} /><T w="semibold" size={13.5} color={C.navy}>{c.label}</T><StageTag stage={stageOfCategory(c.id)} small />
                </Card>
              ))}
            </View>
          )}
        </View>
      ))}
    </ProtoScreen>
  );
}
