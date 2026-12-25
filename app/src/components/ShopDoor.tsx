/* Wächter am Eingang für Geschäfte (lib/door.ts): Solange die App für Kunden und Kuriere noch zu ist, geht es hier nur mit einem Geschäftskonto weiter.
 * Gäste landen auf der Anmeldung; wer sich mit einem Kunden- oder Kurierkonto anmeldet, erfährt, warum es nicht weitergeht. */
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, LinkBtn, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { doorPath, leaveToSite, rememberShop, shopDoor } from '@/lib/door';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export function ShopDoor() {
  const { token, me, logout } = useSession(), path = usePathname(), insets = useSafeAreaInsets();
  const shop = !!me?.shopAccount, guestOutside = shopDoor && !token && !doorPath(path);
  useEffect(() => { if (guestOutside) router.replace('/login'); }, [guestOutside]);
  useEffect(() => { if (shop) rememberShop(); }, [shop]);
  // Erst die neue Seite, dann abmelden: Sonst schickt der Wächter oben den Gast vorher zur Anmeldung
  const leave = (to: any) => { router.replace(to); void logout(); };
  if (!shopDoor || !token || !me || shop) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', zIndex: 50 }]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Logo height={34} />
        <T w="bold" size={22} color={C.navy} accessibilityRole="header">{me.role === 'driver' ? 'Für Kuriere startet BringMove bald' : 'Für Kunden startet BringMove bald'}</T>
        <T>{`Du bist mit ${me.email} angemeldet, das ist ${me.role === 'driver' ? 'ein Kurierkonto' : 'ein privates Konto'}. Im Moment ist nur der Bereich für Geschäfte offen. Dein Konto bleibt bestehen, zum Start kannst du es nutzen.`}</T>
        <T>Du hast ein Geschäft? Dann leg dafür ein eigenes Konto mit einer anderen E-Mail-Adresse an.</T>
        <Button label="Geschäft registrieren" icon="store" onPress={() => leave({ pathname: '/register', params: { role: 'shop' } })} />
        <Button label="Mit anderem Konto anmelden" kind="outline" onPress={() => leave('/login')} />
        <LinkBtn label="Zur Website" color={C.muted} onPress={leaveToSite} />
      </ScrollView>
    </View>
  );
}
