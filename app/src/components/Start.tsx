/* Bausteine der Startseite (Landingpage + Einstieg für Kunden und Fahrer) */
import { useState, type ReactNode } from 'react';
import { LEGAL_LABEL, openLegal } from '@/lib/legal';
import { Image, ImageBackground, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Button, Card, Chip, Icon, Sheet, T, Thumb } from './ui';
import type { IconName } from './Icon';
import { FadeIn } from './anim';
import { C } from '@/lib/theme';
import { useSession, marketPath } from '@/lib/session';
import type { Order } from '@/lib/api';
import { useNow } from '@/lib/hooks';
import { hm, short, greeting } from '@/lib/format';

export const LOGO = require('@/assets/images/brand/logo-full.png');
const HERO = require('@/assets/images/brand/hero-darmstadt.jpg');
const CAR = require('@/assets/images/brand/promo-car.jpg');
export const LOGO_RATIO = 1423 / 269;

export function Logo({ height = 40 }: { height?: number }) {
  return <Image source={LOGO} style={{ height, width: height * LOGO_RATIO }} resizeMode="contain" accessibilityLabel="BringMove" />;
}

/* ---------- Header + Hero (gemeinsam auf dem Startbild) ---------- */
export function Hero({ onMenu, greeting, areas }: { onMenu: () => void; greeting?: string; areas?: string[] }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const w = Math.min(width, 720);
  const h = w * 1078 / 1200; // Startbild: Himmel oben für den Text, Transporter unten
  const head = 62;
  return (
    <ImageBackground source={HERO} resizeMode="cover" style={{ width: '100%', height: h + insets.top, paddingTop: insets.top }}>
      <View style={{ height: head, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 }}>
        <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="Menü öffnen" style={{ width: 44, height: 44, justifyContent: 'center' }}><Icon name="menu" size={28} /></Pressable>
        <View style={{ flex: 1, alignItems: me ? 'center' : 'flex-start' }}><Logo height={Math.min(me ? 46 : 32, w * (me ? 0.115 : 0.078))} /></View>
        {me ? <View style={{ width: 44, alignItems: 'flex-end' }}><Bell /></View> : (
          <Pressable onPress={() => router.push('/login')} accessibilityRole="button" accessibilityLabel="Anmelden"
            hitSlop={4} style={({ pressed }) => [{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: C.navy, backgroundColor: 'rgba(255,255,255,0.9)' }, pressed && { backgroundColor: C.soft }]}>
            <T w="semibold" size={14.5} color={C.navy}>Anmelden</T>
          </Pressable>
        )}
      </View>
      <View style={{ paddingHorizontal: 22, paddingTop: Math.max(4, h * 0.03), gap: 8 }}>
        {greeting && <T w="semibold" size={16} color={C.navy}>{greeting}</T>}
        <T w="extrabold" size={Math.min(34, w * 0.079)} color={C.navy} style={{ letterSpacing: -0.8, lineHeight: Math.min(38, w * 0.09) }}>Du kaufst etwas?{'\n'}Wir bringen es zu dir.</T>
        <T w="medium" size={Math.min(19, w * 0.046)} color={C.navy}>Geprüfte Kuriere aus deiner Nähe.</T>
        {!!areas?.length && (
          <View accessibilityLabel={`Servicegebiet: ${areas.join(', ')}`} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#CFDCFA' }}>
            <Icon name="pin" size={16} color={C.blue} /><T w="semibold" size={13.5} color={C.navy}>{areas.join(' · ')}</T>
          </View>
        )}
      </View>
    </ImageBackground>
  );
}

/* ---------- Hauptaktion ---------- */
export function BookButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Jetzt Lieferung anfragen"
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.blue, borderRadius: 14, minHeight: 62, paddingHorizontal: 18, gap: 12,
          shadowColor: C.blue, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }, pressed && { transform: [{ scale: 0.98 }], backgroundColor: C.blueDark }]}>
        <Icon name="box" size={26} color="#fff" strokeWidth={2.2} />
        <T w="bold" size={19} color="#fff" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Jetzt Lieferung anfragen</T>
        <Icon name="right" size={24} color="#fff" strokeWidth={2.6} />
      </Pressable>
      <T size={13.5} color={C.muted} center>Ohne Konto starten – anmelden musst du dich erst am Ende.</T>
    </View>
  );
}

