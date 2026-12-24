/* „Mein Laden“ im Kundenkonto: für Läden aus der Zeit vor dem eigenen Laden-Zugang und für Mitarbeiter. Neue Läden bekommen ein eigenes Konto (app/shop). */
import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { Button, Empty, HeaderSub, LinkBtn, List, Loading, Row, Screen, Segmented } from '@/components/ui';
import { ShopsSoon } from '@/components/ShopParts';
import { NeedShopAccount } from '@/components/NeedShopAccount';
import { Articles, More, News, ProfileForm, ShopNotice, useMyShop } from '@/components/ShopManage';
import { C } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { shopsLive } from '@/lib/shops';

function Mine() {
  const { token } = useSession(), q = useMyShop();
  const [tab, setTab] = useState<'profile' | 'items' | 'news' | 'more'>('profile');
  const header = <HeaderSub title="Mein Laden" />;
  if (!token) return <Screen header={header}><Empty icon="store" title="Mein Laden" text="Melde dich mit dem Konto deines Geschäfts an."><Button label="Anmelden" onPress={() => router.push('/login')} /></Empty></Screen>;
  if (q.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (!q.data) return <Screen header={header}><Loading /></Screen>;
  const d = q.data, at = d.owner || tab !== 'profile' ? tab : 'items', open = d.extras?.openReservations ?? 0;
  if (!d.shop) return <Screen header={header}><NeedShopAccount what="deinen Laden" join /></Screen>;
  return (
    <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <ShopNotice d={d} />
      <Button label={d.visible ? 'Laden ansehen' : 'Vorschau ansehen'} kind="outline" icon="eye" onPress={() => router.push(`/shops/${d.shop!.id}` as any)} />
      {open > 0 && <List><Row icon="inbox" label={open === 1 ? '1 neue Reservierung' : `${open} neue Reservierungen`} onPress={() => router.push('/shops/desk' as any)} /></List>}
      <Segmented options={[...(d.owner ? [{ value: 'profile' as const, label: 'Profil' }] : []), { value: 'items', label: 'Artikel' }, { value: 'news', label: 'Neues' }, { value: 'more', label: 'Mehr' }]} value={at} onChange={setTab} />
      {at === 'profile' ? <ProfileForm key={`${d.shop.id}${d.limits.media}`} d={d} /> : at === 'items' ? <Articles d={d} /> : at === 'news' ? <News d={d} /> : <More d={d} />}
      {at === 'profile' && d.business !== 'rejected' && <LinkBtn label="Adresse und Impressum ändern" icon="doc" size={14} color={C.muted} onPress={() => router.push('/market/business')} />}
    </Screen>
  );
}
export default function MineGate() {
  const { me } = useSession();
  return me?.shopAccount ? <Redirect href={'/shop/mine' as any} /> : shopsLive() ? <Mine /> : <ShopsSoon />;
}
