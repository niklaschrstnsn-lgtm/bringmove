/* Nur Demo und Klicktests (bringmove.preview.mollie = 1): ersetzt die Seiten von Mollie (Bezahlen, Konto einrichten, Angaben ergänzen).
 * Im Live-Betrieb gibt es diese Seite nicht – dort führt die App auf mollie.com. Es fließt kein Geld. */
import { router, useLocalSearchParams } from 'expo-router';
import { Button, HeaderSub, Info, Screen, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { get, isDemo, post } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { appPath } from '@/lib/mollie';

export default function DemoMollie() {
  const { u = '' } = useLocalSearchParams<{ u?: string }>();
  const { run, busy } = useAction();
  const [kind, rest = ''] = u.replace(/^demo-mollie:/, '').split(/:(.*)/s);
  const [ref, qs = ''] = rest.split('?');
  const state = new URLSearchParams(qs).get('state') ?? '';
  const header = <HeaderSub title="Mollie (Demo)" />;
  if (!isDemo()) return <Screen header={header}><Info>Diese Seite gibt es nur in der Demo.</Info></Screen>;
  const go = (redirect?: string | null) => { if (redirect) router.dismissTo(appPath(redirect) as any); else router.back(); };
  const pay = (status: 'paid' | 'canceled') => run(async () => go((await post<{ redirect: string | null }>('/demo/mollie/zahlung', { id: ref, status })).redirect));
  const account = (status: 'completed' | 'needs-data' | 'cancel') => run(async () => {
    if (status === 'cancel') return go((await get<{ redirect: string }>(`/mollie/oauth/callback?error=access_denied&state=${encodeURIComponent(state)}`)).redirect);
    const { code } = await post<{ code: string }>('/demo/mollie/konto', { id: ref, status });
    go((await get<{ redirect: string }>(`/mollie/oauth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)).redirect);
  });
  const details = () => run(async () => { await post('/demo/mollie/angaben', { org: ref }); await post('/driver/mollie/refresh'); router.back(); });
  return <Screen header={header}>
    <Info>So sieht es in der Demo aus. Im echten Betrieb öffnet sich hier die Seite von Mollie. Es fließt kein Geld.</Info>
    {kind === 'zahlung' && <>
      <T w="extrabold" size={26} color={C.navy}>Bezahlen</T>
      <Button label="Bezahlen (Demo)" loading={busy} onPress={() => pay('paid')} />
      <Button label="Zahlung abbrechen" kind="outline" onPress={() => pay('canceled')} />
    </>}
    {kind === 'konto' && <>
      <T w="extrabold" size={26} color={C.navy}>Konto bei Mollie einrichten</T>
      <Button label="Konto einrichten – Prüfung fertig" loading={busy} onPress={() => account('completed')} />
      <Button label="Konto einrichten – Angaben fehlen noch" kind="outline" onPress={() => account('needs-data')} />
      <Button label="Einrichtung abbrechen" kind="link" onPress={() => account('cancel')} />
    </>}
    {kind === 'angaben' && <>
      <T w="extrabold" size={26} color={C.navy}>Angaben ergänzen</T>
      <Button label="Angaben ergänzen – Prüfung fertig" loading={busy} onPress={details} />
    </>}
  </Screen>;
}
