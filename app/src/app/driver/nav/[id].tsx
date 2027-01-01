import { Linking, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, HeaderSub, Loading, MapSvg, Screen, Sheet, T } from '@/components/ui';
import { Logo } from '@/components/Start';
import { Icon } from '@/components/Icon';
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
  // Die Karte bekommt, was neben dem Blatt mit Stopp und Knöpfen übrig bleibt
  const tall = Math.max(340, Math.min(560, useWindowDimensions().height - 440));
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => get<{ navigation?: boolean }>('/meta'), staleTime: 3600_000 });
  const [guide, setGuide] = useState(false); const [voice, setVoice] = useState(true);
  const [menu, setMenu] = useState(false), [steps, setSteps] = useState(false), [banner, setBanner] = useState(0);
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
  const moving = !!(here && navi.route && navi.fix && t.data?.pickup);
  const left = here ? distText(Math.max(20, here.left)) : t.data?.remainingKm != null ? `${String(t.data.remainingKm).replace('.', ',')} km` : null;
  const mins = here ? here.minutes : t.data?.remainingMin ?? null;
  const round = { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line } as const;
  const tile = (icon: 'route' | 'clock', value: string, text: string) => <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: C.soft, paddingHorizontal: 14, paddingVertical: 12 }}>
    <Icon name={icon} size={28} color={C.blue} /><View style={{ flex: 1 }}><T w="bold" size={19} color={C.navy}>{value}</T><T size={14} color={C.muted}>{text}</T></View></View>;
  const header = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={round}><Icon name="left" size={26} /></Pressable>
    <View style={{ flex: 1, alignItems: 'center' }}><Logo height={36} /></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Mehr zur Fahrt" onPress={() => { setSteps(false); setMenu(true); }} style={round}><Icon name="more" size={24} strokeWidth={3} /></Pressable>
  </View>;
  return (
    <Screen header={header} padded={false} gap={0}>
      <View>
        {moving ? <LiveMap key="navi" pickup={t.data!.pickup!} drop={t.data!.drop} driver={navi.fix} heading={navi.fix!.heading ?? here!.bearing} route={navi.route!.line} target={navi.route!.target} height={tall} inset={banner} follow solid />
          : t.data?.pickup ? <LiveMap pickup={t.data.pickup} drop={t.data.drop} driver={t.data.driverPosition} heading={t.data.heading} route={t.data.route} target={t.data.target} height={360} />
          : <MapSvg progress={toDrop ? 0.55 : 0.3} seed={toDrop ? 11 : 5} height={360} />}
        {moving && <View onLayout={e => setBanner(Math.round(e.nativeEvent.layout.height) + 4)} style={{ position: 'absolute', left: 12, right: 12, top: 4 }}><NaviBanner route={navi.route!} here={here!} slow={slow} voice={voice} /></View>}
      </View>
      <View style={{ marginTop: -36, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 10 }}>
        <View style={{ alignSelf: 'center', width: 64, height: 5, borderRadius: 3, backgroundColor: C.line }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, backgroundColor: C.soft, paddingRight: 16 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="box" size={22} color="#fff" /></View>
            <T w="semibold" size={15} color={C.blue}>Aktueller Stopp</T></View>
          <View style={{ borderRadius: 18, backgroundColor: C.soft, paddingHorizontal: 14, paddingVertical: 7 }}><T w="semibold" size={15} color={C.navy}>{toDrop ? '2 von 2' : '1 von 2'}</T></View>
        </View>
        <T w="extrabold" size={27} color={C.navy}>{toDrop ? 'Lieferung' : 'Abholung'}</T>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: -6 }}><View style={{ paddingTop: 3 }}><Icon name="pin" size={24} color={C.navy} /></View>
          <View style={{ flex: 1 }}><T size={19} color={C.navy}>{a.street}</T><T size={16} color={C.muted}>{a.zip} {a.district}</T></View></View>
        {(left || mins != null) && <View style={{ flexDirection: 'row', gap: 12 }}>
          {left && tile('route', left, 'Entfernung')}
          {mins != null && tile('clock', `${mins} Min.`, !here && t.data?.etaSource === 'estimate' ? 'Ankunft (geschätzt)' : 'Ankunft')}
        </View>}
        {guide && !here && <T size={14} color={navi.error ? C.red : C.muted}>{navi.error ?? 'Route wird berechnet …'}</T>}
        {moving && <VoiceSwitch on={voice} onChange={setVoice} />}
        {away ? <Button label={o.mode === 'foot' ? 'Ich gehe los' : 'Ich fahre los'} loading={busy} onPress={() => { void go(); }} />
          : live && !guide && ['confirmed', 'in_transit'].includes(o.status) ? <Button label="Wegbeschreibung starten" onPress={begin} /> : null}
        {away && <T size={13} color={C.muted}>Der Kunde bekommt eine Nachricht, dass du auf dem Weg bist. Deinen Standort sieht er nicht.</T>}
        {live && !here && <T size={13} color={C.muted}>Für die Wegbeschreibung nutzt die App deinen Standort, solange diese Seite offen ist. Wir speichern ihn nicht. Stell das Handy vor der Fahrt ein.</T>}
        <Button label="In Karten-App öffnen" icon="expand" kind={away || live ? 'outline' : 'primary'} onPress={open} />
        {toDrop ? <SlideButton label="Am Lieferort angekommen" strong loading={busy} onConfirm={() => void arrive()} />
          : <ArrivePickup order={o} label="Am Abholort angekommen" strong onDone={() => router.replace(`/driver/pickup/${id}`)} />}
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 14 }}><LiveShareCard o={o} /></View>
      <Sheet visible={menu} onClose={() => setMenu(false)} title={steps ? 'Wegbeschreibung' : 'Zur Fahrt'} actions={<Button label="Schließen" kind="link" onPress={() => setMenu(false)} />}>
        {steps && here && navi.route ? <NaviSteps route={navi.route} next={here.next} /> : <>
          {here && <Button label="Ganze Wegbeschreibung anzeigen" kind="outline" onPress={() => setSteps(true)} />}
          <Button label="Auftrag ansehen" kind="outline" onPress={() => { setMenu(false); router.push(`/driver/job/${id}`); }} />
          <Button label="Hilfe" kind="outline" onPress={() => { setMenu(false); router.push('/help'); }} />
        </>}
      </Sheet>
    </Screen>
  );
}
