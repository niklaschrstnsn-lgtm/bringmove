/* Eigener Bereich „KI-Assistent“ auf der Startseite (Wunsch Eigentümer 31.12.2026): einmal sagen oder schreiben, was man braucht, danach fragt der
 * Assistent nach (customer/ki.tsx). Das Suchfeld darüber bleibt für alle, die es selbst ausfüllen. Der Satz geht nur im Arbeitsspeicher weiter (lib/ai.ts),
 * nie in die Adresszeile, und erst mit dem Tipp auf den Pfeil. */
import { useCallback, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, Icon, T } from './ui';
import { Robot } from './Easy';
import { homeCard } from './HomeHero';
import { MicButton } from './MicButton';
import { keepWish } from '@/lib/ai';
import { useSession } from '@/lib/session';
import { canDictate, useDictation } from '@/lib/speech';
import { C, F } from '@/lib/theme';

export function WishBox() {
  const { me } = useSession(), [text, setText] = useState(''), mic = useDictation(), { cancel } = mic;
  useFocusEffect(useCallback(() => cancel, [cancel]));
  if (!me?.ai?.available) return null;
  const go = () => { cancel(); keepWish(me.id, text.trim() || null); setText(''); router.push('/customer/ki' as any); };
  return <View style={{ ...homeCard, padding: 14, gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Robot size={46} /><View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy} accessibilityRole="header">KI-Assistent</T><T size={14} color={C.muted}>Sag einfach, was du brauchst. Ich frage nach und bereite die Anfrage vor.</T></View></View>
    {!me.ai.on ? <Button small kind="outline" label="KI-Assistent einschalten" onPress={() => router.push('/ki-hilfe' as any)} /> : <>
      <View style={{ gap: 8 }}>
        <TextInput value={text} onChangeText={t => { if (mic.listening) cancel(); setText(t); }} multiline numberOfLines={3} maxLength={600} accessibilityLabel="Was brauchst du?" placeholder={mic.listening ? 'Ich höre zu …' : 'Was brauchst du?'} placeholderTextColor={C.muted}
          style={[{ width: '100%', minHeight: 86, borderRadius: 18, borderWidth: 1, borderColor: mic.listening ? C.red : C.line, backgroundColor: C.card, fontFamily: F.regular, fontSize: 16, lineHeight: 22, color: C.ink, paddingHorizontal: 14, paddingVertical: 9, textAlignVertical: 'top' }, Platform.OS === 'web' && ({ outlineStyle: 'none', resize: 'none' } as any)]} />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
        <MicButton mic={mic} before={text} onText={setText} />
        <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="KI-Assistent fragen" style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.fillDark : C.fill })}><Icon name="arrow" size={20} color="#fff" /></Pressable>
        </View>
      </View>
      {mic.problem ? <T size={13.5} color={C.red} accessibilityLiveRegion="polite">{mic.problem}</T> : <T size={12.5} color={C.muted}>{canDictate() ? 'Beim Sprechen wandelt dein Browser die Stimme in Text um, zum Beispiel über Google oder Apple.' : 'Zum Sprechen nutze das Mikrofon auf deiner Tastatur.'}</T>}</>}
  </View>;
}
