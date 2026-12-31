/** Menü oben links auf der Startseite (Vorlage des Eigentümers, 23.12.2026): kurze Wege zu Seiten, die es schon gibt. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Glyph, Icon, type IconName } from './Icon';
import { Sheet, T } from './ui';
import { EASY_LABEL, EasySheet } from './EasySwitch';
import { canGoFull, FullScreenSheet } from './FullScreen';
import { C } from '@/lib/theme';
import { shopsLive } from '@/lib/shops';
import { localLive, sitesLive } from '@/lib/local';
import { useGroupsLive } from '@/lib/groups';
import { useMarketLive } from '@/lib/market';
import { marketPath, useSession } from '@/lib/session';

const ITEMS: Record<'customer' | 'driver' | 'shop', { icon: IconName; label: string; to: string }[]> = {
  customer: [
    { icon: 'box', label: 'Meine Aufträge', to: '/customer/orders' },
    { icon: 'msg', label: 'Nachrichten', to: '/customer/messages' },
    { icon: 'truck', label: 'Kurier-Angebote', to: '/listings' },
    { icon: 'user', label: 'Profil und Einstellungen', to: '/customer/profile' },
    { icon: 'shield', label: 'Sicherheit und Vertrauen', to: '/help/thema/sicherheit' },
    { icon: 'help', label: 'Hilfe', to: '/help' },
    { icon: 'car', label: 'Selbst Kurier werden', to: '/customer?kurier=neu' },
  ],
  shop: [
    { icon: 'tag', label: 'Artikel und Neuigkeiten', to: '/shop/items' },
    { icon: 'inbox', label: 'Reservierungen', to: '/shop/desk' },
    { icon: 'msg', label: 'Nachrichten', to: '/shop/messages' },
    { icon: 'store', label: 'Mein Laden und Einstellungen', to: '/shop/mine' },
    { icon: 'shield', label: 'Sicherheit und Vertrauen', to: '/help/thema/sicherheit' },
    { icon: 'help', label: 'Hilfe', to: '/help' },
  ],
  driver: [
    { icon: 'box', label: 'Aufträge', to: '/driver/orders' },
    { icon: 'msg', label: 'Nachrichten', to: '/driver/messages' },
    { icon: 'euro', label: 'Einnahmen', to: '/driver/earnings' },
    { icon: 'user', label: 'Profil und Einstellungen', to: '/driver/profile' },
    { icon: 'shield', label: 'Sicherheit und Vertrauen', to: '/help/thema/sicherheit' },
    { icon: 'help', label: 'Hilfe', to: '/help' },
  ],
};

export function HomeMenu({ role }: { role: 'customer' | 'driver' | 'shop' }) {
  const [open, setOpen] = useState(false), [look, setLook] = useState(false), [full, setFull] = useState(false), { me } = useSession(), groups = useGroupsLive(), market = useMarketLive();
  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Menü öffnen" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="menu" size={26} color={C.navy} /></Pressable>
    <Sheet visible={open} onClose={() => setOpen(false)} title="Menü">
      <View>{[...ITEMS[role].slice(0, 3), ...(role === 'customer' && me?.ai?.available ? [{ icon: 'msg' as IconName, label: 'KI-Assistent', to: me.ai.on ? '/customer/ki' : '/ki-hilfe' }] : []), ...(market && !me?.shopAccount ? [{ icon: 'tag' as IconName, label: 'Marktplatz', to: marketPath(me) }] : []), ...(shopsLive() || sitesLive() ? [{ icon: 'store' as IconName, label: 'Läden aus der Region', to: '/shops' }] : []), ...(groups && me ? [{ icon: 'users' as IconName, label: 'Gruppen', to: '/groups' }] : []), ...(localLive() && me?.hasSite ? [{ icon: 'monitor' as IconName, label: 'Webseite für mein Geschäft', to: '/local' }] : []), ...ITEMS[role].slice(3)].map((it, i) => (
        <Pressable key={it.label} onPress={() => { setOpen(false); router.navigate(it.to as any); }} accessibilityRole="button" accessibilityLabel={it.label}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
          <Glyph name={it.icon} size={24} /><T w="medium" size={16} color={C.navy} style={{ flex: 1 }}>{it.label}</T><Icon name="right" size={18} color={C.navySoft} />
        </Pressable>))}
        {open && canGoFull() && <Pressable onPress={() => { setOpen(false); setFull(true); }} accessibilityRole="button" accessibilityLabel="Ganzer Bildschirm"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderTopWidth: 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="phone" size={24} color={C.blue} /><View style={{ flex: 1 }}><T w="medium" size={16} color={C.navy}>Ganzer Bildschirm</T><T size={13.5} color={C.muted}>BringMove ohne Leisten des Browsers öffnen</T></View><Icon name="right" size={18} color={C.navySoft} />
        </Pressable>}
        {role === 'customer' && !!me && !me.shopAccount && <Pressable onPress={() => { setOpen(false); setLook(true); }} accessibilityRole="button" accessibilityLabel={EASY_LABEL}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderTopWidth: 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="expand" size={24} color={C.blue} /><View style={{ flex: 1 }}><T w="medium" size={16} color={C.navy}>{EASY_LABEL}</T><T size={13.5} color={C.muted}>Große Schrift und einfache Seiten</T></View><Icon name="right" size={18} color={C.navySoft} />
        </Pressable>}</View>
      {role !== 'shop' && <T size={13.5} color={C.muted}>Start-Region: Darmstadt. Weitere Städte folgen.</T>}
    </Sheet>
    <FullScreenSheet visible={full} onClose={() => setFull(false)} />
    <EasySheet visible={look} onClose={() => setLook(false)} />
  </>;
}
