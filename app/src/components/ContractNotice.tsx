/*
 * Vertragshinweis (Wunsch Eigentümer 21.12.2026): Vor jedem Abschluss deutlich zeigen, dass der Beförderungsvertrag
 * direkt zwischen Auftraggeber und Kurier zustande kommt und BringMove nur den Kontakt vermittelt.
 * Texte als Entwurf – vor dem Start anwaltlich prüfen lassen (docs/texte/VERTRAG_UND_EIGENVERANTWORTUNG.md).
 * variant: 'request' = Anfrage veröffentlichen, 'booking' = Buchung abschließen, 'offer' = Kurier gibt Angebot ab.
 */
import { View } from 'react-native';
import { Icon, T } from './ui';
import { C } from '@/lib/theme';

export const CONTRACT_TEXT = {
  request: {
    title: 'So kommt dein Auftrag zustande',
    lines: [
      'Kuriere schicken dir Angebote mit ihrem eigenen Preis. Du entscheidest, ob und welches du annimmst.',
      'Den Beförderungsvertrag schließt du direkt mit dem Kurier, den du auswählst.',
      'BringMove vermittelt nur den Kontakt und stellt die App bereit – BringMove ist nicht dein Vertragspartner für den Transport.',
    ],
  },
  booking: (partner: string) => ({
    title: `Dein Vertragspartner: ${partner}`,
    lines: [
      `Mit „Zahlungspflichtig buchen“ schließt du den Beförderungsvertrag direkt mit ${partner}.`,
      'BringMove vermittelt nur den Kontakt und ist nicht Vertragspartner des Transports.',
    ],
  }),
  offer: {
    title: 'Du handelst auf eigene Rechnung',
    lines: [
      'Mit deinem Angebot bietest du den Transport in eigenem Namen an. Nimmt der Kunde an, kommt der Vertrag direkt zwischen euch zustande.',
      'Preis, Zeit und ob du einen Auftrag übernimmst, entscheidest du selbst. BringMove vermittelt nur den Kontakt.',
    ],
  },
};

export function ContractNotice({ variant, partner }: { variant: 'request' | 'booking' | 'offer'; partner?: string }) {
  const t = variant === 'booking' ? CONTRACT_TEXT.booking(partner || 'dem Kurier') : CONTRACT_TEXT[variant];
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
