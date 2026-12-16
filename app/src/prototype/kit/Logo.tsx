/* Prototyp-Kit: BringMove-Logo (gleiche Bilddatei wie components/Start.tsx, ohne dessen Anmelde-Abhängigkeiten). */
import { Image } from 'react-native';

const LOGO = require('@/assets/images/brand/logo-full.png');
const LOGO_RATIO = 1423 / 269;

export function Logo({ height = 40 }: { height?: number }) {
  return <Image source={LOGO} style={{ height, width: height * LOGO_RATIO }} resizeMode="contain" accessibilityLabel="BringMove" />;
}
