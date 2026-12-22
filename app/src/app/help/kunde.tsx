/** Hilfe → „Ich bin Kunde“. */
import { TopicHub } from '@/components/Help';
import { CUSTOMER_TOPICS } from '@/lib/help';

export default function HelpCustomer() {
  return <TopicHub title="Ich bin Kunde" sub="Hier findest du Hilfe für alle Anliegen rund um deine Bestellungen." keys={CUSTOMER_TOPICS} />;
}
