/** Hilfe → „Kontakt aufnehmen“: Anliegen, Nachricht (max. 1000 Zeichen), optional ein Foto. Wird als Support-Fall angelegt. */
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ErrorText, Icon, List, Row, Select, T, say, Photo, PhotoBusy } from '@/components/ui';
import { HelpNote, HelpScreen } from '@/components/Help';
import { C, F, easy, line, paint } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { useAction, pickAndUpload, useUpload } from '@/lib/hooks';
import { post, type Case } from '@/lib/api';
import { CONTACT_REASONS } from '@/lib/help';

const MAX = 1000;

export default function HelpContact() {
  const { token, me, showToast } = useSession();
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [file, setFile] = useState<{ id: string; local: string } | null>(null);
  const [tried, setTried] = useState(false);
  const { run, busy, error, setError } = useAction();
  const { upload, uploading } = useUpload();
  const sub = 'Wähle, wie du uns erreichen möchtest.';

  if (!token) return (
    <HelpScreen title="Kontakt aufnehmen" sub={sub}>
      <HelpNote icon="user" title="Bitte melde dich an" text="Damit wir dir antworten können, brauchst du ein BringMove-Konto. Du kannst uns auch per E-Mail an bringmove.de@gmail.com schreiben." />
      <Button label="Anmelden" onPress={() => router.push('/login')} />
      <Button label="Zurück" kind="outline" onPress={() => (router.canGoBack() ? router.back() : router.replace('/help'))} />
    </HelpScreen>
  );

  const send = async () => {
    setTried(true);
    if (!reason) return setError('Bitte wähle dein Anliegen aus.');
    if (msg.trim().length < 10) return setError('Bitte schreib uns ein paar Worte (mindestens 10 Zeichen).');
    const c = await run(() => post<Case>('/cases', { type: `Kontakt: ${reason}`, description: msg.trim(), photoIds: file ? [file.id] : [] }));
    if (c) { showToast({ title: 'Nachricht gesendet', text: 'Wir melden uns so schnell wie möglich bei dir.' }); router.replace(`/case/${c.id}`); }
  };

  return (
    <HelpScreen title="Kontakt aufnehmen" sub={sub}>
      <List>
        <Row icon="headset" label={<View><T w="semibold" size={15.5}>Support-Assistent</T><T size={13.5} color={C.muted}>Sofort-Antworten zu deinen Aufträgen</T></View>} onPress={() => router.push('/help/assistent')} />
        <Row icon="chat" label={<View><T w="semibold" size={15.5}>Support-Chat</T><T size={13.5} color={C.muted}>Schreib uns. Du bekommst sofort eine Antwort, auf Wunsch übernimmt ein Mitarbeiter.</T></View>} onPress={() => router.push(`/chat/${encodeURIComponent(`support:${me?.id}`)}`)} />
      </List>
      <View style={{ gap: 2, marginTop: 4 }}><T w="bold" size={18} color={C.navy}>Nachricht mit Foto senden</T><T size={14} color={C.muted}>Für alles, was wir genauer prüfen sollen. Du bekommst eine Fall-Nummer.</T></View>
      <T w="bold" size={16} color={C.navy}>Anliegen auswählen *</T>
      <Select label="Anliegen" icon="headset" value={reason} options={CONTACT_REASONS.map(r => ({ value: r, label: r }))} onChange={setReason} />

      <T w="bold" size={16} color={C.navy}>Deine Nachricht *</T>
      <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1.5, borderColor: tried && msg.trim().length < 10 ? C.red : line('#E4EAF6'), padding: 14 }}>
        <TextInput value={msg} onChangeText={t => setMsg(t.slice(0, MAX))} multiline maxLength={MAX} accessibilityLabel={say('Deine Nachricht')}
          placeholder={say('Beschreibe kurz, wie wir dir helfen können.')} placeholderTextColor={C.muted}
          style={[{ minHeight: 130, fontFamily: F.regular, fontSize: 16, color: C.ink, textAlignVertical: 'top' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
        <T size={12.5} color={C.muted} style={{ alignSelf: 'flex-end' }}>{msg.length}/{MAX}</T>
      </View>

      <View style={{ backgroundColor: C.card, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#C9D5EE'), padding: 14, flexDirection: 'row', flexWrap: easy.on ? 'wrap' : 'nowrap', alignItems: 'center', gap: 12 }}>
        {uploading() ? <PhotoBusy small style={{ width: 52, height: 52, borderRadius: 16 }} /> : file ? <Photo source={{ uri: file.local }} style={{ width: 52, height: 52, borderRadius: 16 }} accessibilityLabel="Angehängtes Bild" />
          : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: paint('#E8EFFD'), alignItems: 'center', justifyContent: 'center' }}><Icon name="clip" size={24} color={C.blue} /></View>}
        <View style={{ flex: 1, minWidth: easy.on ? 200 : 0 }}>
          <T w="bold" size={15} color={C.navy}>{uploading() ? 'Foto lädt …' : file ? 'Datei angehängt' : 'Optional: Datei anhängen'}</T>
          <T size={13} color={C.muted}>z. B. Screenshot oder Beleg</T>
        </View>
        {uploading() ? null : file ? <Pressable onPress={() => setFile(null)} accessibilityRole="button" accessibilityLabel="Datei entfernen" hitSlop={8}><Icon name="trash" size={20} color={C.red} /></Pressable>
          : <Button small kind="outline" label="Datei auswählen" onPress={() => upload('file', async picked => { const up = await run(() => pickAndUpload('library', false, false, false, picked)); if (up) setFile(up); })} />}
      </View>

      <HelpNote icon="shield" title="Deine Angaben" text="Deine Daten werden vertraulich behandelt und nur zur Bearbeitung deiner Anfrage genutzt." />
      <ErrorText>{error}</ErrorText>
      <Button label="Nachricht senden" loading={busy} onPress={send} />
      <Button label="Zurück" kind="outline" onPress={() => (router.canGoBack() ? router.back() : router.replace('/help'))} />
    </HelpScreen>
  );
}
