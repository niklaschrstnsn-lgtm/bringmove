/* Kunden-Start: dieselbe Startseite, mit nächster Aufgabe und laufenden Aufträgen */
import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import { StartPage } from '@/components/StartPage';

export default function CustomerHome() {
  const { token } = useSession();
  if (!token) return <Redirect href="/" />;
  return <StartPage />;
}
