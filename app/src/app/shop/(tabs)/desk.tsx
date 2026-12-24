/* Reservierungen als Punkt in der Leiste des Laden-Bereichs (components/ShopDesk.tsx) */
import { Bell, HeaderTitle, Loading, Screen } from '@/components/ui';
import { ShopDesk } from '@/components/ShopDesk';
import { NoShopYet, useMyShop } from '@/components/ShopManage';
import { shopsLive } from '@/lib/shops';

export default function DeskTab() {
  const q = useMyShop(shopsLive()), header = <HeaderTitle title="Reservierungen" right={<Bell />} />;
  if (shopsLive() && !q.data && !q.isError) return <Screen header={header}><Loading /></Screen>;
  return q.data?.shop ? <ShopDesk header={header} /> : <Screen header={header}><NoShopYet d={q.data} what="Reservierungen" /></Screen>;
}
