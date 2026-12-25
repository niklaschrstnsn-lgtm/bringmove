/* Umkreis-Karte wie bei Kleinanzeigen: Kreis um den Standort, darunter OpenStreetMap-Kacheln (wie LiveMap)
 * und die Orte im Umkreis aus der eigenen PLZ-Datenbank (GeoNames). Die Ortsnamen und Punkte kommen von uns –
 * so bleibt die Karte verständlich, auch wenn die Kacheln nicht laden (z. B. offline). */
import { useState } from 'react';
import { Image, Linking, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { Loading, T } from './ui';
import { C, F } from '@/lib/theme';
import { usePlaceMap, type MapPlace } from '@/lib/places';

type Pt = { lat: number; lng: number };
const TILE = 256;
const project = (p: Pt, z: number) => {
  const s = TILE * 2 ** z, r = (p.lat * Math.PI) / 180;
  return { x: ((p.lng + 180) / 360) * s, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * s };
};
const pxPerKm = (lat: number, z: number) => (TILE * 2 ** z) / (40075 * Math.cos((lat * Math.PI) / 180));

/** Ortsnamen so wählen, dass sie sich nicht überdecken (größte Orte zuerst) */
function pickLabels(places: (MapPlace & { x: number; y: number })[], width: number, height: number, reserved: { x1: number; y1: number; x2: number; y2: number }[], max = 14) {
  const boxes = [...reserved];
  const out: typeof places = [];
  for (const p of places) {
    if (out.length >= max) break;
    const w = p.name.length * 6.6 + 8, x1 = p.x - w / 2, y1 = p.y - 22, x2 = p.x + w / 2, y2 = p.y - 6;
    if (x1 < 2 || x2 > width - 2 || y1 < 18 || y2 > height - 4) continue;
    if (boxes.some(b => x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1)) continue;
    boxes.push({ x1, y1, x2, y2 }); out.push(p);
  }
  return out;
}

/** `grow`: Zoom in Stufen statt passend zum Kreis – beim Vergrößern des Radius wächst der Kreis sichtbar mit (Seite „Standort & Umkreis“) */
/** `plain`: nur die Gegend mit Ortsnamen, ohne Kreis und Maßstab (Suchanimation) */
export function RadiusMap({ zip, km, height = 260, grow, plain }: { zip: string; km: number; height?: number; grow?: boolean; plain?: boolean }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const q = usePlaceMap(zip, km);
  const m = q.data;
  if (!m) return <View style={{ height, borderRadius: 13, backgroundColor: '#E8EEF7', justifyContent: 'center' }}>{q.isError ? <T center color={C.muted}>Karte nicht verfügbar</T> : <Loading />}</View>;

  const c = m.center;
  // Stufenloser Zoom: der Kreis füllt die Karte mit etwas Rand; Kacheln der nächsten ganzen Zoomstufe, passend skaliert
  const target = Math.max(60, Math.min(width || 300, height) - 44);
  const fitKm = grow ? 2 ** Math.ceil(Math.log2(Math.max(km, 1)) + 0.0001) : km;
  const zf = Math.min(16, Math.max(4, Math.log2(target / (2 * fitKm * pxPerKm(c.lat, 0)))));
  const z = Math.floor(zf), scale = 2 ** (zf - z), TS = TILE * scale;
  const C0 = project(c, z), left = C0.x * scale - width / 2, top = C0.y * scale - height / 2;
  const at = (p: Pt) => { const s = project(p, z); return { x: s.x * scale - left, y: s.y * scale - top }; };
  const r = km * pxPerKm(c.lat, z) * scale;
  const tiles: { x: number; y: number }[] = [];
  if (width) for (let tx = Math.floor(left / TS); tx <= Math.floor((left + width) / TS); tx++) for (let ty = Math.floor(top / TS); ty <= Math.floor((top + height) / TS); ty++) tiles.push({ x: tx, y: ty });
  const pts = m.places.map(p => ({ ...p, ...at(p) })).filter(p => p.x > -10 && p.x < width + 10 && p.y > -10 && p.y < height + 10);
  const cx = width / 2, cy = height / 2, cw = c.name.length * 7 + 10, kmLabel = `${km} km`;
  // Platz für Standortname (über dem Punkt) und km-Angabe (unter der Radiuslinie) freihalten
  const reserved = [{ x1: cx - cw / 2, y1: cy - (plain ? 52 : 34), x2: cx + cw / 2, y2: cy + (plain ? 30 : 12) }, { x1: cx + r / 2 - 26, y1: cy, x2: cx + r / 2 + 26, y2: cy + 22 }];
  const labels = pickLabels(pts.filter(p => p.name !== c.name && !c.name.startsWith(p.name + '-')), width, height, reserved);
  const inside = m.places.filter(p => p.km <= km).length;
  const dots = (m.dots ?? []).map(([lat, lng]) => { const q = at({ lat, lng }); return { ...q, inside: Math.hypot(q.x - width / 2, q.y - height / 2) <= r }; })
    .filter(q => q.x > -4 && q.x < width + 4 && q.y > -4 && q.y < height + 4);

  return (
    <View style={{ gap: 6 }}>
      <View onLayout={onLayout} style={{ height, borderRadius: 13, backgroundColor: '#EEF2F8', overflow: 'hidden' }} accessible
        accessibilityLabel={`Karte: ${km} Kilometer Umkreis um ${c.name}, ${inside} Orte im Umkreis`}>
        {tiles.map(t => <Image key={`${z}-${t.x}-${t.y}`} source={{ uri: `https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png` }} style={{ position: 'absolute', left: t.x * TS - left, top: t.y * TS - top, width: TS + 0.5, height: TS + 0.5, opacity: 0.9 }} />)}
        {!!width && <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
          {/* Außerhalb abdunkeln, Kreis hell */}
          {!plain && <><Path d={`M0 0 H${width} V${height} H0 Z M${width / 2 - r} ${height / 2} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`} fill={C.navy} fillOpacity={0.12} fillRule="evenodd" />
          <Circle cx={width / 2} cy={height / 2} r={r} fill={C.blue} fillOpacity={0.08} stroke={C.blue} strokeWidth={2.5} /></>}
          {dots.map((d, n) => <Circle key={n} cx={d.x} cy={d.y} r={2.4} fill={d.inside ? C.blue : C.slate} fillOpacity={d.inside ? 0.55 : 0.35} />)}
          {labels.map(p => <Circle key={'d' + p.name + p.lat} cx={p.x} cy={p.y} r={Math.min(6, 3 + Math.sqrt(p.size) / 2)} fill={p.km <= km ? C.blue : C.slate} fillOpacity={p.km <= km ? 0.85 : 0.55} stroke="#fff" strokeWidth={1.2} />)}
          {labels.map(p => <G key={'l' + p.name + p.lat}>
            <SvgText x={p.x} y={p.y - 9} fontSize={12} fontFamily={F.semibold} textAnchor="middle" stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" fill="#fff">{p.name}</SvgText>
            <SvgText x={p.x} y={p.y - 9} fontSize={12} fontFamily={F.semibold} textAnchor="middle" fill={p.km <= km ? C.navy : C.muted}>{p.name}</SvgText>
          </G>)}
          {/* Maßstab: Radius */}
          {!plain && <G x={cx} y={cy}>
            <Path d={`M0 0 H${r}`} stroke={C.blue} strokeWidth={1.5} strokeDasharray="4 4" />
            <SvgText x={r / 2} y={16} fontSize={12} fontFamily={F.bold} textAnchor="middle" stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" fill="#fff">{kmLabel}</SvgText>
            <SvgText x={r / 2} y={16} fontSize={12} fontFamily={F.bold} textAnchor="middle" fill={C.blue}>{kmLabel}</SvgText>
          </G>}
          {/* Standort mit Namen */}
          <G x={cx} y={cy}>
            {!plain && <><Circle r={14} fill={C.blue} opacity={0.2} /><Circle r={8} fill={C.blue} stroke="#fff" strokeWidth={3} /></>}
            <SvgText y={plain ? -34 : -18} fontSize={13} fontFamily={F.bold} textAnchor="middle" stroke="#fff" strokeWidth={4} strokeLinejoin="round" fill="#fff">{c.name}</SvgText>
            <SvgText y={plain ? -34 : -18} fontSize={13} fontFamily={F.bold} textAnchor="middle" fill={C.navy}>{c.name}</SvgText>
          </G>
        </Svg>}
        <Pressable onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')} style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderTopLeftRadius: 6 }} accessibilityRole="link">
          <T size={10} color={C.muted}>© OpenStreetMap-Mitwirkende · Orte: GeoNames</T>
        </Pressable>
      </View>
      <T size={13.5} color={C.muted}>{`${km} km um ${c.name} · ${inside === 1 ? '1 Ort' : `${inside} Orte`} im Umkreis (${m.zipsInside} PLZ)`}</T>
    </View>
  );
}
