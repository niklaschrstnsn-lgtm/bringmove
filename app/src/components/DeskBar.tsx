/* Kopfleiste für Geschäfte am Computer (lib/desk.ts): Logo und Menü wie auf einer Website, ersetzt die untere Leiste der App */
import { useEffect } from 'react';
import { Image, Pressable, View, useWindowDimensions } from 'react-native';
import { router, usePathname, useLocalSearchParams } from 'expo-router';
import { Bell, Button, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { useMyShop } from '@/components/ShopManage';
import { DESK_W, useDesk } from '@/lib/desk';
import { leaveToSite, shopDoor } from '@/lib/door';
import { localLive } from '@/lib/local';
import { useAdsLive } from '@/lib/ads';
import { shopsLive } from '@/lib/shops';
import { useSession } from '@/lib/session';
import { C, R, paint } from '@/lib/theme';

type Item = { label: string; to: string; on: (p: string) => boolean; n?: number };
const TITLE: [RegExp, string][] = [[/^\/register/, 'Geschäft registrieren'], [/^\/login/, 'Als Geschäft anmelden'], [/^\/local\/ads/, 'Werbung'], [/^\/local\/edit/, 'Webseite bearbeiten'], [/^\/local/, 'Meine Webseite'], [/^\/shop\/messages|^\/chat/, 'Nachrichten'], [/^\/shop\/mine/, 'Konto']];

export function DeskBar() {
  const desk = useDesk(), path = usePathname();
  useEffect(() => { if (desk) document.title = `${TITLE.find(t => t[0].test(path))?.[1] ?? 'Für Geschäfte'} | BringMove`; }, [desk, path]);
  return desk ? <Bar path={path} /> : null;
}
function Bar({ path }: { path: string }) {
  const { token, me, logout } = useSession(), { ziel } = useLocalSearchParams<{ ziel?: string }>(), inside = !!token && !!me && !me.contactOpen, ads = useAdsLive(), slim = useWindowDimensions().width < 1200; // schmaler Bildschirm: engeres Menü, Abmelden steht unter „Konto“
  const shops = inside && shopsLive(), open = useMyShop(shops).data?.extras?.openReservations ?? 0;
  const items: Item[] = !inside ? [] : [
    ...(shops ? [{ label: 'Übersicht', to: '/shop', on: (p: string) => p === '/shop' }, { label: 'Artikel', to: '/shop/items', on: (p: string) => p.startsWith('/shop/items') }, { label: 'Reservierungen', to: '/shop/desk', on: (p: string) => p.startsWith('/shop/desk'), n: open }] : []),
    ...(localLive() ? [{ label: 'Meine Webseite', to: '/local', on: (p: string) => p.startsWith('/local') && p !== '/local/ads' }] : []),
    ...(ads && localLive() ? [{ label: 'Werbung', to: '/local/ads', on: (p: string) => p === '/local/ads' }] : []),
    { label: 'Nachrichten', to: '/shop/messages', on: p => p.startsWith('/shop/messages') || p.startsWith('/chat'), n: me!.unreadMessages },
    { label: 'Konto', to: '/shop/mine', on: p => p === '/shop/mine' },
  ];
  // Das Menü wechselt die Seite, statt immer neue übereinander zu legen: innerhalb der Laden-Tabs umschalten, sonst zurückgehen bzw. ersetzen
  const go = (to: string) => to === '/local' ? router.dismissTo(to as any) : /^\/shop(\/(items|desk|messages|mine))?$/.test(path) ? router.navigate(to as any) : router.replace(to as any);
  const home = () => inside ? go(localLive() && !shops ? '/local' : '/shop') : shopDoor ? leaveToSite() : router.navigate('/local' as any);
  const to = ziel ?? 'webseite';
  return <View style={{ backgroundColor: C.sheet, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <View style={{ width: '100%', maxWidth: DESK_W, alignSelf: 'center', height: 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: slim ? 12 : 16 }}>
      <Pressable onPress={home} accessibilityRole="link" accessibilityLabel={inside ? 'BringMove, zur Übersicht' : 'BringMove, zurück zur Website'}><Logo height={34} /></Pressable>
      <View accessibilityRole="tablist" accessibilityLabel="Menü für Geschäfte" style={{ flex: 1, flexDirection: 'row', gap: slim ? 0 : 2 }}>{items.map(i => { const on = i.on(path);
        return <Pressable key={i.to} onPress={() => go(i.to)} accessibilityRole="tab" aria-selected={on} accessibilityLabel={i.label + (i.n ? `, ${i.n} neu` : '')} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: slim ? 8 : 11, borderRadius: R.field, backgroundColor: on ? C.soft : hovered ? paint('#F4F6FB') : 'transparent' })}>
          <T w={on ? 'semibold' : 'medium'} size={slim ? 14.5 : 15.5} color={on ? C.blue : C.navy}>{i.label}</T>
          {!!i.n && <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.redFill, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{i.n > 99 ? '99+' : i.n}</T></View>}
        </Pressable>; })}</View>
      {inside ? <Bell /> : !token && <View style={{ flexDirection: 'row', gap: 10 }}>
        {!path.startsWith('/login') && <Button small kind="outline" label="Anmelden" style={{ paddingHorizontal: 18 }} onPress={() => router.replace({ pathname: '/login', params: { ziel: to } } as any)} />}
        {!path.startsWith('/register') && <Button small label="Geschäft registrieren" style={{ paddingHorizontal: 18 }} onPress={() => router.replace({ pathname: '/register', params: { role: 'shop', ziel: to } } as any)} />}
      </View>}
      {!!token && !(slim && inside) && <Button small kind="outline" label="Abmelden" style={{ paddingHorizontal: 16 }} onPress={() => { router.replace('/login?ziel=webseite' as any); void logout(); }} />}
    </View>
  </View>;
}

/** Anmelden und Registrieren am Computer: links worum es geht, rechts das Formular */
export function DeskSplit({ title, text, points, image, children }: { title: string; text: string; points?: string[]; image?: React.ReactNode; children: React.ReactNode }) {
  return <View style={{ width: '100%', maxWidth: DESK_W, alignSelf: 'center', flexDirection: 'row', gap: 56, paddingHorizontal: 20, paddingTop: 48, paddingBottom: 56 }}>
    <View style={{ flex: 1, gap: 18, paddingTop: 8 }}>
      <T w="extrabold" size={40} color={C.navy} accessibilityRole="header" style={{ letterSpacing: -0.8, lineHeight: 48 }}>{title}</T><T size={17} color={C.navySoft} style={{ lineHeight: 26, maxWidth: 520 }}>{text}</T>
      {points && <View style={{ gap: 10 }}>{points.map(p => <T key={p} w="medium" size={16} color={C.navy}>{`✓  ${p}`}</T>)}</View>}
      {image}
    </View>
    <View style={{ width: 480, alignSelf: 'flex-start', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 28, gap: 14 }}>{children}</View>
  </View>;
}
/** Dieselbe Beispielseite wie auf der Website unter /geschaeft-eintragen */
export const DeskExample = () => <View style={{ gap: 8, marginTop: 6 }}><View style={{ width: '100%', aspectRatio: 1440 / 968, borderRadius: 12, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}><Image source={require('@/assets/images/brand/webseite-beispiel.webp')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityLabel="Beispielseite eines Blumenladens am Computer" /></View><T size={13} color={C.muted}>So kann deine Seite aussehen. Das Blumenhaus Müller ist erfunden.</T></View>;
