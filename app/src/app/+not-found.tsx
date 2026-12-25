/* Unbekannte Adresse in der App: eigene Seite statt der englischen Seite von Expo */
import { router } from 'expo-router';
import { Button, Empty, HeaderSub, Screen } from '@/components/ui';

export default function NotFound() {
  const home = () => router.replace('/');
  return <Screen header={<HeaderSub title="Seite nicht gefunden" onBack={home} />}>
    <Empty icon="search" title="Diese Seite gibt es nicht" text="Vielleicht ist der Link alt oder hat einen Tippfehler.">
      <Button label="Zur Startseite" onPress={home} style={{ alignSelf: 'stretch', marginTop: 10 }} />
    </Empty>
  </Screen>;
}
