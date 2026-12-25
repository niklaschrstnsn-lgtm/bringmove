/* Platzhalter, solange der Marktplatz aus ist (useMarketLive() in lib/market.ts): nur „Bald verfügbar“ */
import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Empty, HeaderSub, Screen } from './ui';
import { Soon } from './Soon';

export function MarketSoon({ tab }: { tab?: boolean }) {
  return (
    <Screen header={tab ? undefined : <HeaderSub title="Marktplatz" />}>
      <Empty icon="store" title="Marktplatz – bald verfügbar" text="Hier kannst du bald Gebrauchtes kaufen und verkaufen – auf Wunsch mit Lieferung durch BringMove-Kuriere. Bis dahin kannst du Transporte anfragen.">
        <View style={{ alignItems: 'center', marginTop: 4 }}><Soon long /></View>
        <Button label="Transport anfragen" onPress={() => router.push('/customer/request')} style={{ alignSelf: 'stretch', marginTop: 12 }} />
      </Empty>
    </Screen>
  );
}
