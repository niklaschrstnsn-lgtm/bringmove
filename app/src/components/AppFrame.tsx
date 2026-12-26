import { C, isDark } from '@/lib/theme';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, View } from 'react-native';
import { usePathname } from 'expo-router';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Rahmen um alle Seiten. In der Android-App reicht der Inhalt bis unter Tastatur und Handy-Tasten, das Handy schiebt ihn nicht mehr selbst hoch.
 *  Deshalb hier einmal für alle Seiten: Tastatur offen → die Seite wird kürzer; Handy-Tasten → heller Grund, damit kein Text durchscheint. */
export const AppFrame = Platform.OS === 'android' ? AndroidFrame : ({ children }: { children: ReactNode }) => <View style={{ flex: 1, backgroundColor: C.card }}>{children}</View>;

function AndroidFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets(), start = usePathname() === '/', [typing, setTyping] = useState(false);
  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), off = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { on.remove(); off.remove(); };
  }, []);
  return <View style={{ flex: 1, backgroundColor: C.card }}>
    {/* Über der Tastatur gibt es keine Handy-Tasten, der Abstand dafür fällt dann weg */}
    <SafeAreaInsetsContext.Provider value={typing ? { ...insets, bottom: 0 } : insets}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">{children}</KeyboardAvoidingView>
    </SafeAreaInsetsContext.Provider>
    {/* nur bei den drei Tasten (48 hoch), nicht beim schmalen Wischbalken; die Startseite ist dort dunkel */}
    {insets.bottom > 30 && !start && !typing && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom, backgroundColor: isDark() ? 'rgba(14,20,36,0.94)' : 'rgba(255,255,255,0.94)' }} />}
  </View>;
}
