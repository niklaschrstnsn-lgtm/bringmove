/* Abholcode, den der Kunde selbst an den Verkäufer gibt (Verkäufer ohne Handynummer oder neuer Code vom Support).
 * Solange er nicht verschickt ist, steht er als nächste Aufgabe ganz oben im Auftrag und auf der Startseite.
 * „Verschickt“ merkt sich nur dieses Gerät; der Server weiß davon nichts. */
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, CodeShow, LinkBtn, T, Task, CopyBtn } from './ui';
import { C, easy } from '@/lib/theme';
import { storage, type Order } from '@/lib/api';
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
  return (o: Order) => !!sent && (o.status === 'confirmed' || o.status === 'at_pickup') && !!o.pickupCode && !!o.driver && o.pickup.codeVia === 'customer' && !sent.includes(mark(o));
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

/** Ansicht „Einfach & groß“: „die Person, bei der abgeholt wird“ statt „Verkäufer“; zu Hause nennt der Kunde den Code selbst */
function useEasyWords(o: Order) {
  const home = useSession().me?.homeAddress, own = !!home && o.pickup.street?.trim() === home.street.trim() && o.pickup.zip === home.zip, who = o.driver ? firstName(o.driver.name) : 'dem Kurier';
  if (!easy.on) return null;
  return own ? { own, title: 'Ihr Abholcode', text: `Nennen Sie ${who} diesen Code, wenn die Sachen bei Ihnen abgeholt werden.` }
    : { own, title: 'Abholcode weitergeben', text: `Geben Sie diesen Code der Person, bei der abgeholt wird. Sie nennt ihn ${who} bei der Übergabe.` };
}

const CopyCode = ({ code }: { code: string }) => { const { showToast } = useSession(); return <View style={{ alignItems: 'center' }}><CopyBtn text={code} label="Code kopieren" what="Abholcode" onFail={() => showToast({ title: 'Kopieren nicht möglich', text: `Dein Abholcode: ${code}` })} /></View>; };

/** Oben im Auftrag */
export function PickupCodeTask({ o }: { o: Order }) {
  const share = useShareCode(o), own = useEasyWords(o);
  if (own) return <Task icon="lock" title={own.title} text={own.text}><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{own.own ? <Button label="Verstanden" onPress={() => { void remember(o); }} /> : <><Button label="Code verschicken" onPress={share} /><LinkBtn label="Schon weitergegeben" onPress={() => { void remember(o); }} /></>}</Task>;
  return (
    <Task icon="send" title="Abholcode an den Verkäufer schicken" text={`Schick ihm den Code zum Beispiel im Kleinanzeigen-Chat. Er nennt ihn ${firstName(o.driver!.name)} bei der Übergabe.`}>
      <T w="semibold" size={14} color={C.navySoft} center style={{ marginTop: 6 }}>Abholcode für den Verkäufer</T>
      <CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />
      <Button label="Code an Verkäufer schicken" onPress={share} />
      <LinkBtn label="Schon verschickt" onPress={() => { void remember(o); }} />
    </Task>
  );
}
/** Auf der Startseite */
export function PickupCodeReminder({ o }: { o: Order }) {
  const own = useEasyWords(o);
  if (own) return <Task icon="lock" title={own.title} text={own.text}><Button label="Code ansehen" onPress={() => router.push(`/customer/order/${o.id}`)} style={{ marginTop: 8 }} /></Task>;
  return (
    <Task icon="send" title="Abholcode an den Verkäufer schicken" text={`Ohne den Code kann ${firstName(o.driver!.name)} „${o.title}“ nicht abholen.`}>
      <Button label="Code ansehen und schicken" onPress={() => router.push(`/customer/order/${o.id}`)} style={{ marginTop: 8 }} />
    </Task>
  );
}
/** Weiter unten im Auftrag: per SMS verschickt oder vom Kunden schon weitergegeben */
export function PickupCodeCard({ o }: { o: Order }) {
  const share = useShareCode(o), driver = firstName(o.driver!.name), own = useEasyWords(o);
  if (own) return <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholcode</T><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{o.pickup.codeVia === 'customer' ? <><T size={13.5}>{own.text}</T>{!own.own && <Button label="Code noch einmal verschicken" kind="outline" onPress={share} />}</>
    : <T size={13.5}>{`Per SMS an ${o.pickup.sellerName || 'die Person vor Ort'} gesendet. ${driver} braucht ihn bei der Abholung.`}</T>}</Card>;
  return (
    <Card padded style={{ gap: 4 }}><T w="bold" size={16} color={C.navy}>Abholcode für den Verkäufer</T><CodeShow code={o.pickupCode!} /><CopyCode code={o.pickupCode!} />{o.pickup.codeVia === 'customer'
      ? <><T size={13.5}>Der Verkäufer braucht diesen Code. Er nennt ihn {driver} bei der Übergabe.</T><Button label="Code noch einmal schicken" kind="outline" onPress={share} /></>
      : <T size={13} color={C.muted}>Per SMS an {o.pickup.sellerName || 'den Verkäufer'} gesendet. {driver} braucht ihn bei der Abholung.</T>}</Card>
  );
}
