/* Bestätigung vor jeder Testbestellung: vollständiger Endpreis, Adresse, ausdrücklicher Knopf. Nichts wird ohne Tippen ausgelöst. */
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Info, Sheet, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { p } from '../config';
import type { Offer } from '../ai/proposals';
import { useProto } from '../store';
import { PriceBreakdown } from './Cards';

export const SAMPLE_ADDRESS = 'Musterweg 12, 64283 Darmstadt';

export function TestOrderSheet({ offer, onClose, details = [], intentId }: { offer: Offer | null; onClose: () => void; details?: string[]; intentId?: string }) {
  const { placeOrder } = useProto();
  const confirm = () => {
    if (!offer) return;
    const o = placeOrder(offer, { intentId, address: SAMPLE_ADDRESS, slot: offer.slot ? `Heute, ${offer.slot}` : undefined, details });
    onClose();
    router.push(p(`/order/${o.id}?neu=1`));
  };
  return (
    <Sheet visible={!!offer} onClose={onClose} title="Bestellung prüfen"
      actions={<><Button label="Testbestellung abschließen" onPress={confirm} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
      {offer && (
        <View style={{ gap: 12 }}>
          <View style={{ gap: 2 }}>
            <T w="bold" size={16.5} color={C.navy}>{offer.title}</T>
            <T size={13.5} color={C.muted}>{offer.subtitle}</T>
          </View>
          <PriceBreakdown lines={offer.lines} total={offer.total} />
          <T size={14}>Lieferung an: {SAMPLE_ADDRESS}{offer.slot ? ` · heute ${offer.slot}` : ''}</T>
          <Info tone="grey">Prototyp: Es wird nichts bestellt, nichts bezahlt und niemand benachrichtigt. Jeder Teil wäre später ein eigener Vertrag mit eigenem Beleg.</Info>
        </View>
      )}
    </Sheet>
  );
}
