/* „BringMove-Assistent“ (Ansicht „Einfach & groß“): sagen oder schreiben, was man braucht; feste Regeln zeigen den passenden Weg (lib/wegweiser.ts) */
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Field, Icon, Screen, T } from '@/components/ui';
import { EasyHead, Robot } from '@/components/Easy';
import { C, R, easy } from '@/lib/theme';
import { wayFor, type Way } from '@/lib/wegweiser';
import { useSession } from '@/lib/session';

const speech = () => Platform.OS === 'web' ? (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition : undefined;

export default function Assistant() {
  const { token } = useSession(), voice = useLocalSearchParams<{ weg?: string }>().weg === 'sprache';
  const [text, setText] = useState(''), [way, setWay] = useState<Way | null>(null), [listening, setListening] = useState(false), [problem, setProblem] = useState('');
  const rec = useRef<any>(null), can = !!speech();
  useEffect(() => () => { rec.current?.abort?.(); }, []);
  if (!token) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/customer" />;
  const answer = (t: string) => setWay(wayFor(t));
  const listen = () => {
    if (listening) { rec.current?.stop?.(); return; }
    setProblem(''); setWay(null);
    const r = new (speech())(); rec.current = r; r.lang = 'de-DE'; r.interimResults = true;
    let heard = '';
    r.onresult = (e: any) => { heard = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(' ').trim(); setText(heard); };
    r.onerror = (e: any) => setProblem(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Das Mikrofon ist nicht freigegeben. Sie können Ihren Wunsch auch schreiben.' : 'Das habe ich leider nicht verstanden. Bitte versuchen Sie es noch einmal oder schreiben Sie.');
    r.onend = () => { setListening(false); if (heard) answer(heard); };
    try { r.start(); setListening(true); } catch { setProblem('Das Mikrofon ist gerade nicht erreichbar. Sie können Ihren Wunsch auch schreiben.'); }
  };
  return <Screen gap={18} header={<EasyHead title="BringMove-Assistent" />}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: R.card, backgroundColor: C.soft }}><Robot size={66} /><T w="bold" size={19} color={C.navy} style={{ flex: 1 }}>Wie kann ich Ihnen helfen?</T></View>
    {voice && (can ? <View style={{ alignItems: 'center', gap: 10 }}>
      <Pressable onPress={listen} accessibilityRole="button" accessibilityLabel={listening ? 'Aufnahme beenden' : 'Jetzt sprechen'} style={({ pressed }) => ({ width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: listening ? C.red : C.green, opacity: pressed ? 0.85 : 1 })}><Icon name={listening ? 'check' : 'mic'} size={52} color="#fff" /></Pressable>
      <T w="bold" size={17} color={C.navy} accessibilityLiveRegion="polite">{listening ? 'Ich höre zu … Tippen Sie, wenn Sie fertig sind.' : 'Tippen und sprechen'}</T>
      <T size={14} color={C.muted} center>Ihre Stimme wird vom Sprachdienst Ihres Browsers in Text umgewandelt, zum Beispiel von Google oder Apple. BringMove speichert keine Aufnahme.</T></View>
      : <T size={15.5}>Sprechen geht auf diesem Gerät hier nicht. Tippen Sie in das Feld und nutzen Sie das Mikrofon Ihrer Tastatur, oder schreiben Sie.</T>)}
    {!!problem && <T size={15.5} color={C.red} accessibilityLiveRegion="polite">{problem}</T>}
    <Field label="Ihr Wunsch" value={text} onChangeText={v => { setText(v); setWay(null); }} multiline placeholder="Zum Beispiel: Bitte einen Sessel bei meiner Schwester abholen" />
    {!way && <Button label="Weiter" arrow onPress={() => answer(text)} />}
    {way && <View accessibilityLiveRegion="polite" accessibilityRole={way.alarm ? 'alert' : undefined} style={{ gap: 14, padding: 16, borderRadius: R.card, borderWidth: way.alarm ? 2 : 1, borderColor: way.alarm ? C.red : C.stepLine, backgroundColor: '#fff' }}><T w={way.alarm ? 'bold' : 'regular'} size={17} color={C.navy}>{way.say}</T>
      {way.buttons.map((b, i) => <Button key={b.to} icon={b.to.startsWith('tel:') ? 'phone' : undefined} kind={way.alarm && !i ? 'danger' : i ? 'outline' : 'primary'} label={b.label} onPress={() => { if (b.to.startsWith('tel:')) void Linking.openURL(b.to); else router.push(b.to as any); }} />)}</View>}
  </Screen>;
}
