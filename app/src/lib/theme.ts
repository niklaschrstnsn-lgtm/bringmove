/* BringMove Design-Tokens – Blau- und Grautöne aus den Vorlagen des Eigentümers gemessen (23.12.2026), Orange als Akzent; Instrument Sans (Text) + Bricolage Grotesque (große Überschriften) */
const BASE = {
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
  fill: '#0346AE', // blaue Fläche mit weißer Schrift
  btn: '#0346AE', // Hauptknopf
  btnDark: '#02357F',
  onBtn: '#FFFFFF',
  edge: '#FFFFFF', // Rand um Zahlen und Profilbild
  sheet: '#FFFFFF', // Fenster von unten
  bar: '#FFFFFF', // Menüleiste unten
};

/*
 * Design-Beispiele (Wunsch Eigentümer 24.12.2026), nur in Demo und Entwicklung: Gerätespeicher bringmove.preview.look.
 * Der Aufbau der Seiten ist in allen gleich, es ändern sich nur Farben und Flächen.
 */
export const LOOKS = { blau: 'Jetzt', weiss: 'Schwarz-Weiß', schwarz: 'Schwarz', glas: 'Glas hell', nacht: 'Glas dunkel' } as const;
export type Look = keyof typeof LOOKS;
const allowed = () => !!(globalThis as any).BringMoveDemo || __DEV__;
export const LOOK: Look = (() => { try { const v = allowed() ? (globalThis as any).localStorage?.getItem('bringmove.preview.look') : null; return v && v in LOOKS ? v as Look : 'blau'; } catch { return 'blau'; } })();
export const DARK = LOOK === 'schwarz' || LOOK === 'nacht', GLASS = LOOK === 'glas' || LOOK === 'nacht';

const mono: Partial<typeof BASE> = { blue: '#000000', blueDark: '#333333', navy: '#000000', navySoft: '#333333', ink: '#111111', muted: '#5E5E5E', line: '#E8E8E8', field: '#D6D6D6', lineStrong: '#CFCFCF', soft: '#F3F3F3', soft2: '#F6F6F6', stepLine: '#CFCFCF',
  iconBlue: '#000000', iconNavy: '#000000', iconGrey: '#6B6B6B', grey: '#CFCFCF', greyText: '#6B6B6B', greyBg: '#F3F3F3', slate: '#545454', fill: '#000000', btn: '#000000', btnDark: '#333333', orangeBg: '#F3F3F3', orangeBg2: '#F6F6F6' };
const black: Partial<typeof BASE> = { blue: '#4C93FF', blueDark: '#3B7DE0', navy: '#FFFFFF', navySoft: '#D6D6D6', ink: '#F2F2F2', muted: '#A6A6A6', line: '#2A2A2A', field: '#3A3A3A', lineStrong: '#3A3A3A', soft: '#1C1C1E', soft2: '#161618', stepLine: '#3A3A3A',
  green: '#4CD07D', greenBg: '#12301D', greenBright: '#34C759', amberBg: '#33270D', amber: '#FFC043', orange: '#FF9A4D', orangeBg: '#1C1C1E', orangeBg2: '#1C1C1E', red: '#FF6961', iconBlue: '#FFFFFF', iconNavy: '#FFFFFF', iconGrey: '#9A9A9A', grey: '#3A3A3C', greyText: '#A0A0A0', greyBg: '#1C1C1E',
  disabled: '#6E6E73', starOff: '#48484A', white: '#000000', slate: '#A6A6A6', fill: '#2563D9', btn: '#FFFFFF', btnDark: '#D6D6D6', onBtn: '#000000', edge: '#000000', sheet: '#1C1C1E', bar: '#000000' };
const glass: Partial<typeof BASE> = { muted: '#46506B', greyText: '#4F5973', iconGrey: '#3D4966', line: 'rgba(20,40,90,0.10)', field: 'rgba(20,40,90,0.16)', lineStrong: 'rgba(255,255,255,0.85)', soft: 'rgba(255,255,255,0.45)', soft2: 'rgba(255,255,255,0.35)', greyBg: 'rgba(255,255,255,0.45)', orangeBg: 'rgba(255,236,220,0.66)', orangeBg2: 'rgba(255,236,220,0.5)', greenBg: 'rgba(214,245,224,0.75)',
  amberBg: 'rgba(253,239,212,0.75)', stepLine: '#A9C1EE', white: 'rgba(255,255,255,0.52)', btn: '#0A5BE0', btnDark: '#0346AE', sheet: 'rgba(246,249,255,0.86)', bar: 'rgba(255,255,255,0.62)' };
const night: Partial<typeof BASE> = { ...black, muted: '#B9C3DA', greyText: '#B4BED6', iconGrey: '#B4BED6', line: 'rgba(255,255,255,0.12)', field: 'rgba(255,255,255,0.22)', lineStrong: 'rgba(255,255,255,0.24)', soft: 'rgba(255,255,255,0.10)', soft2: 'rgba(255,255,255,0.07)', greyBg: 'rgba(255,255,255,0.10)', orangeBg: 'rgba(255,150,70,0.18)', orangeBg2: 'rgba(255,150,70,0.12)', greenBg: 'rgba(52,199,89,0.20)',
  blue: '#8DBBFF', white: 'rgba(255,255,255,0.10)', btn: '#2F7BF6', btnDark: '#1F63D3', onBtn: '#FFFFFF', edge: '#1B2747', amberBg: 'rgba(255,192,67,0.16)', sheet: 'rgba(24,34,64,0.90)', bar: 'rgba(28,40,76,0.72)', grey: 'rgba(255,255,255,0.18)' };
export const C: typeof BASE = { ...BASE, ...{ blau: {}, weiss: mono, schwarz: black, glas: glass, nacht: night }[LOOK] };
/** Hintergrund ganzer Seiten: bei Glas liegt darunter der Farbverlauf (Backdrop in Look.tsx) */
export const PAGE = GLASS ? 'transparent' : C.white;
/** Fläche über einem Foto: auch bei Glas deckend */
export const SOLID = LOOK === 'nacht' ? '#1B2747' : LOOK === 'glas' ? '#FFFFFF' : C.white;
/** Unschärfe hinter Glasflächen (nur Browser) */
export const BLUR: object = GLASS ? { backdropFilter: 'blur(22px) saturate(170%)' } : {};

export const F = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  extrabold: 'BricolageGrotesque_700Bold', // große Überschriften
  logo: 'Montserrat_700Bold', // nur Schriftzug BRINGMOVE (Logo)
};

// Ruhige Gestaltung (23.12.2026), Ecken etwas runder, aber nicht rund (24.12.2026, Wunsch Eigentümer); dünne Linien statt Schatten
export const R = GLASS ? { card: 20, field: 16, pill: 18, chip: 10 } : { card: 14, field: 12, pill: 12, chip: 8 };

export const shadow = {
  shadowColor: '#0B1F5B',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};
