/* „Geschäfte in Ihrer Nähe“ (Ansicht „Einfach & groß“): gleiche Daten wie die normale Liste (shops/index.tsx) */
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Empty, Field, Loading, Screen, T } from '@/components/ui';
import { BannerCard, EasyHead, MintNote, PHOTO, ViewBtn } from '@/components/Easy';
import { ShopLogo } from '@/components/ShopParts';
import { openSite, useSites } from '@/components/SiteList';
import type { IconName } from '@/components/Icon';
import { C, R, easy } from '@/lib/theme';
import { get } from '@/lib/api';
import { useSession } from '@/lib/session';
import { shopsLive, type ShopList } from '@/lib/shops';
import { useSitesLive } from '@/lib/local';

/** cats = Kategorien der Läden (backend shops.ts), branches = Branchen der Geschäftsseiten (localdesign.ts) */
const GROUPS: { id: string; title: string; icon: IconName; photo: number; cats: string[]; branches: string[] }[] = [
  { id: 'blumen', title: 'Blumen', icon: 'flower', photo: PHOTO.blumen, cats: ['flowers'], branches: ['Blumenladen'] },
  { id: 'lebensmittel', title: 'Lebensmittel', icon: 'basket', photo: PHOTO.lebensmittel, cats: ['food', 'bakery'], branches: ['Bäckerei', 'Metzgerei'] },
  { id: 'haushalt', title: 'Haushalt', icon: 'home', photo: PHOTO.haus, cats: ['home', 'tech'], branches: ['Baumarkt', 'Möbelgeschäft', 'Elektronikgeschäft'] },
];
/** Bis zu so vielen Geschäften steht die Liste direkt auf der Seite, ohne Umweg über Gruppen */
const FEW = 6;
type Entry = { key: string; name: string; sub: string; open: { open: boolean; label: string } | null; image: string | null; logo: string | null; go: () => void };

export default function Discover() {
  const { token } = useSession(), { gruppe } = useLocalSearchParams<{ gruppe?: string }>();
  const [term, setTerm] = useState(''), sitesOn = useSitesLive(), shopsOn = shopsLive(), on = !!token && easy.on, q = term.trim();
  const shops = useQuery({ queryKey: ['shops', `easy:${q}`], queryFn: () => get<ShopList>(`/shops?${new URLSearchParams(q ? { q } : {})}`), enabled: on && shopsOn, placeholderData: p => p });
  const sites = useSites(q ? { q } : {}, on);
  if (!token) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/shops" />;
  const live = sitesOn || shopsOn, picked = GROUPS.find(g => g.id === gruppe), show = (id?: string) => router.setParams({ gruppe: id });
  const every = [...(shops.data?.shops ?? []).map(s => ({ cat: s.category, branch: '' })), ...(sites.data ?? []).map(s => ({ cat: '', branch: s.branch }))];
  const inGroup = (g: (typeof GROUPS)[number]) => every.some(e => g.cats.includes(e.cat as string) || g.branches.includes(e.branch));
  const loading = (shopsOn && !shops.data && !shops.isError) || (sitesOn && !sites.data && !sites.isError);
  // Nachtest 25.12.2026: leere Gruppen nicht zeigen; bei wenigen Geschäften gleich die Liste. Aus einer leeren Gruppe (Link vom Assistenten) alle zeigen
  const groups = GROUPS.filter(inGroup), few = !q && !loading && every.length <= FEW, empty = !!picked && !q && !loading && !inGroup(picked), group = empty ? undefined : picked;
  const all = gruppe === 'alle' || empty, list = !!q || !!group || all || (live && few), start = !q && !group && !all;
  const entries: Entry[] = [
    ...(shops.data?.shops ?? []).filter(s => !group || group.cats.includes(s.category)).map(s => ({ key: `s${s.id}`, name: s.name, sub: [s.categoryName, s.city].filter(Boolean).join(' · '), open: s.open, image: s.cover, logo: s.logo, go: () => router.push(`/shops/${s.id}` as any) })),
    ...(sites.data ?? []).filter(s => !group || group.branches.includes(s.branch)).map(s => ({ key: `w${s.slug}`, name: s.name, sub: [s.branch, s.city].filter(Boolean).join(' · ') + (s.test ? ' · Testseite' : ''), open: s.open, image: s.image, logo: s.logo, go: () => openSite(s.slug) })),
  ];
  return <Screen key={group?.id ?? (all ? 'alle' : 'start')} gap={16} header={<EasyHead title={group?.title ?? (all ? 'Alle Geschäfte' : 'Geschäfte in Ihrer Nähe')} onBack={() => { if (!start) { setTerm(''); show(undefined); } else router.navigate('/customer'); }} />}>
    {live ? <Field icon="search" value={term} onChangeText={setTerm} placeholder="Was suchen Sie?" /> : <MintNote title="Kommt bald" text="Die ersten Geschäfte richten gerade ihre Seiten ein. Hier können Sie sie bald ansehen." />}
    {empty && <MintNote title={`${picked!.title}: noch kein Geschäft dabei`} text={every.length ? 'Diese Geschäfte sind schon dabei:' : 'Schauen Sie bald wieder vorbei.'} />}
    {!live ? null : loading && !every.length ? <Loading /> : !list ? <>{groups.map(g => <BannerCard key={g.id} icon={g.icon} title={g.title} photo={g.photo} action={<ViewBtn a11y={`${g.title} ansehen`} onPress={() => show(g.id)} />} />)}
      <BannerCard icon="store" title="Alle Geschäfte" photo={PHOTO.wohnen} action={<ViewBtn a11y="Alle Geschäfte ansehen" onPress={() => show('alle')} />} /></>
      : loading ? <Loading /> : entries.length ? entries.map(e => <Pressable key={e.key} onPress={e.go} accessibilityRole="button" accessibilityLabel={`${e.name} ansehen`} style={({ pressed }) => ({ borderWidth: 1, borderColor: C.line, borderRadius: R.card, backgroundColor: C.card, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}>
        {e.image && <Image source={{ uri: e.image }} style={{ width: '100%', height: 142 }} resizeMode="cover" />}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 }}><ShopLogo s={e} size={56} /><View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>{e.name}</T><T size={14.5} color={C.muted}>{e.sub}</T>{e.open && <T w="semibold" size={14.5} color={e.open.open ? C.green : C.muted}>{e.open.label}</T>}</View></View>
        <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><View accessibilityElementsHidden style={{ minHeight: 48, borderRadius: 24, backgroundColor: C.greenFill, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={16.5} color="#fff">Ansehen</T></View></View>
      </Pressable>) : empty ? null : <Empty icon="store" title="Noch kein Geschäft gefunden" text="Schauen Sie bald wieder vorbei oder suchen Sie nach etwas anderem." />}
  </Screen>;
}
