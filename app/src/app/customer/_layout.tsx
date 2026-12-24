import { Redirect, Stack, usePathname } from 'expo-router';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';

export default function CustomerLayout() {
  const { me } = useSession(), path = usePathname();
  // Laden-Konten haben ihren eigenen Bereich; nur das Bestätigen von E-Mail und Handynummer ist gemeinsam
  if (me?.shopAccount && path.startsWith('/customer') && path !== '/customer/verify') return <Redirect href={'/shop' as any} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.white } }} />;
}
