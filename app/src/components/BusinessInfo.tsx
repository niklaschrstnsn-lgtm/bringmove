/* Marktplatz: Pflichtangaben eines Händlers (Impressum, Widerrufsbelehrung, AGB) bzw. Hinweis beim Privatverkauf.
 * Texte zum Privatverkauf sind vorläufig [RECHT] – Formulierung prüfen lassen (docs/LEGAL_CHECKLIST.md). */
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Info, LinkBtn, Sheet, T } from '@/components/ui';
import { C } from '@/lib/theme';
import type { BusinessInfo } from '@/lib/api';

export function Impressum({ b }: { b: BusinessInfo }) {
  const [text, setText] = useState<'withdrawal' | 'terms' | null>(null);
  const reg = b.registerNo ? `${b.registerCourt ?? ''} ${b.registerNo}`.trim() : null;
  return (
    <Card padded style={{ gap: 4 }}>
      <T w="bold" size={16} color={C.navy}>Impressum des Händlers</T>
      <T>{b.name} ({b.legalForm})</T>
      <T>{b.street}, {b.zip} {b.city}</T>
      <T>Vertreten durch: {b.representative}</T>
      <T>E-Mail: {b.email} · Telefon: {b.phone}</T>
      {reg && <T>Register: {reg}</T>}
      <T>{b.vatId ? `USt-IdNr.: ${b.vatId}` : 'Kleinunternehmer nach § 19 UStG'}</T>
      <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap', marginTop: 4 }}>
        <LinkBtn label="Widerrufsbelehrung" icon="doc" size={14} onPress={() => setText('withdrawal')} />
        {!!b.terms && <LinkBtn label="AGB des Händlers" icon="doc" size={14} onPress={() => setText('terms')} />}
      </View>
      <Sheet visible={!!text} onClose={() => setText(null)} title={text === 'terms' ? 'AGB des Händlers' : 'Widerrufsbelehrung'} actions={<Button label="Schließen" onPress={() => setText(null)} />}>
        <T>{text === 'terms' ? b.terms : b.withdrawal}</T>
      </Sheet>
    </Card>
  );
}

/** Hinweis für Käufer je nach Verkäuferart */
export function SellerTypeNote({ business }: { business: boolean }) {
  return business
    ? <Info>Gewerblicher Verkauf: Es gelten das gesetzliche Widerrufsrecht und die Gewährleistung des Händlers. Die Angaben unten stammen vom Händler; BringMove hat das Händlerprofil geprüft.</Info>
    : <Info tone="grey">Privatverkauf: Kein Widerrufsrecht, die Gewährleistung kann ausgeschlossen sein. Schau dir den Artikel vor dem Bezahlen an.</Info>;
}
