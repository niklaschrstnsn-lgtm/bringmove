/*
 * Vertragshinweis (Wunsch Eigentümer 21.12.2026): Vor jedem Abschluss deutlich zeigen, dass der Vertrag über die Lieferung
 * direkt zwischen Auftraggeber und Kurier zustande kommt und BringMove nur den Kontakt vermittelt.
 * Texte als Entwurf – vor dem Start anwaltlich prüfen lassen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * variant: 'request' = Anfrage veröffentlichen, 'offer' = Kurier gibt Angebot ab. Beim Buchen steht der Satz fest über dem Knopf (WithdrawalCheck).
 */
import { View } from 'react-native';
import { Icon, T, say } from './ui';
import { C } from '@/lib/theme';
import { useFees } from '@/lib/fees';

/** Wortlaut vom Eigentümer vorgegeben (21.12.2026) */
export const CONTRACT_SENTENCE = 'Der Vertrag über die Lieferung kommt ausschließlich direkt zwischen Auftraggeber und Kurier zustande. BringMove vermittelt lediglich den Kontakt.';
export const CONTRACT_TEXT = {
  request: {
    title: 'So kommt dein Auftrag zustande',
    lines: [
      'Kuriere schicken dir Angebote mit ihrem eigenen Preis. Du entscheidest, ob und welches du annimmst.',
      CONTRACT_SENTENCE,
      'Du zahlst erst beim Buchen: Lieferpreis plus Servicegebühr, zusammen über BringMove.',
    ],
  },
  offer: {
    title: 'Du handelst auf eigene Rechnung',
    lines: [
      CONTRACT_SENTENCE,
      'Preis, Zeit und ob du einen Auftrag übernimmst, entscheidest du selbst. Ablehnen hat keine Nachteile.',
    ],
  },
};

/** Zahlungszeile, solange sich beide direkt bezahlen (lib/fees.ts) */
const DIRECT_LINE = 'Du zahlst erst bei der Übergabe, direkt an den Kurier. BringMove kostet dich nichts.';

export function ContractNotice({ variant }: { variant: 'request' | 'offer' }) {
  const { direct } = useFees(), base = CONTRACT_TEXT[variant];
  const t = variant === 'request' && direct ? { ...base, lines: [...base.lines.slice(0, -1), DIRECT_LINE] } : base;
  return (
    <View accessibilityRole="summary" accessibilityLabel={say(`${t.title}. ${t.lines.join(' ')}`)}
      style={{ flexDirection: 'row', gap: 10, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.lineStrong }}>
      <Icon name="doc" size={20} color={C.blue} />
      <View style={{ flex: 1, gap: 5 }}>
        <T w="bold" size={15} color={C.navy}>{t.title}</T>
        {t.lines.map(l => <T key={l} size={13.5} color={C.ink}>{l}</T>)}
      </View>
    </View>
  );
}
