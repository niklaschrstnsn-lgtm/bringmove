/* „Ihre Anfrage“ (Ansicht „Einfach & groß“): Wunsch, Tag und Uhrzeit zuerst. Danach geht es in der gewohnten Transportanfrage mit den Adressen weiter,
 * die dort alles prüft und erst am Ende veröffentlicht. */
import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Button, Field, Screen, T } from '@/components/ui';
import { BigPick, EasyHead, Fill, MintNote, PHOTO } from '@/components/Easy';
import { C, R, easy } from '@/lib/theme';
import { dateToDay, dayToDate, MAX_DAYS } from '@/lib/draft';
import { availableSlots, addDays, isoDate } from '@/lib/format';
import { useSession } from '@/lib/session';

const ARTS = {
  abholung: { title: 'Abholung', text: 'Ein Kurier holt etwas für Sie ab und bringt es zu Ihnen.', ask: 'Was soll abgeholt werden?', example: 'Zum Beispiel: Paket, Lampe', photo: PHOTO.abholung, kind: 'waren' },
  wunsch: { title: 'Ihr Wunsch', text: 'Ein Kurier holt oder bringt etwas für Sie.', ask: 'Was soll geholt oder gebracht werden?', example: 'Zum Beispiel: Karton zu meiner Tochter bringen', photo: PHOTO.wunsch, kind: 'einzeln' },
  transport: { title: 'Transport und Montage', text: 'Möbel und große Dinge. Abbau und Aufbau können Sie dazu wählen.', ask: 'Was soll transportiert werden?', example: 'Zum Beispiel: Sofa, Schrank', photo: PHOTO.transport, kind: 'einzeln' },
};
const longDay = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return `${new Intl.DateTimeFormat('de-DE', { weekday: 'long' }).format(d)}, ${new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)}`; };

export default function EasyRequest() {
  const { me } = useSession(), p = useLocalSearchParams<{ art?: string; text?: string }>(), a = ARTS[p.art as keyof typeof ARTS] ?? ARTS.wunsch;
  const days = Array.from({ length: MAX_DAYS + 1 }, (_, i) => dateToDay(addDays(isoDate(), i))).filter(d => availableSlots(dayToDate(d)).length);
  const [text, setText] = useState(p.text ?? ''), [day, setDay] = useState(days.find(d => d !== 'Heute') ?? days[0]), [err, setErr] = useState('');
  const slots = availableSlots(dayToDate(day)), [slot, setSlot] = useState('10:00–12:00'), cur = slots.includes(slot) ? slot : slots[0];
  if (!me) return <Redirect href="/" />;
  if (!easy.on) return <Redirect href="/customer/request" />;
  const go = () => {
    if (text.trim().length < 3) { setErr('Bitte schreiben Sie kurz, worum es geht.'); return; }
    if (me.registration.done < me.registration.steps) { router.push('/customer/verify'); return; }
    router.push({ pathname: '/customer/request', params: { title: text.trim(), art: a.kind, day, slot: cur } });
  };
  const back = () => router.canGoBack() ? router.back() : router.replace('/customer');
  return <Screen gap={20} header={<EasyHead title="Ihre Anfrage" />} footer={<View style={{ gap: 12 }}><Button kind="outline" icon="back" label="Zurück" onPress={back} style={{ borderColor: C.blue, borderWidth: 1.5 }} /><Button icon="check" label="Anfrage prüfen" onPress={go} /></View>}>
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: R.card, backgroundColor: '#fff', overflow: 'hidden', minHeight: 140 }}>
      <Fill photo={a.photo} width="40%" />
      <View style={{ flex: 1, padding: 14, gap: 4, justifyContent: 'center' }}><T w="bold" size={19} color={C.navy}>{a.title}</T><T size={15}>{a.text}</T></View></View>
    <View style={{ gap: 6 }}><T w="bold" size={17} color={C.navy}>{a.ask}</T><Field value={text} onChangeText={v => { setText(v); setErr(''); }} placeholder={a.example} error={err || undefined} /></View>
    <BigPick line icon="cal" label="Datum" value={day} onChange={setDay} options={days.map(d => ({ value: d, label: longDay(dayToDate(d)) }))} />
    <BigPick icon="clock" label="Uhrzeit" value={cur} onChange={setSlot} options={slots.map(s => ({ value: s, label: `${s.replace('–', ' – ')} Uhr` }))} />
    <MintNote title="Kosten vor Bestätigung" text="Sie sehen die genauen Kosten, bevor Sie verbindlich zusagen." />
    <T size={15} color={C.muted}>Im nächsten Schritt fragen wir nach Größe und Adressen. Vorher wird nichts abgeschickt.</T>
  </Screen>;
}
