/* Runder Mikrofon-Knopf zum Diktieren (lib/speech.ts). Fehlt, wenn der Browser nicht zuhören kann; dann hilft das Mikrofon der Tastatur */
import { Pressable } from 'react-native';
import { Icon } from './ui';
import { canDictate, type Dictation } from '@/lib/speech';
import { C } from '@/lib/theme';

export function MicButton({ mic, before, onText }: { mic: Dictation; /** steht schon im Feld */ before: string; onText: (text: string) => void }) {
  if (!canDictate()) return null;
  const on = mic.listening, start = () => { const b = before.trim(); mic.start(heard => onText(`${b} ${heard}`.trim())); };
  return <Pressable onPress={on ? mic.stop : start} accessibilityRole="button" accessibilityLabel={on ? 'Fertig gesprochen' : 'Sprechen'}
    style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.red : C.soft, opacity: pressed ? 0.8 : 1 })}><Icon name="mic" size={23} color={on ? '#fff' : C.blue} /></Pressable>;
}
