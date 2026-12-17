/*
 * Zusatzansichten des Prototyps (alle mit Ausbaustufe gekennzeichnet):
 * Pilot – Kennzahlen des Marktstarts (Zielwerte = Vorschläge, Messwerte nur aus den simulierten Prototyp-Daten)
 * Senior – große, einfache Oberfläche; Angehörige dürfen ansehen und vorschlagen, nie bezahlen oder bestätigen
 * Einnahmen – Rechnung je Kategorie aus docs/ALL_IN_ONE_WIRTSCHAFT.md, unbekannte Werte als Annahme markiert
 * Konto – ein Konto, mehrere Rollen (Entscheidung offen)
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Button, Card, Chip, Info, SectionHeader, T, Toggle } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { p } from '../config';
import { finished, useProto } from '../store';
import { platformRevenue } from '../project';
import { ProtoScreen, StageTag, SubHeader } from '../components/Proto';
import { PIcon, type ProtoIconName } from '../components/ProtoIcon';
import { Kicker } from '../components/Cards';
import { ask } from './Home';
import { useVoice } from '../ai/voice';
import { setConsent, useConsent } from '../ai/consent';
import { VOICE_TEXT } from '../components/Consent';

const pct = (n: number) => `${Math.round(n * 100)} %`;

/* ---------- Pilot-Kennzahlen ---------- */
export function Pilot() {
  const { projects, orders } = useProto();
  const parts = projects.flatMap(pr => pr.parts.filter(pt => pt.kind !== 'purchase'));
  const withTwo = parts.filter(pt => pt.offers.length >= 2).length;
  const booked = projects.filter(pr => pr.bookedAt);
  const done = orders.filter(finished).length;
  const rev = booked.reduce((n, pr) => n + pr.parts.reduce((m, pt) => m + platformRevenue(pr, pt), 0), 0);
  const rows: { k: string; why: string; goal: string; now: string }[] = [
    { k: 'Anfragen mit ≥ 2 Angeboten in 3 Std.', why: 'Liquidität – die wichtigste Zahl', goal: '≥ 70 %', now: parts.length ? pct(withTwo / parts.length) : '–' },
    { k: 'Gebuchte Projekte', why: 'Passen Preis und Angebot?', goal: 'nach 4 Wochen festlegen', now: projects.length ? pct(booked.length / projects.length) : '–' },
    { k: 'Ohne Problemfall erledigt', why: 'Qualität', goal: '≥ 95 %', now: done ? '100 % (simuliert)' : '–' },
    { k: 'Ø Bewertung beider Seiten', why: 'Vertrauen', goal: '≥ 4,5', now: 'noch keine' },
    { k: 'Plattform-Umsatz je Projekt', why: 'Beispielrechnung vor Zahlungs-, Support- und Schadenkosten; Montage mit angenommenen 12 % – nicht beschlossen', goal: 'Deckungsbeitrag > 0', now: booked.length ? money(rev / booked.length) : '–' },
    { k: 'Aufträge je aktivem Anbieter / Monat', why: 'Bleiben Anbieter?', goal: '≥ 3', now: '–' },
  ];
  return (
    <ProtoScreen header={<SubHeader title="Pilot-Kennzahlen" sub="Kaufen – Liefern – Aufbauen" right={<StageTag stage="start" small />} />}>
      <Info icon="alert">Zielwerte sind Vorschläge (Annahmen), die vor dem Start festgelegt werden. „Im Prototyp“ zählt nur die simulierten Beispiel-Vorgänge auf diesem Gerät – das sind keine echten Messwerte.</Info>
      {rows.map(r => (
        <Card key={r.k} padded style={{ gap: 4 }}>
          <T w="bold" size={15} color={C.navy}>{r.k}</T>
          <T size={12.5} color={C.muted}>{r.why}</T>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
            <View style={{ flex: 1 }}><Kicker>Ziel (Vorschlag)</Kicker><T w="semibold">{r.goal}</T></View>
            <View style={{ flex: 1 }}><Kicker color={C.muted}>Im Prototyp</Kicker><T w="semibold">{r.now}</T></View>
          </View>
        </Card>
      ))}
      <Info tone="grey">Bewertet wird frühestens ab 100 abgeschlossenen Vorgängen. Neue Kategorien erst, wenn die Kernzahlen 8 Wochen am Stück erreicht sind (siehe docs/ALL_IN_ONE_MARKTSTART.md).</Info>
    </ProtoScreen>
  );
}

