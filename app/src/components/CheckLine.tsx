/* Prüfstand einer Unterlage (Ausweis, Selfie, Fahrzeug): grünes „Geprüft“ nur, wenn der Server es so meldet (backend/src/kyc.ts) */
import { View } from 'react-native';
import { IconFill, T } from './ui';
import { C } from '@/lib/theme';
import type { CheckState } from '@/lib/api';

const TEXT: Record<CheckState, string> = { missing: 'Fehlt', checking: 'In Prüfung', ok: 'Geprüft', rejected: 'Nicht bestätigt', due: 'Neues Selfie nötig' };
export function CheckLine({ label, state }: { label: string; state: CheckState }) {
  const color = state === 'ok' ? C.green : state === 'checking' ? C.muted : C.orange;
  return <View accessibilityLabel={`${label}: ${TEXT[state]}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
    <IconFill name={state === 'ok' ? 'ok' : state === 'checking' ? 'pending' : 'alert'} size={22} color={state === 'checking' ? C.disabled : color} />
    <T size={16} style={{ flex: 1 }}>{label} – <T w="bold" color={color}>{TEXT[state]}</T></T></View>;
}
