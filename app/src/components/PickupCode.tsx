/* Abholcode, den der Kunde selbst an den Verkäufer gibt (Verkäufer ohne Handynummer oder neuer Code vom Support).
 * Solange er nicht verschickt ist, steht er als nächste Aufgabe ganz oben im Auftrag und auf der Startseite.
 * „Verschickt“ merkt sich nur dieses Gerät; der Server weiß davon nichts. */
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, CodeShow, ErrorText, LinkBtn, Sheet, T, Task, CopyBtn } from './ui';
import { C, R, easy, isDark, line, paint } from '@/lib/theme';
import { Logo } from './Start';
import { Icon } from './Icon';
import { post, storage, type Order } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { queryClient, useSession } from '@/lib/session';
import { firstName } from '@/lib/format';

const KEY = 'bringmove.codesent', KEEP = 50;
const load = async (): Promise<string[]> => { try { const l = JSON.parse((await storage.get(KEY)) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
/** Nach einem neuen Code vom Support zählt „verschickt“ nicht mehr; gespeichert werden nur die letzten zwei Ziffern */
const mark = (o: Order) => `${o.id}:${o.pickupCode!.slice(-2)}`;
const remember = async (o: Order) => {
  const next = [...(await load()).filter(x => x !== mark(o)), mark(o)].slice(-KEEP);
  await storage.set(KEY, JSON.stringify(next));
  queryClient.setQueryData(['code-sent'], next);
};

/** Muss der Kunde den Code noch an den Verkäufer schicken? */
export function useCodeToSend() {
  const sent = useQuery({ queryKey: ['code-sent'], queryFn: load, staleTime: Infinity }).data;
  return (o: Order) => !!sent && (o.status === 'confirmed' || o.status === 'at_pickup') && !!o.pickupCode && !!o.driver && !o.pickupCodeSent && o.pickup.codeVia === 'customer' && !sent.includes(mark(o));
}

function useShareCode(o: Order) {
  const { showToast } = useSession();
  return async () => {
    const msg = easy.on ? `Guten Tag! ${o.driver ? firstName(o.driver.name) : 'Ein Kurier'} von BringMove holt „${o.title}“ ab (${o.window.label}). Bitte nennen Sie bei der Übergabe diesen Abholcode: ${o.pickupCode}` : `Hallo! ${o.driver ? firstName(o.driver.name) : 'Der Kurier'} von BringMove holt „${o.title}“ ab (${o.window.label}). Bitte nenne ihm bei der Übergabe diesen Abholcode: ${o.pickupCode}`;
    // Teilen-Menü, im Browser notfalls Zwischenablage
    try { const r = await Share.share({ message: msg }); if (r?.action !== Share.dismissedAction) await remember(o); } // im Browser kommt keine Rückgabe
    catch (e) {
      if ((e as Error)?.name === 'AbortError') return; // Teilen-Menü wieder geschlossen
      try { await (globalThis as any).navigator?.clipboard?.writeText(msg); showToast({ title: 'Nachricht kopiert', text: easy.on ? 'Sie können sie jetzt in eine Nachricht einfügen.' : 'Füge sie im Chat mit dem Verkäufer ein.' }); }
      catch { showToast({ title: 'Teilen nicht möglich', text: `Dein Abholcode: ${o.pickupCode}` }); }
    }
  };
}

/** Code dem Kurier in den Chat schicken (Wunsch Eigentümer 25.12.2026). Der Code bestätigt, dass er die Sachen bekommen hat – deshalb kurz nachfragen */
function SendToCourier({ o }: { o: Order }) {
  const [open, setOpen] = useState(false), { run, busy, error, setError } = useAction(), who = firstName(o.driver!.name);
  const chat = () => router.push(`/chat/${encodeURIComponent(`order:${o.id}`)}` as any);
  const send = async () => { if (await run(() => post(`/orders/${o.id}/share-pickup-code`), { title: 'Code geschickt', text: `${who} sieht ihn jetzt im Chat.` })) setOpen(false); };
  if (o.pickupCodeSent) return <><T size={14} color={C.navySoft}>{`${who} hat den Code im Chat bekommen.`}</T><LinkBtn label="Chat öffnen" onPress={chat} /></>;
  return <>
    <Button label={`Code an ${who} schicken`} kind="outline" onPress={() => { setError(null); setOpen(true); }} />
    <Sheet visible={open} onClose={() => setOpen(false)} title={`Code an ${who} schicken?`} actions={<><Button label="Ja, in den Chat schicken" loading={busy} onPress={() => void send()} /><Button label="Abbrechen" kind="link" onPress={() => setOpen(false)} /></>}>
      <T>{`Mit dem Code bestätigt ${who}, dass die Sachen übergeben wurden. ${o.status === 'at_pickup' ? 'Der Verkäufer muss ihn dann nicht mehr nennen.' : `Schick ihn am besten erst, wenn ${who} am Abholort ist.`}`}</T>
      <ErrorText>{error}</ErrorText>
    </Sheet>
  </>;
}

/** Ansicht „Einfach & groß“: „die Person, bei der abgeholt wird“ statt „Verkäufer“; zu Hause nennt der Kunde den Code selbst */
function useEasyWords(o: Order) {
  const home = useSession().me?.homeAddress, own = !!home && o.pickup.street?.trim() === home.street.trim() && o.pickup.zip === home.zip, who = o.driver ? firstName(o.driver.name) : 'dem Kurier';
  if (!easy.on) return null;
  return own ? { own, title: 'Ihr Abholcode', text: `Nennen Sie ${who} diesen Code, wenn die Sachen bei Ihnen abgeholt werden.` }
    : { own, title: 'Abholcode weitergeben', text: `Geben Sie diesen Code der Person, bei der abgeholt wird. Sie nennt ihn ${who} bei der Übergabe.` };
}

const CopyCode = ({ code }: { code: string }) => { const { showToast } = useSession(); return <View style={{ alignItems: 'center' }}><CopyBtn text={code} label="Code kopieren" what="Abholcode" onFail={() => showToast({ title: 'Kopieren nicht möglich', text: `Dein Abholcode: ${code}` })} /></View>; };

/** Knöpfe wie in der Vorlage: dunkelblau gefüllt bzw. weiß mit Rand, Symbol vor dem Text */
export const navyBg = () => isDark() ? C.fill : '#0F2152';
export function BigBtn({ label, icon, onPress, filled }: { label: string; icon: 'send' | 'copy' | 'check' | 'pencil'; onPress: () => void; filled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ minHeight: 54, borderRadius: R.field, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: pressed ? 0.85 : 1,
    backgroundColor: filled ? navyBg() : C.card, borderWidth: filled ? 0 : 1.5, borderColor: line('#C9D8F5') })}>
    <Icon name={icon} size={20} color={filled ? '#fff' : C.blue} /><T w="bold" size={16.5} color={filled ? '#fff' : C.blue}>{label}</T></Pressable>;
}
/** Grünes Kennzeichen „Auftrag aktiv“ (Vorlage des Eigentümers) */
export const ActivePill = ({ done }: { done?: boolean }) => <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.greenBg, borderRadius: 999, paddingVertical: 6, paddingLeft: 6, paddingRight: 12 }}>
  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color="#fff" strokeWidth={3} /></View>
  <T w="bold" size={13.5} color={C.green}>{done ? 'Erledigt' : 'Auftrag aktiv'}</T></View>;

