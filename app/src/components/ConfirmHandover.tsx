/* Bezahlt der Kunde direkt (backend/src/directpay.ts), fragt die Seite vor dem Bestätigen, ob das Geld da ist.
 * Abholung bzw. Übergabe bestätigen: Abholcode (6-stellig) bzw. Übergabe-Code (4-stellig, ältere Aufträge 6) + 2 Pflichtfotos.
 * Code, Fotos und Haken merkt sich das Handy (lib/handover.ts): Lädt die Seite neu, geht es dort weiter, wo man war. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Button, Chip, CodeInput, HeaderSub, Icon, IconFill, Info, LinkBtn, Screen, Sheet, T, Task, ErrorText, Photo } from './ui';
import { C } from '@/lib/theme';
import { useAction, pickAndUpload } from '@/lib/hooks';
import { ApiError, post, type Order } from '@/lib/api';
import { forgetHandover, loadHandover, saveHandover, type HandoverPhoto } from '@/lib/handover';
import { useHold } from '@/lib/hold';
import { ItemsChecklist } from './Items';
import { firstName, money } from '@/lib/format';

/** useShared: Kurier kommt vom Code im Chat, das Feld ist schon ausgefüllt */
export function ConfirmHandover({ o, kind, useShared }: { o: Order; kind: 'pickup' | 'delivery'; useShared?: boolean }) {
  const isPick = kind === 'pickup';
  const [code, setCode] = useState('');
  const [photos, setPhotos] = useState<(HandoverPhoto | null)[]>([null, null]);
  const { run, busy, error, setError } = useAction();
  const cam = useAction(), [taking, setTaking] = useState<number | null>(null); // eigene Meldung: Ein Fotofehler ist kein Codefehler
  useHold();
  const left = isPick ? o.pickupAttemptsLeft ?? 3 : o.deliveryAttemptsLeft ?? 3;
  const locked = left <= 0;
  const len = isPick ? 6 : o.deliveryCodeLength ?? 4;
  // Mehrere Gegenstände: jede Position abhaken (das Backend prüft es ebenfalls)
  const [checked, setChecked] = useState<string[]>([]);
  const allChecked = !o.items || o.items.list.every(i => checked.includes(i.id));
  const ok = code.length === len && photos.every(Boolean) && !locked && allChecked;
  const why = locked ? null : !allChecked ? 'Hake zuerst alle Teile ab.' : code.length !== len ? `Gib den ${len}-stelligen Code ein.` : !photos.every(Boolean) ? 'Mach noch beide Fotos.' : null;
  // Gemerkten Stand holen, danach jede Änderung merken. Gespeichert wird die Adresse auf dem Server, nicht das Bild selbst
  const [restored, setRestored] = useState(false), [lost, setLost] = useState(false), urls = useRef<Record<string, string | null>>({}), sent = useRef(false);
  useEffect(() => { void loadHandover(kind, o.id).then(h => {
    if (h) { setCode(h.code.slice(0, len)); setPhotos(h.photos); setChecked(h.checked); setLost(!!h.waiting && !h.photos.every(Boolean)); h.photos.forEach(p => { if (p) urls.current[p.id] = p.local; }); }
    if (useShared && kind === 'pickup' && o.sharedPickupCode) setCode(o.sharedPickupCode);
    setRestored(true);
  }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const keep = (waiting = false) => saveHandover(kind, o.id, { code, checked, photos: photos.map(p => p && { id: p.id, local: urls.current[p.id] ?? null }), waiting });
  useEffect(() => { if (restored && !sent.current) void keep(taking !== null); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, code, photos, checked, taking]);
  const take = async (i: number) => {
    if (taking !== null) return;
    setLost(false); setTaking(i); await keep(true);
    const up = await cam.run(() => pickAndUpload('camera'));
    if (up) { urls.current[up.id] = up.url && /^https?:/.test(up.url) ? up.url : null; setPhotos(p => p.map((x, k) => k === i ? { id: up.id, local: up.local } : x)); }
    setTaking(null);
  };
  // Direkte Zahlung, die bei diesem Schritt fällig ist
  const due = o.directPay?.due === kind && !o.directPay.paid ? o.directPay : null, [ask, setAsk] = useState(false);
  const submit = async (paid?: boolean) => {
    setAsk(false);
    let wrong = false; // nur ein falscher Code wird geleert, nicht bei schlechtem Netz
    const r = await run(() => post(`/orders/${o.id}/${isPick ? 'confirm-pickup' : 'confirm-delivery'}`, { code, photoIds: photos.map(p => p!.id), ...(o.items ? { checkedItems: checked } : {}), ...(paid ? { paid: true } : {}) }).catch(e => { wrong = e instanceof ApiError && ['wrong_code', 'code_locked'].includes(e.code); throw e; }),
      isPick ? { title: 'Abholung bestätigt', text: 'Die Lieferadresse ist jetzt freigegeben.' } : undefined);
    if (r) { sent.current = true; await forgetHandover(kind, o.id); router.replace(isPick ? '/driver/ride' : `/driver/complete/${o.id}`); } else if (wrong) setCode('');
  };
  const tile = (i: number, label: string) => (
    <Pressable onPress={() => take(i)} disabled={taking !== null} accessibilityRole="button" accessibilityLabel={`Foto ${label.replace('\n', ' ')}`} aria-busy={taking === i} style={{ flex: 1, minHeight: 180, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.card }}>
      {taking === i ? <><ActivityIndicator size="large" color={C.blue} style={{ height: 40 }} /><T w="semibold" color={C.navy}>Foto lädt …</T></>
        : photos[i] ? <>{photos[i]!.local ? <Photo source={{ uri: photos[i]!.local! }} style={{ width: '100%', height: 110, borderRadius: 16 }} /> : <View style={{ width: '100%', height: 110, alignItems: 'center', justifyContent: 'center' }}><T w="semibold" color={C.navy} center>Foto gespeichert</T></View>}<View style={{ position: 'absolute', top: 8, right: 8 }}><IconFill name="ok" size={26} color={C.green} /></View></>
        : <><Icon name="camera" size={40} color={C.blue} /><T w="semibold" color={C.navy}>Foto aufnehmen</T></>}
      <T w="medium" center>{label}</T>
    </Pressable>
  );
  return (
    <Screen header={<HeaderSub title={isPick ? 'Abholung bestätigen' : 'Übergabe bestätigen'} right={<Bell />} />}>
      <Chip label={isPick ? 'Am Abholort' : 'Am Lieferort'} tone="blue" dot big wide />
      {o.items && <>
        <T w="bold" size={21} color={C.navy}>{isPick ? `Alle ${o.items.pieces} Teile eingeladen?` : `Alle ${o.items.pieces} Teile übergeben?`}</T>
        <ItemsChecklist list={o.items.list} checked={checked} stage={kind} onToggle={id => setChecked(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]))} />
        <T size={13.5} color={C.muted}>Fehlt etwas oder passt es nicht? Tippe unten auf „Problem melden“ – bestätige erst, wenn alles stimmt.</T>
      </>}
      {due && <Info icon="alert">{`Lass dir zuerst ${money(due.amount)} geben (${due.methodText}). ${isPick ? 'Nimm die Ware erst danach mit.' : 'Gib den Code erst danach ein.'}`}</Info>}
      <T w="bold" size={21} color={C.navy}>{isPick ? 'Abholcode eingeben' : 'Übergabe-Code des Kunden eingeben'}</T>
      <CodeInput length={len} value={code} onChange={v => { setCode(v); setError(null); }} error={!!error} />
      {!!o.sharedPickupCode && isPick && !locked && code !== o.sharedPickupCode && <Task icon="chat" kicker={null} title={`${o.customer ? firstName(o.customer.name) : 'Der Kunde'} hat dir den Code geschickt`} text="Prüfe zuerst, ob du alles bekommen hast."><Button label="Code übernehmen" kind="outline" onPress={() => { setCode(o.sharedPickupCode!); setError(null); }} style={{ marginTop: 8 }} /></Task>}
      {isPick && useShared && !!o.sharedPickupCode && code === o.sharedPickupCode && <T size={14} color={C.muted}>Der Code aus dem Chat ist eingetragen. Bestätige erst, wenn du alles bekommen hast.</T>}
      <ErrorText>{locked ? 'Zu viele Fehlversuche. Bitte kontaktiere den Support.' : error}</ErrorText>
      <T w="bold" size={21} color={C.navy}>Pflichtfotos (2)</T>
      <View style={{ flexDirection: 'row', gap: 12 }}>{tile(0, 'Gegenstand\ngesamt')}{tile(1, 'Zustand / Details')}</View>
      <ErrorText>{cam.error ?? (lost ? 'Das letzte Foto ist nicht angekommen. Bitte nimm es noch einmal auf.' : null)}</ErrorText>
      <Info>Bitte nur den Gegenstand fotografieren – keine Personen, Hausnummern oder Kennzeichen.</Info>
      <Button label={isPick ? 'Abholung bestätigen' : 'Übergabe bestätigen'} why={why} disabled={!ok} loading={busy} onPress={() => (due ? setAsk(true) : void submit())} />
      <LinkBtn label={isPick ? 'Abholung nicht möglich?' : 'Übergabe nicht möglich?'} color={C.red} onPress={() => router.push(`/driver/issue/${o.id}`)} />
      <LinkBtn label="Problem melden" onPress={() => router.push({ pathname: '/problem', params: { order: o.id } })} />
      <Sheet visible={ask} onClose={() => setAsk(false)} title={`Hast du ${money(due?.amount ?? 0)} bekommen?`} actions={<>
        <Button label="Ja, Geld erhalten" loading={busy} onPress={() => void submit(true)} />
        <Button label="Noch nicht, trotzdem bestätigen" kind="outline" onPress={() => void submit()} />
        <Button label="Abbrechen" kind="link" onPress={() => setAsk(false)} /></>}>
        <T>Der Kunde bezahlt dich direkt. BringMove hat das Geld nicht und kann es dir später nicht auszahlen.</T>
      </Sheet>
    </Screen>
  );
}
