/*
 * „KI & Einverständnis“ (Entscheidung des Eigentümers, 17.12.2026):
 * Buchen nie ohne dein Tippen. Nachrichten einzeln freigeben – außer Standard-Rückfragen, die du hier erlaubst.
 * Erlaubnis jederzeit widerrufbar, alles wird protokolliert (ohne Nachrichtentext).
 */
import { View } from 'react-native';
import { Card, Empty, Info, SectionHeader, T, Toggle } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { hm } from '@/lib/format';
import { useProto } from '../store';
import { AI_NOTE, LOG_LABEL, NEVER_AUTO, TEMPLATES } from '../ai/messages';
import { ProtoScreen, SubHeader } from '../components/Proto';

export function AiSettings() {
  const { aiAllow, setAiAllow, aiLog } = useProto();
  return (
    <ProtoScreen header={<SubHeader title="KI & Einverständnis" sub="Was die KI für dich tun darf" />}>
      <Info icon="info">{`Die KI bereitet vor – du entscheidest. Jede Nachricht trägt den Hinweis „${AI_NOTE}“. Im Prototyp ist alles simuliert: Niemand Echtes bekommt eine Nachricht, nichts wird gebucht oder bezahlt.`}</Info>

      <SectionHeader title="KI-Nachrichten" />
      <T size={14} color={C.muted}>Standardmäßig fragt die KI vor jeder Nachricht. Diese festen Rückfragen darfst du vorab erlauben – ohne Zusagen, Preise oder Zahlungen. Du kannst das jederzeit wieder ausschalten.</T>
      {TEMPLATES.map(t => (
        <Card key={t.id} padded style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T w="semibold" size={16} style={{ flex: 1 }}>{t.label}</T>
            <Toggle value={!!aiAllow?.[t.id]} onChange={v => setAiAllow(t.id, v)} label={t.label} />
          </View>
          <T size={13.5} color={C.muted}>{`„${t.text}“`}</T>
        </Card>
      ))}

      <Card padded style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T w="semibold" size={16} style={{ flex: 1 }}>Buchen ohne dich – nicht möglich</T>
          <Toggle locked value={false} label="Buchen ohne dich – nicht möglich" />
        </View>
        <T size={13.5} color={C.muted}>Das lässt sich nie vorab erlauben – hier tippst immer du, oder ein Mensch aus dem Team entscheidet:</T>
        {NEVER_AUTO.map(x => <T key={x} size={14} color={C.ink}>{`• ${x}`}</T>)}
      </Card>

      <SectionHeader title="Was die KI für dich getan hat" />
      {aiLog?.length ? (
        <Card style={{ paddingVertical: 2 }}>
          {aiLog.map((e, i) => (
            <View key={`${e.at}-${i}`} style={[{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10 }, i ? { borderTopWidth: 1, borderTopColor: C.line } : null]}>
              <T size={13} color={C.muted} style={{ width: 42 }}>{hm(e.at)}</T>
              <View style={{ flex: 1 }}><T w="semibold" size={14.5} color={C.navy}>{LOG_LABEL[e.kind]}</T><T size={13} color={C.muted}>{e.text}</T></View>
            </View>
          ))}
        </Card>
      ) : <Empty icon="task" title="Noch nichts" text="Sobald die KI etwas für dich vorbereitet und du es freigibst, steht es hier – nur was und an wen, nie der Nachrichtentext." />}
    </ProtoScreen>
  );
}
