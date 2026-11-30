import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { Loading } from '@/components/ui';

/** Einstieg: Gäste und Kunden landen im Kundenbereich, Fahrer im Fahrerbereich */
export default function Index() {
  const { token, me } = useSession();
  if (!token) return <Redirect href="/customer" />;
  if (!me) return <Loading />;
  return <Redirect href={me.role === 'driver' ? '/driver' : '/customer'} />;
}
