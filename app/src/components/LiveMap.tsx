/* Live-Karte mit OpenStreetMap-Kacheln – ohne Kartendienst-Schlüssel und ohne native Module (läuft auf Handy und im Web).
 * Zeigt Abholung, Ziel, optional die berechnete Route und den Kurier mit Fahrtrichtung; Zoom, Verschieben, dem Kurier folgen.
 * Hinweis: Die Nutzungsregeln von OpenStreetMap erlauben das für kleine Mengen; bei vielen Nutzern eigenen Kachelserver nutzen. */
import { useState } from 'react';
import { Image, Linking, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path, Polyline } from 'react-native-svg';
import { T } from './ui';
import { C } from '@/lib/theme';

type Pt = { lat: number; lng: number };
const TILE = 256;
/** Die Vorführ-App hat kein Netz und zeichnet ihre Karte selbst (demo/vorfuehr-karte.js) */
export const tileUrl = (z: number, x: number, y: number, heading = 0): string => (globalThis as any).__BM_TILE?.(z, x, y, heading) ?? `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const project = (p: Pt, z: number) => {
  const s = TILE * 2 ** z, r = (p.lat * Math.PI) / 180;
  return { x: ((p.lng + 180) / 360) * s, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s };
};

/** Straßennamen sind auf den Kartenbildern ab Stufe 16 gut lesbar */
const STREET = 16, MIN = 9, MAX = 18;
/** Kartenmitte unabhängig von der Zoomstufe (0–1) */
type Mid = { x: number; y: number };

/** `follow`: startet nah am Kurier und wandert mit; sonst (und ohne Kurier) die ganze Strecke */
export function LiveMap({ pickup, drop, driver, heading, route = [], target = 'drop', height = 360, follow = false, solid = false, inset = 0, calm = false, focus, pill, car = false }: {
  pickup: Pt; drop: Pt; driver?: Pt | null; heading?: number | null; route?: [number, number][]; target?: 'pickup' | 'drop'; height?: number; follow?: boolean; /** Wegbeschreibung: durchgezogene, kräftige Linie */ solid?: boolean; /** so viel verdeckt ein Hinweis oben: Knöpfe und Quellenangabe rutschen darunter */ inset?: number;
  /** ruhige, graue Karte hinter einem Blatt (Kundensicht) */ calm?: boolean; /** ohne Kurierposition nur diesen Ort zeigen */ focus?: 'pickup' | 'drop'; /** Schild am Ziel, z. B. „Lieferort“ */ pill?: string; /** Kurier als Auto von oben statt als Pfeil */ car?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const [mode, setMode] = useState<'follow' | 'all' | 'free'>(follow ? 'follow' : 'all');
  // Vorführ-App: Bei der Wegbeschreibung dreht sich die Karte in Fahrtrichtung (nur dort, siehe demo/vorfuehr-karte.js)
  const navi = solid && follow && !!(globalThis as any).__BM_TILE, home = navi ? STREET + 1 : STREET;
  const [turn, setTurn] = useState(0); // läuft weiter über 360°, damit die Karte nie den langen Weg dreht
  const swing = navi && heading != null ? ((heading - turn) % 360 + 540) % 360 - 180 : 0;
  if (Math.abs(swing) > 1) setTurn(turn + swing);
  const [near, setNear] = useState(home); // Zoomstufe beim Folgen und beim freien Verschieben
  const [mid, setMid] = useState<Mid>({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x0: number; y0: number; dx: number; dy: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const view = mode === 'follow' && !driver ? 'all' : mode;
  const spot = focus && !driver ? (focus === 'pickup' ? pickup : drop) : null;
  const pts: Pt[] = spot ? [spot] : [pickup, drop, ...(driver ? [driver] : []), ...route.map(([lat, lng]) => ({ lat, lng }))];
  // Ganze Strecke: größte Zoomstufe, bei der alle Punkte mit Rand sichtbar sind
  let fit = STREET;
  if (width && view === 'all') {
    for (; fit > MIN; fit--) {
      const ps = pts.map(p => project(p, fit));
      const w = Math.max(...ps.map(p => p.x)) - Math.min(...ps.map(p => p.x)), h = Math.max(...ps.map(p => p.y)) - Math.min(...ps.map(p => p.y));
      if (w < width - 80 && h < height - 110 - (calm ? inset : 0)) break;
    }
  }
  const z = view === 'all' ? fit : near, size = TILE * 2 ** z;
  const center = () => {
    if (view === 'free') return { x: mid.x * size, y: mid.y * size };
    const ps = view === 'follow' ? [project(driver!, z)] : pts.map(p => project(p, z));
    // Unter einem Hinweis oben rückt die eigene Position in die Mitte des freien Teils (bei gedrehter Karte macht das die Drehung selbst)
    const below = (view === 'follow' && !navi) || calm ? inset / 2 : 0;
    return { x: (Math.max(...ps.map(p => p.x)) + Math.min(...ps.map(p => p.x))) / 2, y: (Math.max(...ps.map(p => p.y)) + Math.min(...ps.map(p => p.y))) / 2 + 20 - below }; // etwas Platz für die Karte darunter
  };
  const c = center(), cx = c.x - (drag?.dx ?? 0), cy = c.y - (drag?.dy ?? 0);
  const turned = navi && view === 'follow';
  const left = cx - width / 2, top = cy - height / 2;
  // Gedreht braucht es Kacheln über den Rand hinaus
  const more = turned ? Math.round(Math.max(width, height) * 0.8) : 0;
  const at = (p: Pt) => { const q = project(p, z); return { x: q.x - left, y: q.y - top }; };
  const tiles: { x: number; y: number }[] = [];
  if (width) for (let tx = Math.floor((left - more) / TILE); tx <= Math.floor((left + width + more) / TILE); tx++) for (let ty = Math.floor((top - more) / TILE); ty <= Math.floor((top + height + more) / TILE); ty++) tiles.push({ x: tx, y: ty });
  const line = (l: [number, number][]) => l.map(([lat, lng]) => { const q = at({ lat, lng }); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  const P = at(pickup), D = at(drop), V = driver ? at(driver) : null;
  const zoom = (by: number) => {
    const n = Math.max(MIN, Math.min(MAX, z + by));
    if (view !== 'follow') { setMid({ x: cx / size, y: cy / size }); setMode('free'); }
    setNear(n);
  };
  const endDrag = () => { if (drag && Math.hypot(drag.dx, drag.dy) > 4) { setMid({ x: cx / size, y: cy / size }); setNear(z); setMode('free'); } setDrag(null); };
  return (
    <View onLayout={onLayout} style={{ height, backgroundColor: '#E8EEF7', overflow: 'hidden' }}>
      <View accessible accessibilityLabel={driver ? 'Karte mit dem aktuellen Standort des Kuriers' : 'Karte mit Abhol- und Lieferort'}
        style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object)]}
        onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={e => setDrag({ x0: e.nativeEvent.pageX, y0: e.nativeEvent.pageY, dx: 0, dy: 0 })}
        onResponderMove={e => { const { pageX, pageY } = e.nativeEvent; setDrag(d => d && { ...d, dx: pageX - d.x0, dy: pageY - d.y0 }); }}
        onResponderRelease={endDrag} onResponderTerminate={endDrag}>
        {/* Die eigene Position steht im unteren Drittel, gedreht wird um sie herum */}
        <View style={[{ position: 'absolute', left: 0, top: 0, width, height }, turned && { transformOrigin: `${width / 2}px ${height / 2}px`, transform: [{ translateY: height * 0.2 }, { rotate: `${-turn}deg` }] }, turned && Platform.OS === 'web' && ({ transition: 'transform 0.7s ease' } as object)]}>
        {tiles.map(t => <Image key={`${z}-${t.x}-${t.y}`} source={{ uri: tileUrl(z, t.x, t.y, turned ? heading ?? 0 : 0) }} style={[{ position: 'absolute', left: t.x * TILE - left, top: t.y * TILE - top, width: TILE, height: TILE }, calm && Platform.OS === 'web' && ({ filter: 'grayscale(0.85) brightness(1.04)' } as object)]} />)}
        {!!width && <Svg width={width + more * 2} height={height + more * 2} viewBox={`${-more} ${-more} ${width + more * 2} ${height + more * 2}`} style={{ position: 'absolute', left: -more, top: -more }}>
          {route.length > 1 && <Polyline points={line(route)} fill="none" stroke={C.fill} strokeOpacity={solid ? 0.8 : 0.45} strokeWidth={solid ? 7 : 5} strokeDasharray={solid ? undefined : '2 9'} strokeLinecap="round" strokeLinejoin="round" />}
          {/* Abholung (grün) und Ziel (dunkelblau, Fahne) */}
          <Circle cx={P.x} cy={P.y} r={9} fill={C.green} stroke="#fff" strokeWidth={3} opacity={target === 'drop' ? 0.85 : 1} />
          <G x={D.x} y={D.y}><Circle r={12} fill={C.deep} stroke="#fff" strokeWidth={3} /><Path d="M-3 5 V-6 L5 -3 L-3 0" stroke="#fff" strokeWidth={2} fill="#fff" strokeLinejoin="round" /></G>
          {V && <G x={V.x} y={V.y}>
            <Circle r={22} fill={C.fill} opacity={0.15} />
            {car ? <G transform={`rotate(${heading ?? 0})`}>
              <Path d="M-9 -13 Q-9 -19 0 -19 Q9 -19 9 -13 V14 Q9 19 0 19 Q-9 19 -9 14 Z" fill="#fff" stroke="#8A93A8" strokeWidth={1.2} />
              <Path d="M-7 -8 Q0 -12 7 -8 L5.5 -3 H-5.5 Z M-5.5 11 H5.5 L6.5 15 Q0 17 -6.5 15 Z" fill="#1D2540" /><Path d="M-5.5 -1 H5.5 V9 H-5.5 Z" fill="#E6EAF2" />
            </G> : <Circle r={13} fill={C.fill} stroke="#fff" strokeWidth={3} />}
            {!car && heading != null && <Path d="M0 -9 L5 3 L0 0 L-5 3 Z" fill="#fff" transform={`rotate(${heading})`} />}
          </G>}
        </Svg>}
        </View>
        {!!pill && !!width && (() => { const q = target === 'pickup' ? P : D; return <View pointerEvents="none" style={{ position: 'absolute', left: q.x - 70, top: q.y + 18, width: 140, alignItems: 'center' }}>
          <View style={{ width: 12, height: 12, backgroundColor: '#0A1230', transform: [{ rotate: '45deg' }], marginBottom: -8 }} />
          <View style={{ backgroundColor: '#0A1230', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 }}><T w="semibold" size={16} color="#fff">{pill}</T></View></View>; })()}
      </View>
      <View style={{ position: 'absolute', right: 12, top: inset ? inset + 20 : 28, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }}>
        <MapBtn label="Karte vergrößern" text="+" off={z >= MAX} onPress={() => zoom(1)} />
        <View style={{ height: 1, backgroundColor: C.line }} />
        <MapBtn label="Karte verkleinern" text="−" off={z <= MIN} onPress={() => zoom(-1)} />
      </View>
      <View style={{ position: 'absolute', left: 12, top: inset ? inset + 8 : 28, gap: 8, alignItems: 'flex-start' }}>
        {!!driver && view !== 'follow' && <MapPill label={solid ? 'Zu meiner Position' : 'Kurier zeigen'} onPress={() => { setNear(home); setMode('follow'); }} />}
        {view !== 'all' && <MapPill label={solid ? 'Gesamte Route anzeigen' : 'Ganze Strecke'} onPress={() => setMode('all')} />}
      </View>
      <Pressable onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')} style={{ position: 'absolute', right: 0, top: inset, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderBottomLeftRadius: 6 }} accessibilityRole="link">
        <T size={10} color="#535D78">{(globalThis as any).__BM_TILE ? 'Beispielkarte' : '© OpenStreetMap-Mitwirkende'}</T>
      </Pressable>
    </View>
  );
}
const MapBtn = ({ label, text, off, onPress }: { label: string; text: string; off: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <T w="bold" size={22} color={off ? C.line : C.deep}>{text}</T></Pressable>);
const MapPill = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: C.line }}>
    <T w="semibold" size={14} color={C.deep}>{label}</T></Pressable>);
