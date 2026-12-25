/* Mitglieder als eigene Seite (Links aus Mitteilungen); in der Gruppe steht dasselbe unter dem Reiter „Mitglieder“ */
import { useLocalSearchParams } from 'expo-router';
import { HeaderSub, Screen } from '@/components/ui';
import { GroupGate } from '@/components/GroupParts';
import { GroupMembers } from '@/components/GroupMembers';

function Members() { const { id } = useLocalSearchParams<{ id: string }>(); return <Screen header={<HeaderSub title="Mitglieder" />}><GroupMembers id={id} /></Screen>; }
export default function MembersPage() { return <GroupGate><Members /></GroupGate>; }
