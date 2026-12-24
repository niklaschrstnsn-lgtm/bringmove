/** Design-Beispiele der Demo: Farbverlauf hinter den Glasflächen und Umschalter ganz oben. Farben in lib/theme.ts, nie im Live-Betrieb. */
import { Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from './ui';
import { DARK, GLASS, LOOK, LOOKS, type Look } from '@/lib/theme';

const SKY = DARK
  ? 'radial-gradient(90% 55% at 100% 0%, #2B5CC4 0%, rgba(43,92,196,0) 70%), radial-gradient(80% 45% at 0% 45%, #0E4E8F 0%, rgba(14,78,143,0) 70%), radial-gradient(90% 50% at 90% 100%, #A6541E 0%, rgba(166,84,30,0) 65%), linear-gradient(#0A1230, #0B1633)'
  : 'radial-gradient(90% 55% at 100% 0%, #8FBCFF 0%, rgba(143,188,255,0) 70%), radial-gradient(80% 45% at 0% 45%, #B5E0FF 0%, rgba(181,224,255,0) 70%), radial-gradient(90% 50% at 90% 100%, #FFC797 0%, rgba(255,199,151,0) 65%), linear-gradient(#E6F0FF, #F3F0FA)';

export function Backdrop() {
  return GLASS ? <View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, { backgroundImage: SKY } as ViewStyle]} /> : null;
}

/** Leiste über der App (nur Demo): Design antippen, die App lädt damit neu; Anmeldung und Aufträge bleiben. */
export function LookBar() {
  const insets = useSafeAreaInsets();
  if (!(globalThis as any).BringMoveDemo) return null;
  const set = (l: Look) => { try { localStorage.setItem('bringmove.preview.look', l); location.reload(); } catch { /* ohne Speicher kein Wechsel */ } };
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: '#17181C' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 5, flexGrow: 1, justifyContent: 'center' }}>
        {(Object.keys(LOOKS) as Look[]).map(l => (
          <Pressable key={l} onPress={() => set(l)} accessibilityRole="button" accessibilityLabel={`Design ${LOOKS[l]}`} aria-pressed={l === LOOK} style={{ minHeight: 44, paddingHorizontal: 7, justifyContent: 'center' }}>
            <T w="semibold" size={13} color={l === LOOK ? '#FFFFFF' : '#A7ABB5'} style={{ borderBottomWidth: 2, borderBottomColor: l === LOOK ? '#FF7A00' : 'transparent' }}>{LOOKS[l]}</T>
          </Pressable>))}
      </ScrollView>
    </View>
  );
}
