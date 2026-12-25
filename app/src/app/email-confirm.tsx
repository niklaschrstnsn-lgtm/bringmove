/* Ziel des Links aus der Bestätigungs-Mail: bestätigt die E-Mail-Adresse direkt in der App und führt weiter in die App (bleibt auch mit ContactGate erreichbar) */
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, View } from 'react-native';
import { Button, HeaderSub, IconFill, Screen, Soft, T } from '@/components/ui';
import { CLASSIC as C } from '@/lib/theme';
import { Classic } from '@/lib/look';
import { ApiError, post } from '@/lib/api';
import { shopSite } from '@/lib/door';
import { homePath, queryClient, useSession } from '@/lib/session';

function EmailConfirmPage() {
  const { token: raw } = useLocalSearchParams<{ token?: string }>();
  const token = typeof raw === 'string' ? raw : '';
  const { token: session, me } = useSession();
  // Einmal pro Link prüfen (der Server akzeptiert den Link auch mehrfach)
  const q = useQuery({
    queryKey: ['email-confirm', token], enabled: !!token, retry: false, staleTime: Infinity,
    queryFn: async () => { const r = await post<{ ok: true; email: string }>('/auth/email/verify', { token }); void queryClient.invalidateQueries({ queryKey: ['me'] }); return r; },
  });
  const err = !token ? 'Dem Link fehlt ein Teil. Bitte öffne ihn direkt aus der E-Mail.' : q.error ? (q.error instanceof ApiError ? q.error.message : 'Keine Verbindung. Bitte versuche es gleich noch einmal.') : null;
  const home = !session ? '/login' : me ? homePath(me) : '/customer';
  // Aus der App heraus geöffnet (Demo-Knopf): zurück, wo man war. Aus der Mail: in die App bzw. zur Anmeldung
  const inApp = router.canGoBack();
  const next = !session ? 'Jetzt anmelden' : inApp || shopSite ? 'Weiter' : 'Weiter zur App';
  const go = () => (session && inApp ? router.back() : router.replace(home));
  return (
    <Screen header={<HeaderSub title="E-Mail bestätigen" />} footer={q.isPending && !err ? undefined : <Button label={next} onPress={go} />}>
      {q.isPending && !err
        ? <View style={{ paddingVertical: 60, alignItems: 'center', gap: 14 }}><ActivityIndicator color={C.blue} size="large" /><T color={C.muted}>Deine E-Mail-Adresse wird bestätigt …</T></View>
        : err
          ? <Soft style={{ alignItems: 'center', gap: 10 }}>
              <IconFill name="alert" size={48} color={C.red} />
              <T w="bold" size={20} color={C.navy} center>Das hat nicht geklappt</T>
              <T center>{err}</T>
              <T center size={14} color={C.muted}>Melde dich in der App an, dort kannst du einen neuen Link anfordern.</T>
            </Soft>
          : <Soft style={{ alignItems: 'center', gap: 10 }}>
              <IconFill name="ok" size={52} color={C.green} />
              <T w="extrabold" size={22} color={C.navy} center>E-Mail-Adresse bestätigt</T>
              <T center>{q.data?.email} gehört jetzt sicher zu deinem BringMove-Konto. {shopSite ? 'Jetzt kannst du deine Webseite gestalten.' : 'Wir schicken dir hierhin Buchungsbestätigungen und Belege.'}</T>
            </Soft>}
    </Screen>
  );
}

/** Behält die bisherige Gestaltung (lib/look.ts) */
export default function EmailConfirm() { return <Classic><EmailConfirmPage /></Classic>; }
