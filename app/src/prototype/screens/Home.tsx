/*
 * Start des Prototyps: ruhig, eine zentrale KI-Eingabe „Was möchtest du heute erledigen?“, Beispiele als Chips,
 * darunter nur vier Einstiege. Der Kunde muss nicht wissen, ob er einen Shop, Fahrer oder Handwerker braucht.
 */
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View, Platform } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { router } from 'expo-router';
import { Card, Sheet, Button, T, MAX_W } from '@/prototype/kit/ui';
import { FadeIn } from '@/components/anim';
import { C, F, shadow } from '@/lib/theme';
import { greeting } from '@/lib/format';
import { p } from '../config';
import { AREAS } from '../data/categories';
import { AutoSwitch, IconBubble, MainHeader, ProtoBanner, StageTag } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { Kicker, StatusChip } from '../components/Cards';
import { finished, useProto } from '../store';
import { useVoice } from '../ai/voice';
import { bootLlm } from '../ai/llm';
import { PrivacySettings, VoiceConsentSheet } from '../components/Consent';

export const EXAMPLES = [
  'Ich möchte meiner Mutter 20 rote Rosen schicken.',
  'Ich brauche einen Handwerker für meine Küche.',
  'Ich möchte ein Sofa kaufen und nach Hause liefern lassen.',
  'Ich brauche jemanden, der meinen Garten pflegt.',
  'Ich möchte Lebensmittel bestellen.',
  'Ich brauche Hilfe beim Tragen und Aufbauen von Möbeln.',
];
export const ROSE_PROMPT = 'Ich möchte meiner Mutter heute 20 rote Rosen schicken. Mein Budget beträgt 40 Euro.';

const WELCOME = require('@/assets/images/brand/welcome-darmstadt.jpg');
const BG = C.soft2;

const MENU = [
  { label: 'Kaufen – Liefern – Aufbauen', path: '/project/new' },
  { label: 'KI & Einverständnis', path: '/ai' },
  { label: 'Pilot-Kennzahlen', path: '/pilot' },
  { label: 'Einnahmen je Kategorie', path: '/revenue' },
  { label: 'Senior-Modus (Zielbild)', path: '/senior' },
  { label: 'Konto mit mehreren Rollen (Zielbild)', path: '/account' },
  { label: 'Ein Vorgang – drei Perspektiven', path: '/flow' },
];
export const ask = (q: string) => router.push({ pathname: p('/assistant'), params: { q } });

