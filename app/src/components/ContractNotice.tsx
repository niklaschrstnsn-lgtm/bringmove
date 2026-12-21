/*
 * Vertragshinweis (Wunsch Eigentümer 21.12.2026): Vor jedem Abschluss deutlich zeigen, dass der Vertrag über die Lieferung
 * direkt zwischen Auftraggeber und Kurier zustande kommt und BringMove nur den Kontakt vermittelt.
 * Texte als Entwurf – vor dem Start anwaltlich prüfen lassen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * variant: 'request' = Anfrage veröffentlichen, 'offer' = Kurier gibt Angebot ab. Beim Buchen steht der Satz fest über dem Knopf (WithdrawalCheck).
 */
import { View } from 'react-native';
import { Icon, T } from './ui';
import { C } from '@/lib/theme';

/** Wortlaut vom Eigentümer vorgegeben (21.12.2026) */
export const CONTRACT_SENTENCE = 'Der Vertrag über die Lieferung kommt ausschließlich direkt zwischen Auftraggeber und Kurier zustande. BringMove vermittelt lediglich den Kontakt.';
export const CONTRACT_TEXT = {
  request: {
    title: 'So kommt dein Auftrag zustande',
    lines: [
      'Kuriere schicken dir Angebote mit ihrem eigenen Preis. Du entscheidest, ob und welches du annimmst.',
      CONTRACT_SENTENCE,
      'Den Lieferpreis zahlst du direkt an den Kurier. An BringMove geht nur die Servicegebühr, wenn du buchst.',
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

export function ContractNotice({ variant }: { variant: 'request' | 'offer' }) {
  const t = CONTRACT_TEXT[variant];
  return (
    <View accessibilityRole="summary" accessibilityLabel={`${t.title}. ${t.lines.join(' ')}`}
      style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#FFF6EC', borderWidth: 1.5, borderColor: '#FFD3A6' }}>
      <Icon name="doc" size={24} color={C.accent} />
      <View style={{ flex: 1, gap: 5 }}>
        <T w="bold" size={15.5} color={C.navy}>{t.title}</T>
        {t.lines.map(l => <T key={l} size={13.5} color={C.ink}>{l}</T>)}
      </View>
    </View>
  );
}
