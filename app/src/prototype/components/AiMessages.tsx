/*
 * KI-Nachrichten zu einem Auftrag (Entscheidung des Eigentümers, 17.12.2026):
 * Die KI schlägt nur vor. Gesendet wird erst, wenn du tippst – außer bei Standard-Rückfragen, die du selbst erlaubt hast.
 * Alles ist simuliert: Es bekommt niemand Echtes eine Nachricht.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ChoiceChips, Field, Info, LinkBtn, Sheet, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { p } from '../config';
import { AI_NOTE, contactFindings, draftFor, type Template } from '../ai/messages';
import { nameOf, pendingTemplates, participantId, useProto, type Order, type Who } from '../store';
import { Kicker } from './Cards';

const ROLE: Record<Who, string> = { shop: 'Geschäft', driver: 'Fahrer', provider: 'Monteur', seller: 'Verkäufer' };

/** Wer bei diesem Auftrag angeschrieben werden kann – Verkäufer nur bei einem Marktplatz-Artikel */
const recipients = (o: Order): Who[] => (['seller', 'shop', 'driver', 'provider'] as Who[]).filter(w => w === 'seller' ? !!o.offer.listingId : !!participantId(o, w));

type Draft = { to: Who; text: string; templateId?: string };

export function AiMessages({ o }: { o: Order }) {
  const { aiAllow, sendMessage, discardSuggestion } = useProto();
  const [draft, setDraft] = useState<Draft | null>(null);
  const asks = pendingTemplates(o).filter(t => !aiAllow?.[t.id]);
  const who = recipients(o);

  const open = (t?: Template) => {
    const to = t?.to ?? who[0];
    if (to) setDraft({ to, text: t ? t.text : draftFor(to, o), templateId: t?.id });
  };

  return (
    <View style={{ gap: 10 }}>
      {asks.map(t => (
        <Card key={t.id} padded style={{ gap: 8, borderColor: C.blue }} accessibilityLabel={`Vorschlag: ${t.label}`}>
          <Kicker>Die KI würde nachfragen</Kicker>
          <T size={13} color={C.muted}>{`An ${nameOf(o, t.to)} (${ROLE[t.to]}) · noch nicht gesendet`}</T>
          <T size={15} color={C.ink}>{`„${t.text}“`}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button small label="Freigeben und senden" onPress={() => sendMessage(o.id, t.to, t.text, 'released', t.id)} />
            <Button small kind="outline" label="Bearbeiten" onPress={() => open(t)} />
            <Button small kind="link" label="Verwerfen" onPress={() => discardSuggestion(o.id, t.id)} />
          </View>
        </Card>
      ))}
      {who.length > 0 && <Button kind="outline" label="Nachricht mit KI vorbereiten" onPress={() => open()} />}
      <LinkBtn label="KI-Einstellungen" size={14.5} onPress={() => router.push(p('/ai'))} />
      {draft && <DraftSheet o={o} draft={draft} who={who} onChange={setDraft} onClose={() => setDraft(null)}
        onSend={() => { sendMessage(o.id, draft.to, draft.text, 'released', draft.templateId); setDraft(null); }}
        onDiscard={() => { discardSuggestion(o.id, draft.templateId); setDraft(null); }} />}
    </View>
  );
}

function DraftSheet({ o, draft, who, onChange, onClose, onSend, onDiscard }: {
  o: Order; draft: Draft; who: Who[]; onChange: (d: Draft) => void; onClose: () => void; onSend: () => void; onDiscard: () => void;
}) {
  const hints = contactFindings(draft.text);
  // Bei einer Vorlage bleibt der Empfänger fest; bei einer freien Nachricht schlägt die KI beim Wechsel einen neuen Entwurf vor
  const pickTo = (to: Who) => onChange({ ...draft, to, text: draft.templateId ? draft.text : draftFor(to, o) });
  return (
    <Sheet visible onClose={onClose} title="Nachricht mit KI vorbereiten"
      actions={<><Button label="Senden (Test)" disabled={!draft.text.trim()} onPress={onSend} /><Button label="Verwerfen" kind="link" onPress={onDiscard} /></>}>
      <T size={13.5} color={C.muted}>An</T>
      <ChoiceChips options={(draft.templateId ? [draft.to] : who).map(w => ({ value: w, label: `${nameOf(o, w)} (${ROLE[w]})` }))} value={draft.to} onChange={pickTo} />
      <Field label="Entwurf der KI – frei änderbar" value={draft.text} onChangeText={text => onChange({ ...draft, text })} multiline />
      {hints.length > 0 && <Info icon="alert">{`Im Entwurf erkannt: ${hints.join(', ')}. Für deine Sicherheit: Bleib lieber hier im BringMove-Chat. Senden kannst du trotzdem.`}</Info>}
      <T size={12.5} color={C.muted}>{`Wird mit dem Hinweis „${AI_NOTE}“ gesendet. Nichts geht raus, bevor du tippst. Simuliert – niemand Echtes bekommt die Nachricht.`}</T>
    </Sheet>
  );
}
