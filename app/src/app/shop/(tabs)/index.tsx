/* Start im Laden-Bereich: Stand der Prüfung, was noch fehlt, neue Reservierungen und Nachrichten */
import { Pressable, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Button, Empty, HeaderTitle, Icon, List, Loading, Row, Screen, T } from '@/components/ui';
import { ShopNotice, useMyShop } from '@/components/ShopManage';
import { PushCard } from '@/components/PushCard';
import { C, paint } from '@/lib/theme';
import { get } from '@/lib/api';
import { refreshAll, useMe } from '@/lib/session';
import { shopsLive, type ShopStats } from '@/lib/shops';
import { useAdsLive } from '@/lib/ads';
import { HomeHero, HomeSheet, homeCard } from '@/components/HomeHero';
import { HomeHead, HomeNow, HomeNumbers, HomeRows, HomeTiles, type HomeTile } from '@/components/HomeParts';
import { useDesk } from '@/lib/desk';
import { localLive, STATUS, type LocalMine } from '@/lib/local';
import { SETUP_STEPS, useSavedSetup } from '@/lib/shopsetup';

function Step({ done, title, text, onPress, first }: { done: boolean; title: string; text: string; onPress: () => void; first?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}${done ? ', erledigt' : ''}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: done ? 0 : 1.5, borderColor: C.lineStrong, backgroundColor: done ? C.greenFill : C.card }}>{done && <Icon name="check" size={17} color="#fff" strokeWidth={2.6} />}</View>
      <View style={{ flex: 1 }}><T w="semibold" size={16} color={C.navy}>{title}</T><T size={14} color={C.muted}>{text}</T></View>
      <Icon name="right" size={18} color={C.navySoft} />
    </Pressable>
  );
}

/** Einstieg in die geführte Einrichtung (shop/start), solange noch nichts abgeschickt ist */
function SetupCard({ step }: { step?: number }) {
  return <View style={{ gap: 12 }}>
    <View style={{ gap: 3 }}><T w="bold" size={18} color={C.navy} accessibilityRole="header">{step ? 'Dein Laden ist angefangen' : 'Richte deinen Laden ein'}</T>
      <T size={15} color={C.muted}>{step ? 'Deine Angaben sind noch da, du machst genau dort weiter.' : 'Name, Adresse, Öffnungszeiten und Impressum, Schritt für Schritt. Du kannst jederzeit aufhören und später weitermachen.'}</T></View>
    <Button label={step ? `Weitermachen: Schritt ${step} von ${SETUP_STEPS}` : 'Laden einrichten'} onPress={() => router.push('/shop/start' as any)} />
  </View>;
}