/** Oben im Auftrag (Vorlage des Eigentümers 31.12.2026): Logo + „Auftrag aktiv“, Schloss, „Abholcode teilen“, Code in weißer Karte, Teilen und Kopieren */
export function PickupCodeTask({ o }: { o: Order }) {
  const share = useShareCode(o), own = useEasyWords(o), { showToast } = useSession(), [copied, setCopied] = useState(false);
  if (own) return <Task icon="lock" title={own.title} text={own.text}><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{own.own ? <Button label="Verstanden" onPress={() => { void remember(o); }} /> : <><Button label="Code verschicken" onPress={share} /><LinkBtn label="Schon weitergegeben" onPress={() => { void remember(o); }} /></>}</Task>;
  const copy = async () => { try { await (globalThis as any).navigator.clipboard.writeText(o.pickupCode!); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { showToast({ title: 'Kopieren nicht möglich', text: `Dein Abholcode: ${o.pickupCode}` }); } };
  return (
    <View accessibilityLabel="Deine nächste Aufgabe: Abholcode teilen" style={{ backgroundColor: C.soft, borderRadius: R.card, padding: 16, gap: 14, borderWidth: 1, borderColor: line('#DCE6FA'), overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: 120, height: 40, borderTopLeftRadius: R.card, borderTopWidth: 5, borderLeftWidth: 5, borderColor: C.accent }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><Logo height={26} /><ActivePill /></View>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: paint('#D6E4FF'), alignItems: 'center', justifyContent: 'center' }}><Icon name="lock" size={30} color={C.blue} /></View>
        <View style={{ flex: 1, gap: 2 }}><T size={14.5} w="semibold" color={C.navySoft}>Deine nächste Aufgabe</T><T w="extrabold" size={24} color={C.navy}>Abholcode teilen</T></View>
      </View>
      <T size={15} color={C.navySoft}>{`Schick den Code an den Verkäufer, zum Beispiel im Kleinanzeigen-Chat. Er nennt ihn ${firstName(o.driver!.name)} bei der Übergabe.`}</T>
      <View style={{ backgroundColor: C.card, borderRadius: R.field, paddingTop: 14, paddingBottom: 6, alignItems: 'center', borderWidth: 1, borderColor: line('#E3EAF8') }}>
        <T w="bold" size={13} color={C.navySoft} style={{ letterSpacing: 2 }}>DEIN ABHOLCODE</T>
        <CodeShow code={o.pickupCode!} />
      </View>
      <BigBtn filled icon="send" label="Abholcode teilen" onPress={() => void share()} />
      <BigBtn icon={copied ? 'check' : 'copy'} label={copied ? 'Kopiert' : 'Code kopieren'} onPress={() => void copy()} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}><Icon name="help" size={16} color={C.navySoft} /><T size={13.5} color={C.navySoft}>Du kannst den Code jederzeit erneut teilen.</T></View>
      <SendToCourier o={o} />
      <LinkBtn label="Schon verschickt" onPress={() => { void remember(o); }} />
    </View>
  );
}
/** Auf der Startseite */
export function PickupCodeReminder({ o }: { o: Order }) {
  const own = useEasyWords(o);
  if (own) return <Task icon="lock" title={own.title} text={own.text}><Button label="Code ansehen" onPress={() => router.push(`/customer/order/${o.id}`)} style={{ marginTop: 8 }} /></Task>;
  return (
    <Task icon="lock" title="Abholcode teilen" text={`Ohne den Code kann ${firstName(o.driver!.name)} „${o.title}“ nicht abholen.`}>
      <Button label="Code ansehen und schicken" onPress={() => router.push(`/customer/order/${o.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
}
/** Weiter unten im Auftrag: per SMS verschickt oder vom Kunden schon weitergegeben */
export function PickupCodeCard({ o }: { o: Order }) {
  const share = useShareCode(o), driver = firstName(o.driver!.name), own = useEasyWords(o);
  if (own) return <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholcode</T><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{o.pickup.codeVia === 'customer' ? <><T size={13.5}>{own.text}</T>{!own.own && <Button label="Code noch einmal verschicken" kind="outline" onPress={share} />}</>
    : <T size={13.5}>{`Per SMS an ${o.pickup.sellerName || 'die Person vor Ort'} gesendet. ${driver} braucht ihn bei der Abholung.`}</T>}{!own.own && <SendToCourier o={o} />}</Card>;
  return (
    <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholcode für den Verkäufer</T><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{o.pickup.codeVia === 'customer'
      ? <>{!o.pickupCodeSent && <T size={13.5}>Der Verkäufer braucht diesen Code. Er nennt ihn {driver} bei der Übergabe.</T>}<Button label="Code noch einmal an Verkäufer schicken" kind="outline" onPress={share} /></>
      : <T size={13} color={C.muted}>Per SMS an {o.pickup.sellerName || 'den Verkäufer'} gesendet. {driver} braucht ihn bei der Abholung.</T>}<SendToCourier o={o} /></Card>
  );
}
