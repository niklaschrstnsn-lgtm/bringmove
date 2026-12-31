/* „Soll die KI dir helfen?“ (Wunsch Eigentümer 31.12.2026): erscheint einmal, wenn eine neue Anfrage beginnt und die KI-Hilfe für das Konto angeboten wird.
 * Die Wahl merkt sich das Gerät, danach kommt das Fenster nie wieder. Nicht in „Einfach & groß“, nicht über einem anderen Fenster.
 * Es sendet nichts: Ja öffnet das Gespräch (oder vorher die Zustimmung), Nein lässt das Formular stehen. */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Icon, Sheet, T, sheetsOpen } from './ui';
import { storage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { C, easy } from '@/lib/theme';
import type { IconName } from './Icon';

const KEY = 'bringmove.kiask';
const PLUS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'chat', title: 'Einfach erzählen statt Formular', text: 'Schreib in deinen Worten, was transportiert werden soll.' },
  { icon: 'check', title: 'Fragt nur, was noch fehlt', text: 'Größe, Tag, Stockwerk: Die KI fragt nach, du antwortest kurz.' },
  { icon: 'eye', title: 'Du prüfst alles vor dem Abschicken', text: 'Die KI füllt nur deine Anfrage aus. Buchen und bezahlen tust du selbst.' },
];
export function KiAsk() {
  const { me } = useSession(), [open, setOpen] = useState(false);
  const offered = !!me?.ai?.available && me.role === 'customer' && !easy.on;
  useEffect(() => {
    if (!offered) return;
    let gone = false;
    void storage.get(KEY).then(v => { if (!gone && !v && !sheetsOpen()) setOpen(true); });
    return () => { gone = true; };
  }, [offered]);
  if (!offered) return null;
  const pick = (yes: boolean) => {
    void storage.set(KEY, yes ? 'yes' : 'no'); setOpen(false);
    if (yes) router.replace((me!.ai!.on ? '/customer/ki' : '/ki-hilfe') as any);
  };
  return <Sheet visible={open} onClose={() => pick(false)} title="Soll die KI dir helfen?" actions={<>
    <Button label="Ja, KI hilft mir" icon="chat" onPress={() => pick(true)} />
    <Button label="Nein, selbst ausfüllen" kind="link" onPress={() => pick(false)} /></>}>
    <View style={{ gap: 14 }}>
      {PLUS.map(p => <View key={p.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={p.icon} size={20} color={C.blue} /></View>
        <View style={{ flex: 1, gap: 2 }}><T w="bold" size={15.5} color={C.navy}>{p.title}</T><T size={14} color={C.navySoft}>{p.text}</T></View></View>)}
      <T size={13} color={C.muted}>Die KI ist ein Computerprogramm und kann sich irren. Du kannst sie später jederzeit in der Anfrage nutzen.</T>
    </View>
  </Sheet>;
}
