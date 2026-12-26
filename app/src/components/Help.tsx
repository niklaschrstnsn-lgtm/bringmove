/**
 * Bausteine des Hilfe-Bereichs im neuen Design: Kopf mit Darmstadt-Bild, Logo und Slogan,
 * Suchfeld, große Karten, Themenzeilen und die Karte „Noch Fragen?“.
 */
import { useState, type ReactNode } from 'react';
import { Image, Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Fade, WHITE } from './Fade';
import { Button, Icon, Screen, T, say } from '@/components/ui';
import { IconFill, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Start';
import { EasyHead, Round } from '@/components/Easy';
import { C, F, R, easy, isDark, isGlass, line, look, paint } from '@/lib/theme';
import { FaqItem } from '@/lib/faq';
import { useFees } from '@/lib/fees';
import { helpTopics } from '@/lib/help';

const HEAD = require('@/assets/images/brand/welcome-darmstadt.jpg');
const helpBg = () => (easy.on || look() === 'blau' ? '#F6F8FD' : isGlass() ? '#F1F3FF' : C.page);
const SHADOW = { shadowColor: '#0A1E5C', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 } as const;

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Ganze Hilfe-Seite: Kopf mit Bild + weißes Feld darüber. */
export function HelpScreen({ title, sub, children, footer }: { title: string; sub: string; children: ReactNode; footer?: ReactNode }) {
  if (easy.on) return <Screen gap={16} header={<EasyHead title={title} onBack={back} />} footer={footer}><T size={16} color={C.navy}>{sub}</T>{children}</Screen>;
  return (
    <Screen padded={false} gap={0} bg={helpBg()} footer={footer}>
      <View style={{ height: 270, overflow: 'hidden' }}>
        <Image source={HEAD} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} accessibilityLabel="Darmstadt" />
        <Fade to="right" stops={isDark() ? [[0, '14,20,36', 0.95], [0.62, '14,20,36', 0.78], [1, '14,20,36', 0.35]] : [[0, WHITE, 0.94], [0.62, WHITE, 0.6], [1, WHITE, 0.05]]} />
        <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: paint('rgba(255,255,255,0.9)'), alignItems: 'center', justifyContent: 'center', marginLeft: -4 }}>
              <Icon name="back" size={22} color={C.navy} />
            </Pressable>
            <Logo height={34} />
          </View>
          <T w="semibold" size={13.5} color={C.navy} style={{ marginTop: 2, marginLeft: 48 }}>Menschen verbinden. Dinge bewegen.</T>
          <T accessibilityRole="header" w="bold" size={22} color={C.navy} style={{ marginTop: 18 }}>{title}</T>
          <T w="medium" size={15.5} color={C.navy} style={{ maxWidth: 300 }}>{sub}</T>
        </View>
      </View>
      <View style={{ marginTop: -30, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: helpBg(), paddingHorizontal: 18, paddingTop: 18, paddingBottom: 30, gap: 14 }}>
        {children}
      </View>
    </Screen>
  );
}

export function HelpSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 13, paddingHorizontal: 16, minHeight: 54, borderWidth: 1, borderColor: line('#E4EAF6') }, SHADOW]}>
      <Icon name="search" size={21} color={C.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={say(placeholder)} placeholderTextColor={C.muted} accessibilityLabel={say(placeholder)}
        style={[{ flex: 1, fontFamily: F.regular, fontSize: 16, color: C.ink, paddingVertical: 12 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      {!!value && <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={8}><Icon name="x" size={18} color={C.muted} /></Pressable>}
    </View>
  );
}

/** Symbole des Eigentümers für die Hilfe-Übersicht (22.12.2026), Hintergrund durchsichtig */
const HELP_ART = {
  kunde: require('@/assets/images/brand/hilfe-kunde.png'), kurier: require('@/assets/images/brand/hilfe-kurier.png'), fragen: require('@/assets/images/brand/hilfe-fragen.png'),
  kontakt: require('@/assets/images/brand/hilfe-kontakt.png'), sicherheit: require('@/assets/images/brand/hilfe-sicherheit.png'), info: require('@/assets/images/brand/hilfe-info.png'),
};
type HelpArt = keyof typeof HELP_ART;
const EASY_ART: Record<HelpArt, IconName> = { kunde: 'user', kurier: 'truck', fragen: 'help', kontakt: 'headset', sicherheit: 'shield', info: 'info' };

/** Große Karte im Hub: Symbol, Titel, Text, Pfeil. */
export function HelpCard({ art, title, text, onPress }: { art: HelpArt; title: string; text: string; onPress: () => void }) {
  if (easy.on) return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, minHeight: 84, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: R.card, opacity: pressed ? 0.8 : 1 })}>
    <Round icon={EASY_ART[art]} size={48} /><View style={{ flex: 1, gap: 2 }}><T w="bold" size={18} color={C.navy}>{title}</T><T size={15}>{text}</T></View><Icon name="right" size={24} color={C.navy} /></Pressable>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 16, padding: 16, opacity: pressed ? 0.85 : 1 }, SHADOW]}>
      <Image source={HELP_ART[art]} resizeMode="contain" accessible={false} style={{ width: art === 'kurier' ? 68 : 46, height: art === 'kurier' ? 58 : 46, marginHorizontal: art === 'kurier' ? 0 : 11 }} />
      <View style={{ flex: 1, gap: 2 }}><T w="bold" size={17} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T></View>
      <Icon name="right" size={20} color={C.blue} />
    </Pressable>
  );
}

