/* Start im Laden-Bereich: Stand der Prüfung, was noch fehlt, neue Reservierungen und Nachrichten */
import { Pressable, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Button, Empty, HeaderTitle, Icon, List, Loading, Row, Screen, T } from '@/components/ui';
import { ShopNotice, useMyShop } from '@/components/ShopManage';
import { PushCard } from '@/components/PushCard';
import { C } from '@/lib/theme';
import { get } from '@/lib/api';
import { refreshAll, useMe } from '@/lib/session';
import { shopsLive } from '@/lib/shops';
import { useDesk } from '@/lib/desk';
import { localLive, type LocalMine } from '@/lib/local';

function Step({ done, title, text, onPress, first }: { done: boolean; title: string; text: string; onPress: () => void; first?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}${done ? ', erledigt' : ''}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: done ? 0 : 1.5, borderColor: C.lineStrong, backgroundColor: done ? C.greenFill : C.card }}>{done && <Icon name="check" size={17} color="#fff" strokeWidth={2.6} />}</View>
      <View style={{ flex: 1 }}><T w="semibold" size={16} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}

export default function ShopHome() {
  const desk = useDesk();
  const me = useMe(), live = shopsLive(), site = localLive();
  const q = useMyShop(live), l = useQuery({ queryKey: ['local'], queryFn: () => get<LocalMine>('/local/mine'), enabled: site });
  const d = q.data, s = d?.shop, open = d?.extras?.openReservations ?? 0;
  const header = <HeaderTitle title={s?.name ?? d?.businessName ?? 'Dein Geschäft'} right={<Bell />} />;
  if (desk && !live && site) return <Redirect href={'/local' as any} />; // am Computer ist die eigene Webseite die Startseite, solange es die Läden noch nicht für alle gibt
  if (live && q.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (live && !d) return <Screen header={header}><Loading /></Screen>;
  const steps = [
    ...(d ? [
      { done: !!d.business && d.business !== 'rejected', title: 'Angaben zum Geschäft', text: d.business === 'approved' ? 'Geprüft und freigegeben' : d.business === 'pending' ? 'Unser Team prüft sie gerade' : d.business === 'rejected' ? 'Bitte korrigieren' : 'Für dein Impressum, unser Team prüft sie', to: '/market/business' },
      { done: !!s, title: 'Laden anlegen', text: 'Name, Kategorie, Beschreibung und Öffnungszeiten', to: d.business ? '/shop/profile' : '/market/business' },
      { done: !!s?.articles.length, title: 'Artikel zeigen (freiwillig)', text: 'Dein Laden ist auch ohne Artikel vollständig', to: '/shop/items' },
    ] : []),
    ...(site ? [{ done: !!l.data?.site, title: 'Eigene Webseite (freiwillig)', text: 'Kostenlos, mit deinen Fotos und Texten', to: '/local' }] : []),
  ];
  const show = s ? steps.filter(x => !x.done) : steps; // solange der Laden entsteht, bleiben erledigte Schritte als Überblick stehen
  return (
    <Screen header={header} onRefresh={refreshAll} refreshing={q.isRefetching}>
      <PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Reservierungen und Nachrichten, auch wenn BringMove zu ist." />
      {d && <ShopNotice d={d} />}
      {d?.visible && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="check" size={20} color={C.green} strokeWidth={2.4} /><T w="medium" color={C.navy}>Dein Laden ist sichtbar.</T></View>}
      {(open > 0 || me.unreadMessages > 0) && <List>
        {open > 0 && <Row icon="inbox" label={open === 1 ? '1 neue Reservierung' : `${open} neue Reservierungen`} onPress={() => router.navigate('/shop/desk' as any)} />}
        {me.unreadMessages > 0 && <Row icon="msg" label={me.unreadMessages === 1 ? '1 neue Nachricht' : `${me.unreadMessages} neue Nachrichten`} onPress={() => router.navigate('/shop/messages' as any)} />}
      </List>}
      {s && <Button label={d!.visible ? 'Laden ansehen' : 'Vorschau ansehen'} kind="outline" icon="eye" onPress={() => router.push(`/shops/${s.id}` as any)} />}
      {!steps.length && <Empty icon="store" title="Gleich geht es los" text="Der Bereich für Geschäfte wird für dein Konto gerade freigeschaltet. Fragen beantwortet dir unser Support." />}
      {!!show.length && <View><T w="bold" size={18} color={C.navy} accessibilityRole="header">{s ? 'Das kannst du noch machen' : 'So geht es los'}</T>
        {show.map((x, i) => <Step key={x.title} first={!i} {...x} onPress={() => router.navigate(x.to as any)} />)}</View>}
      {s && <View><T w="bold" size={18} color={C.navy} accessibilityRole="header" style={{ marginBottom: 10 }}>Schnell erledigt</T>
        <List>
          <Row icon="tag" label="Artikel und Neuigkeiten" onPress={() => router.navigate('/shop/items' as any)} />
          <Row icon="clock" label="Öffnungszeiten ändern" onPress={() => router.push('/shop/profile' as any)} />
          <Row icon="chart" label="Statistik" onPress={() => router.push('/shops/more/stats' as any)} />
        </List></View>}
    </Screen>
  );
}