/* ---------- Senior-Modus ---------- */
const BIG: { label: string; icon: ProtoIconName; q: string }[] = [
  { label: 'Einkauf bringen lassen', icon: 'cart', q: 'Ich brauche Lebensmittel nach Hause gebracht.' },
  { label: 'Etwas abholen lassen', icon: 'box', q: 'Kann jemand heute ein Paket für mich abholen?' },
  { label: 'Hilfe zu Hause', icon: 'heart', q: 'Ich brauche jemanden, der mir beim Tragen hilft.' },
];
export function Senior() {
  const consent = useConsent();
  const voiceOn = consent.voice === true;
  const [suggestion, setSuggestion] = useState<'open' | 'kept' | 'dropped'>('open');
  const voice = useVoice();
  return (
    <ProtoScreen header={<SubHeader title="Einfach & groß" sub="Senior-Modus" right={<StageTag stage="vision" small />} />}>
      <T w="extrabold" size={30} color={C.navy} style={{ lineHeight: 36 }}>Was brauchst du heute?</T>
      {BIG.map(b => (
        <Pressable key={b.label} onPress={() => ask(b.q)} accessibilityRole="button" accessibilityLabel={b.label}
          style={({ pressed }) => [{ flexDirection: 'row', gap: 16, alignItems: 'center', backgroundColor: '#fff', borderRadius: 20, borderWidth: 2, borderColor: C.line, padding: 20, minHeight: 88 }, pressed && { backgroundColor: C.soft }]}>
          <PIcon name={b.icon} size={34} color={C.blue} />
          <T w="bold" size={22} color={C.navy} style={{ flex: 1 }}>{b.label}</T>
        </Pressable>
      ))}

      <SectionHeader title="Sprechen statt tippen" />
      <Card padded style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T w="semibold" size={18} style={{ flex: 1 }}>Spracheingabe erlauben</T>
          <Toggle value={voiceOn} onChange={v => setConsent('voice', v)} label="Spracheingabe erlauben" />
        </View>
        <T size={15} color={C.muted}>{`Standardmäßig aus. ${VOICE_TEXT} Diese Einstellung gilt für den ganzen Prototyp: Ist sie aus, sind alle Mikrofone ausgeblendet.${voice.available ? '' : ' Auf diesem Gerät gibt es keine Spracherkennung.'}`}</T>
        {voiceOn && voice.available && <Button label="Jetzt sprechen" onPress={() => router.push(p('/assistant'))} />}
      </Card>

      <SectionHeader title="Familie hilft mit" />
      <Card padded style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Avatar initials="AN" color="#0F766E" size={48} />
          <View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>Anna (Tochter)</T><T size={14} color={C.muted}>darf ansehen und vorschlagen</T></View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label="Ansehen ✓" tone="green" /><Chip label="Vorschlagen ✓" tone="green" /><Chip label="Bezahlen ✗" tone="grey" /><Chip label="Bestätigen ✗" tone="grey" />
        </View>
        {suggestion === 'open' && <View style={{ gap: 8, backgroundColor: C.soft2, borderRadius: 14, padding: 14 }}>
          <T w="semibold" size={17}>Anna schlägt vor: „Wocheneinkauf am Freitag, 14–16 Uhr“</T>
          <T size={15} color={C.muted}>Nur ein Vorschlag – nichts ist gebucht. Du entscheidest.</T>
          <Button label="Ansehen und selbst entscheiden" onPress={() => { setSuggestion('kept'); ask('Ich brauche am Freitag zwischen 14 und 16 Uhr meinen Wocheneinkauf nach Hause gebracht.'); }} />
          <Button label="Nein, danke" kind="link" onPress={() => setSuggestion('dropped')} />
        </View>}
        {suggestion !== 'open' && <T size={15} color={C.muted}>{suggestion === 'kept' ? 'Du hast dir Annas Vorschlag angesehen.' : 'Vorschlag abgelehnt – Anna sieht nur, dass du ihn gelesen hast.'}</T>}
      </Card>
      <Info tone="grey">Keine Zahlung ohne deine ausdrückliche Zustimmung. Angehörige können nie für dich bezahlen oder bestätigen. Rechtlich offen: Reicht eine Einwilligung oder braucht es eine Vollmacht? (docs/ALL_IN_ONE_RECHT.md)</Info>
    </ProtoScreen>
  );
}

