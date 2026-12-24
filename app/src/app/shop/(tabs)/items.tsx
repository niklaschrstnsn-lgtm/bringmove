/* Artikel und Neuigkeiten des eigenen Ladens. Beides ist freiwillig */
import { useState } from 'react';
import { HeaderTitle, Bell, Loading, Screen, Segmented } from '@/components/ui';
import { Articles, News, NoShopYet, useMyShop } from '@/components/ShopManage';
import { shopsLive } from '@/lib/shops';

export default function ShopItems() {
  const q = useMyShop(shopsLive()), d = q.data, [tab, setTab] = useState<'items' | 'news'>('items');
  const header = <HeaderTitle title="Artikel" right={<Bell />} />;
  if (shopsLive() && !d && !q.isError) return <Screen header={header}><Loading /></Screen>;
  if (!d?.shop) return <Screen header={header}><NoShopYet d={d} what="Artikel und Neuigkeiten" /></Screen>;
  return <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
    <Segmented options={[{ value: 'items', label: 'Artikel' }, { value: 'news', label: 'Neuigkeiten' }]} value={tab} onChange={setTab} />
    {tab === 'items' ? <Articles d={d} /> : <News d={d} />}
  </Screen>;
}
