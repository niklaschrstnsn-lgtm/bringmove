/*
 * „Nachdenken“ vor dem Vorschlag (regelbasiert, nachvollziehbar): Entfernungen, Zeit und Kosten abwägen und fragen,
 * bevor unnötig ein Fahrer losgeschickt wird – z. B. wenn der Laden oder der Verkäufer ganz in der Nähe der Kundin ist.
 * Liefert sichtbare Überlegungen und höchstens eine zusätzliche Rückfrage.
 */
import { SHOPS, distKm } from '../data/shops';
import { LISTINGS } from '../data/listings';
import { HANDOVER_DELIVER, HANDOVER_SELF, destFor, driversFor } from './proposals';
import type { Intent, Question, Slots } from './intents';

/** Bis zu dieser Entfernung von der Kundin schlagen wir Selbstabholung vor */
export const PICKUP_KM = 2;

/**
 * notes: sichtbare Überlegungen · ask: zusätzliche Rückfrage · first: Rückfrage vor den festen Fragen stellen
 * skip: feste Fragen, die sich dadurch erledigt haben · reword: andere Formulierung einer festen Frage
 */
export type Thinking = { notes: string[]; ask?: Question; first?: boolean; skip?: string[]; reword?: Record<string, string> };
const de = (n: number) => n.toLocaleString('de-DE');
const money = (n: number) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function think(intent: Intent, s: Slots): Thinking {
  const notes: string[] = [];
  if (intent.id === 'flowers') {
    const home = { x: 0, y: 0 }, dest = destFor('flowers');
    const shops = SHOPS.filter(x => x.type === 'florist').map(x => ({ x, toMe: distKm(x, home), toDest: distKm(x, dest) })).sort((a, b) => a.toMe - b.toMe);
    const near = shops[0];
    const closest = [...shops].sort((a, b) => a.toDest - b.toDest)[0];
    if (s.address && s.handover !== HANDOVER_SELF) notes.push(`${closest.x.name} liegt am nächsten an der Lieferadresse (${de(closest.toDest)} km).`);
    if (near && near.toMe <= PICKUP_KM) {
      const fee = driversFor(near.x, dest, 'S', s.slot)[0]?.q.price;
      notes.push(`${near.x.name} ist nur ${de(near.toMe)} km von dir entfernt${fee ? ` – selbst abholen würde ca. ${money(fee)} Lieferung sparen` : ''}.`);
      if (s.recipient) notes.push('Da die Blumen ein Geschenk sind, frage ich lieber, ob du sie selbst vorbeibringen möchtest, bevor ich einen Fahrer losschicke.');
      // Vor der Adresse fragen: Wer selbst abholt, braucht keine Lieferadresse und keinen Fahrer
      if (!s.handover) return { notes, first: true, ask: { key: 'handover', ask: `${near.x.name} ist nur ${de(near.toMe)} km von dir. Möchtest du den Strauß selbst abholen${s.recipient ? ' und vorbeibringen' : ''} – oder soll ihn ein Fahrer liefern?`, kind: 'choice', options: [HANDOVER_DELIVER, HANDOVER_SELF] } };
    }
    if (s.handover === HANDOVER_SELF) {
      notes.push(`Du holst selbst ab: kein Fahrer, keine Liefergebühr und keine Servicepauschale. Ich zeige dir nur Läden in deiner Nähe.`);
      if (s.budget) notes.push(`Budget ${s.budget.replace('.', ',')} € – das ist jetzt komplett für den Strauß da.`);
      return { notes, skip: ['address'], reword: { slot: 'Wann möchtest du den Strauß abholen?', card: 'Soll der Laden eine Grußkarte beilegen? Schreib einfach den Text.' } };
    }
    if (s.budget) notes.push(`Budget ${s.budget.replace('.', ',')} € – ich rechne Strauß, Lieferung und Servicepauschale zusammen.`);
    if (s.slot?.startsWith('Morgen')) notes.push('Heute ist kein Zeitfenster mehr frei, deshalb plane ich für morgen.');
    return { notes };
  }
  if (intent.id === 'buy_deliver') {
    const thing = !s.thing || s.thing === 'couch' ? 'sofa' : s.thing;
    const near = LISTINGS.filter(l => l.title.toLowerCase().includes(thing)).map(l => ({ l, km: distKm(l) })).sort((a, b) => a.km - b.km)[0];
    if (near) notes.push(`Das nächste passende Angebot ist ${de(near.km)} km entfernt (${near.l.district}).`);
    notes.push('Große Möbel brauchen einen Transporter – ein Auto oder Rad reicht nicht.');
    if (s.floor === '3. Stock ohne Aufzug') notes.push('3. Stock ohne Aufzug: Ich plane eine zweite Person zum Tragen ein.');
    return { notes };
  }
  if (intent.id === 'courier' && s.size === 'Passt in eine Tasche') notes.push('Für etwas so Kleines reicht ein Fahrer zu Fuß oder mit dem Rad – das ist günstiger als ein Auto.');
  return { notes };
}
