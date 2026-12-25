/* Webseite eines Geschäfts in der App: genau die Seite, die es auch im Netz gibt, in einem Rahmen ohne Skripte */
import { createElement } from 'react';
import { Linking, Platform, Pressable, Share, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Loading, T } from '@/components/ui';
import { FollowButton } from '@/components/FollowButton';
import { people } from '@/components/ShopParts';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { get, post } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { SitePage } from '@/lib/local';

export default function SiteView() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), insets = useSafeAreaInsets(), { showToast } = useSession();
  const q = useQuery({ queryKey: ['site', slug], queryFn: () => get<SitePage>(`/local/sites/${slug}`), staleTime: 60_000, refetchOnWindowFocus: false, retry: false }), s = q.data;
  const share = async () => { if (!s?.share) return; try { if (Platform.OS !== 'web') return void await Share.share({ message: s.share }); const n = (globalThis as any).navigator; if (n.share) return void await n.share({ title: s.name, url: s.share }); await n.clipboard.writeText(s.share); showToast({ title: 'Link kopiert' }); } catch { /* abgebrochen */ } };
  // Tipps auf Anrufen, Route usw. zählt das Geschäft als reine Zahl mit
  const count = (ev: any) => { try { ev.currentTarget?.contentDocument?.addEventListener('click', (e: any) => { const kind = e.target?.closest?.('a[data-tipp]')?.dataset.tipp; if (kind) void post(`/local/sites/${slug}/tap`, { kind }).catch(() => {}); }); } catch { /* der Browser erlaubt es nicht: dann ohne Zählung */ } };
  return <View style={{ flex: 1, backgroundColor: C.white }}>
    <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: C.line }}><HeaderSub title={s?.name ?? 'Geschäft'} right={s?.share ? <Pressable onPress={() => void share()} accessibilityRole="button" accessibilityLabel="Seite teilen" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={22} /></Pressable> : undefined} />
      {s && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingBottom: 10, minHeight: 50 }}>
        <T size={14.5} color={C.muted}>{people(s.followers)}</T><FollowButton path={`/local/sites/${slug}/follow`} name={s.name} following={s.following} mine={s.mine} /></View>}</View>
    {s ? Platform.OS === 'web' ? createElement('iframe', { title: `Webseite von ${s.name}`, srcDoc: s.html, onLoad: count, sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation', style: { border: 0, width: '100%', flex: 1, display: 'block' } })
      : <View style={{ padding: 20 }}>{s.share ? <Button label="Webseite öffnen" icon="eye" onPress={() => void Linking.openURL(s.share!)} /> : null}</View>
      : q.isError ? <Empty icon="store" title="Seite nicht verfügbar" text="Dieses Geschäft zeigt seine Seite gerade nicht." /> : <Loading />}
  </View>;
}
