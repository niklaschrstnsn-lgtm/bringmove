/** Hilfe → „Ich bin Kurier“. */
import { COURIER_TOPICS } from '@/lib/help';
import { TopicHub } from '@/components/Help';

export default function HelpCourier() {
  return <TopicHub title="Ich bin Kurier" sub="Hier findest du Hilfe für deine Lieferfahrten und Aufträge." keys={COURIER_TOPICS} />;
}
