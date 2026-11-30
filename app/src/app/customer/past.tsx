import { HeaderSub, Screen } from '@/components/ui';
import { PastList } from '@/components/PastList';
export default function Past() { return <Screen header={<HeaderSub title="Vergangene Aufträge" />}><PastList /></Screen>; }