/* ---------- Vertrauen: nur Dinge, die die App wirklich tut ---------- */
const TRUST: { icon: IconName; label: string }[] = [
  { icon: 'shield', label: 'Geprüfte\nKuriere' }, { icon: 'lock', label: 'Code &\nFotos' }, { icon: 'pin', label: 'Live-\nStandort' }, { icon: 'euro', label: 'Endpreis\nvorher' },
];
export function TrustRow() {
  return (
    <View accessibilityLabel="Geprüfte Kuriere, Code und Fotos bei Abholung und Übergabe, Live-Standort während der Fahrt, Endpreis vor der Buchung" style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, borderWidth: 1, borderColor: C.line }}>
      {TRUST.map((t, i) => (
        <View key={t.icon} style={{ flex: 1, alignItems: 'center', gap: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
          <Icon name={t.icon} size={26} color={C.blue} strokeWidth={2.2} />
          <T w="medium" size={13} color={C.navy} center style={{ lineHeight: 16 }}>{t.label}</T>
        </View>
      ))}
    </View>
  );
}

/* ---------- So funktioniert BringMove ---------- */
const STEPS: { title: string; text: string; icon: IconName }[] = [
  { title: 'Anfrage stellen', text: 'Was, von wo, wohin, wann', icon: 'doc' },
  { title: 'Angebote vergleichen', text: 'Kuriere nennen ihren Preis', icon: 'euro' },
  { title: 'Geliefert bekommen', text: 'Übergabe mit deinem Code', icon: 'box' },
];
export function Steps() {
  return (
    <View style={{ gap: 12 }}>
      <T w="extrabold" size={22} color={C.navy}>So einfach geht’s</T>
      <View accessibilityLabel="So funktioniert BringMove: 1. Anfrage stellen, 2. Angebote vergleichen, 3. Geliefert bekommen" style={{ flexDirection: 'row', gap: 8 }}>
        {STEPS.map((s, i) => (
          <View key={s.title} style={{ flex: 1, alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 6, borderWidth: 1, borderColor: C.line }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon} size={24} color={C.blue} strokeWidth={2.2} /></View>
            <T w="bold" size={14} color={C.navy} center style={{ lineHeight: 18 }}>{i + 1}. {s.title}</T>
            <T size={12.5} color={C.muted} center style={{ lineHeight: 16 }}>{s.text}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ---------- Für Kuriere und Unternehmen (einziger Einstieg auf der Startseite) ---------- */
export function DriverPromo({ onPress }: { onPress: () => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ borderRadius: 16, backgroundColor: '#FDF3E1', borderWidth: 1, borderColor: '#F3DDB5', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', minHeight: 124 }, pressed && { opacity: 0.92 }]}>
        <Image source={CAR} style={{ width: 120, height: 124 }} resizeMode="cover" />
        <View style={{ flex: 1, padding: 14, gap: 4 }}>
          <T w="bold" size={18} color={C.navy}>Du fährst gern?</T>
          <T size={13.5} color={C.ink}>Verdiene Geld mit Lieferungen in deiner Nähe – zu Fuß, mit Rad oder Auto.</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}><T w="bold" size={14.5} color={C.blue}>Als Kurier registrieren</T><Icon name="right" size={16} color={C.blue} strokeWidth={2.6} /></View>
        </View>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/register', params: { role: 'company' } })} accessibilityRole="link" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 }}>
        <Icon name="truck" size={18} color={C.blue} /><T w="semibold" size={14} color={C.blue} style={{ flexShrink: 1 }}>Spedition oder Umzugsfirma? Hier registrieren</T>
      </Pressable>
    </View>
  );
}

/* ---------- Gut zu wissen: Gebiet, Ausschlüsse, Testphase, Hilfe ---------- */
export function GoodToKnow({ areas, beta }: { areas?: string[]; beta?: boolean }) {
  const line = (icon: IconName, text: string) => (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}><Icon name={icon} size={18} color={C.muted} /><T size={14} color={C.ink} style={{ flex: 1 }}>{text}</T></View>
  );
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: C.line }}>
      <T w="bold" size={17} color={C.navy}>Gut zu wissen</T>
      {!!areas?.length && line('pin', `Wir liefern aktuell in: ${areas.join(', ')}.`)}
      {line('warn', 'Nicht erlaubt: Tiere, Lebensmittel, Medikamente, Gefahrstoffe, Waffen und Feuerwerk.')}
      {beta && line('lock', 'BringMove ist in der Testphase: Ein Konto gibt es im Moment nur mit Einladungscode.')}
      <Pressable onPress={() => router.push('/help')} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
        <Icon name="headset" size={18} color={C.blue} /><T w="semibold" size={14.5} color={C.blue} style={{ flex: 1 }}>Hilfe & häufige Fragen</T><Icon name="right" size={16} color={C.blue} />
      </Pressable>
    </View>
  );
}

