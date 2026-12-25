/* Anfrage zurückziehen oder Auftrag stornieren (Kunde) mit freiwilligem Grund. Den Grund sieht nur das Team, nicht der Kurier. */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Radio, Sheet, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';
import { post, type Order } from '@/lib/api';
import { customerReasons } from '@/lib/reasons';

export function CancelSheet({ order: o, visible, onClose }: { order: Order; visible: boolean; onClose: () => void }) {
  const { run, busy } = useAction();
  const [reason, setReason] = useState<string | null>(null);
  const open = o.status === 'open', direct = open && !!o.direct?.waiting;
  const list = customerReasons(o);
  // Der Kurier kann währenddessen bestätigen, dann passt eine alte Auswahl nicht mehr zur Liste
  const chosen = list.some(r => r.key === reason) ? reason : null;
  const submit = async () => {
    if (await run(() => post(`/orders/${o.id}/cancel`, chosen ? { reason: chosen } : {}), { title: direct ? 'Buchung zurückgezogen' : open ? 'Anfrage zurückgezogen' : 'Auftrag storniert' })) router.dismissTo('/customer');
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={direct ? 'Buchung zurückziehen?' : open ? 'Anfrage zurückziehen?' : 'Auftrag stornieren?'}
      actions={<><Button label={direct ? 'Buchung zurückziehen' : open ? 'Anfrage zurückziehen' : 'Auftrag stornieren'} kind="danger" loading={busy} onPress={submit} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
      <T>{direct ? 'Die Buchung wird zurückgezogen. Es entstehen keine Kosten.' : open ? 'Die Anfrage wird zurückgezogen, und alle Angebote verfallen. Es entstehen keine Kosten.'
        : `Bis zur Abholung ist die Stornierung kostenlos${o.price && o.payment?.status !== 'direct' ? ', du bekommst den vollen Betrag zurück' : ''}. ${o.driver?.name ?? 'Der Kurier'} wird informiert.`}</T>
      <View style={{ marginTop: 4 }}><T w="semibold" color={C.navy}>Warum? (freiwillig)</T><T size={13.5} color={C.muted}>Den Grund sieht nur unser Team.</T></View>
      <View accessibilityRole="radiogroup">{list.map(r => <Radio key={r.key} label={r.label} on={chosen === r.key} onPress={() => setReason(chosen === r.key ? null : r.key)} />)}</View>
    </Sheet>
  );
}
