/* Profil → „Freunde werben“ (Empfehlungsprogramm, referrals.ts): Code/Link teilen, Guthaben, Empfehlungen.
 * Erscheint nur, wenn das Programm serverseitig freigeschaltet ist (me.referral). */
import { Platform, Share, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Chip, Empty, HeaderSub, Info, List, Loading, Row, Screen, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { C } from '@/lib/theme';
import { get, type ReferralInfo } from '@/lib/api';
import { dmy, money } from '@/lib/format';
import { useSession } from '@/lib/session';

const TONE: Record<string, 'green' | 'grey' | 'orange' | 'blue'> = { granted: 'green', pending: 'grey', waiting: 'blue', budget: 'blue', review: 'blue', rejected: 'orange', expired: 'grey', reversed: 'orange' };

export default function Referrals() {
  const { showToast } = useSession();
  const q = useQuery({ queryKey: ['referrals'], queryFn: () => get<ReferralInfo>('/referrals'), refetchOnMount: 'always' });
  if (q.isError) return <Screen header={<HeaderSub title="Freunde werben" />}><Empty icon="gift" title="Zurzeit nicht verfügbar" text="Das Empfehlungsprogramm ist gerade nicht aktiv." /></Screen>;
  const r = q.data;
  if (!r) return <Screen header={<HeaderSub title="Freunde werben" />}><Loading /></Screen>;
  const text = `Ich nutze BringMove für Transporte – mit meinem Link bekommst du nach deinem ersten Transport ab ${money(r.rules.minOrder)} ${money(r.refereeReward)} Guthaben: ${r.link}`;
  const share = async () => {
    if (Platform.OS === 'web') {
      const nav = (globalThis as any).navigator;
      if (nav?.share) { try { await nav.share({ text }); return; } catch { /* abgebrochen → kopieren */ } }
      try { await nav?.clipboard?.writeText?.(text); showToast({ title: 'Link kopiert', text: 'Füge ihn z. B. in WhatsApp ein.' }); } catch { /* nichts */ }
    } else Share.share({ message: text }).catch(() => {});
  };
  const copyCode = async () => { try { await (globalThis as any).navigator?.clipboard?.writeText?.(r.code); showToast({ title: 'Code kopiert' }); } catch { /* nichts */ } };
  const c = r.credit;
  return (
    <Screen header={<HeaderSub title={r.active ? 'Freunde werben' : 'Mein Guthaben'} />}>
      {r.active && <Card padded style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="gift" size={26} color={C.blue} /><T w="bold" size={18} color={C.navy}>Ihr bekommt beide {money(r.referrerReward)}</T></View>
        <T color={C.muted}>Teile deinen Link. Bucht dein Freund innerhalb von {r.rules.signupDays} Tagen seinen ersten Transport ab {money(r.rules.minOrder)}, bekommt ihr {r.rules.waitDays} Tage nach der Zustellung beide Guthaben.</T>
        <View style={{ alignItems: 'center', paddingVertical: 6 }}>
          <T size={13} color={C.muted}>Dein Code</T>
          <T w="bold" size={28} color={C.navy} style={{ letterSpacing: 4 }} accessibilityLabel={`Empfehlungscode ${r.code}`}>{r.code}</T>
        </View>
        <Button label="Link teilen" onPress={share} />
        {Platform.OS === 'web' && <Button label="Code kopieren" kind="outline" onPress={copyCode} />}
      </Card>}
      {!r.active && <Info tone="grey">Neue Empfehlungen sind gerade nicht möglich. Dein Guthaben kannst du weiter nutzen.</Info>}

      <T w="bold" size={18} color={C.navy}>Dein Guthaben</T>
      <Card padded style={{ gap: 6 }}>
        <T w="bold" size={26} color={c.balance < 0 ? C.red : C.navy} accessibilityLabel={`Guthaben ${money(c.balance)}`}>{money(c.balance)}</T>
        <T size={14} color={C.muted}>Wird bei deinen nächsten Transporten automatisch auf die Servicepauschale angerechnet (höchstens {money(r.rules.perOrderMax)} je Auftrag). Keine Auszahlung, nicht für Marktplatz-Käufe.</T>
        {c.lots.map((l, i) => <T key={i} size={14} color={C.muted}>{money(l.rest)} gültig bis {dmy(l.expiresAt)}</T>)}
      </Card>

      {r.referrals.length > 0 && <>
        <T w="bold" size={18} color={C.navy}>Deine Empfehlungen · {r.stats.successful} erfolgreich</T>
        <List>{r.referrals.map((x, i) => <Row key={i} label={x.firstName} value={dmy(x.at)} right={<Chip label={x.label} tone={TONE[x.status] ?? 'grey'} />} />)}</List>
      </>}

      {c.ledger.length > 0 && <>
        <T w="bold" size={18} color={C.navy}>Guthabenbuch</T>
        <List>{c.ledger.map((e, i) => <Row key={i} label={e.label} value={`${dmy(e.at)}${e.note ? ` · ${e.note}` : ''}`} right={<T w="bold" color={e.amount < 0 ? C.navy : C.green}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</T>} />)}</List>
      </>}
      <T size={12.5} color={C.muted}>Nur Kundenkonten. Pro Freund und Handynummer gibt es die Prämie einmal. Wird der erste Transport erstattet, wird nicht eingelöstes Guthaben zurückgebucht. Guthaben verfällt nach {r.rules.expiryMonths} Monaten.</T>
    </Screen>
  );
}