/** Weiße Liste mit Themenzeilen (Ich bin Kunde / Kurier). */
export function HelpList({ rows }: { rows: { icon: IconName; title: string; text: string; onPress: () => void }[] }) {
  return (
    <View style={[{ backgroundColor: C.card, borderRadius: 13, overflow: 'hidden' }, SHADOW]}>
      {rows.map((r, i) => (
        <Pressable key={r.title} onPress={r.onPress} accessibilityRole="button" accessibilityLabel={r.title}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderTopWidth: i ? 1 : 0, borderTopColor: line('#EDF1F8'), backgroundColor: pressed ? paint('#F6F8FD') : C.card })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: easy.on ? C.soft : paint('#E8EFFD') }}><Icon name={r.icon} size={22} color={easy.on ? C.green : C.blue} /></View>
          <View style={{ flex: 1, gap: 2 }}><T w="bold" size={16} color={C.navy}>{r.title}</T><T size={13.5} color={C.muted}>{r.text}</T></View>
          <Icon name="right" size={19} color={C.blue} />
        </Pressable>
      ))}
    </View>
  );
}

/** Hinweiskarte mit Symbol (z. B. „Unser Versprechen“, „Deine Angaben“). */
export function HelpNote({ icon, art, title, text, children }: { icon?: IconName; art?: HelpArt; title: string; text: string; children?: ReactNode }) {
  return (
    <View style={{ backgroundColor: easy.on ? C.soft : paint('#EEF3FE'), borderRadius: easy.on ? R.card : 10, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        {easy.on ? <IconFill name="info" size={28} color={C.green} /> : art ? <Image source={HELP_ART[art]} resizeMode="contain" accessible={false} style={{ width: 42, height: 42, marginHorizontal: 3 }} />
          : icon && <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}><Icon name={icon} size={24} color={C.blue} /></View>}
        <View style={{ flex: 1, gap: 2 }}><T w="bold" size={16} color={C.navy}>{title}</T><T size={14} color={C.ink}>{text}</T></View>
      </View>
      {children}
    </View>
  );
}

/** „Noch Fragen? Unser Support-Team hilft dir gerne weiter.“ + „Kontakt aufnehmen“. */
export function MoreQuestions({ icon = 'headset' }: { icon?: IconName }) {
  return (
    <HelpNote icon={icon} title="Noch Fragen?" text="Unser Support-Team hilft dir gerne weiter.">
      <Button label="Kontakt aufnehmen" kind="outline" arrow onPress={() => router.push('/help/kontakt')} />
    </HelpNote>
  );
}

/** Themenübersicht für Kunden bzw. Kuriere: Suche, Themenzeilen, „Noch Fragen?“. */
export function TopicHub({ title, sub, keys }: { title: string; sub: string; keys: string[] }) {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const HELP_TOPICS = helpTopics(useFees().direct);
  const hits = s ? keys.flatMap(k => HELP_TOPICS[k].items).filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(s)) : [];
  return (
    <HelpScreen title={title} sub={sub}>
      <HelpSearch value={q} onChange={setQ} placeholder="Suche nach einem Thema …" />
      {s ? (hits.length ? hits.map(([a, b]) => <FaqItem key={a} q={a} a={b} />) : <T size={14} color={C.muted} center>Keine Treffer.</T>)
        : <HelpList rows={[
          ...keys.map(k => ({ icon: HELP_TOPICS[k].icon, title: HELP_TOPICS[k].title, text: HELP_TOPICS[k].text, onPress: () => router.push(`/help/thema/${k}`) })),
          { icon: 'help' as const, title: 'Häufige Fragen', text: 'Antworten auf die wichtigsten Fragen.', onPress: () => router.push('/help/faq') },
        ]} />}
      <MoreQuestions />
    </HelpScreen>
  );
}

