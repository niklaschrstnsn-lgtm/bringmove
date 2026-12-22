/* Mehrere Gegenstände in einem Transport-Auftrag (Freigabe Eigentümer 22.12.2026)
 *
 * Eine Anfrage kann statt eines einzelnen Gegenstands eine Liste mit bis zu 10 Positionen haben
 * (Bezeichnung, Anzahl, Größe). Gespeichert wird sie in der eigenen Tabelle `order_items` – die Tabelle
 * `orders` bleibt unverändert. Daraus ergibt sich für den Auftrag:
 *   - Größe  = größte Position (damit Fahrzeug- und Transportart-Prüfung unverändert funktionieren)
 *   - Titel  = automatisch, z. B. „Sofa + 3 weitere“
 *   - Stückzahl für die Grenzen von Rad und Fuß (MODE_LIMITS.maxPieces in modes.ts)
 * Beim Abholen und bei der Übergabe hakt der Kurier jede Position ab. Fehlt etwas, meldet er ein Problem
 * („Abweichung von der Beschreibung“) – die Bestätigung geht erst, wenn alles abgehakt ist.
 * Aufträge ohne Liste (alle bisherigen) verhalten sich genau wie vorher.
 */
import { all, one, run, id, now, type Row } from './db.ts';
import { fail, SIZES, checkTitle } from './domain.ts';
import { assertNoContact } from './contact.ts';

export const MAX_ITEMS = 10, MAX_QTY = 20;
const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
export type ItemIn = { name: string; quantity: number; size: string };

/** Liste aus der Anfrage prüfen. Keine Liste → null: Auftrag wie bisher */
export function itemsFrom(raw: unknown): ItemIn[] | null {
  if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) return null;
  if (!Array.isArray(raw)) return fail(400, 'validation', 'Bitte prüfe die Liste der Gegenstände.');
  if (raw.length > MAX_ITEMS) fail(400, 'items_limit', `Höchstens ${MAX_ITEMS} verschiedene Gegenstände pro Auftrag.`);
  const list = raw.map((x: any, i: number) => {
    const name = String(x?.name ?? '').trim().replace(/\s+/g, ' ');
    if (name.length > 60) fail(400, 'validation', `Position ${i + 1}: Bitte höchstens 60 Zeichen.`);
    if (name.length < 3) fail(400, 'validation', `Position ${i + 1}: Bitte gib eine Bezeichnung ein.`);
    checkTitle(name); assertNoContact(name, 'der Bezeichnung');
    const quantity = x?.quantity === undefined || x?.quantity === '' ? 1 : Number(x.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) fail(400, 'validation', `Position ${i + 1}: Anzahl 1 bis ${MAX_QTY}.`);
    const size = String(x?.size ?? '');
    if (!SIZES.includes(size as any)) fail(400, 'validation', `Position ${i + 1}: Bitte wähle eine Größe.`);
    return { name, quantity, size };
  });
  return list;
}
/** Nur ein einzelnes Stück: Titel und Größe kommen aus der Liste, gespeichert wird aber keine Liste (Auftrag wie bisher) */
export const isMulti = (list: ItemIn[] | null): list is ItemIn[] => !!list && (list.length > 1 || list[0].quantity > 1);

export const piecesIn = (list: { quantity?: number }[] | Row[]) => (list as Row[]).reduce((s: number, x) => s + Number(x.quantity ?? 1), 0);
/** Größte Position bestimmt die Größe des Auftrags */
export const largestSize = (list: { size: string }[]) => list.reduce((m, x) => (RANK[x.size] > RANK[m] ? x.size : m), list[0].size);
/** „Sofa + 3 weitere“, „3 × Stuhl“ (max. 80 Zeichen wie der Titel) */
export function itemsTitle(list: ItemIn[]): string {
  const [first] = list, rest = piecesIn(list) - first.quantity;
  const head = first.quantity > 1 ? `${first.quantity} × ${first.name}` : first.name;
  return (rest > 0 ? `${head} + ${rest} weitere` : head).slice(0, 80);
}

/** Unverbindlicher Richtwert (orders.ts priceHintFor): jedes weitere Teil macht mehr Arbeit.
 *  Annahme, vom Eigentümer anpassbar: +2 € je weiteres sehr kleines/kleines Teil, +5 € je weiteres mittleres/großes, max. 40 € */
export function itemsHintEur(list: { quantity: number; size: string }[] | null): number {
  if (!list?.length) return 0;
  const largest = largestSize(list);
  let skipped = false, extra = 0;
  for (const x of list) for (let k = 0; k < x.quantity; k++) {
    if (!skipped && x.size === largest) { skipped = true; continue; } // das größte Teil steckt schon im Grundpreis
    extra += RANK[x.size] >= RANK.M ? 5 : 2;
  }
  return Math.min(40, extra);
}

export function saveItems(orderId: string, list: ItemIn[]) {
  list.forEach((x, i) => run('INSERT INTO order_items (id, order_id, position, name, quantity, size, created_at) VALUES (?,?,?,?,?,?,?)', id('oi'), orderId, i + 1, x.name, x.quantity, x.size, now()));
}
export const itemRows = (orderId: string) => all('SELECT * FROM order_items WHERE order_id = ? ORDER BY position', orderId);
/** Stückzahl eines gespeicherten Auftrags (ohne Liste: 1) */
export function piecesOf(orderId?: string | null): number {
  if (!orderId) return 1;
  const r = one('SELECT SUM(quantity) n FROM order_items WHERE order_id = ?', orderId);
  return r?.n ?? 1;
}

/** Für die Auftragsansicht: null ohne Liste */
export function itemsOut(o: Row) {
  const rows = itemRows(o.id);
  if (!rows.length) return null;
  return {
    pieces: piecesIn(rows),
    list: rows.map(r => ({ id: r.id, name: r.name, quantity: r.quantity, size: r.size, pickedUp: !!r.picked_up_at, delivered: !!r.delivered_at })),
  };
}

/** Abholung/Übergabe: Hat der Kurier jede Position abgehakt? (`checked` = Liste der Positions-IDs) */
export function requireChecked(orderId: string, checked: unknown, stage: 'pickup' | 'delivery') {
  const rows = itemRows(orderId);
  if (!rows.length) return null;
  const ids = new Set(Array.isArray(checked) ? checked.map(String) : []);
  const missing = rows.filter(r => !ids.has(r.id));
  if (missing.length) fail(400, 'items_unchecked', `Bitte hake alle ${piecesIn(rows)} Teile ab${stage === 'pickup' ? ', bevor du die Abholung bestätigst' : ', bevor du die Übergabe bestätigst'}. Fehlt etwas oder passt es nicht? Dann melde ein Problem.`);
  return rows;
}
export function markChecked(orderId: string, stage: 'pickup' | 'delivery') {
  run(`UPDATE order_items SET ${stage === 'pickup' ? 'picked_up_at' : 'delivered_at'} = ? WHERE order_id = ?`, now(), orderId);
}
