/* Meine Suchaufträge: gespeicherte Marktplatz-Suchen mit Benachrichtigung bei neuen Treffern */
import { withAccount } from '@/components/NeedAccount';
import { useMarketLive } from '@/lib/market';
import { MarketSoon } from '@/components/MarketSoon';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Empty, HeaderSub, Info, LinkBtn, Loading, Screen, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Badge } from '@/components/ItemCard';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { del, get, patch, type SavedSearch } from '@/lib/api';
import { dmy } from '@/lib/format';

function Searches() {
  const list = useQuery({ queryKey: ['market-searches'], queryFn: () => get<SavedSearch[]>('/market/searches') });
  const { run } = useAction();
  return (
    <Screen header={<HeaderSub title="Meine Suchaufträge" />} onRefresh={() => list.refetch()} refreshing={list.isRefetching}
      footer={<Button label="Neue Suche" kind="outline" onPress={() => router.push("/market")} />}>
      <T size={15.5}>Speichere eine Suche im Marktplatz (Suchbegriff und Filter), dann melden wir uns, sobald passende neue Inserate erscheinen – höchstens einmal pro Stunde je Suchauftrag.</T>
      {!list.data ? <Loading /> : list.data.length === 0
        ? <Empty icon="bell" title="Noch keine Suchaufträge" text="Such im Marktplatz nach etwas und tippe auf „Suche speichern“." />
        : list.data.map(s => (
          <View key={s.id} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 10 }}>
            <Pressable onPress={() => router.push(`/market?search=${s.id}`)} accessibilityRole="button" accessibilityLabel={`Suchauftrag ${s.name} öffnen${s.newCount ? `, ${s.newCount} neu` : ''}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <T w="bold" size={16.5} color={C.navy} numberOfLines={1}>{s.name}</T>
                <T size={13.5} color={C.muted}>{s.summary}</T>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  {s.newCount > 0 ? <Badge label={`${s.newCount} neu`} tone="orange" /> : <T size={12.5} color={C.muted}>Keine neuen Treffer</T>}
                  <T size={12.5} color={C.muted}>· seit {dmy(s.createdAt)}</T>
                </View>
              </View>
              <Icon name="right" size={20} />
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Toggle value={s.notify} label={`Benachrichtigen: ${s.name}`} onChange={v => run(() => patch(`/market/searches/${s.id}`, { notify: v }), { title: v ? 'Benachrichtigung an' : 'Benachrichtigung aus' })} />
                <T size={14}>Benachrichtigen</T>
              </View>
              <LinkBtn label="Löschen" size={14} color={C.red} onPress={() => run(() => del(`/market/searches/${s.id}`), { title: 'Suchauftrag gelöscht' })} />
            </View>
          </View>))}
      <Info tone="grey">Benachrichtigungen kommen in der App und per Push. Ohne Push (z. B. im Browser) schicken wir eine Zusammenfassung per E-Mail – abschaltbar unter Profil → Benachrichtigungen.</Info>
    </Screen>
  );
}

/** Marktplatz vorerst aus: nur „Bald verfügbar“ */
const SearchesPage = withAccount('Meine Suchaufträge', 'Mit einem Konto speichern wir deine Suchen und melden uns bei neuen Treffern.', Searches);
export default function SearchesGate() { return useMarketLive() ? <SearchesPage /> : <MarketSoon />; }
