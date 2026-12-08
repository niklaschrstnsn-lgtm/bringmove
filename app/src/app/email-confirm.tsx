/* Ziel des Links aus der Bestätigungs-Mail: bestätigt die E-Mail-Adresse direkt in der App und führt weiter ins Profil */
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, View } from 'react-native';
import { Button, HeaderSub, IconFill, Screen, Soft, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { ApiError, post } from '@/lib/api';
import { queryClient, useSession } from '@/lib/session';

export default function EmailConfirm() {
  const { token: raw } = useLocalSearchParams<{ token?: string }>();
  const token = typeof raw === 'string' ? raw : '';
  const { token: session, me } = useSession();
  // Einmal pro Link prüfen (der Server akzeptiert den Link auch mehrfach)
  const q = useQuery({
    queryKey: ['email-confirm', token], enabled: !!token, retry: false, staleTime: Infinity,
    queryFn: async () => { const r = await post<{ ok: true; email: string }>('/auth/email/verify', { token }); void queryClient.invalidateQueries({ queryKey: ['me'] }); return r; },
  });
  const err = !token ? 'Dem Link fehlt ein Teil. Bitte öffne ihn direkt aus der E-Mail.' : q.error ? (q.error instanceof ApiError ? q.error.message : 'Keine Verbindung. Bitte versuche es gleich noch einmal.') : null;
  const profile = !session ? '/login' : me?.role === 'driver' ? '/driver/profile' : '/customer/profile';
  // Aus der App heraus geöffnet (Demo-Knopf): zurück, wo man war. Aus der Mail: ins Profil bzw. zur Anmeldung
  const inApp = router.canGoBack();
  const next = !session ? 'Jetzt anmelden' : inApp ? 'Weiter' : 'Weiter zu deinem Profil';
  const go = () => (session && inApp ? router.back() : router.replace(profile));
  return (
    <Screen header={<HeaderSub title="E-Mail bestätigen" />} footer={q.isPending && !err ? undefined : <Button label={next} onPress={go} />}>
      {q.isPending && !err
        ? <View style={{ paddingVertical: 60, alignItems: 'center', gap: 14 }}><ActivityIndicator color={C.blue} size="large" /><T color={C.muted}>Deine E-Mail-Adresse wird bestätigt …</T></View>
        : err
          ? <Soft style={{ alignItems: 'center', gap: 10 }}>
              <IconFill name="alert" size={48} color={C.red} />
              <T w="bold" size={20} color={C.navy} center>Das hat nicht geklappt</T>
              <T center>{err}</T>
              <T center size={14} color={C.muted}>Im Profil kannst du unter „E-Mail noch nicht bestätigt“ einen neuen Link anfordern.</T>
            </Soft>
          : <Soft style={{ alignItems: 'center', gap: 10 }}>
              <IconFill name="ok" size={52} color={C.green} />
              <T w="extrabold" size={22} color={C.navy} center>E-Mail-Adresse bestätigt</T>
              <T center>{q.data?.email} gehört jetzt sicher zu deinem BringMove-Konto. Wir schicken dir hierhin Buchungsbestätigungen und Belege.</T>
            </Soft>}
    </Screen>
  );
}
