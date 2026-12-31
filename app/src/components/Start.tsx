/* Bausteine der Startseite (Landingpage + Einstieg für Kunden und Fahrer) */
import { useState, type ReactNode } from 'react';
import { LEGAL_LABEL, openLegal } from '@/lib/legal';
import { Image, ImageBackground, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Button, Card, Chip, Icon, IconFill, Sheet, T, Thumb } from './ui';
import { FadeIn } from './anim';
import { C, shadow, paint, line, isDark } from '@/lib/theme';
import { useSession, marketPath } from '@/lib/session';
import { useMarketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import type { Order } from '@/lib/api';
import { useNow } from '@/lib/hooks';
import { hm, short, greeting } from '@/lib/format';

export const LOGO = require('@/assets/images/brand/logo-full.png');
const HERO = require('@/assets/images/brand/hero-darmstadt.jpg');
const CAR = require('@/assets/images/brand/promo-car.jpg');
const LOGO_DARK = require('@/assets/images/brand/logo-full-dunkel.png'); // gleiches Logo, dunkelblaue Teile aufgehellt
export const LOGO_RATIO = 1313 / 277;

export function Logo({ height = 40 }: { height?: number }) {
  return <Image source={isDark() ? LOGO_DARK : LOGO} style={{ height, width: height * LOGO_RATIO }} resizeMode="contain" accessibilityLabel="BringMove" />;
}

/* ---------- Header + Hero (gemeinsam auf dem Darmstadt-Bild) ---------- */
export function Hero({ onMenu, greeting }: { onMenu: () => void; greeting?: string }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const w = Math.min(width, 720);
  const h = w * 1078 / 1200; // Startbild: Himmel oben für den Text, Transporter unten
  const head = 62;
  return (
    <ImageBackground source={HERO} resizeMode="cover" style={{ width: '100%', height: h + insets.top, paddingTop: insets.top }} imageStyle={{ top: insets.top > 0 ? 0 : 0 }}>
      <View style={{ height: head, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="Menü öffnen" style={{ width: 44, height: 44, justifyContent: 'center' }}><Icon name="menu" size={28} /></Pressable>
        <Logo height={Math.min(46, w * 0.115)} />
        <View style={{ width: 40, alignItems: 'flex-end' }}>
          {me ? <Bell /> : null}
        </View>
      </View>
      <View style={{ paddingHorizontal: 22, paddingTop: Math.max(4, h * 0.03) }}>
        {greeting && <T w="semibold" size={16} color={C.navy} style={{ marginBottom: 2 }}>{greeting}</T>}
        <T w="extrabold" size={Math.min(34, w * 0.079)} color={C.navy} style={{ letterSpacing: -0.8, lineHeight: Math.min(38, w * 0.09) }}>Du kaufst etwas.{'\n'}Wir bringen es zu dir.</T>
        <T w="medium" size={Math.min(20, w * 0.047)} color={C.navy} style={{ marginTop: 8 }}>Einfach. Sicher. Bequem.</T>
      </View>
    </ImageBackground>
  );
}

/* ---------- So funktioniert BringMove ---------- */
const STEPS: { label: string; icon: 'cart' | 'car' | 'done' | 'box' }[] = [
  { label: 'Buchung\nerstellen', icon: 'cart' }, { label: 'Angebote\nerhalten', icon: 'car' }, { label: 'Kurier\nwählen', icon: 'done' }, { label: 'Lieferung\nerhalten', icon: 'box' },
];
export function Steps() {
  return (
    <View accessibilityLabel="So funktioniert BringMove: 1. Buchung erstellen, 2. Angebote erhalten, 3. Kurier wählen, 4. Lieferung erhalten" style={{ paddingHorizontal: 12, marginTop: -26 }}>
      <View style={{ position: 'absolute', left: '17%', right: '17%', top: 11, height: 2, backgroundColor: paint('#C9D7F5') }} />
      <View style={{ position: 'absolute', left: '17%', right: '17%', top: 50, height: 2, backgroundColor: paint('#DCE5F7') }} />
      <View style={{ flexDirection: 'row' }}>
        {STEPS.map((s, i) => (
          <FadeIn key={s.label} delay={150 + i * 90} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.card }}><T w="bold" size={12} color="#fff" style={{ lineHeight: 14 }}>{i + 1}</T></View>
            <View style={{ height: 42, justifyContent: 'center', backgroundColor: paint('#F5F8FE'), paddingHorizontal: 4 }}>
              {s.icon === 'done' ? <IconFill name="ok" size={40} color={C.blue} /> : <Icon name={s.icon} size={36} color={C.blue} strokeWidth={2.2} />}
            </View>
            <T size={14} color={C.navy} center style={{ lineHeight: 17 }}>{s.label}</T>
          </FadeIn>
        ))}
      </View>
    </View>
  );
}

/* ---------- Hauptaktion ---------- */
export function BookButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Jetzt Lieferung buchen"
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.fill, borderRadius: 8, minHeight: 66, paddingHorizontal: 18, gap: 12,
        shadowColor: C.blue, shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }, pressed && { transform: [{ scale: 0.98 }], backgroundColor: C.fillDark }]}>
      <Icon name="box" size={28} color="#fff" strokeWidth={2.2} />
      <View style={{ width: 1.5, height: 32, backgroundColor: paint('rgba(255,255,255,0.55)') }} />
      <T w="bold" size={19} color="#fff" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Jetzt Lieferung buchen</T>
      <Icon name="right" size={24} color="#fff" strokeWidth={2.6} />
    </Pressable>
  );
}

