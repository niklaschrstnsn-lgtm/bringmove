/* KI-Hilfe ein- und ausschalten (backend ai.ts). Der Text der Zustimmung kommt vom Server, damit Fassung und Wortlaut zusammenpassen.
 * Ausschalten geht immer, auch wenn die KI-Hilfe gerade nicht angeboten wird. Test: e2e/tests/app/ki-hilfe.spec.ts */
import { Redirect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, LinkBtn, Screen, StepTitle, T } from '@/components/ui';
import { LoadState } from '@/components/LoadState';
import { get, put, type Me } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { openLegal } from '@/lib/legal';
import { refreshAll, useSession } from '@/lib/session';

type Consent = { version: string; text: string[]; state: Me['ai'] };
export default function AiHelp() {
  const { me } = useSession(), { run, busy } = useAction();
  const q = useQuery({ queryKey: ['ai', 'consent'], queryFn: () => get<Consent>('/ai/consent'), enabled: !!me?.ai });
  if (!me) return <Redirect href="/" />;
  if (!me.ai) return <Redirect href="/customer" />;
  const { on, given, available } = me.ai;
  const save = (next: boolean) => run(async () => { const r = await put('/ai/consent', { on: next, version: q.data?.version }); await refreshAll(); return r; }, next ? { title: 'KI-Hilfe ist an' } : { title: 'KI-Hilfe ist aus', text: 'Es wird nichts mehr an die KI gesendet.' });
  return <Screen header={<HeaderSub title="KI-Hilfe" />} footer={!q.data ? undefined : on ? <Button label="KI-Hilfe ausschalten" kind="outline" loading={busy} onPress={() => void save(false)} />
    : available ? <Button label="KI-Hilfe einschalten" loading={busy} onPress={() => void save(true)} /> : <Button label="Zustimmung zurücknehmen" kind="outline" loading={busy} onPress={() => void save(false)} />}>
    <StepTitle t={on ? 'Die KI-Hilfe ist an' : 'Die KI-Hilfe ist aus'} s="Freiwillig. BringMove funktioniert ohne sie genauso." />
    {!available && given ? <T>Die KI-Hilfe wird gerade nicht angeboten. Deine Zustimmung kannst du trotzdem zurücknehmen.</T> : null}
    {!q.data ? <LoadState q={q} what="Text" /> : <Card padded style={{ gap: 10 }}>{q.data.text.map(t => <T key={t}>{t}</T>)}<T>Du kannst sie jederzeit hier im Profil ausschalten.</T></Card>}
    <LinkBtn label="Datenschutzerklärung lesen" onPress={() => openLegal('datenschutz')} />
  </Screen>;
}
