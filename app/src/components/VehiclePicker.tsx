/* Fahrzeug wählen: Marke → Modell aus dem Katalog, oder „Anderes Fahrzeug“ mit freiem Namen */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Field, Icon, Loading, Select, Soft, T } from './ui';
import { C } from '@/lib/theme';
import { get, type VehicleCatalog } from '@/lib/api';
import { plateFormat, PLATE_TEXT } from '@/lib/regeln';

export type VehicleValue = { model: string; custom: string; type: string; area: string };
const OTHER = 'other';
/** Kennzeichen-Feld: Der Hinweis kommt erst, wenn kurz nichts mehr getippt wird */
export function PlateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), 900); return () => clearTimeout(t); }, [value]);
  const wrong = !!value.trim() && settled === value && !plateFormat(value);
  return <Field icon="id" label="Kennzeichen" value={value} onChangeText={onChange} autoCapitalize="none" placeholder="z. B. DA-AB 123" error={wrong ? PLATE_TEXT : undefined} />;
}
const FITS: Record<string, string> = { S: 'Kleinteile und Kartons', M: 'bis Stuhl, Sessel, kleine Möbel', L: 'auch große Stücke wie eine Waschmaschine' };

export function VehiclePicker({ value, onChange }: { value: VehicleValue; onChange: (v: VehicleValue) => void }) {
  const q = useQuery({ queryKey: ['vehicles'], queryFn: () => get<VehicleCatalog>('/vehicles'), staleTime: Infinity });
  if (!q.data) return <Loading />;
  const cat = q.data;
  const current = cat.brands.flatMap(b => b.models.map(m => ({ ...m, brand: b.brand }))).find(m => m.id === value.model);
  const brand = value.model === OTHER ? OTHER : current?.brand ?? '';
  const models = cat.brands.find(b => b.brand === brand)?.models ?? [];
  const set = (p: Partial<VehicleValue>) => onChange({ ...value, ...p });
  return (
    <View style={{ gap: 12 }}>
      <Select icon="car" label="Marke" value={brand || '–'} onChange={(b: string) => {
        if (b === OTHER) set({ model: OTHER });
        else { const first = cat.brands.find(x => x.brand === b)?.models[0]; if (first) set({ model: first.id, type: first.type }); }
      }} options={[...(brand ? [] : [{ value: '–', label: 'Bitte wählen' }]), ...cat.brands.map(b => ({ value: b.brand, label: b.brand })), { value: OTHER, label: 'Anderes Fahrzeug' }]} />
      {brand && brand !== OTHER && <Select icon="car" label="Modell" value={value.model} onChange={(id: string) => set({ model: id, type: models.find(m => m.id === id)?.type ?? value.type })} options={models.map(m => ({ value: m.id, label: m.model }))} />}
      {current && <Soft style={{ gap: 6 }}>
        <T w="bold" color={C.navy}>{current.brand} {current.model} · {current.type}</T>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="expand" size={16} color={C.muted} /><T size={14}>Ladefläche {current.cargo}</T></View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="box" size={16} color={C.muted} /><T size={14}>Passt bis Größe {current.fits}: {FITS[current.fits]}</T></View>
        <T size={12} color={C.muted}>Richtwerte nach Herstellerangaben, bei Pkw mit umgeklappter Rückbank.</T>
      </Soft>}
      {brand === OTHER && <>
        <Field icon="car" label="Marke und Modell" value={value.custom} onChangeText={(t: string) => set({ custom: t })} placeholder="Marke und Modell" />
        <Select icon="car" label="Fahrzeugklasse" value={value.type || 'Kombi'} onChange={(t: string) => set({ type: t })} options={cat.types.map(t => ({ value: t, label: t }))} />
        <Field icon="expand" label="Ladefläche (optional)" value={value.area} onChangeText={(t: string) => set({ area: t })} placeholder="ca. 1,7 m × 1,0 m" />
      </>}
    </View>
  );
}
export const vehicleValid = (v: VehicleValue) => (v.model === OTHER ? v.custom.trim().length >= 2 && !!v.type : !!v.model);
/** Für die API: Onboarding (vehicleModel …) bzw. Fahrzeug ändern (model …) */
export const vehicleBody = (v: VehicleValue, prefix: 'onboarding' | 'patch') => prefix === 'onboarding'
  ? { vehicleModel: v.model, vehicleCustom: v.custom, vehicleType: v.type, vehicleArea: v.area }
  : { model: v.model, custom: v.custom, type: v.type, area: v.area };