/* ---------- Registrierung ---------- */
export function RegisterCards() {
  const { width } = useWindowDimensions();
  const stack = width < 350;
  const card = (icon: 'user' | 'car', title: string, sub: string, role: 'customer' | 'driver', tint: boolean) => (
    <Pressable key={role} onPress={() => router.push({ pathname: '/register', params: { role } })} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flex: 1, borderRadius: 10, padding: 14, gap: 8, borderWidth: 1, borderColor: tint ? line('#CFDCFA') : C.line, backgroundColor: tint ? paint('#EEF3FF') : C.card, ...shadow }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon === 'user' ? <IconFill name="user" size={34} color={C.navy} /> : <Icon name="car" size={36} color={C.navy} strokeWidth={2.2} />}
        <View style={{ flex: 1 }} /><Icon name="right" size={20} />
      </View>
      <T w="bold" size={17} color={C.navy} style={{ lineHeight: 21 }}>{title}</T>
      <T size={13.5} color={C.muted}>{sub}</T>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: stack ? 'column' : 'row', gap: 12 }}>
        {card('user', 'Als Kunde registrieren', 'Kaufen, verkaufen, liefern lassen', 'customer', false)}
        {card('car', 'Als Kurier registrieren', 'Zu Fuß, mit Rad oder Auto liefern', 'driver', true)}
      </View>
      <Pressable onPress={() => router.push({ pathname: '/register', params: { role: 'company' } })} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
        <Icon name="truck" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue} style={{ flexShrink: 1 }}>Spedition, Kurier oder Umzugsfirma? Hier registrieren</T>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/register', params: { role: 'shop' } })} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 }}>
        <Icon name="store" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue} style={{ flexShrink: 1 }}>Laden oder Geschäft? Hier registrieren</T>
      </Pressable>
    </View>
  );
}
export function LoginBlock() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1, height: 1, backgroundColor: paint('#D5DCEA') }} /><T size={15} color={C.muted}>Du hast bereits ein Konto?</T><View style={{ flex: 1, height: 1, backgroundColor: paint('#D5DCEA') }} /></View>
      <Pressable onPress={() => router.push('/login')} accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: C.navy, borderRadius: 8, minHeight: 58, paddingHorizontal: 22, backgroundColor: C.card }, pressed && { backgroundColor: C.soft2 }]}>
        <Icon name="login" size={26} /><T w="bold" size={19} color={C.navy} center style={{ flex: 1 }}>Anmelden</T><Icon name="right" size={22} />
      </Pressable>
    </View>
  );
}