export function Home() {
  const [text, setText] = useState('');
  const [hello] = useState(() => greeting(Date.now(), 'Sophie'));
  const [menu, setMenu] = useState(false);
  const { orders, reset } = useProto();
  const running = orders.filter(o => !finished(o));
  const send = () => { const q = text.trim(); if (!q) return; setText(''); ask(q); };
  const voice = useVoice();
  const heard = useRef('');
  const [askVoice, setAskVoice] = useState(false);
  useEffect(() => { bootLlm(); }, []);
  /** Sprechen: Text erscheint live im Feld und geht nach dem Sprechen an den Assistenten */
  const mic = () => {
    if (!voice.available) { setText(ROSE_PROMPT); return; }
    if (voice.listening) { voice.stop(); return; }
    if (voice.allowed !== true) { setAskVoice(true); return; }
    heard.current = '';
    voice.start({ onText: t => { heard.current = t; setText(t); }, onEnd: () => { const q = heard.current.trim(); heard.current = ''; if (q) { setText(''); ask(q); } } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <View style={{ backgroundColor: '#fff' }}>
        <ProtoBanner />
        <View style={{ width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
          <MainHeader right={<Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Prototyp-Menü" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><PIcon name="menu" size={26} /></Pressable>} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 16, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Begrüßung im Stil der Kundenübersicht (Bild mit Verlauf und Welle) */}
        <FadeIn>
          <View accessibilityRole="header" style={{ marginHorizontal: -18, marginTop: -18, height: 196, overflow: 'hidden' }}>
            <Image source={WELCOME} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
            <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none" viewBox="0 0 100 100" accessible={false}>
              <Defs><LinearGradient id="pfade" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={BG} stopOpacity={0.94} /><Stop offset="0.5" stopColor={BG} stopOpacity={0.6} /><Stop offset="0.78" stopColor={BG} stopOpacity={0} /></LinearGradient></Defs>
              <Rect x={0} y={0} width={100} height={100} fill="url(#pfade)" />
              <Path d="M0 84 C 25 74, 55 96, 100 80 L 100 101 L 0 101 Z" fill={BG} />
            </Svg>
            <View style={{ paddingHorizontal: 20, paddingTop: 22, maxWidth: 290 }}>
              <T w="semibold" size={15} color={C.navy}>{hello}</T>
              <T w="extrabold" size={27} color={C.navy} style={{ letterSpacing: -0.5, lineHeight: 32, marginTop: 2 }}>Was möchtest du heute erledigen?</T>
            </View>
          </View>
        </FadeIn>

        {/* Zentrale KI-Eingabe */}
        <FadeIn delay={60}>
          <View style={[{ backgroundColor: '#fff', borderRadius: 22, borderWidth: 1.5, borderColor: '#CBD6F2', padding: 14, gap: 10, marginTop: -34 }, shadow]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><PIcon name="sparkles" size={18} color={C.blue} /><T w="semibold" size={13.5} color={C.blue}>BringMove-Assistent</T></View>
            <TextInput value={text} onChangeText={setText} placeholder="Beschreibe dein Anliegen – z. B. „Ich brauche jemanden, der heute ein Paket abholt“" placeholderTextColor="#8E98B3" multiline
              accessibilityLabel="Dein Anliegen" onSubmitEditing={send} blurOnSubmit returnKeyType="send"
              style={[{ fontFamily: F.medium, fontSize: 17, color: C.ink, minHeight: 56, textAlignVertical: 'top' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {voice.allowed !== false && <Pressable accessibilityRole="button" accessibilityLabel={!voice.available ? 'Spracheingabe nicht verfügbar – setzt ein Beispiel ein' : voice.listening ? 'Zuhören beenden' : 'Sprechen'} accessibilityState={{ selected: voice.listening }} onPress={mic}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: voice.listening ? C.red : C.soft, alignItems: 'center', justifyContent: 'center' }}><PIcon name={voice.listening ? 'stop' : 'mic'} size={22} color={voice.listening ? '#fff' : C.blue} /></Pressable>}
              <View style={{ flex: 1 }}>{voice.listening ? <T size={12.5} color={C.muted}>{`Ich höre zu … (${voice.source})`}</T> : voice.available && voice.allowed !== false ? <T size={12} color={C.muted}>{voice.allowed ? `Tippen und sprechen · ${voice.source}` : 'Tippen und sprechen (fragt vorher nach Erlaubnis)'}</T> : null}</View>
              <Pressable onPress={send} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel="Anliegen senden" accessibilityState={{ disabled: !text.trim() }}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: text.trim() ? C.blue : C.grey, borderRadius: 14, paddingHorizontal: 18, height: 46 }, pressed && { backgroundColor: C.blueDark }]}>
                <T w="semibold" size={16} color="#fff">Los geht’s</T><PIcon name="send" size={18} color="#fff" />
              </Pressable>
            </View>
          </View>
        </FadeIn>

        <FadeIn delay={120} style={{ gap: 8 }}>
          <T w="semibold" size={14} color={C.muted}>Zum Beispiel</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -18, paddingLeft: 18 }}>
            {[ROSE_PROMPT, ...EXAMPLES.slice(1)].map(e => (
              <Pressable key={e} onPress={() => ask(e)} accessibilityRole="button" accessibilityLabel={e}
                style={({ pressed }) => [{ width: 210, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12, gap: 6 }, pressed && { opacity: 0.8 }]}>
                <PIcon name={e.includes('Rosen') ? 'flower' : e.includes('Küche') ? 'hammer' : e.includes('Sofa') ? 'sofa' : e.includes('Garten') ? 'sprout' : e.includes('Lebensmittel') ? 'cart' : 'users'} size={20} color={C.blue} />
                <T size={14} color={C.navy} numberOfLines={3}>„{e}“</T>
              </Pressable>
            ))}
          </ScrollView>
        </FadeIn>

        {running.length > 0 && (
          <Card onPress={() => router.push(p(`/order/${running[0].id}`))} accessibilityLabel="Laufende Bestellung ansehen" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
            <IconBubble name={running[0].icon} />
            <View style={{ flex: 1, gap: 4 }}><T w="bold" size={15.5} color={C.navy} numberOfLines={1}>{running[0].title}</T><StatusChip o={running[0]} /></View>
            <PIcon name="right" size={20} />
          </Card>
        )}

        <FadeIn delay={180} style={{ gap: 10 }}>
          <T w="bold" size={19} color={C.navy}>Oder direkt entdecken</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {AREAS.map(a => (
              <Card key={a.id} onPress={() => router.push(p(a.route))} accessibilityLabel={a.short} style={{ flexBasis: '47%', flexGrow: 1, padding: 14, gap: 8 }}>
                <IconBubble name={a.icon} size={44} />
                <T w="bold" size={16} color={C.navy}>{a.short}</T>
                <T size={13} color={C.muted} numberOfLines={2}>{a.text}</T>
              </Card>
            ))}
          </View>
        </FadeIn>

        <FadeIn delay={240} style={{ gap: 10 }}>
          <Card onPress={() => router.push(p('/project/new'))} accessibilityLabel="Kaufen, liefern, aufbauen" style={{ padding: 16, gap: 6, borderColor: C.blue, borderWidth: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Kicker>Marktstart Darmstadt</Kicker><PIcon name="sofa" size={22} color={C.blue} /></View>
            <T w="extrabold" size={19} color={C.navy}>Kaufen – Liefern – Aufbauen</T>
            <T size={14} color={C.muted}>Gebrauchten Schrank kaufen, liefern und aufbauen lassen: BringMove lädt passende Fahrer und Monteure ein, du wählst selbst.</T>
          </Card>
          <Card onPress={() => router.push(p('/flow'))} accessibilityLabel="Rosen-Demo: ein Vorgang, drei Perspektiven" style={{ padding: 16, gap: 6, backgroundColor: C.navy, borderColor: C.navy }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Kicker color="#AFC4FF">Demo</Kicker><StageTag stage="later" small /></View>
            <T w="extrabold" size={19} color="#fff">Ein Vorgang – drei Perspektiven</T>
            <T size={14} color="#DCE5FF">Sieh, wie Kundin, Blumenladen und Fahrerin dieselbe Rosen-Bestellung erleben.</T>
          </Card>
          <Card onPress={() => router.navigate(p('/provider'))} accessibilityLabel="Für Anbieter" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
            <IconBubble name="briefcase" />
            <View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>Für Anbieter</T><T size={13.5} color={C.muted}>Geschäfte, Fahrer, Handwerker und Helfer – Aufträge per KI</T></View>
            <PIcon name="right" size={20} />
          </Card>
        </FadeIn>
      </ScrollView>
      <Sheet visible={menu} onClose={() => setMenu(false)} title="Prototyp"
        actions={<><Button label="Demo zurücksetzen" kind="outline" onPress={() => { reset(); setMenu(false); }} /><Button label="Schließen" kind="link" onPress={() => setMenu(false)} /></>}>
        <T>Interner Testprototyp der BringMove All-in-One-Plattform. Alle Geschäfte, Anbieter, Preise und Bestellungen sind Beispieldaten. Es wird nichts bestellt, gebucht oder bezahlt. Deine Eingaben bleiben in diesem Browser. Nur wenn du zustimmst, gehen frei geschriebene oder gesprochene Sätze zum Verstehen an Claude (ohne Adressen und Grußkartentexte), Gesprochenes an einen Sprachdienst und vorgelesene Antworten an Claude.</T>
        <T color={C.muted}>„Demo zurücksetzen“ löscht alle im Prototyp angelegten Bestellungen, Änderungen und Zustimmungen.</T>
        <PrivacySettings />
        <View style={{ gap: 6 }}>
          {MENU.map(m => <Button key={m.path} small kind="outline" label={m.label} onPress={() => { setMenu(false); router.push(p(m.path)); }} />)}
        </View>
        <AutoSwitch />
      </Sheet>
      <VoiceConsentSheet visible={askVoice} onClose={() => setAskVoice(false)} />
    </View>
  );
}
