export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
export const money = (n: number | null | undefined) => (Number(n) || 0).toFixed(2).replace('.', ',') + ' €';
export const hm = (ts: number) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const dmy = (ts: number) => { const d = new Date(ts); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
export const isoToDmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
export function ago(ts: number) {
  const m = Math.max(0, Math.round((Date.now() - ts) / MIN));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  if (new Date(ts).toDateString() === new Date(Date.now() - DAY).toDateString()) return `Gestern, ${hm(ts)}`;
  return dmy(ts);
}
export const rating = (r: number | null | undefined) => (r ?? 0).toFixed(1).replace('.', ',');
export const short = (district: string) => district.replace('Darmstadt-', '');
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
export const PRICE_HINT: Record<string, [number, number]> = { S: [12, 18], M: [18, 26], L: [28, 40] };
export const SIZES: Record<string, string> = { S: 'Klein (z. B. Karton)', M: 'Mittel (z. B. Stuhl)', L: 'Groß (z. B. Waschmaschine)' };
export const CATEGORIES = ['Möbel', 'Elektrogeräte', 'Kartons & Kisten', 'Fahrrad & Sport', 'Sonstiges'];
export const SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00', '18:00–20:00'];
export const DISTRICTS: Record<string, string> = {
  '64283': 'Darmstadt-Mitte', '64285': 'Darmstadt-Bessungen', '64287': 'Darmstadt-Ost', '64289': 'Darmstadt-Kranichstein', '64291': 'Darmstadt-Arheilgen',
  '64293': 'Darmstadt-Nord', '64295': 'Darmstadt-West', '64297': 'Darmstadt-Eberstadt', '64347': 'Griesheim', '64319': 'Pfungstadt',
};
export function availableSlots(date: string) {
  const today = isoDate();
  if (date > today) return SLOTS;
  const h = new Date().getHours();
  return SLOTS.filter(s => parseInt(s.slice(6, 8), 10) - 1 > h);
}
export const firstName = (n: string) => n.split(' ')[0];
export const theItem = (title: string) => title === 'Grauer Sessel' ? 'grauen Sessel' : title;
