/* Helfer & Handwerker: Kunden sehen drei Arbeiten zur Auswahl und ihre Anfragen, Helfer offene Anfragen aus ihrem Gebiet und eigene Termine */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Empty, HeaderSub, Info, Loading, Screen, SectionHeader, T } from '@/components/ui';
import { HomeRows, HomeTiles } from '@/components/HomeParts';
import { LoadState } from '@/components/LoadState';
import { JobCard, ServiceGate } from '@/components/ServiceParts';
import { C } from '@/lib/theme';
import { refreshAll, useSession } from '@/lib/session';
import { SERVICE_KINDS, kindOf, useMyJobs, useServiceMarket } from '@/lib/services';

function Customer() {
  const q = useMyJobs(), list = q.data ?? [], now = list.filter(j => ['open', 'booked'].includes(j.status)), old = list.filter(j => !['open', 'booked'].includes(j.status));
  return <Screen header={<HeaderSub title="Helfer & Handwerker" />} onRefresh={refreshAll}>
    <View style={{ gap: 4 }}><T w="bold" size={22} color={C.navy}>Wobei brauchst du Hilfe?</T><T color={C.muted}>Du beschreibst die Arbeit, Helfer aus deiner Nähe nennen dir einen festen Preis. Anfragen kostet nichts.</T></View>
    <HomeTiles items={SERVICE_KINDS.map(k => ({ icon: k.icon, label: k.label, name: `${k.label} anfragen`, onPress: () => router.push(`/helfer/neu?art=${k.value}` as any) }))} />
    <LoadState q={q} what="Anfragen" />
    {!!now.length && <><SectionHeader title="Meine Anfragen" />{now.map(j => <JobCard key={j.id} j={j} />)}</>}
    {!!old.length && <><SectionHeader title="Früher" />{old.slice(0, 20).map(j => <JobCard key={j.id} j={j} />)}</>}
    <Info>Strom, Gas und Wasser gehören in einen Fachbetrieb. Solche Arbeiten vermitteln wir nicht.</Info>
  </Screen>;
}

function Provider() {
  const q = useServiceMarket(), head = <HeaderSub title="Helfer & Handwerker" />;
  if (!q.data) return <Screen header={head}>{q.isError ? <LoadState q={q} what="Anfragen" /> : <Loading />}</Screen>;
  if (!q.data.ready && !q.data.mine.length) return <Screen header={head}><Empty icon="wrench" title="Auch als Helfer Geld verdienen" text="Bau Möbel auf, hilf beim Tragen oder im Garten. Du nennst deinen Preis selbst, und BringMove behält nichts davon."><Button label="Als Helfer eintragen" onPress={() => router.push('/helfer/profil' as any)} /></Empty></Screen>;
  return <Screen header={head} onRefresh={refreshAll}>
    {!!q.data.mine.length && <><SectionHeader title="Meine Termine und Angebote" />{q.data.mine.map(j => <JobCard key={j.id} j={j} />)}</>}
    <SectionHeader title="Neue Anfragen" />
    {q.data.open.map(j => <JobCard key={j.id} j={j} />)}
    {!q.data.open.length && <T color={C.muted}>{q.data.ready ? 'Gerade gibt es nichts Neues in deinem Gebiet. Wir melden uns, sobald jemand Hilfe sucht.' : 'Du bekommst gerade keine neuen Anfragen, weil dein Helfer-Profil ausgeschaltet ist.'}</T>}
    <HomeRows rows={[{ icon: 'user', label: 'Mein Helfer-Profil', text: `${SERVICE_KINDS.map(k => kindOf(k.value).label).join(', ')} ein- und ausschalten`, onPress: () => router.push('/helfer/profil' as any) }]} />
  </Screen>;
}

export default function Services() {
  const { me } = useSession();
  return <ServiceGate title="Helfer & Handwerker">{me?.role === 'driver' ? <Provider /> : <Customer />}</ServiceGate>;
}
