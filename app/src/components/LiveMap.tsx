/* Live-Karte mit OpenStreetMap-Kacheln – ohne Kartendienst-Schlüssel und ohne native Module (läuft auf Handy und im Web).
 * Zeigt Abholung, Ziel, gefahrene Strecke, optional die berechnete Route und den Fahrer mit Fahrtrichtung.
 * Hinweis: Die Nutzungsregeln von OpenStreetMap erlauben das für kleine Mengen; bei vielen Nutzern eigenen Kachelserver nutzen. */
import { useState } from 'react';
import { Image, Linking, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path, Polyline } from 'react-native-svg';
import { T } from './ui';
import { C } from '@/lib/theme';

type Pt = { lat: number; lng: number };
const TILE = 256;
const project = (p: Pt, z: number) => {
  const s = TILE * 2 ** z, r = (p.lat * Math.PI) / 180;
  return { x: ((p.lng + 180) / 360) * s, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s };
};

export function LiveMap({ pickup, drop, driver, heading, trail = [], route = [], target = 'drop', height = 360 }: {
  pickup: Pt; drop: Pt; driver?: Pt | null; heading?: number | null; trail?: [number, number][]; route?: [number, number][]; target?: 'pickup' | 'drop'; height?: number;
}) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const pts: Pt[] = [pickup, drop, ...(driver ? [driver] : []), ...route.map(([lat, lng]) => ({ lat, lng }))];
  // Größte Zoomstufe, bei der alle Punkte mit Rand sichtbar sind
  let z = 16;
  if (width) {
    for (; z > 11; z--) {
      const ps = pts.map(p => project(p, z));
      const w = Math.max(...ps.map(p => p.x)) - Math.min(...ps.map(p => p.x)), h = Math.max(...ps.map(p => p.y)) - Math.min(...ps.map(p => p.y));
      if (w < width - 80 && h < height - 110) break;
    }
  }
  const ps = pts.map(p => project(p, z));
  const cx = (Math.max(...ps.map(p => p.x)) + Math.min(...ps.map(p => p.x))) / 2;
  const cy = (Math.max(...ps.map(p => p.y)) + Math.min(...ps.map(p => p.y))) / 2 + 20; // etwas Platz für die Karte darunter
  const left = cx - width / 2, top = cy - height / 2;
  const at = (p: Pt) => { const q = project(p, z); return { x: q.x - left, y: q.y - top }; };
  const tiles: { x: number; y: number }[] = [];
  if (width) for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) tiles.push({ x: tx, y: ty });
  const line = (l: [number, number][]) => l.map(([lat, lng]) => { const q = at({ lat, lng }); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  const P = at(pickup), D = at(drop), V = driver ? at(driver) : null;
  return (
    <View onLayout={onLayout} style={{ height, backgroundColor: '#E8EEF7', overflow: 'hidden' }} accessible accessibilityLabel={driver ? 'Karte mit dem aktuellen Standort des Fahrers' : 'Karte mit Abhol- und Lieferort'}>
      {tiles.map(t => <Image key={`${z}-${t.x}-${t.y}`} source={{ uri: `https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png` }} style={{ position: 'absolute', left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }} />)}
      {!!width && <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
        {route.length > 1 && <Polyline points={line(route)} fill="none" stroke={C.blue} strokeOpacity={0.45} strokeWidth={5} strokeDasharray="2 9" strokeLinecap="round" />}
        {trail.length > 1 && <Polyline points={line(driver ? [...trail, [driver.lat, driver.lng]] : trail)} fill="none" stroke={C.blue} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />}
        {/* Abholung (grün) und Ziel (dunkelblau, Fahne) */}
        <Circle cx={P.x} cy={P.y} r={9} fill={C.green} stroke="#fff" strokeWidth={3} opacity={target === 'drop' ? 0.85 : 1} />
        <G x={D.x} y={D.y}><Circle r={12} fill={C.navy} stroke="#fff" strokeWidth={3} /><Path d="M-3 5 V-6 L5 -3 L-3 0" stroke="#fff" strokeWidth={2} fill="#fff" strokeLinejoin="round" /></G>
        {V && <G x={V.x} y={V.y}>
          <Circle r={22} fill={C.blue} opacity={0.15} />
          <Circle r={13} fill={C.blue} stroke="#fff" strokeWidth={3} />
          {heading != null && <Path d="M0 -9 L5 3 L0 0 L-5 3 Z" fill="#fff" transform={`rotate(${heading})`} />}
        </G>}
      </Svg>}
      <Pressable onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')} style={{ position: 'absolute', right: 0, top: 0, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderBottomLeftRadius: 6 }} accessibilityRole="link">
        <T size={10} color={C.muted}>© OpenStreetMap-Mitwirkende</T>
      </Pressable>
    </View>
  );
}
