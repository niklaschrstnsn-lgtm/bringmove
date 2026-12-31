import { Linking, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, HeaderSub, Loading, MapSvg, Screen, T } from '@/components/ui';
import { ArrivePickup } from '@/components/ArrivePickup';
import { LiveMap } from '@/components/LiveMap';
import { LiveShareCard } from '@/components/LiveShare';
import { C } from '@/lib/theme';
import { useAction, useOrder } from '@/lib/hooks';
import { get, post, type Track } from '@/lib/api';
import { SlideButton } from '@/components/Confirm';
import { NaviBanner, NaviSteps, VoiceSwitch } from '@/components/NaviPanel';
import { distText, speak, useNavi, whereOn } from '@/lib/navi';
import { isoDate } from '@/lib/format';
import { useState } from 'react';

/** Navigation: Wegbeschreibung in der App (wenn der Server Routen berechnen kann) oder in der Karten-App; danach „Ich bin da“.
 *  „Ich fahre los“ sagt dem Kunden Bescheid, ganz ohne Standort. */
export default function Nav() {
  const { id } = useLocalSearchParams<{ id: string }>(); const q = useOrder(id);
  const { run, busy } = useAction();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ navigation?: boolean }>('/meta'), staleTime: 3600_000 });
  const [guide, setGuide] = useState(false); const [voice, setVoice] = useState(true);
  const slow = !!q.data?.mode && q.data.mode !== 'car';
  const navi = useNavi(id, guide && !!q.data && ['confirmed', 'in_transit'].includes(q.data.status), slow);
  const t = useQuery({ queryKey: ['track', id], queryFn: () => get<Track>(`/orders/${id}/track`), refetchInterval: 5000 });
  if (!q.data) return <Screen header={<HeaderSub title="Navigation" />}><Loading /></Screen>;
  const o = q.data; const toDrop = o.status === 'in_transit'; const a = toDrop ? o.drop : o.pickup;
  const dest = encodeURIComponent(`${a.street}, ${a.zip} ${a.district ?? ''}`.trim());
  // Fahrrad und zu Fuß: Route für Rad/Fußweg statt fürs Auto
  const m = o.mode === 'foot' ? 'walk' : o.mode === 'bike' || o.mode === 'cargobike' ? 'bike' : 'car';
  const web = `https://www.google.com/maps/dir/?api=1&destination=${dest}${m === 'walk' ? '&travelmode=walking' : m === 'bike' ? '&travelmode=bicycling' : ''}`;
  const open = () => Linking.openURL(Platform.OS === 'ios' ? `maps://?daddr=${dest}${m === 'walk' ? '&dirflg=w' : m === 'bike' ? '&dirflg=b' : ''}` : Platform.OS === 'android' ? `google.navigation:q=${dest}${m === 'walk' ? '&mode=w' : m === 'bike' ? '&mode=b' : ''}` : web).catch(() => Linking.openURL(web));
  const arrive = async () => { if (await run(() => post(`/orders/${id}/arrive-dropoff`))) router.replace(`/driver/drop/${id}`); };
  const live = !!meta.data?.navigation, away = o.status === 'confirmed' && !o.times.setOff && (o.window.date <= isoDate() || !o.arriveFrom);
  const begin = () => { if (voice) speak('Wegbeschreibung startet.'); setGuide(true); };
  const go = async () => { if (live) begin(); await run(() => post(`/orders/${id}/set-off`), { title: 'Der Kunde sieht jetzt, dass du unterwegs bist.' }); };
  const here = navi.route && navi.fix ? whereOn(navi.route, navi.fix) : null;
  return (
    <Screen header={<HeaderSub title="Navigation" />} padded={false} gap={0}>
      {here && navi.route && <NaviBanner route={navi.route} here={here} slow={slow} voice={voice} />}
      {here && navi.route && navi.fix && t.data?.pickup ? <LiveMap key="navi" pickup={t.data.pickup} drop={t.data.drop} driver={navi.fix} heading={navi.fix.heading ?? here.bearing} route={navi.route.line} target={navi.route.target} height={380} follow solid />
        : t.data?.pickup ? <LiveMap pickup={t.data.pickup} drop={t.data.drop} driver={t.data.driverPosition} heading={t.data.heading} route={t.data.route} target={t.data.target} height={380} />
        : <MapSvg progress={toDrop ? 0.55 : 0.3} seed={toDrop ? 11 : 5} height={380} />}
      <View style={{ paddingHorizontal: 20, marginTop: -40 }}><Card padded style={{ gap: 8 }}>
        <T size={13} color={C.muted}>{toDrop ? 'Lieferung' : 'Abholung'}</T><T w="bold" size={18} color={C.navy}>{a.street}</T><T color={C.muted}>{a.zip} {a.district}</T>
        {here ? <T w="semibold" color={C.blue}>{`Noch ca. ${here.minutes} Min. · ${distText(Math.max(20, here.left))}`}</T>
          : t.data?.remainingMin != null ? <T w="semibold" color={C.blue}>ca. {t.data.remainingMin} Min.{t.data.remainingKm != null ? ` · ${String(t.data.remainingKm).replace('.', ',')} km` : ''}{t.data.etaSource === 'estimate' ? ' (geschätzt)' : ''}</T> : null}
        {guide && !here && <T size={14} color={navi.error ? C.red : C.muted}>{navi.error ?? 'Route wird berechnet …'}</T>}
        {here && navi.route && <><VoiceSwitch on={voice} onChange={setVoice} /><NaviSteps route={navi.route} next={here.next} /></>}
        {away ? <Button label={o.mode === 'foot' ? 'Ich gehe los' : 'Ich fahre los'} loading={busy} onPress={() => { void go(); }} />
          : live && !guide && ['confirmed', 'in_transit'].includes(o.status) ? <Button label="Wegbeschreibung starten" onPress={begin} /> : null}
        {away && <T size={13} color={C.muted}>Der Kunde bekommt eine Nachricht, dass du auf dem Weg bist. Deinen Standort sieht er nicht.</T>}
        {live && !here && <T size={13} color={C.muted}>Für die Wegbeschreibung nutzt die App deinen Standort, solange diese Seite offen ist. Wir speichern ihn nicht. Stell das Handy vor der Fahrt ein.</T>}
        <Button label="In Karten-App öffnen" kind={away || live ? 'outline' : 'primary'} onPress={open} />
        {toDrop ? <SlideButton label="Ich bin am Lieferort" loading={busy} onConfirm={() => void arrive()} /> : <ArrivePickup order={o} onDone={() => router.replace(`/driver/pickup/${id}`)} />}
      </Card></View>
      <View style={{ paddingHorizontal: 20, paddingTop: 14 }}><LiveShareCard o={o} /></View>
    </Screen>
  );
}
