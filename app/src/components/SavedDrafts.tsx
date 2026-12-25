/* Selbst gespeicherte Entwürfe von Transportanfragen (Wunsch Eigentümer 23.12.2026). Liegen nur auf diesem Gerät,
 * gehören zum angemeldeten Konto und werden nie von selbst veröffentlicht (anders als die wartende Anfrage in DraftCard). */
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Card, Icon, T } from './ui';
import { C } from '@/lib/theme';
import { dmy } from '@/lib/format';
import { useSession } from '@/lib/session';

export function SavedDrafts() {
  const { savedDrafts, dropDraft, showToast } = useSession();
  if (!savedDrafts.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T w="bold" size={18} color={C.navy}>Entwürfe</T>
      <Card>{savedDrafts.map((d, i) => {
        const name = String(d.data.title ?? '').trim() || 'Anfrage ohne Bezeichnung', image = d.data.photos?.[0]?.url;
        return (
          <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <Pressable onPress={() => router.push({ pathname: '/customer/request', params: { draft: d.id } })} accessibilityRole="button" accessibilityLabel={`Entwurf ${name} weiter bearbeiten`}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 13, overflow: 'hidden', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
                {image ? <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} /> : <Icon name="box" size={22} color={C.iconNavy} />}
              </View>
              <View style={{ flex: 1 }}>
                <T w="semibold" size={15.5} color={C.navy} numberOfLines={1}>{name}</T>
                <T size={13} color={C.muted}>{`${dmy(d.at)} · Schritt ${d.step} von 4`}</T>
              </View>
            </Pressable>
            <Pressable onPress={async () => { await dropDraft(d.id); showToast({ title: 'Entwurf gelöscht' }); }} accessibilityRole="button" accessibilityLabel={`Entwurf ${name} löschen`} hitSlop={4}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="trash" size={19} color={C.muted} /></Pressable>
          </View>
        );
      })}</Card>
    </View>
  );
}
