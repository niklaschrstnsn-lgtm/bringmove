/* „Hilfe im Alltag“ (Ansicht „Einfach & groß“). Einkaufen, Garten und Haushalt gibt es noch nicht: Lebensmittel sind als Transport nicht erlaubt, Dienstleistungen kommen später. */
import { Redirect, router } from 'expo-router';
import { Button, Screen, T } from '@/components/ui';
import { EasyHead, PHOTO, PhotoRow, SoonList } from '@/components/Easy';
import { C, easy } from '@/lib/theme';
import { useSession } from '@/lib/session';

const ask = (art: 'abholung' | 'wunsch' | 'transport') => router.push(`/customer/anfrage?art=${art}`);
export default function Everyday() {
  const { token } = useSession();
  if (!token || !easy.on) return <Redirect href={token ? '/customer' : '/'} />;
  return <Screen gap={14} header={<EasyHead title="Hilfe im Alltag" onBack={() => router.navigate('/customer')} />} footer={<Button icon="handshake" label="Hilfe anfragen" onPress={() => ask('wunsch')} />}>
    <T size={17} color={C.navy}>Unterstützung, wenn Sie sie brauchen.</T>
    <PhotoRow title="Abholung" photo={PHOTO.abholung} onPress={() => ask('abholung')} />
    <PhotoRow title="Individuelle Wünsche" photo={PHOTO.wunsch} onPress={() => ask('wunsch')} />
    <PhotoRow title="Transport und Montage" photo={PHOTO.transport} onPress={() => ask('transport')} />
    <SoonList titles={['Einkäufe nach Liste', 'Gartenhilfe', 'Hilfe im Haushalt']} />
  </Screen>;
}
