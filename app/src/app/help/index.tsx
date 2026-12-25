/** Hilfe & Support – Übersicht (Hub) im neuen Design. */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Info, List, Row, SectionHeader, T } from '@/components/ui';
import { HelpCard, HelpNote, HelpScreen, HelpSearch } from '@/components/Help';
import { C, easy } from '@/lib/theme';
import { useSession } from '@/lib/session';
import { get, type Case } from '@/lib/api';
import { FaqItem } from '@/lib/faq';
import { useFees } from '@/lib/fees';
import { helpSearch } from '@/lib/help';
import { openLegal, useTermsLive } from '@/lib/legal';

export const CASE_STEPS = ['Eingegangen', 'Wird geprüft', 'Rückfrage erforderlich', 'In Prüfung', 'Abgeschlossen'];

export default function Help() {
  const { token } = useSession();
  const termsLive = useTermsLive();
  const [q, setQ] = useState('');
  const cases = useQuery({ queryKey: ['cases'], queryFn: () => get<Case[]>('/cases'), enabled: !!token });
  const { direct } = useFees(), hits = helpSearch(q, direct);
  return (
    <HelpScreen title={'Hilfe & Support'} sub="Wir sind für dich da!">
      <HelpSearch value={q} onChange={setQ} placeholder="Deine Frage suchen …" />
      {q.trim() ? (hits.length ? hits.map(([a, b]) => <FaqItem key={a} q={a} a={b} />)
        : <T size={14} color={C.muted} center>Keine Treffer. Schreib uns gern über „Kontakt aufnehmen“.</T>) : <>
        {easy.on ? <HelpCard art="kunde" title="Hilfe zu Ihren Aufträgen" text="Anfragen, Angebote, Abholung und Bezahlung." onPress={() => router.push('/help/kunde')} /> : <HelpCard art="kunde" title="Ich bin Kunde" text="Antworten und Hilfe für unsere Kunden." onPress={() => router.push('/help/kunde')} />}
        {!easy.on && <HelpCard art="kurier" title="Ich bin Kurier" text="Informationen und Support für unsere Kuriere." onPress={() => router.push('/help/kurier')} />}
        <HelpCard art="fragen" title="Häufige Fragen" text="Die wichtigsten Fragen auf einen Blick." onPress={() => router.push('/help/faq')} />
        <HelpCard art="kontakt" title="Kontakt aufnehmen" text="Sofort-Antwort im Support-Chat, Gespräch mit einem Mitarbeiter oder Nachricht mit Foto." onPress={() => router.push('/help/kontakt')} />
        <HelpCard art="sicherheit" title="Sicherheit & Vertrauen" text="Alles rund um Sicherheit, Prüfungen und Datenschutz." onPress={() => router.push('/help/thema/sicherheit')} />
      </>}

      {/* Bestehende Hilfe-Wege bleiben erreichbar */}
      {!!cases.data?.length && <><SectionHeader title="Deine Fälle" /><List>{cases.data.map(c => <Row key={c.id} icon="doc" label={<View><T w="semibold">Fall-Nr. {c.id}</T><T size={13} color={C.muted}>{c.orderTitle} · {CASE_STEPS[c.step]}</T></View>} onPress={() => router.push(`/case/${c.id}`)} />)}</List></>}
      <SectionHeader title="Weitere Hilfe" />
      <List>
        <Row icon="warn" label="Problem mit einem Auftrag melden" onPress={() => router.push('/problem')} />
        <Row icon="msg" label="Idee oder Feedback" onPress={() => router.push({ pathname: '/help/kontakt', params: { grund: 'feedback' } })} />
      </List>
      <Info tone="grey"><T w="bold" size={15}>Bei Gefahr sofort 110 wählen.</T></Info>

      <HelpNote art="info" title="Unser Versprechen" text="Dein Anliegen ist uns wichtig. Wir helfen dir schnell, kompetent und zuverlässig." />

      {/* Rechtliches: von der Startseite aus über „Hilfe“ mit zwei Tipps erreichbar */}
      <SectionHeader title="Rechtliches" />
      <List>
        <Row icon="doc" label="Impressum" onPress={() => openLegal('impressum')} />
        <Row icon="shield" label="Datenschutzerklärung" onPress={() => openLegal('datenschutz')} />
        {termsLive ? <Row icon="doc" label="AGB" onPress={() => openLegal('agb')} /> : <Row icon="doc" label="AGB" value="Entwurf – gelten noch nicht" />}
      </List>
      <Button label="Zurück zur Startseite" kind="outline" onPress={() => router.replace('/')} />
    </HelpScreen>
  );
}
