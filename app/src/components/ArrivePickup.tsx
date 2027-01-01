/* „Ich bin am Abholort“: ab 60 Minuten vor dem Zeitfenster sofort, früher erst nach Rückfrage (Grenze: backend/src/orders.ts, EARLY_PICKUP_MIN) */
import { useState } from 'react';
import { Button, Sheet, T } from './ui';
import { post, type Order } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { SlideButton } from '@/components/Confirm';

export function ArrivePickup({ order, onDone, label = 'Ich bin am Abholort', strong }: { order: Order; onDone: () => void; label?: string; strong?: boolean }) {
  const { run, busy } = useAction();
  const [ask, setAsk] = useState(false);
  const send = async (early: boolean) => { if (await run(() => post(`/orders/${order.id}/arrive-pickup`, early ? { early: true } : {}))) { setAsk(false); onDone(); } };
  return <>
    <SlideButton label={label} strong={strong} loading={busy && !ask} onConfirm={() => { if (order.arriveFrom && Date.now() < order.arriveFrom) setAsk(true); else void send(false); }} />
    <Sheet visible={ask} onClose={() => setAsk(false)} title="Bist du schon am Abholort?" actions={<>
      <Button label="Ja, ich bin schon da" loading={busy} onPress={() => { void send(true); }} />
      <Button label="Abbrechen" kind="link" onPress={() => setAsk(false)} /></>}>
      <T>Vereinbart ist <T w="bold">{order.window.label}</T>.</T>
      <T>Bestätige nur, wenn du wirklich vor Ort bist und der Kunde der früheren Zeit zugestimmt hat. Er wird sofort benachrichtigt.</T>
    </Sheet>
  </>;
}
