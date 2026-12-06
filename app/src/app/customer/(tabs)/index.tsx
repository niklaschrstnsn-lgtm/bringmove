/* Kunden-Start (angemeldet): eigene Startseite mit kompaktem Kopf – die Landingpage sehen nur Gäste */
import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { CustomerHome } from '@/components/CustomerHome';

export default function CustomerHomeTab() {
  const { token } = useSession();
  if (!token) return <Redirect href="/" />;
  return <CustomerHome />;
}
