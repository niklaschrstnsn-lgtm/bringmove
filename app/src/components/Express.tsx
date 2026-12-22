/* Sofort-Transport (backend/src/express.ts): Abholung und Lieferung in den nächsten 2 Stunden, 8–20 Uhr, 15 Minuten für Angebote */
const WINDOW_MIN = 120, OFFER_MIN = 15, FROM_H = 8, UNTIL_H = 20;
const berlin = (ts: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', ...o });
const hourOf = (ts: number) => Number(berlin(ts, { hour: 'numeric', hourCycle: 'h23' }).formatToParts(ts).find(p => p.type === 'hour')?.value);
const dayOf = (ts: number) => berlin(ts, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts);
const hm = (ts: number) => berlin(ts, { hour: '2-digit', minute: '2-digit' }).format(ts);

/** Ist ein Sofort-Transport gerade möglich? (Das 2-Stunden-Fenster muss bis 20 Uhr enden) */
export function expressOpenNow(ts = Date.now()): boolean {
  const end = ts + WINDOW_MIN * 60_000 - 60_000;
  return hourOf(ts) >= FROM_H && hourOf(end) < UNTIL_H && dayOf(end) === dayOf(ts);
}
export const expressUntil = (ts = Date.now()) => hm(ts + WINDOW_MIN * 60_000);
export const expressOffersUntil = (ts = Date.now()) => hm(ts + OFFER_MIN * 60_000);
export const EXPRESS_HINT = `Kuriere in der Nähe haben ${OFFER_MIN} Minuten Zeit für ein Angebot. Kommt keins, endet die Anfrage und du kannst ein Zeitfenster wählen. Möglich von ${FROM_H} bis ${UNTIL_H} Uhr.`;
