/* Eigene Webseite in ganzer Größe ansehen, als Handy- oder Computeransicht */
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { HeaderSub, Loading, Segmented } from '@/components/ui';
import { LocalPreview } from '@/components/LocalPreview';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import type { LocalMine } from '@/lib/local';

export default function ViewLocal() {
  const insets = useSafeAreaInsets(), { width } = useWindowDimensions(), [device, setDevice] = useState<'phone' | 'desktop'>(width >= 800 ? 'desktop' : 'phone');
  const q = useQuery({ queryKey: ['local'], queryFn: () => get<LocalMine>('/local/mine') }), s = q.data?.site;
  return <View style={{ flex: 1, backgroundColor: C.greyBg }}>
    <View style={{ backgroundColor: C.white, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: C.line }}><HeaderSub title="So sieht deine Seite aus" /><View style={{ width: '100%', maxWidth: 360, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 10 }}><Segmented value={device} onChange={setDevice} options={[{ value: 'phone', label: 'Handy' }, { value: 'desktop', label: 'Computer' }]} /></View></View>
    {s ? <LocalPreview html={s.html} url={s.previewUrl} device={device} /> : <Loading />}
  </View>;
}
