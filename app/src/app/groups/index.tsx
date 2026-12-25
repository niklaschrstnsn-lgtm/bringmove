/* Gruppen als eigene Seite (Kuriere, Links). Kunden sehen dieselbe Liste mit der Leiste unten */
import { Redirect } from 'expo-router';
import { GroupGate } from '@/components/GroupParts';
import { Groups } from '@/screens/Groups';
import { useCommunityBar } from '@/lib/groups';

export default function GroupsPage() { return useCommunityBar() ? <Redirect href={'/customer/gruppen' as any} /> : <GroupGate><Groups /></GroupGate>; }
