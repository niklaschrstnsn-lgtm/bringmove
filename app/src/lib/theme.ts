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
};
/** Gestaltung der Community für die ganze App (Wunsch Eigentümer, 25.12.2026): kräftiges Blau, helle Kanten, runde Karten.
 *  OLD gilt weiter für Start, Anmeldung und Registrierung (CLASSIC, lib/look.ts) und als Grundlage der einfachen Ansicht. */
const NORMAL: typeof OLD = { ...OLD, blue: '#0A4AE8', blueDark: '#0839B8', iconBlue: '#0A4AE8', line: '#E3E8F2', lineStrong: '#D5DCEA', soft: '#E4ECFC' };
/** Ansicht „Einfach & groß“ (Vorlage des Eigentümers, 24.12.2026): cremefarbener Grund, Petrol, Grün, Mint */
const EASY: Partial<typeof OLD> = {
  page: '#FBF7F0', blue: '#0B4A5E', blueDark: '#07364A', navy: '#0C1F3F', navySoft: '#26364F', ink: '#14233D', muted: '#4A5768',
  line: '#E6DFD3', field: '#E4DDD1', lineStrong: '#CFC8BB', soft: '#DCEFE5', soft2: '#F3F8F3', stepLine: '#B9D8CB', green: '#0B7A55',
  iconBlue: '#0B7A55', iconNavy: '#0B4A5E', iconGrey: '#33435A', greyText: '#4F5B6B', slate: '#3A5A66',
};
export const C = { ...NORMAL };
export const CLASSIC = { ...OLD };

export const F = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  extrabold: 'BricolageGrotesque_700Bold', // große Überschriften
  logo: 'Montserrat_700Bold', // nur Schriftzug BRINGMOVE (Logo)
};

const OLD_R = { card: 10, field: 8, pill: 8, chip: 6 }, NORMAL_R = { card: 18, field: 14, pill: 16, chip: 10 }, EASY_R = { card: 18, field: 14, pill: 30, chip: 12 };
export const R = { ...NORMAL_R };
export const CLASSIC_R = { ...OLD_R };

export const shadow = {
  shadowColor: '#0B1F5B',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

/** Einfache Ansicht an? Farben (C) und Rundungen (R) werden dafür an Ort und Stelle getauscht. Danach baut app/_layout.tsx die Seiten neu auf (lib/easy.ts). */
export const easy = { on: false };
const rebuild: (() => void)[] = [];
/** Für Vorlagen, die ihre Farben einmal beim Laden festhalten (StyleSheet in ui.tsx) */
export const onTheme = (fn: () => void) => { rebuild.push(fn); };
const listeners = new Set<() => void>();
/** Für useSyncExternalStore in lib/easy.ts */
export const watchEasy = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function applyEasy(on: boolean) {
  if (on === easy.on) return;
  easy.on = on;
  Object.assign(C, on ? { ...OLD, ...EASY } : NORMAL); Object.assign(CLASSIC, OLD, on ? EASY : {});
  Object.assign(R, on ? EASY_R : NORMAL_R); Object.assign(CLASSIC_R, on ? EASY_R : OLD_R);
  rebuild.forEach(f => f());
  listeners.forEach(f => f());
}
/** Auf dem Gerät gemerkt, damit die App schon beim Öffnen richtig aussieht; maßgeblich ist die Einstellung am Konto */
export const EASY_KEY = 'bringmove.easy';
try { if ((globalThis as any).localStorage?.getItem(EASY_KEY) === '1') applyEasy(true); } catch { /* kein Speicher */ }
