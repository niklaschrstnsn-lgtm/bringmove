/* BringMove Design-Tokens – Blau- und Grautöne aus den Vorlagen des Eigentümers gemessen (23.12.2026), Orange als Akzent; Instrument Sans (Text) + Bricolage Grotesque (große Überschriften) */
const OLD = {
  page: '#FFFFFF', // Grund der Seiten
  blue: '#0346AE',
  blueDark: '#02357F',
  navy: '#08123F',
  navySoft: '#2B3553',
  ink: '#141C38',
  muted: '#535D78',
  line: '#E4E8EE',
  field: '#DFE3ED',
  lineStrong: '#D3DAE6', // Rand von Feldern und Umriss-Knöpfen
  soft: '#E6EFFD',
  soft2: '#F4F7FD',
  stepLine: '#BFD0F6',
  green: '#1C8A45',
  iconBlue: '#0452D2', // Icons des Eigentümers: Königsblau, Dunkelblau, Grau
  iconNavy: '#042E84',
  iconGrey: '#4B5B78',
  greenDot: '#3FA564', // Haken und Schild wie in den Vorlagen
  amberBg: '#FDEFD4',
  amber: '#E09612',
  greenBright: '#1FB24E',
  greenBg: '#E3F5E8',
  accent: '#FF7A00', // Orange der Logo-Nadel
  orange: '#D9661F',
  orangeBg: '#FDEEE3',
  orangeBg2: '#FDF3EC',
  red: '#D0342C',
  grey: '#C9CFDA',
  greyText: '#5D6780',
  greyBg: '#ECEFF4',
  disabled: '#A7AFC2',
  star: '#F5A623',
  starOff: '#D5DAE4',
  white: '#FFFFFF',
  slate: '#4B5D8A',
  card: '#FFFFFF', // Karten, Felder, Zeilen
  sheet: '#FFFFFF', // Fenster von unten (nie durchsichtig)
  float: '#FFFFFF', // Karte, die über ein Foto ragt
  pill: '#E9ECF6',
  // Flächen mit weißer Schrift darauf. Als Schrift und Symbol gelten blue, green, red, orange
  fill: '#0346AE', fillDark: '#02357F', /** Hauptknopf; leer = fill (Vorlagen des Eigentümers 31.12.2026: dunkelblau im Design Blau) */ cta: '', ctaDark: '', /** eigene Chat-Blase; leer = fill */ bubble: '', greenFill: '#1C8A45', redFill: '#D0342C', orangeFill: '#D9661F', deep: '#08123F', deepSoft: '#2B3553',
};
/** Gestaltung der Community für die ganze App (Wunsch Eigentümer, 25.12.2026): kräftiges Blau, helle Kanten, runde Karten.
 *  OLD ist nur noch die Grundlage der einfachen Ansicht. */
