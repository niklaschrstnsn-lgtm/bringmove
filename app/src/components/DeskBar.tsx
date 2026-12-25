/* Kopfleiste am Computer (lib/desk.ts): Logo und Menü wie auf einer Website, ersetzt die untere Leiste der App. Gleiche Ziele wie TabBar.tsx */
import { useEffect } from 'react';
import { Image, Pressable, View, type ImageSourcePropType } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Bell, Button, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { useMyShop } from '@/components/ShopManage';
import { DESK_W, useDesk, useShopSide } from '@/lib/desk';
import { leaveToSite, shopDoor } from '@/lib/door';
import { localLive } from '@/lib/local';
import { marketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import { homePath, useSession } from '@/lib/session';
import { C, R } from '@/lib/theme';

type Item = { label: string; to: string; on: boolean; n?: number; off?: boolean };
const TITLE: [RegExp, string][] = [[/^\/register/, 'Registrieren'], [/^\/login/, 'Anmelden'], [/^\/local\/edit/, 'Webseite bearbeiten'], [/^\/local/, 'Meine Webseite'], [/\/messages$|^\/chat/, 'Nachrichten'], [/^\/shop\/mine/, 'Konto'], [/\/profile$/, 'Profil'],
  [/^\/customer\/request/, 'Transport anfragen'], [/\/orders?($|\/)/, 'Aufträge'], [/^\/driver\/ride/, 'Lieferfahrt'], [/^\/listings/, 'Kurier-Angebote'], [/^\/help/, 'Hilfe']];
/** Hier füllt jemand etwas aus oder steht beim Kunden: kein Menü, damit nichts versehentlich verloren geht (zurück geht es über den Pfeil der Seite) */
const FOCUS = /^\/(customer\/(request|anfrage|sprechen|verify|rate|reschedule)|driver\/(onboarding|selfie|pickup|drop|complete|issue|listing|vehicle)|market\/sell|identity|problem)(\/|$)/;
const TABS = /^\/(customer(\/(orders|market|messages|profile))?|driver(\/(orders|ride|market|messages|profile))?|shop(\/(items|desk|messages|mine))?)$/;

export function DeskBar() {
  const desk = useDesk(), path = usePathname();
  useEffect(() => { if (desk) document.title = `${TITLE.find(t => t[0].test(path))?.[1] ? TITLE.find(t => t[0].test(path))![1] + ' | ' : ''}BringMove`; }, [desk, path]);
  return desk ? <Bar path={path} /> : null;
}
function Bar({ path }: { path: string }) {
  const { token, me, logout, showToast } = useSession(), side = useShopSide(), focus = FOCUS.test(path), inside = !!token && !!me && !me.contactOpen && !focus;
  const shop = !!me?.shopAccount, driver = me?.role === 'driver', shops = inside && shop && shopsLive(), open = useMyShop(shops).data?.extras?.openReservations ?? 0;
  const d = me?.driver, blocked = !d || ['incomplete', 'rejected', 'suspended'].includes(d.verification), p = path;
  const msg = { label: 'Nachrichten', n: me?.unreadMessages }, chat = p.startsWith('/chat');
  const items: Item[] = !inside ? [] : shop ? [
    ...(shops ? [{ label: 'Übersicht', to: '/shop', on: p === '/shop' }, { label: 'Artikel', to: '/shop/items', on: p === '/shop/items' }, { label: 'Reservierungen', to: '/shop/desk', on: p === '/shop/desk', n: open }] : []),
    ...(localLive() ? [{ label: 'Meine Webseite', to: '/local', on: p.startsWith('/local') }] : []),
    { ...msg, to: '/shop/messages', on: chat || p === '/shop/messages' }, { label: 'Konto', to: '/shop/mine', on: p === '/shop/mine' },
  ] : driver ? [
    { label: 'Start', to: '/driver', on: p === '/driver' }, { label: 'Aufträge', to: '/driver/orders', on: p === '/driver/orders' || p.startsWith('/driver/job'), off: blocked },
    { label: 'Lieferfahrt', to: '/driver/ride', on: p === '/driver/ride', off: blocked || d!.verification !== 'verified' },
    ...(marketLive() ? [{ label: 'Markt', to: '/driver/market', on: p === '/driver/market' }] : []),
    { ...msg, to: '/driver/messages', on: chat || p === '/driver/messages' }, { label: 'Profil', to: '/driver/profile', on: p === '/driver/profile' },
  ] : [
    { label: 'Start', to: '/customer', on: p === '/customer' }, { label: 'Aufträge', to: '/customer/orders', on: p === '/customer/orders' || p.startsWith('/customer/order') || p.startsWith('/customer/offers') },
    ...(marketLive() ? [{ label: 'Markt', to: '/customer/market', on: p === '/customer/market' }] : []),
    { ...msg, to: '/customer/messages', on: chat || p === '/customer/messages' }, { label: 'Profil', to: '/customer/profile', on: p === '/customer/profile' },
  ];
  // Das Menü wechselt die Seite, statt immer neue übereinander zu legen: erst zurück zum Anfang, dann zum Ziel
  const go = (to: string) => {
    if (to === '/local') return router.dismissTo(to as any);
    if (!TABS.test(path) && router.canDismiss()) router.dismissAll();
    router.navigate(to as any);
  };
  const pick = (i: Item) => i.off ? showToast({ title: 'Aktuell nicht verfügbar', text: 'Erst nach erfolgreicher Prüfung möglich.' }) : go(i.to);
  const home = () => inside ? go(shop && localLive() && !shops ? '/local' : homePath(me!)) : shopDoor ? leaveToSite() : router.navigate((side ? '/local' : '/') as any);
  const to = side ? { role: 'shop', ziel: 'webseite' } : {};
  return <View style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: C.line }}>
    <View style={{ width: '100%', maxWidth: DESK_W, alignSelf: 'center', height: 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 28 }}>
      {focus ? <Logo height={34} /> : <Pressable onPress={home} accessibilityRole="link" accessibilityLabel={inside ? 'BringMove, zur Übersicht' : side ? 'BringMove, zurück zur Website' : 'BringMove, zur Startseite'}><Logo height={34} /></Pressable>}
      <View accessibilityRole="tablist" accessibilityLabel={shop ? 'Menü für Geschäfte' : 'Hauptmenü'} style={{ flex: 1, flexDirection: 'row', gap: 4 }}>{items.map(i =>
        <Pressable key={i.to} onPress={() => pick(i)} accessibilityRole="tab" aria-selected={i.on} aria-disabled={i.off} accessibilityLabel={i.label + (i.n ? `, ${i.n} neu` : '')} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 14, borderRadius: R.field, backgroundColor: i.on ? C.soft : hovered ? '#F4F6FB' : 'transparent' })}>
          <T w={i.on ? 'semibold' : 'medium'} size={15.5} color={i.off ? C.greyText : i.on ? C.blue : C.navy}>{i.label}</T>
          {!!i.n && <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={11} color="#fff" style={{ lineHeight: 13 }}>{i.n > 99 ? '99+' : i.n}</T></View>}
        </Pressable>)}</View>
      {inside && !shop && !driver && <Button small label="Transport anfragen" style={{ paddingHorizontal: 18 }} onPress={() => router.push((me!.registration.done < me!.registration.steps ? '/customer/verify' : '/customer/request') as any)} />}
      {inside ? <Bell /> : !token && !focus && <View style={{ flexDirection: 'row', gap: 10 }}>
        {!path.startsWith('/login') && <Button small kind="outline" label="Anmelden" style={{ paddingHorizontal: 18 }} onPress={() => router.navigate({ pathname: '/login', params: to } as any)} />}
        {!path.startsWith('/register') && <Button small label={side ? 'Geschäft registrieren' : 'Konto erstellen'} style={{ paddingHorizontal: 18 }} onPress={() => router.navigate({ pathname: '/register', params: to } as any)} />}
      </View>}
      {!!token && (shop || !!me?.contactOpen) && <Button small kind="outline" label="Abmelden" style={{ paddingHorizontal: 16 }} onPress={() => { router.replace((shop ? '/login?ziel=webseite' : '/login') as any); void logout(); }} />}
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
    <View style={{ width: 480, alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 28, gap: 14 }}>{children}</View>
  </View>;
}
/** Dieselbe Beispielseite wie auf der Website unter /geschaeft-eintragen */
export const DeskExample = () => <View style={{ gap: 8, marginTop: 6 }}><View style={{ width: '100%', aspectRatio: 1440 / 968, borderRadius: 12, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}><Image source={require('@/assets/images/brand/webseite-beispiel.webp')} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityLabel="Beispielseite eines Blumenladens am Computer" /></View><T size={13} color={C.muted}>So kann deine Seite aussehen. Das Blumenhaus Müller ist erfunden.</T></View>;
/** Foto neben Anmeldung und Registrierung */
export const DeskPhoto = ({ source, label }: { source: ImageSourcePropType; label: string }) => <View style={{ width: '100%', aspectRatio: 3 / 2, borderRadius: 12, overflow: 'hidden', marginTop: 6 }}><Image source={source} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityLabel={label} /></View>;
