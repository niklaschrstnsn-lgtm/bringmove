/* Auftrag merken (backend/src/savedjobs.ts): Herz oben rechts auf der Auftragsseite, Liste unter Aufträge → „Gemerkt“ */
import { Pressable } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Icon } from './ui';
import { C } from '@/lib/theme';
import { del, get, post, type Order } from '@/lib/api';
import { useSession } from '@/lib/session';

export const useSavedJobs = (enabled = true) => useQuery({ queryKey: ['savedJobs'], queryFn: () => get<Order[]>('/driver/saved'), enabled });

export function SaveJob({ o }: { o: Order }) {
  const { me, showToast } = useSession();
  const qc = useQueryClient();
  const can = me?.role === 'driver' && !me.employer && o.status === 'open';
  const saved = useSavedJobs(can);
  if (!can) return null;
  const on = !!saved.data?.some(s => s.id === o.id);
  const toggle = async () => {
    try {
      if (on) await del(`/driver/saved/${o.id}`); else await post(`/driver/saved/${o.id}`);
      await qc.invalidateQueries({ queryKey: ['savedJobs'] });
      showToast({ title: on ? 'Nicht mehr gemerkt' : 'Auftrag gemerkt', text: on ? undefined : 'Du findest ihn unter Aufträge → Gemerkt.' });
    } catch (e: any) { showToast({ title: 'Hat nicht geklappt', text: e?.message }); }
  };
  return <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={on ? 'Nicht mehr merken' : 'Auftrag merken'} hitSlop={10} style={{ padding: 6 }}>
    <Icon name={on ? 'heartFill' : 'heart'} size={22} color={on ? C.accent : C.navy} />
  </Pressable>;
}