/* ---------- Fahrerwerbung ---------- */
export function DriverPromo({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ borderRadius: 8, backgroundColor: paint('#D3E2FD'), overflow: 'hidden', flexDirection: 'row', alignItems: 'center', minHeight: 128 }, pressed && { opacity: 0.92 }]}>
      <Image source={CAR} style={{ width: 132, height: 128 }} resizeMode="cover" />
      <View style={{ flex: 1, padding: 14, paddingLeft: 4, gap: 4 }}>
        <T w="bold" size={18} color={C.navy}>Als Kurier unterwegs?</T>
        <T size={13.5} color={C.ink}>Entdecke Lieferaufträge in deiner Nähe – mit Auto, Fahrrad oder zu Fuß. Preise vereinbarst du selbst.</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}><T w="bold" size={14.5} color={C.blue}>Jetzt Kurier werden</T><Icon name="right" size={16} color={C.blue} strokeWidth={2.6} /></View>
      </View>
    </Pressable>
  );
}

/* ---------- Hilfe ---------- */
export function HelpCard() {
  return (
    <Card onPress={() => router.push('/help')} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 }}>
      <Icon name="headset" size={34} color={C.navy} strokeWidth={2.2} />
      <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>Hilfe</T><T size={14}>Antworten auf deine Fragen</T></View>
      <Icon name="right" size={22} />
    </Card>
  );
}

