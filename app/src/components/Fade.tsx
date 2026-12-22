/*
 * Farbverlauf über einem Bild oder Video, damit Text und Knöpfe lesbar bleiben.
 * Bewusst CSS-Verlauf statt SVG mit id: Liegt dieselbe Seite noch einmal versteckt im Stapel (z. B. nach dem Abmelden),
 * findet der Browser die SVG-id dort und zeigt den Verlauf gar nicht an (Fehler vom 22.12.2026, Text auf dunklen Videos unlesbar).
 */
import { Platform, View, type ViewStyle } from 'react-native';

/** [Position 0–1, Farbe als „r,g,b“, Deckkraft 0–1] */
export type FadeStop = [number, string, number];
export const WHITE = '255,255,255';

export function Fade({ to, stops, style }: { to: 'bottom' | 'right'; stops: FadeStop[]; style?: ViewStyle }) {
  const css = `linear-gradient(to ${to}, ${stops.map(([at, rgb, a]) => `rgba(${rgb},${a}) ${Math.round(at * 100)}%`).join(', ')})`;
  const image = (Platform.OS === 'web' ? { backgroundImage: css } : { experimental_backgroundImage: css }) as ViewStyle;
  return <View pointerEvents="none" testID="fade" style={[{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }, style, image]} />;
}