/* ---------- Einnahmen je Kategorie ---------- */
type Rev = { k: string; model: string; value: string; db: string; assumed: boolean; stage: 'start' | 'later' | 'vision'; note: string };
const REVENUE: Rev[] = [
  { k: 'Transport groß', model: '10 % vom Fahrerpreis + 2 € Pauschale (bestehend)', value: 'Fahrerpreis 45 €', db: '≈ 3,30 €', assumed: false, stage: 'start', note: 'Gebühren entschieden; Kosten (Zahlung, Support, Schaden) sind Annahmen' },
  { k: 'Marktplatz privat', model: 'Käufer 5 %, mind. 0,50 € (bestehend)', value: 'Artikel 80 €', db: '≈ 0,70 €', assumed: false, stage: 'start', note: 'Allein kaum tragfähig, Zubringer für Transport und Montage' },
  { k: 'Montage', model: 'Annahme: 12 % vom Monteurpreis – nicht beschlossen', value: '60 €', db: '≈ 3,50 €', assumed: true, stage: 'start', note: 'Gebühr noch nicht entschieden' },
  { k: 'Kauf + Transport + Montage', model: 'Summe der Teile, keine Doppelgebühr', value: '80 + 45 + 60 €', db: '≈ 10 €', assumed: true, stage: 'start', note: 'Bestes Verhältnis – deshalb Start' },
  { k: 'Kurier klein', model: 'Vorschlag: Mindestpreis statt 10 % + 2 €', value: 'Fahrerpreis 9 €', db: '≈ 1,40 €', assumed: true, stage: 'later', note: 'Nur gebündelt sinnvoll' },
  { k: 'Blumen / Geschenke', model: 'Vorschlag: Shop-Provision 10–15 % + Lieferung', value: 'Ware 35 € + Lieferung 6 €', db: '≈ 4,10 €', assumed: true, stage: 'later', note: 'Zahlungsbereitschaft der Läden unbekannt' },
  { k: 'Reinigung / Garten', model: 'Vorschlag: erste Buchung + Anbieter-Abo', value: '90 €', db: '≈ 7 € einmalig', assumed: true, stage: 'later', note: 'Umgehung sehr hoch – Provision trägt nicht' },
  { k: 'Restaurants', model: 'Provision (offen)', value: '30 €', db: 'unsicher bis negativ', assumed: true, stage: 'vision', note: 'Nicht selbst aufbauen, eher Partner' },
  { k: 'Lebensmittel', model: 'Liefergebühr + geringe Provision (offen)', value: '50 €', db: 'unsicher bis negativ', assumed: true, stage: 'vision', note: 'Zuletzt' },
];
export function Revenue() {
  const { projects, orders } = useProto();
  const proto = projects.filter(pr => pr.bookedAt).reduce((n, pr) => n + pr.parts.reduce((m, pt) => m + platformRevenue(pr, pt), 0), 0);
  return (
    <ProtoScreen header={<SubHeader title="Einnahmen je Kategorie" sub="Beispielrechnung, nur intern" />}>
      <Info icon="alert">Transportgebühren gelten nur für Transport. Alles mit „Annahme“ ist nicht entschieden und muss gemessen oder vertraglich geklärt werden. Deckungsbeitrag = Plattformumsatz − Zahlungsgebühr − Support − Erstattungen − Schaden.</Info>
      {REVENUE.map(r => (
        <Card key={r.k} padded style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><T w="bold" size={15.5} color={C.navy}>{r.k}</T><StageTag stage={r.stage} small />{r.assumed && <Chip label="Annahme" tone="orange" />}</View>
          <T size={13.5}>{r.model}</T>
          <T size={13} color={C.muted}>Ø Wert {r.value} · Deckungsbeitrag {r.db}</T>
          <T size={12.5} color={C.muted}>{r.note}</T>
        </Card>
      ))}
      <Card padded style={{ gap: 4 }}>
        <Kicker>Im Prototyp (simuliert)</Kicker>
        <T>{`${projects.filter(pr => pr.bookedAt).length} gebuchte Projekte · ${orders.length} Aufträge · Plattform-Umsatz aus Projekten ${money(proto)}`}</T>
      </Card>
    </ProtoScreen>
  );
}

/* ---------- Ein Konto, mehrere Rollen ---------- */
const ROLES: { k: string; icon: ProtoIconName; state: string; ok: boolean }[] = [
  { k: 'Kundin', icon: 'user', state: 'aktiv', ok: true },
  { k: 'Verkäuferin (Marktplatz)', icon: 'tag', state: 'aktiv – geht schon heute für alle Konten', ok: true },
  { k: 'Fahrerin', icon: 'truck', state: 'nicht freigeschaltet – braucht Prüfung, Gewerbe, Versicherung', ok: false },
  { k: 'Monteurin', icon: 'wrench', state: 'nicht freigeschaltet – braucht Gewerbe und Betriebshaftpflicht', ok: false },
];
export function Account() {
  return (
    <ProtoScreen header={<SubHeader title="Mein Konto" sub="Ein Konto, mehrere Rollen" right={<StageTag stage="vision" small />} />}>
      <Card padded style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar initials="SO" color={C.blue} size={52} />
        <View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>Sophie (Beispielkonto)</T><T size={13.5} color={C.muted}>Jede Rolle hat einen eigenen Prüfstatus</T></View>
      </Card>
      {ROLES.map(r => (
        <Card key={r.k} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
          <PIcon name={r.icon} size={22} color={r.ok ? C.blue : C.muted} />
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>{r.k}</T><T size={13} color={C.muted}>{r.state}</T></View>
          <Chip label={r.ok ? 'aktiv' : 'Prüfung nötig'} tone={r.ok ? 'green' : 'grey'} />
        </Card>
      ))}
      <Card onPress={() => router.push(p('/ai'))} accessibilityLabel="KI & Einverständnis" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
        <PIcon name="brain" size={22} color={C.blue} />
        <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>KI & Einverständnis</T><T size={13} color={C.muted}>Was die KI für dich tun darf · Protokoll</T></View>
        <PIcon name="right" size={18} />
      </Card>
      <Info icon="alert">Entscheidung offen: Heute gilt im echten Projekt „kein Mehrfachrollen-Umbau“. Mehrfachrollen kämen später nur als Ergänzung (neue Tabelle), die Hauptrolle bliebe. Hier nur zur Ansicht.</Info>
    </ProtoScreen>
  );
}
