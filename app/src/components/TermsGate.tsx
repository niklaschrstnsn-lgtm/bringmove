/**
 * AGB-Zustimmung nachholen: Testkonten zum offiziellen Start und alle Konten bei einer neuen AGB-Fassung
 * (me.termsRequired, Backend terms.ts). Liegt über der ganzen App, bis zugestimmt oder abgemeldet wurde.
 */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Check, LinkBtn, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { openLegal } from '@/lib/legal';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export function TermsGate() {
  const { me, logout } = useSession();
  const [on, setOn] = useState(false);
  const { run, busy, error } = useAction();
  const insets = useSafeAreaInsets();
  if (!me?.termsRequired) return null;
  const accept = () => run(() => post('/me/terms', { accept: true }), { title: 'Danke! Viel Spaß mit BringMove.' });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', zIndex: 50 }]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, gap: 18, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Logo height={32} />
        <T w="bold" size={22} color={C.navy}>Unsere AGB</T>
        <T size={16}>Hallo {me.firstName}, für BringMove gelten jetzt unsere Allgemeinen Geschäftsbedingungen. Damit du weiter Transporte buchen, Aufträge annehmen und auf dem Marktplatz kaufen und verkaufen kannst, stimme ihnen bitte einmal zu.</T>
        <View style={{ gap: 4 }}>
          <LinkBtn icon="doc" label="AGB lesen" onPress={() => openLegal('agb')} />
          <LinkBtn icon="shield" label="Datenschutzerklärung lesen" onPress={() => openLegal('datenschutz')} />
        </View>
        <Check label="Ich habe die AGB gelesen und stimme ihnen zu." on={on} onPress={() => setOn(!on)} />
        {error && <T color={C.red}>{error}</T>}
        <Button label="Zustimmen und weiter" why="Setze zuerst den Haken." disabled={!on} loading={busy} onPress={accept} />
        <LinkBtn label="Abmelden" color={C.muted} onPress={() => void logout()} />
      </ScrollView>
    </View>
  );
}
