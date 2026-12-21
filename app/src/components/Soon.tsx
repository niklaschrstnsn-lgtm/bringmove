/* Kennzeichen „Bald verfügbar“ für geplante Bereiche (Shops, Dienstleistungen …): sichtbar, aber nicht nutzbar. */
import { View } from 'react-native';
import { T } from './ui';
import { C } from '@/lib/theme';

export function Soon({ long }: { long?: boolean }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: C.line }}>
      <T w="bold" size={11} color={C.greyText}>{long ? 'Bald verfügbar' : 'Bald'}</T>
    </View>
  );
}
