/* Profil und Öffnungszeiten des eigenen Ladens. Beim ersten Mal wird der Laden hier angelegt */
import { router } from 'expo-router';
import { Empty, HeaderSub, LinkBtn, Loading, Screen } from '@/components/ui';
import { NoShopYet, ProfileForm, ShopNotice, useMyShop } from '@/components/ShopManage';
import { C } from '@/lib/theme';
import { shopsLive } from '@/lib/shops';

export default function ShopProfile() {
  const q = useMyShop(shopsLive()), d = q.data, header = <HeaderSub title={d && !d.shop ? 'Laden anlegen' : 'Profil und Öffnungszeiten'} />;
  if (q.isError || !shopsLive()) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (!d) return <Screen header={header}><Loading /></Screen>;
  if (!d.business) return <Screen header={header}><NoShopYet d={d} what="Dein Profil" /></Screen>;
  return <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
    <ShopNotice d={d} />
    <ProfileForm key={`${d.shop?.id ?? 'neu'}${d.limits.media}`} d={d} onCreated={() => router.dismissTo('/shop' as any)} />
    {d.business !== 'rejected' && <LinkBtn label="Adresse und Impressum ändern" icon="doc" size={14} color={C.muted} onPress={() => router.push('/market/business')} />}
  </Screen>;
}
