import { router, useLocalSearchParams } from 'expo-router';
import { Button, HeaderSub, Screen } from '@/components/ui';
import { FAQ, FaqItem } from '@/lib/faq';
export default function HelpCategory() {
  const { cat } = useLocalSearchParams<{ cat: string }>(); const k = decodeURIComponent(cat);
  return <Screen header={<HeaderSub title={k} />}>{(FAQ[k] ?? []).map(([q, a], i) => <FaqItem key={q} q={q} a={a} open={i === 0} />)}<Button label="Problem melden" kind="outline" onPress={() => router.push('/problem')} /></Screen>;
}