export default function ShopHome() {
  const desk = useDesk();
  const me = useMe(), live = shopsLive(), site = localLive();
  const q = useMyShop(live), l = useQuery({ queryKey: ['local'], queryFn: () => get<LocalMine>('/local/mine'), enabled: site });
  const ads = useAdsLive(), st = useQuery({ queryKey: ['shop-stats'], queryFn: () => get<ShopStats>('/shop/stats'), enabled: live && !!q.data?.shop && !desk });
  const saved = useSavedSetup(me.id);
  const d = q.data, s = d?.shop, open = d?.extras?.openReservations ?? 0;
  const header = <HeaderTitle title={s?.name ?? d?.businessName ?? 'Dein Geschäft'} right={<Bell />} />;
  if (desk && !live && site) return <Redirect href={'/local' as any} />; // am Computer ist die eigene Webseite die Startseite, solange es die Läden noch nicht für alle gibt
  if (live && q.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (live && (!d || (!s && saved === undefined))) return <Screen header={header}><Loading /></Screen>;
  // Neu: geführt einrichten. Liegen die Angaben zum Geschäft schon beim Team (oder kamen sie zurück), bleiben die einzelnen Formulare
  const setup = !!d && !s && (!d.business || !!saved);
  const steps = [
    ...(d && !setup ? [
      { done: !!d.business && d.business !== 'rejected', title: 'Angaben zum Geschäft', text: d.business === 'approved' ? 'Geprüft und freigegeben' : d.business === 'pending' ? 'Unser Team prüft sie gerade' : d.business === 'rejected' ? 'Bitte korrigieren' : 'Für dein Impressum, unser Team prüft sie', to: '/market/business' },
      { done: !!s, title: 'Laden anlegen', text: 'Name, Kategorie, Beschreibung und Öffnungszeiten', to: d.business ? '/shop/profile' : '/market/business' },
      { done: !!s?.articles.length, title: 'Artikel zeigen (freiwillig)', text: 'Dein Laden ist auch ohne Artikel vollständig', to: '/shop/items' },
    ] : []),
    ...(site ? [{ done: !!l.data?.site, title: 'Eigene Webseite (freiwillig)', text: 'Kostenlos, mit deinen Fotos und Texten', to: '/local' }] : []),
  ];
  const page = l.data?.site;
  // Handy: gleiche Anordnung wie bei Kunden und Kurieren (Vorschlag A, 26.12.2026). Am Computer bleibt die bisherige Übersicht
  if (!desk && (s || page)) {
    const go = (to: string) => () => router.navigate(to as any), todo = steps.filter(x => !x.done), state = page && STATUS[page.status], ready = !!d?.visible;
    const top = s ? { on: ready, title: !ready ? 'Noch nicht sichtbar' : s.open && s.open.label.length <= 30 ? s.open.label : 'Dein Laden ist sichtbar', text: ready ? (s.open && s.open.label.length > 30 ? s.open.label : 'Kunden sehen deinen Laden') : d!.business === 'approved' ? 'Einschalten kannst du ihn im Profil' : 'Erst nach der Prüfung durch unser Team', to: '/shop/profile' }
      : { on: page!.online, title: state!.label, text: page!.online ? 'Kunden sehen deine Webseite' : 'Nur du siehst deine Webseite', to: '/local' };
    const tiles: HomeTile[] = s ? [
      { icon: 'tag', label: 'Artikel', onPress: go('/shop/items') },
      { icon: 'megaphone', label: 'Neuigkeit posten', onPress: go('/shop/items?tab=news') },
      site ? { icon: 'monitor', label: page ? 'Meine Webseite' : 'Webseite anlegen', onPress: go('/local') } : { icon: 'chart', label: 'Statistik', onPress: () => router.push('/shops/more/stats' as any) },
      { icon: 'eye', label: ready ? 'Laden ansehen' : 'Vorschau ansehen', onPress: () => router.push(`/shops/${s.id}` as any) },
    ] : [
      { icon: 'pencil', label: 'Webseite bearbeiten', onPress: () => router.push('/local/edit' as any) },
      { icon: 'chart', label: 'Besucher ansehen', onPress: go('/local') },
      ads ? { icon: 'megaphone', label: 'Werbung buchen', onPress: () => router.push('/local/ads' as any) } : { icon: 'help', label: 'Hilfe', onPress: () => router.push('/help') },
      { icon: 'store', label: 'Mein Laden', onPress: go('/shop/mine') },
    ];
    const n = (x: number | null | undefined) => x == null ? '–' : String(x), visitors = s ? st.data?.views.now : page!.stats.visitors.now, stars = s?.rating == null ? '–' : s.rating.toFixed(1).replace('.', ',');
    const nums = [{ label: 'Besucher in 30 Tagen', v: n(visitors) }, { label: 'Follower', v: n(s ? s.followers : page!.stats.followers) }, s ? { label: 'Ø Bewertung', v: stars } : { label: 'Besucher heute', v: n(page!.stats.today.visitors) }];
    return (
      <Screen bleed padded={false} gap={0} onRefresh={refreshAll} refreshing={q.isRefetching}>
        <HomeHero greeting={`Hallo ${me.firstName}!`} title={s?.name || d?.businessName || page?.draft.name || 'Dein Geschäft'} role="shop" image={d?.coverUrl} />
        <HomeSheet gap={16}>
          <View style={{ ...homeCard, backgroundColor: C.float, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 68 }}>
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: top.on && s?.open?.open !== false ? C.greenBright : paint('#8E98B0') }} />
            <View style={{ flex: 1 }}><T w="bold" size={17} color={top.on && s?.open?.open !== false ? C.green : C.navy}>{top.title}</T><T size={14} color={C.muted}>{top.text}</T></View>
            <Pressable onPress={go(top.to)} accessibilityRole="button" accessibilityLabel={s ? 'Profil und Öffnungszeiten ändern' : 'Webseite ansehen'} hitSlop={12}><T w="semibold" size={15} color={C.blue}>{s ? 'Ändern' : 'Ansehen'}</T></Pressable>
          </View>
          {d && <ShopNotice d={d} />}
          <HomeTiles items={tiles} />
          {open > 0 && <HomeNow warm icon="inbox" kicker="Wartet auf dich" title={open === 1 ? '1 neue Reservierung' : `${open} neue Reservierungen`} action="Antworten" onPress={go('/shop/desk')} />}
          {me.unreadMessages > 0 && <HomeNow icon="msg" kicker="Nachrichten" title={me.unreadMessages === 1 ? '1 neue Nachricht' : `${me.unreadMessages} neue Nachrichten`} action="Lesen" onPress={go('/shop/messages')} />}
          <PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Reservierungen und Nachrichten, auch wenn BringMove zu ist." />
          <View><HomeHead title="Deine Zahlen" action={s ? 'Mehr' : undefined} name="Mehr Zahlen" onAction={() => router.push('/shops/more/stats' as any)} /><HomeNumbers items={nums.map(x => ({ label: x.label, text: x.v, value: x.v }))} /></View>
          <View><HomeHead title={s ? 'Mach deinen Laden bekannter' : 'Das kannst du noch machen'} /><HomeRows rows={[
            ...todo.map(x => ({ icon: x.to === '/local' ? 'monitor' as const : x.to === '/shop/items' ? 'tag' as const : x.to === '/shop/profile' ? 'store' as const : 'doc' as const, label: x.title, text: x.text, onPress: go(x.to) })),
            ...(s ? [{ icon: 'clock' as const, label: 'Öffnungszeiten ändern', onPress: go('/shop/profile') }] : []),
            ...(ads && page?.online ? [{ icon: 'megaphone' as const, label: 'Anzeige in der App buchen', onPress: () => router.push('/local/ads' as any) }] : []),
            { icon: 'help' as const, label: 'Hilfe & Support', onPress: () => router.push('/help') },
          ]} /></View>
        </HomeSheet>
      </Screen>
    );
  }
  const show = s ? steps.filter(x => !x.done) : steps; // solange der Laden entsteht, bleiben erledigte Schritte als Überblick stehen
  if (!desk && (setup || steps.length)) return (
    <Screen bleed padded={false} gap={0} onRefresh={refreshAll} refreshing={q.isRefetching}>
      <HomeHero greeting={`Hallo ${me.firstName}!`} title={d?.businessName ?? 'Bring dein Geschäft zu BringMove'} role="shop" image={d?.coverUrl} />
      <HomeSheet gap={16}>
        {setup && <View style={{ ...homeCard, backgroundColor: C.float, padding: 16 }}><SetupCard step={saved?.step} /></View>}
        {!!steps.length && <View style={{ ...homeCard, backgroundColor: C.float, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2 }}><T w="bold" size={18} color={C.navy} accessibilityRole="header">{setup ? 'Das geht auch' : 'So geht es los'}</T>
          {steps.map((x, i) => <Step key={x.title} first={!i} {...x} onPress={() => router.navigate(x.to as any)} />)}</View>}
        {d && <ShopNotice d={d} />}
        {me.unreadMessages > 0 && <HomeNow icon="msg" kicker="Nachrichten" title={me.unreadMessages === 1 ? '1 neue Nachricht' : `${me.unreadMessages} neue Nachrichten`} action="Lesen" onPress={() => router.navigate('/shop/messages' as any)} />}
        <PushCard variant="prompt" text="Dein Handy meldet sich bei neuen Reservierungen und Nachrichten, auch wenn BringMove zu ist." />
      </HomeSheet>
    </Screen>
  );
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
      {setup && <SetupCard step={saved?.step} />}
      {!steps.length && !setup && <Empty icon="store" title="Gleich geht es los" text="Der Bereich für Geschäfte wird für dein Konto gerade freigeschaltet. Fragen beantwortet dir unser Support." />}
      {!!show.length && <View><T w="bold" size={18} color={C.navy} accessibilityRole="header">{s ? 'Das kannst du noch machen' : setup ? 'Das geht auch' : 'So geht es los'}</T>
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
