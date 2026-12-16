/* Eigenes Wurzel-Layout des All-in-One-Prototyps (Routen-Ordner nur mit BRINGMOVE_PROTOTYPE_ROOT=1, demo/build-prototype.mjs).
 * Bewusst OHNE das Wurzel-Layout der regulären App: kein Anmeldemodul (SessionProvider), keine Nutzungsbedingungen-Sperre,
 * keine Update-Prüfung, kein Push, keine API. Nur Schriften (lokal aus dem Paket), Safe-Area und der Prototyp-Speicher.
 * Erlaubte Importe prüft e2e/tests/prototype/isolation.spec.ts. */
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { PROTOTYPE_ENABLED } from '@/prototype/config';
import { PrototypeProvider } from '@/prototype/store';

export default function PrototypeRoot() {
  const [fonts] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold, BricolageGrotesque_700Bold, Montserrat_700Bold });
  if (!PROTOTYPE_ENABLED) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text>Der Prototyp ist in diesem Build nicht eingeschaltet.</Text></View>;
  if (!fonts) return null;
  return (
    <SafeAreaProvider>
      <PrototypeProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F5F8FE' } }} />
      </PrototypeProvider>
    </SafeAreaProvider>
  );
}
