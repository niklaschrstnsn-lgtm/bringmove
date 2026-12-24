/* Kunden-Start (angemeldet): eigene Startseite mit kompaktem Kopf – die Landingpage sehen nur Gäste */
import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { CustomerHome } from '@/components/CustomerHome';
import { EasyHome } from '@/components/EasyHome';
import { easy } from '@/lib/theme';

export default function CustomerHomeTab() {
  const { token } = useSession();
  if (!token) return <Redirect href="/" />;
  return easy.on ? <EasyHome /> : <CustomerHome />;
}
