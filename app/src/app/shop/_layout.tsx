import { Redirect, Stack } from 'expo-router';
import { C } from '@/lib/theme';
import { Loading } from '@/components/ui';
import { useSession } from '@/lib/session';

/** Eigener Bereich für Geschäfte: nur mit Laden-Konto (backend/src/shopaccount.ts), alle anderen landen auf ihrer Startseite */
export default function ShopLayout() {
  const { token, me } = useSession();
  if (!token) return <Redirect href="/login" />;
  if (!me) return <Loading />;
  if (!me.shopAccount) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.white } }} />;
}
