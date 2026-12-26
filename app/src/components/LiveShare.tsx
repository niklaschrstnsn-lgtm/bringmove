/* Live-Standort im Kurierbereich: freiwillig einschalten, sichtbarer Status, jederzeit beenden (backend/src/location.ts) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, ErrorText, Icon, LinkBtn, Sheet, T } from './ui';
import { C, line } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { askPermission, getSharing, openDeviceSettings, setSharing, useDeviceBlocked, useWeakSignal } from '@/lib/location';
import type { Order } from '@/lib/api';

export const LIVE_ON = 'Live-Standort aktiv für diesen Auftrag';
/** Grüner Statuspunkt mit Text – gleich für Kurier und Kunde */
export function LiveBadge({ text = LIVE_ON }: { text?: string }) {
  return <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.greenBright }} /><T w="bold" size={14.5} color={C.green} style={{ flex: 1 }}>{text}</T></View>;
}

/** Karte für den Kurier. `onlyActive`: nur zeigen, solange geteilt wird (Startseite) */
export function LiveShareCard({ o, onlyActive }: { o: Order; onlyActive?: boolean }) {
  const { me } = useSession();
  const { run, busy, error, setError } = useAction();
  const [open, setOpen] = useState(false);
  const info = useQuery({ queryKey: ['locationSharing'], queryFn: getSharing, enabled: open });
  const mine = me?.driver?.locationSharing, active = mine?.orderId === o.id ? mine : null;
  const blocked = useDeviceBlocked(!!active), weak = useWeakSignal();
  // Nur zwischen Abholung und Ankunft; bei einem gemeldeten Problem endet das Teilen
  if (o.status !== 'in_transit' || (o.issue && !o.issue.resolved) || (onlyActive && !active)) return null;
  const offline = !me?.driver?.online && !me?.employer;
  const share = async () => {
    setError(null);
    if (!await askPermission()) { setError('Dein Gerät gibt den Standort nicht frei. Du kannst ohne Live-Standort weiterliefern.'); return; }
    if (await run(() => setSharing(o.id, true, info.data?.consent.version), { title: 'Live-Standort geteilt', text: 'Er endet automatisch am Lieferort.' })) setOpen(false);
  };
  if (active) return (
    <Card padded style={{ gap: 8, borderColor: line('#BFE6CF') }}>
      <LiveBadge />
      <T size={14}>{active.precise ? 'Der Kunde sieht auf der Karte, in welcher Straße du bist.' : 'Der Kunde sieht ungefähr, wo du bist.'} Lass BringMove offen, sonst bleibt der Punkt stehen. Das Teilen endet automatisch, sobald du am Lieferort bist.</T>
      {blocked && <><T size={14} color={C.orange}>Dein Gerät gibt den Standort gerade nicht frei, der Kunde sieht nichts.</T><LinkBtn label="Einstellungen öffnen" size={14} onPress={openDeviceSettings} /></>}
      {!blocked && weak && <T size={14} color={C.orange}>Dein Gerät kennt deinen Standort gerade nur ungenau, deshalb senden wir ihn nicht. Schalte in den Einstellungen „Genauer Standort“ ein.</T>}
      <Button label="Teilen beenden" kind="outline" loading={busy} onPress={() => run(() => setSharing(o.id, false), { title: 'Live-Standort beendet', text: 'Deine Position wurde gelöscht.' })} />
    </Card>
  );
  return (
    <>
      <Card padded style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="pin" size={20} color={C.blue} /><T w="bold" size={16} color={C.navy} style={{ flex: 1 }}>Live-Standort ist aus</T></View>
        <T size={14}>{offline ? 'Du bist offline, deshalb teilt BringMove keinen Standort. Zum Teilen geh zuerst auf der Startseite online.' : 'Wenn du möchtest, sieht der Kunde, wann du ankommst. Das ist freiwillig und hat keinen Einfluss auf deine Aufträge.'}</T>
        {!offline && <Button label="Live-Standort teilen" kind="outline" onPress={() => { setError(null); setOpen(true); }} />}
      </Card>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Live-Standort teilen?" actions={<>
        <Button label="Für diesen Auftrag teilen" loading={busy} disabled={!info.data} onPress={share} /><Button label="Nicht teilen" kind="link" onPress={() => setOpen(false)} /></>}>
        <T>{info.data?.consent.text ?? 'Einen Moment …'}</T>
        <T size={13.5} color={C.muted}>Gespeichert wird nur die letzte Position, auf etwa 10 Meter gerundet. Nach dem Ende wird sie gelöscht.</T>
        <Pressable accessibilityRole="button" onPress={() => { setOpen(false); router.push('/driver/location'); }} hitSlop={8}><T w="semibold" size={14} color={C.blue}>Mehr zu Live-Standort & Datenschutz</T></Pressable>
        <ErrorText>{error}</ErrorText>
      </Sheet>
    </>
  );
}