/* ---------- Laufende Aufträge (nur echte Daten) ---------- */
const STATUS: Record<string, { label: string; tone: 'blue' | 'green' | 'orange' }> = {
  open: { label: 'Warte auf Angebote', tone: 'blue' }, confirmed: { label: 'Bestätigt', tone: 'green' }, at_pickup: { label: 'Kurier am Abholort', tone: 'blue' },
  in_transit: { label: 'Unterwegs', tone: 'blue' }, at_dropoff: { label: 'Kurier am Lieferort', tone: 'orange' },
};
/** Kurier ist zur Abholung losgefahren, aber noch nicht da */
export const onWay = (o: Order) => o.status === 'confirmed' && !!o.times.setOff;
/** Stand, Kurzinfo und Ziel eines laufenden Auftrags */
export function runningInfo(o: Order) {
  const st = o.status === 'open' && o.offerCount ? { label: `${o.offerCount} Angebot${o.offerCount > 1 ? 'e' : ''}`, tone: 'green' as const } : onWay(o) ? { label: 'Kurier auf dem Weg zur Abholung', tone: 'blue' as const } : STATUS[o.status];
  const info = o.status === 'in_transit' ? `Lieferung nach ${short(o.drop.district)}` : o.status === 'open' ? `${short(o.pickup.district)} → ${short(o.drop.district)}` : o.window.label;
  const to = o.status === 'open' && o.offerCount ? `/customer/offers/${o.id}` : o.status === 'in_transit' ? `/customer/track/${o.id}` : o.status === 'at_dropoff' ? `/customer/code/${o.id}` : `/customer/order/${o.id}`;
  return { ...st, info: `${info}${o.driver ? ` · ${o.driver.name}` : ''}`, to };
}
export function RunningOrders({ orders }: { orders: Order[] }) {
  if (!orders.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={17} color={C.navy}>Laufende Aufträge</T>
        <Pressable accessibilityRole="button" onPress={() => router.push('/customer/orders')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T w="semibold" size={14} color={C.blue}>Alle anzeigen</T><Icon name="right" size={14} color={C.blue} /></Pressable>
      </View>
      {orders.map((o, i) => {
        const st = runningInfo(o);
        return (
          <FadeIn key={o.id} delay={i * 70}>
            <Card onPress={() => router.push(st.to as any)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
              <Thumb uri={o.image} size={60} />
              <View style={{ flex: 1, gap: 4 }}>
                <Chip label={st.label} tone={st.tone} dot={st.tone !== 'green'} />
                <T w="bold" size={15.5} color={C.navy}>{o.title}</T>
                <T size={13.5}>{st.info}</T>
              </View>
              <Icon name="right" size={20} />
            </Card>
          </FadeIn>
        );
      })}
    </View>
  );
}
export const etaText = (eta: number | null) => (eta ? `Ankunft ca. ${hm(eta)} Uhr` : '');

/* ---------- Menü ---------- */
export function MenuSheet({ open, onClose, onBook }: { open: boolean; onClose: () => void; onBook: () => void }) {
  const now = useNow(60_000);
  const { token, me, logout } = useSession(), market = useMarketLive();
  const go = (fn: () => void) => () => { onClose(); setTimeout(fn, 50); };
  const item = (icon: Parameters<typeof Icon>[0]['name'], label: string, fn: () => void, color: string = C.navy) => (
    <Pressable key={label} onPress={go(fn)} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={22} color={color} /><T w="medium" size={16.5} color={color} style={{ flex: 1 }}>{label}</T><Icon name="right" size={18} color={C.disabled} />
    </Pressable>
  );
  const guest = [
    item('box', 'Lieferung buchen', onBook), item('truck', 'Kurier-Angebote durchstöbern', () => router.push('/listings')), ...(market ? [item('tag', 'Marktplatz', () => router.push('/market'))] : []), ...(shopsLive() ? [item('store', 'Läden in deiner Nähe', () => router.push('/shops' as any))] : []), item('login', 'Anmelden', () => router.push('/login')),
    item('user', 'Als Kunde registrieren', () => router.push({ pathname: '/register', params: { role: 'customer' } })),
    item('car', 'Als Kurier registrieren', () => router.push({ pathname: '/register', params: { role: 'driver' } })),
    item('store', 'Als Geschäft registrieren', () => router.push({ pathname: '/register', params: { role: 'shop' } })),
    item('truck', 'Als Unternehmen registrieren', () => router.push({ pathname: '/register', params: { role: 'company' } })),
    item('headset', 'Hilfe', () => router.push('/help')), item('shield', 'Datenschutz & meine Daten', () => router.push('/privacy')),
  ];
  const user = [
    item('box', 'Lieferung buchen', onBook), item('truck', 'Kurier-Angebote durchstöbern', () => router.push('/listings')), ...(market ? [item('tag', 'Marktplatz', () => router.navigate(marketPath(me) as any))] : []), item('doc', 'Meine Aufträge', () => router.push('/customer/orders')),
    item('msg', 'Nachrichten', () => router.push({ pathname: '/inbox', params: { tab: 'messages' } })), item('bell', 'Benachrichtigungen', () => router.push({ pathname: '/inbox', params: { tab: 'notifications' } })),
    item('user', 'Profil', () => router.push('/customer/profile')), item('headset', 'Hilfe', () => router.push('/help')),
    item('logout', 'Abmelden', async () => { await logout(); router.replace('/'); }, C.red),
  ];
  return (
    <Sheet visible={open} onClose={onClose} title={token && me ? greeting(now, me.firstName) : 'Willkommen bei BringMove'}>
      <View>{token ? user : guest}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }}>
        {(['impressum', 'datenschutz', 'agb'] as const).map(k => (
          <Pressable key={k} onPress={() => openLegal(k)} accessibilityRole="link" hitSlop={8}><T size={13.5} color={C.muted}>{LEGAL_LABEL[k]}</T></Pressable>
        ))}
      </View>
    </Sheet>
  );
}

export function Section({ children, gap = 16 }: { children: ReactNode; gap?: number }) {
  return <View style={{ paddingHorizontal: 18, gap }}>{children}</View>;
}
export function useMenu() { const [open, setOpen] = useState(false); return { open, show: () => setOpen(true), hide: () => setOpen(false) }; }
export { Button };
