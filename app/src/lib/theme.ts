/* BringMove Design-Tokens – neues Logo (21.12.2026): Königsblau, Dunkelblau, Orange als Akzent; Instrument Sans (Text) + Bricolage Grotesque (große Überschriften) */
export const C = {
  blue: '#1353D4',
  blueDark: '#0E43B3',
  navy: '#0A1E5C',
  navySoft: '#26345E',
  ink: '#1B2443',
  muted: '#4F5B7D',
  line: '#E3E8F3',
  field: '#DFE5F1',
  lineStrong: '#CBD3E3', // Rand von Feldern und Umriss-Knöpfen
  soft: '#EDF2FE',
  soft2: '#F5F8FE',
  stepLine: '#BFD0F6',
  green: '#1C9A47',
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

// Ruhige Gestaltung (23.12.2026, Wunsch Eigentümer): kleine Rundungen, dünne Linien statt Schatten
export const R = { card: 10, field: 8, pill: 8, chip: 6 };

export const shadow = {
  shadowColor: '#0B1F5B',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};
