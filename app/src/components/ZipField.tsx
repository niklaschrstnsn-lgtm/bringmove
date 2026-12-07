/* PLZ-Eingabe mit Ortsanzeige (ganz Deutschland, lib/places.ts).
 * mode 'service': PLZ muss in einem aktiven Gebiet liegen (Auftrag, Adresse, Inserat) – sonst Fehlertext.
 * mode 'any': jede deutsche PLZ (Einsatzgebiet der Fahrer, Umkreissuche im Marktplatz). */
import { View } from 'react-native';
import { Field, T } from './ui';
import { Icon, type IconName } from './Icon';
import { C } from '@/lib/theme';
import { usePlace, zipOk, zipProblem } from '@/lib/places';

export function ZipField({ label = 'PLZ', value, onChange, mode = 'service', icon, source, error: extError }: {
  label?: string; value: string; onChange: (v: string) => void; mode?: 'service' | 'any'; icon?: IconName; source?: string; error?: string | null;
}) {
  const p = usePlace(value, source);
  const info = zipOk(value) ? p.data : undefined;
  const error = mode === 'service' ? zipProblem(value, info) : info && !info.known ? 'Diese PLZ gibt es nicht.' : null;
  return (
    <View style={{ gap: 6 }}>
      <Field label={label} icon={icon} value={value} onChangeText={v => onChange(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" error={error ?? extError ?? null} />
      {info?.known && !error && <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: -2 }}>
        <Icon name={info.serviced ? 'check' : 'pin'} size={16} color={info.serviced ? C.green : C.muted} />
        <T size={13.5} color={info.serviced ? C.green : C.muted}>{mode === 'service' || info.serviced ? `${info.name} – im Servicegebiet` : `${info.name} (${info.state}) – BringMove startet hier bald`}</T>
      </View>}
    </View>
  );
}
