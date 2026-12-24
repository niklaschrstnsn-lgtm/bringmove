/** Hilfe → Thema (z. B. Zahlung & Gebühren, Auszahlungen). */
import { router, useLocalSearchParams } from 'expo-router';
import { Button } from '@/components/ui';
import { HelpScreen, MoreQuestions } from '@/components/Help';
import { FaqItem } from '@/lib/faq';
import { useFees } from '@/lib/fees';
import { helpTopics } from '@/lib/help';

export default function HelpTopic() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { direct } = useFees(), t = helpTopics(direct)[id ?? ''];
  if (!t) return <HelpScreen title="Hilfe" sub="Dieses Thema gibt es nicht (mehr)."><Button label="Zur Hilfe" onPress={() => router.replace('/help')} /></HelpScreen>;
  return (
    <HelpScreen title={t.title} sub={t.text}>
      {t.items.map(([q, a], i) => <FaqItem key={q} q={q} a={a} open={i === 0} />)}
      <MoreQuestions />
    </HelpScreen>
  );
}
