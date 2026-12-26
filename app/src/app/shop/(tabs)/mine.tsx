/* „Mein Laden“: Profil, Impressum, Abo, Webseite und die Einstellungen des Kontos */
import { router } from 'expo-router';
import { Bell, HeaderTitle, List, Row, Screen, T } from '@/components/ui';
import { AccountEnd } from '@/components/AccountEnd';
import { ContactCheck } from '@/components/ContactCheck';
import { More, useMyShop } from '@/components/ShopManage';
import { C } from '@/lib/theme';
import { openLegal, useTermsLive } from '@/lib/legal';
import { refreshAll, useMe } from '@/lib/session';
import { shopsLive } from '@/lib/shops';
import { localLive } from '@/lib/local';
import { useDesk } from '@/lib/desk';

const STATE = { pending: 'In Prüfung', approved: 'Freigegeben', rejected: 'Bitte korrigieren' };
const Head = ({ children }: { children: string }) => <T w="bold" size={17} color={C.navy} accessibilityRole="header" style={{ marginTop: 6, marginBottom: -4 }}>{children}</T>;

export default function ShopAccount() {
  const desk = useDesk(), me = useMe(), live = shopsLive(), q = useMyShop(live), d = q.data, termsLive = useTermsLive();
  const go = (p: string) => () => router.push(p as any);
  return (
    <Screen header={<HeaderTitle title={desk ? 'Konto' : 'Mein Laden'} right={<Bell />} />} onRefresh={refreshAll} refreshing={q.isRefetching}>
      <ContactCheck me={me} what="deinen Laden zu zeigen" />
      <List>
        {live && <Row icon="store" label={d && !d.shop ? 'Laden anlegen' : 'Profil und Öffnungszeiten'} onPress={go('/shop/profile')} />}
        <Row icon="doc" label="Adresse und Impressum" value={d?.business ? STATE[d.business] : undefined} onPress={go('/market/business')} />
        {localLive() && <Row icon="monitor" label="Eigene Webseite" onPress={go('/local')} />}
      </List>
      {d?.shop && <More d={d} desk={false} />}
      <Head>Einstellungen</Head>
      <List>
        <Row icon="user" label={`${me.firstName} ${me.lastName}`} />
        <Row icon="mail" label={me.email} value="Ändern" onPress={go('/edit/email')} />
        <Row icon="phone" label={me.phone ?? 'Keine Handynummer'} value="Ändern" onPress={go('/edit/phone')} />
        <Row icon="bell" label="Benachrichtigungen einstellen" onPress={go('/settings')} />
        <Row icon="sun" label="Design" onPress={go('/design')} />
        <Row icon="lock" label="Passwort" onPress={go('/password')} />
        <Row icon="shield" label="Sicherheit & Sitzungen" onPress={go('/security')} />
      </List>
      <Head>Hilfe & Rechtliches</Head>
      <List>
        <Row icon="headset" label="Hilfe & Support" onPress={go('/help')} />
        <Row icon="doc" label="Datenschutz & meine Daten" onPress={go('/privacy')} />
        {termsLive && <Row label="AGB" onPress={() => openLegal('agb')} />}
        <Row label="Impressum von BringMove" onPress={() => openLegal('impressum')} />
      </List>
      <List><AccountEnd me={me} /></List>
    </Screen>
  );
}
