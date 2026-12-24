/* BringMove Design-Tokens – Blau- und Grautöne aus den Vorlagen des Eigentümers gemessen (23.12.2026), Orange als Akzent; Instrument Sans (Text) + Bricolage Grotesque (große Überschriften) */
export const C = {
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

export const F = {
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
  extrabold: 'BricolageGrotesque_700Bold', // große Überschriften
  logo: 'Montserrat_700Bold', // nur Schriftzug BRINGMOVE (Logo)
};

// Ruhige Gestaltung (23.12.2026), Ecken etwas runder, aber nicht rund (24.12.2026, Wunsch Eigentümer); dünne Linien statt Schatten
export const R = { card: 14, field: 12, pill: 12, chip: 8 };

export const shadow = {
  shadowColor: '#0B1F5B',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};
