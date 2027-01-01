/** Anleitung für den Menüpunkt „Ganzer Bildschirm“ und die Karte auf der Startseite (InstallCard): Die Leisten des Browsers verschwinden nur, wenn BringMove vom Home-Bildschirm geöffnet wird. Nur im Handy-Browser zu sehen. */
import { Platform, View } from 'react-native';
import { Sheet, T, Button } from './ui';
import { C } from '@/lib/theme';
import { standalone } from '@/lib/webpush';

const ua = () => (Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.userAgent : '');
const iPhone = () => /iPhone|iPad|iPod/i.test(ua());
export const canGoFull = () => /iPhone|iPad|iPod|Android/i.test(ua()) && !standalone();

export function FullScreenSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const steps = iPhone()
    ? ['Tippe in Safari auf „Teilen“ (Quadrat mit Pfeil nach oben). Siehst du es nicht, halte die Adresse unten gedrückt oder öffne das Menü daneben.', 'Wähle „Zum Home-Bildschirm“ und dann „Hinzufügen“.', 'Öffne BringMove ab jetzt über das Symbol auf deinem Home-Bildschirm.']
    : ['Tippe im Browser oben rechts auf die drei Punkte.', 'Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.', 'Öffne BringMove ab jetzt über das Symbol auf deinem Startbildschirm.'];
  return <Sheet visible={visible} onClose={onClose} title="BringMove aufs Handy holen">
    <T color={C.muted}>Ohne die Leisten des Browsers, wie eine normale App. Das dauert nur einen Moment.</T>
    <View style={{ gap: 14 }}>{steps.map((s, i) => <View key={s} style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={14} color="#fff">{String(i + 1)}</T></View>
      <T size={15.5} style={{ flex: 1 }}>{s}</T></View>)}</View>
    <Button label="Verstanden" onPress={onClose} />
  </Sheet>;
}