const NORMAL: typeof OLD = { ...OLD, blue: '#0A4AE8', blueDark: '#0839B8', iconBlue: '#0A4AE8', line: '#E3E8F2', lineStrong: '#D5DCEA', soft: '#E4ECFC', fill: '#0A4AE8', fillDark: '#0839B8', cta: '#0F2152', ctaDark: '#081538', bubble: '#3A8DF6' };
/** Ansicht „Einfach & groß“ (Vorlage des Eigentümers, 24.12.2026): cremefarbener Grund, Petrol, Grün, Mint */
const EASY: Partial<typeof OLD> = {
  page: '#FBF7F0', blue: '#0B4A5E', blueDark: '#07364A', navy: '#0C1F3F', navySoft: '#26364F', ink: '#14233D', muted: '#4A5768',
  line: '#E6DFD3', field: '#E4DDD1', lineStrong: '#CFC8BB', soft: '#DCEFE5', soft2: '#F3F8F3', stepLine: '#B9D8CB', green: '#0B7A55',
  iconBlue: '#0B7A55', iconNavy: '#0B4A5E', iconGrey: '#33435A', greyText: '#4F5B6B', slate: '#3A5A66',
  fill: '#0B4A5E', fillDark: '#07364A', greenFill: '#0B7A55', deep: '#0C1F3F', deepSoft: '#26364F',
};
/* ---------- Designs zum Auswählen (Wunsch Eigentümer, 26.12.2026): Blau ist der Standard ---------- */
export type Design = 'blau' | 'dunkel' | 'gruen' | 'glas';
export const DESIGNS: { value: Design; label: string; text: string }[] = [
  { value: 'blau', label: 'Blau', text: 'So kennst du BringMove' },
  { value: 'dunkel', label: 'Dunkel', text: 'Angenehm am Abend' },
  { value: 'gruen', label: 'Grün', text: 'Ruhig und natürlich' },
  { value: 'glas', label: 'Glas', text: 'Durchsichtig und farbig' },
];
export const isDesign = (v: unknown): v is Design => DESIGNS.some(d => d.value === v);
const DARK: typeof OLD = {
  ...NORMAL, cta: '', ctaDark: '', bubble: '', page: '#0E1424', card: '#1A2236', sheet: '#1A2236', float: '#1A2236', pill: '#263253',
  blue: '#86ABFF', blueDark: '#A9C3FF', fill: '#2F63E6', fillDark: '#2450C4', navy: '#F1F4FB', navySoft: '#D3DBEE', ink: '#E6EBF7', muted: '#A9B3C9', slate: '#A9B9DE',
  line: '#2B3550', field: '#33405F', lineStrong: '#3A4766', soft: '#22304F', soft2: '#1E2840', stepLine: '#3A4B78',
  green: '#5FD08A', greenDot: '#4DB877', greenBg: '#17382A', amber: '#F0B040', amberBg: '#3D3118', orange: '#FF9A5C', orangeFill: '#B9500F', orangeBg: '#3B2A1E', orangeBg2: '#2F241C',
  red: '#FF8A80', redFill: '#C93A31', grey: '#46526E', greyText: '#A9B3C9', greyBg: '#263049', disabled: '#76829F', starOff: '#3B465F',
  iconBlue: '#86ABFF', iconNavy: '#C9D8FF', iconGrey: '#A9B3C9', deep: '#26365F', deepSoft: '#33426B',
};
const GREEN: typeof OLD = {
  ...NORMAL, cta: '', ctaDark: '', bubble: '', page: '#F5FAF6', pill: '#E2EEE6', blue: '#0B7A55', blueDark: '#075C40', fill: '#0B7A55', fillDark: '#075C40', navy: '#10301F', navySoft: '#24452F', ink: '#163524', muted: '#4C6656', slate: '#3F6650',
  line: '#D9E8DD', field: '#D5E5DA', lineStrong: '#C3D8CA', soft: '#DFF0E6', soft2: '#EDF6F0', stepLine: '#B5D9C4', greyText: '#4F6858', greyBg: '#E6EFE9', grey: '#A3B8AB', disabled: '#8CA094',
  iconBlue: '#0B7A55', iconNavy: '#10502F', iconGrey: '#48614F', deep: '#123F2A', deepSoft: '#2A5A41',
};
/** Seitengrund ist ein Farbverlauf (GLASS_BG), alles darüber halb durchsichtig. Fenster und Schrift bleiben gut lesbar. */
const GLASS: typeof OLD = {
  ...NORMAL, cta: '', ctaDark: '', page: 'transparent', card: 'rgba(255,255,255,0.58)', sheet: '#F6F7FF', float: 'rgba(250,251,255,0.92)', pill: 'rgba(255,255,255,0.62)', soft: 'rgba(208,222,255,0.72)', soft2: 'rgba(255,255,255,0.5)',
  blue: '#0B43CC', fill: '#1E54E4', line: 'rgba(255,255,255,0.9)', field: 'rgba(255,255,255,0.95)', lineStrong: 'rgba(120,138,190,0.42)', muted: '#434D69', greyText: '#434D69', greyBg: 'rgba(255,255,255,0.6)',
  orangeBg: 'rgba(255,238,227,0.85)', greenBg: 'rgba(222,246,229,0.85)', amberBg: 'rgba(253,239,212,0.88)',
};
const GLASS_BG = 'radial-gradient(circle at 12% 6%, #A9C6FF 0%, rgba(169,198,255,0) 46%), radial-gradient(circle at 96% 30%, #DDBFFF 0%, rgba(221,191,255,0) 48%), radial-gradient(circle at 8% 72%, #A8EBDD 0%, rgba(168,235,221,0) 44%), radial-gradient(circle at 92% 98%, #FFD3B8 0%, rgba(255,211,184,0) 46%), linear-gradient(#EAF0FF, #EFEBFF)';
export const PALETTES: Record<Design, typeof OLD> = { blau: NORMAL, dunkel: DARK, gruen: GREEN, glas: GLASS };
/** Seitengrund eines Designs für die kleine Vorschau auf /design */
export const swatch = (d: Design): object => (d === 'glas' ? (typeof document !== 'undefined' ? { backgroundColor: '#EDEEFF', backgroundImage: GLASS_BG } : { backgroundColor: '#DDE2FF' }) : { backgroundColor: PALETTES[d].page });

export const C = { ...NORMAL };

export const F = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  extrabold: 'BricolageGrotesque_700Bold', // große Überschriften
  logo: 'Montserrat_700Bold', // nur Schriftzug BRINGMOVE (Logo)
};

const NORMAL_R = { card: 18, field: 14, pill: 16, chip: 10 }, EASY_R = { card: 18, field: 14, pill: 30, chip: 12 };
export const R = { ...NORMAL_R };

