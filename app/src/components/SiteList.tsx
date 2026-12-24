/* Webseiten von Geschäften in der App: Zeile in der Liste und die Liste selbst (Backend: /api/local/sites) */
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { T } from '@/components/ui';
import { FOLLOW_SPACE, FollowButton, useCanFollow } from '@/components/FollowButton';
import { ShopLogo } from '@/components/ShopParts';
import { C, R } from '@/lib/theme';
import { get } from '@/lib/api';
import { useSitesLive, type SiteCard } from '@/lib/local';

export const openSite = (slug: string) => router.push(`/site/${slug}` as any);
export const useSites = (params: Record<string, string>, on = true) => { const live = useSitesLive(); return useQuery({ queryKey: ['sites', params], queryFn: () => get<SiteCard[]>(`/local/sites?${new URLSearchParams(params)}`), enabled: on && live, placeholderData: p => p }); };

export function SiteList({ sites }: { sites: SiteCard[] }) {
  const can = useCanFollow();
  return <View>{sites.map((s, i) => <View key={s.slug} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}><Pressable onPress={() => openSite(s.slug)} accessibilityRole="button" accessibilityLabel={`Webseite von ${s.name}`}
    style={({ pressed }) => ({ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}>
    {s.image ? <Image source={{ uri: s.image }} style={{ width: 96, height: 72, borderRadius: R.field, backgroundColor: C.greyBg }} resizeMode="cover" /> : <View style={{ width: 96, alignItems: 'center' }}><ShopLogo s={s} /></View>}
    <View style={{ flex: 1, gap: 2 }}><View style={can && !s.mine && { minHeight: 40, justifyContent: 'center', paddingRight: FOLLOW_SPACE }}><T w="bold" size={16} color={C.navy}>{s.name}</T></View><T size={14} color={C.muted}>{[s.branch, s.city].filter(Boolean).join(' · ')}{s.test ? ' · Testseite' : ''}</T>
      {s.open && <T w="medium" size={14} color={s.open.open ? C.green : C.muted}>{s.open.label}</T>}</View></Pressable>
    <FollowButton corner path={`/local/sites/${s.slug}/follow`} name={s.name} following={s.following} mine={s.mine} /></View>)}</View>;
}
