import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { Loading } from '@/components/ui';
import { StartPage } from '@/components/StartPage';

/** Einstieg: Gäste sehen die Startseite, angemeldete Kunden den Kundenbereich, Fahrer den Fahrerbereich */
export default function Index() {
  const { token, me } = useSession();
  if (!token) return <StartPage />;
  if (!me) return <Loading />;
  return <Redirect href={me.role === 'driver' ? '/driver' : '/customer'} />;
}
