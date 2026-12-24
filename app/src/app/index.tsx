import { Redirect } from 'expo-router';
import { homePath, useSession } from '@/lib/session';
import { Loading } from '@/components/ui';
import { StartPage } from '@/components/StartPage';

/** Einstieg: Gäste sehen die Startseite, angemeldete Kunden, Kuriere und Geschäfte ihren eigenen Bereich */
export default function Index() {
  const { token, me } = useSession();
  if (!token) return <StartPage />;
  if (!me) return <Loading />;
  return <Redirect href={homePath(me)} />;
}