export const shadow = {
  shadowColor: '#0B1F5B',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

/** Einfache Ansicht an? Farben (C) und Rundungen (R) werden dafür an Ort und Stelle getauscht. Danach baut app/_layout.tsx die Seiten neu auf (lib/easy.ts). */
export const easy = { on: false };
/** Gewähltes Design (lib/design.ts). „Einfach & groß“ hat eigene Farben und geht vor. */
export const design: { name: Design } = { name: 'blau' };
export const look = () => (easy.on ? 'easy' : design.name);
export const isDark = () => look() === 'dunkel';
export const isGlass = () => look() === 'glas';
/** Undurchsichtiger Grund einer ganzen Seite. Seiten liegen im Browser übereinander, C.page kann durchsichtig sein (Glas). */
export const ground = (): object => (isGlass() ? { backgroundColor: '#EDEEFF', ...(webby ? { backgroundImage: GLASS_BG } : { experimental_backgroundImage: 'linear-gradient(to bottom, #C9DAFF 0%, #E6D9FF 45%, #D6F3EC 75%, #FFE6D8 100%)' }) } : { backgroundColor: C.page });
const webby = typeof document !== 'undefined';
const rebuild: (() => void)[] = [];
/** Für Vorlagen, die ihre Farben einmal beim Laden festhalten (StyleSheet in ui.tsx) */
export const onTheme = (fn: () => void) => { rebuild.push(fn); };
/** Vorlage auf Modulebene, die bei jedem Designwechsel neu gerechnet wird */
export function live<O extends object>(make: () => O): O { const o = { ...make() }; onTheme(() => { Object.assign(o, make()); }); return o; }
const listeners = new Set<() => void>();
/** Für useSyncExternalStore in lib/easy.ts */
export const watchEasy = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function refresh() {
  const on = easy.on;
  Object.assign(C, on ? { ...OLD, ...EASY } : PALETTES[design.name]);
  Object.assign(R, on ? EASY_R : NORMAL_R);
  rebuild.forEach(f => f());
  listeners.forEach(f => f());
}
export function applyEasy(on: boolean) { if (on !== easy.on) { easy.on = on; refresh(); } }
export function applyDesign(name: Design) { if (name !== design.name) { design.name = name; refresh(); } }

/* Einzelne feste Farben, die nur an einer Stelle vorkommen: In Blau und „Einfach & groß“ bleiben sie, wie sie sind, sonst rechnen paint/line/pen sie um. */
function hsl(hex: string) {
  const h = hex.slice(1), n = h.length === 3 ? [...h].map(x => x + x).join('') : h, [r, g, b] = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  return { l, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, h: d ? 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0 };
}
const bluish = (c: { h: number; s: number }) => c.s < 0.12 || (c.h > 195 && c.h < 262);
const plain = () => easy.on || design.name === 'blau';
const hexOf = (h: number, s: number, l: number) => `hsl(${Math.round(h)},${Math.round(s * 100)}%,${Math.round(l * 100)}%)`;
/** Fläche */
export function paint(hex: string): string {
  if (plain()) return hex;
  if (hex.startsWith('rgba(255,255,255')) return isDark() ? hex.replace('255,255,255', '26,34,54') : hex; // Schleier und runde Knöpfe auf Bildern
  if (hex[0] !== '#') return hex;
  const c = hsl(hex);
  if (c.l > 0.85) return bluish(c) ? (c.l > 0.955 ? C.soft2 : C.soft) : isDark() ? hexOf(c.h, Math.min(c.s, 0.4), 0.17) : hex;
  if (c.l > 0.72 && bluish(c)) return C.grey;
  return c.l > 0.35 && c.l < 0.72 && c.s > 0.6 && bluish(c) ? C.fill : hex;
}
/** Rand und Trennlinie */
export function line(hex: string): string { if (plain() || hex[0] !== '#') return hex; const c = hsl(hex); return bluish(c) && c.l > 0.55 && c.l < 0.68 ? C.disabled : bluish(c) && c.l > 0.6 ? (c.l > 0.88 ? C.line : C.lineStrong) : hex; }
/** Schrift und Symbol */
export function pen(hex: string): string {
  if (plain() || hex[0] !== '#') return hex;
  const c = hsl(hex);
  if (c.l > 0.86) return hex;
  if (!bluish(c)) return isDark() && c.l < 0.55 ? hexOf(c.h, c.s, 0.72) : hex;
  return c.s > 0.55 && c.l > 0.3 ? C.blue : c.l < 0.3 ? C.navy : C.muted;
}
/** Mehrfarbige Symbole des Eigentümers: Linien und helle Flächen passend zum Design */
export const inkArt = (svg: string) => (plain() || isGlass() ? svg : svg.replace(/(fill|stroke)="(#[0-9A-Fa-f]{3,6})"/g, (m, k: string, hex: string) => { const c = hsl(hex); return `${k}="${c.l > 0.97 ? (isDark() ? '#1A2236' : hex) : c.l > 0.85 && bluish(c) ? (isDark() ? '#33426B' : C.soft) : bluish(c) ? pen(hex) : hex}"`; }));

/** Auf dem Gerät gemerkt, damit die App schon beim Öffnen richtig aussieht; maßgeblich ist die Einstellung am Konto */
export const EASY_KEY = 'bringmove.easy';
try { if ((globalThis as any).localStorage?.getItem(EASY_KEY) === '1') applyEasy(true); } catch { /* kein Speicher */ }