export function LegalLinks() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 6 }}>
      {(['impressum', 'datenschutz', 'agb'] as const).map(k => (
        <Pressable key={k} onPress={() => openLegal(k)} accessibilityRole="link" hitSlop={8}><T size={13.5} color={C.muted}>{LEGAL_LABEL[k]}</T></Pressable>
      ))}
    </View>
  );
}

/* ---------- Laufende Aufträge (nur echte Daten) ---------- */
const STATUS: Record<string, { label: string; tone: 'blue' | 'green' | 'orange' }> = {
  open: { label: 'Warte auf Angebote', tone: 'blue' }, confirmed: { label: 'Bestätigt', tone: 'green' }, at_pickup: { label: 'Kurier am Abholort', tone: 'blue' },
  in_transit: { label: 'Unterwegs', tone: 'blue' }, at_dropoff: { label: 'Kurier am Lieferort', tone: 'orange' },
};
export function RunningOrders({ orders }: { orders: Order[] }) {
  if (!orders.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={19} color={C.navy}>Laufende Aufträge</T>
        <Pressable accessibilityRole="button" onPress={() => router.push('/customer/orders')} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T w="semibold" size={14} color={C.blue}>Alle anzeigen</T><Icon name="right" size={14} color={C.blue} /></Pressable>
      </View>
      {orders.map((o, i) => {
        const st = o.status === 'open' && o.offerCount ? { label: `${o.offerCount} Angebot${o.offerCount > 1 ? 'e' : ''}`, tone: 'green' as const } : STATUS[o.status];
        const info = o.status === 'in_transit' ? `Lieferung nach ${short(o.drop.district)}` : o.status === 'open' ? `${short(o.pickup.district)} → ${short(o.drop.district)}` : o.window.label;
        const to = o.status === 'open' && o.offerCount ? `/customer/offers/${o.id}` : o.status === 'in_transit' ? `/customer/track/${o.id}` : o.status === 'at_dropoff' ? `/customer/code/${o.id}` : `/customer/order/${o.id}`;
        return (
          <FadeIn key={o.id} delay={i * 70}>
            <Card onPress={() => router.push(to as any)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
              <Thumb uri={o.image} size={70} />
              <View style={{ flex: 1, gap: 4 }}>
                <Chip label={st.label} tone={st.tone} dot={st.tone !== 'green'} />
                <T w="bold" size={16.5} color={C.navy}>{o.title}</T>
                <T size={13.5}>{info}{o.driver ? ` · ${o.driver.name}` : ''}</T>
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
  const { token, me, logout } = useSession();
  const go = (fn: () => void) => () => { onClose(); setTimeout(fn, 50); };
  const item = (icon: Parameters<typeof Icon>[0]['name'], label: string, fn: () => void, color: string = C.navy) => (
    <Pressable key={label} onPress={go(fn)} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={22} color={color} /><T w="medium" size={16.5} color={color} style={{ flex: 1 }}>{label}</T><Icon name="right" size={18} color={C.disabled} />
    </Pressable>
  );
  const sep = (k: string) => <View key={k} style={{ height: 1, backgroundColor: C.line, marginVertical: 6 }} />;
  const guest = [
    item('box', 'Lieferung anfragen', onBook), item('truck', 'Fahrer mit Festpreis', () => router.push('/listings')), item('tag', 'Marktplatz', () => router.push('/market')),
    sep('s1'),
    item('login', 'Anmelden', () => router.push('/login')),
    item('user', 'Als Kunde registrieren', () => router.push({ pathname: '/register', params: { role: 'customer' } })),
    item('car', 'Als Kurier registrieren', () => router.push({ pathname: '/register', params: { role: 'driver' } })),
    item('briefcase', 'Als Unternehmen registrieren', () => router.push({ pathname: '/register', params: { role: 'company' } })),
    sep('s2'),
    item('headset', 'Hilfe', () => router.push('/help')), item('shield', 'Datenschutz & meine Daten', () => router.push('/privacy')),
  ];
  const user = [
    item('box', 'Lieferung anfragen', onBook), item('truck', 'Fahrer mit Festpreis', () => router.push('/listings')), item('tag', 'Marktplatz', () => router.navigate(marketPath(me) as any)), item('doc', 'Meine Aufträge', () => router.push('/customer/orders')),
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
