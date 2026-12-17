/*
 * Marktstart-Ablauf „Kaufen – Liefern – Aufbauen“ als Projekt mit getrennten Teilen.
 * ProjectNew: Angaben (Artikel, Adresse, Stockwerk, Zeit, selbst abholen?, Aufbau?) – die KI wägt dabei mit ab.
 * ProjectDetail: „BringMove sucht für dich“ je Teil – Runden mit Antwortfrist (simulierte Uhr), Angebote der Anbieter
 * (verspätete gekennzeichnet), nicht Eingeladene nur anonym zusammengefasst; Namen und Gründe nur im Team-Protokoll.
 * Ohne Angebot entscheidet die Kundin (B1): erneut suchen, Teil weglassen oder später entscheiden.
 * Kundin wählt selbst, bestätigt einmal ausdrücklich (Test) – danach getrennte Aufträge, Verträge und Belege je Teil.
 * Alles Beispieldaten im Prototyp: keine echte Zahlung, keine Nachricht an echte Personen.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Chip, Empty, Field, Info, SectionHeader, Sheet, T, Toggle } from '@/prototype/kit/ui';
import { FadeIn } from '@/components/anim';
import { C } from '@/lib/theme';
import { hm, money } from '@/lib/format';
import { p } from '../config';
import { LISTINGS } from '../data/listings';
import { SLOTS, providerById, type Slot } from '../data/providers';
import { distKm } from '../data/shops';
import { BLOCKED_WORK, MAX_ROUNDS, excludedSummary } from '../ai/network';
import { NOT_SHARED_INFO, PART_ICON, PART_LABEL, PARTNER_LABEL, SHARED_INFO, SHARE_RULES, activeParts, listingOf, needsDecision, partLines, partTotal, projectTotal, readyToBook, type Part, type Project } from '../project';
import { customerStatus, useProto } from '../store';
import { AutoSwitch, ChatFeed, IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { Kicker, Pill, PriceBreakdown } from '../components/Cards';

const SAMPLE_ADDRESS = 'Musterweg 12, 64283 Darmstadt';
const FLOORS = ['Erdgeschoss', '1. Stock', '2. Stock', '3. Stock', '4. Stock'];
const DAYS = ['Morgen', 'Samstag'];
/** Artikel, für die der Ablauf sinnvoll ist (groß, Möbel) */
const PROJECT_ITEMS = LISTINGS.filter(l => l.size === 'L' && l.category === 'Möbel');

/* ---------- Neues Projekt ---------- */
export function ProjectNew() {
  const { item } = useLocalSearchParams<{ item?: string }>();
  const { createProject, projects } = useProto();
  const [consent, setConsent] = useState(false);
  const [listingId, setListingId] = useState(item && PROJECT_ITEMS.some(l => l.id === item) ? item : 'l-wardrobe');
  const [address, setAddress] = useState('');
  const [floor, setFloor] = useState(2);
  const [lift, setLift] = useState(false);
  const [day, setDay] = useState(DAYS[0]);
  const [slot, setSlot] = useState<Slot>('14–16 Uhr');
  const [selfPickup, setSelfPickup] = useState(false);
  const [withAssembly, setWithAssembly] = useState(true);
  const l = LISTINGS.find(x => x.id === listingId)!;
  const dist = distKm(l);
  const aSlots = SLOTS.filter(s => s > slot || selfPickup);
  const [aSlotPick, setASlot] = useState<Slot | null>(null);
  const assemblySlot = aSlotPick && aSlots.includes(aSlotPick) ? aSlotPick : aSlots[0];
  const canAssemble = withAssembly && !!assemblySlot;
  // Schutz vor doppelten Anfragen: für denselben Artikel und Tag läuft schon eine Suche
  const running = projects.find(x => !x.bookedAt && x.listingId === listingId && x.day === day);
  const ok = address.trim().length > 5 && (!selfPickup || withAssembly) && (!withAssembly || !!assemblySlot) && consent && !running;

  // Mitdenken (Regeln): was spart oder braucht es?
  const notes = [
    `${l.title} steht in ${l.district}, ${dist.toLocaleString('de-DE')} km von dir.`,
    l.size === 'L' ? 'Selbst abholen geht nur mit einem passenden Auto (Transporter oder großer Kombi) – sonst plane ich einen Fahrer ein.' : '',
    !lift && floor >= 3 ? `${FLOORS[floor]} ohne Aufzug: Fahrer mit Tragehilfe werden bevorzugt, der Preis steigt je Stockwerk nach ihrer eigenen Preisregel.` : '',
    withAssembly ? `Aufbau erst nach der Lieferung – frühestens ${assemblySlot ?? 'im nächsten Zeitfenster'}.` : '',
  ].filter(Boolean);

  const start = () => {
    const pr = createProject({ listingId, address: address.trim(), floor, lift, day, slot, assemblySlot: assemblySlot ?? slot, selfPickup, withAssembly: canAssemble }, consent);
    if (pr) router.replace(p(`/project/${pr.id}`));
  };

  return (
    <ProtoScreen header={<SubHeader title="Kaufen – Liefern – Aufbauen" sub="Ein Vorhaben, getrennte Verträge" right={<Chip label="Marktstart Darmstadt" tone="blue" />} />}
      footer={<Button label="BringMove sucht für dich" disabled={!ok} onPress={start} />}>
      <SectionHeader title="Was möchtest du kaufen?" />
      <View style={{ gap: 8 }}>
        {PROJECT_ITEMS.map(x => (
          <Card key={x.id} onPress={() => setListingId(x.id)} accessibilityLabel={`${x.title} auswählen`}
            style={[{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }, x.id === listingId && { borderColor: C.blue, borderWidth: 2 }]}>
            <IconBubble name={x.icon} size={42} color="#fff" bg={x.color} />
            <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{x.title}</T><T size={12.5} color={C.muted}>{x.seller} · {x.district}</T></View>
            <T w="bold" color={C.navy}>{money(x.price)}</T>
          </Card>
        ))}
      </View>

      <SectionHeader title="Wohin?" />
      <Field label="Deine Adresse" icon="pin" value={address} onChangeText={setAddress} placeholder="Straße, Hausnummer, PLZ Ort" />
      {!address && <View style={{ flexDirection: 'row' }}><Pill label="Beispieladresse einsetzen" icon="pin" onPress={() => setAddress(SAMPLE_ADDRESS)} /></View>}
      <T w="semibold" size={14} color={C.navy}>Stockwerk</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{FLOORS.map((f, i) => <Pill key={f} label={f} on={floor === i} onPress={() => setFloor(i)} />)}</View>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
        <T style={{ flex: 1 }}>Es gibt einen Aufzug</T><Toggle value={lift} onChange={setLift} label="Es gibt einen Aufzug" />
      </Card>

      <SectionHeader title="Wann?" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{DAYS.map(d => <Pill key={d} label={d} on={day === d} onPress={() => setDay(d)} />)}</View>
      {!selfPickup && <>
        <T w="semibold" size={14} color={C.navy}>Lieferung</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SLOTS.map(s => <Pill key={s} label={s} icon="clock" on={slot === s} onPress={() => setSlot(s)} />)}</View>
      </>}

      <SectionHeader title="Wie soll es laufen?" />
      <Card style={{ padding: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>Ich hole selbst ab</T><T size={12.5} color={C.muted}>Dann suche ich keinen Fahrer.</T></View>
          <Toggle value={selfPickup} onChange={setSelfPickup} label="Ich hole selbst ab" />
        </View>
        <View style={{ height: 1, backgroundColor: C.line }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>Aufbau bei mir</T><T size={12.5} color={C.muted}>Ein Monteur baut den Schrank auf – eigener Vertrag.</T></View>
          <Toggle value={withAssembly} onChange={setWithAssembly} label="Aufbau bei mir" />
        </View>
        {withAssembly && <>
          <T w="semibold" size={14} color={C.navy}>Aufbau ({day})</T>
          {aSlots.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{aSlots.map(s => <Pill key={s} label={s} icon="clock" on={assemblySlot === s} onPress={() => setASlot(s)} />)}</View>
            : <T size={13} color={C.orange}>Nach der Lieferung ist an diesem Tag kein Zeitfenster mehr frei – wähle eine frühere Lieferzeit.</T>}
        </>}
      </Card>
      {selfPickup && !withAssembly && <Info icon="alert">Du holst selbst ab und brauchst keinen Aufbau – dann brauchst du kein Projekt. Kauf den Artikel einfach direkt im Marktplatz.</Info>}

      <View style={{ backgroundColor: '#F4F7FE', borderRadius: 14, borderWidth: 1, borderColor: '#DCE5FA', padding: 12, gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><PIcon name="brain" size={15} color={C.blue} /><T w="semibold" size={12.5} color={C.blue}>Ich habe mitgedacht</T></View>
        {notes.map(n => <T key={n} size={13.5}>• {n}</T>)}
      </View>
      {withAssembly && <Info tone="grey">{`Nicht über einfache Montage vermittelt: ${BLOCKED_WORK.join(', ')}.`}</Info>}
      <ShareConsent value={consent} onChange={setConsent} />
      {running && <Info icon="alert"><T size={15}>{`Für ${l.title} am ${day} läuft schon eine Suche. Eine zweite startet BringMove nicht – so bekommen Anbieter keine doppelte Anfrage.`}</T>
        <Button small kind="outline" label="Zur laufenden Suche" onPress={() => router.push(p(`/project/${running.id}`))} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
      </Info>}
      <Info tone="grey">Prototyp mit Beispieldaten: Eingeladen werden nur simulierte Anbieter. Niemand wird verpflichtet – du wählst selbst.</Info>
    </ProtoScreen>
  );
}

/* ---------- Zustimmung: was Anbieter sehen ---------- */
function ShareConsent({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Card padded style={{ gap: 8, borderColor: value ? C.blue : C.line, borderWidth: value ? 2 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <T w="bold" size={15.5} color={C.navy} style={{ flex: 1 }}>Passende Anbieter dürfen meine Anfrage sehen</T>
        <Toggle value={value} onChange={onChange} label="Passende Anbieter dürfen meine Anfrage sehen" />
      </View>
      <T size={14} w="semibold">Anbieter sehen:</T>
      {SHARED_INFO.map(x => <T key={x} size={14}>{`✓ ${x}`}</T>)}
      <T size={14} w="semibold">Anbieter sehen nicht:</T>
      {NOT_SHARED_INFO.map(x => <T key={x} size={14}>{`✗ ${x}`}</T>)}
      <T size={13.5} color={C.muted}>{SHARE_RULES}</T>
      {!value && <T size={13.5} color={C.orange}>Ohne deine Zustimmung lädt BringMove niemanden ein.</T>}
    </Card>
  );
}

/* ---------- Projekt ---------- */
const searching = (pt: Part) => pt.kind !== 'purchase' && !pt.skipped && !pt.exhausted && pt.invites.some(iv => iv.search === pt.search && iv.status === 'invited');

export function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, orders, chooseOffer, bookProject, advanceClock, clockMin } = useProto();
  const [confirm, setConfirm] = useState(false);
  const pr = projects.find(x => x.id === id);
  if (!pr) return <ProtoScreen header={<SubHeader title="Projekt" />}><Empty icon="box" title="Nicht gefunden" text="Dieses Projekt gibt es nicht mehr (Demo zurückgesetzt?)." /></ProtoScreen>;
  const ready = readyToBook(pr);
  const book = () => { bookProject(pr.id); setConfirm(false); };
  const projectOrders = orders.filter(o => o.projectId === pr.id);
  const active = activeParts(pr);
  const skipped = pr.parts.filter(pt => pt.skipped);
  const anySearching = !pr.bookedAt && pr.parts.some(searching);

  return (
    <ProtoScreen header={<SubHeader title="Dein Projekt" sub={pr.title} right={<Chip label="Marktstart Darmstadt" tone="blue" />} />}
      footer={pr.bookedAt ? undefined : <Button label={ready ? `Prüfen und buchen · ${money(projectTotal(pr))}` : 'Wähle je Teil ein Angebot oder lass ihn weg'} disabled={!ready} onPress={() => setConfirm(true)} />}>
      <Card padded style={{ gap: 6 }}>
        <Kicker>{pr.bookedAt ? 'Gebucht (Test)' : 'BringMove sucht für dich'}</Kicker>
        <T size={14}>{pr.address} · {pr.floor ? `${pr.floor}. Stock${pr.lift ? ' mit Aufzug' : ' ohne Aufzug'}` : 'Erdgeschoss'} · {pr.day}</T>
        <T size={13} color={C.muted}>{`${active.length} Teile, ${active.length} getrennte Verträge – du bestätigst am Ende einmal.${skipped.length ? ` Weggelassen: ${skipped.map(x => PART_LABEL[x.kind]).join(', ')}.` : ''}`}</T>
        {!pr.bookedAt && <View style={{ gap: 8, marginTop: 4 }}>
          <T size={13} color={C.muted}>{`Simulierte Uhr${clockMin ? `: ${clockMin} Minuten weiter als jetzt` : ''}. Anbieter haben je Runde 30 Minuten Zeit.`}</T>
          {anySearching && <Button small kind="outline" label="30 Minuten weiter (Simulation)" onPress={() => advanceClock(30)} />}
        </View>}
      </Card>

      {pr.parts.map(pt => <PartCard key={pt.id} pr={pr} pt={pt} onChoose={offerId => chooseOffer(pr.id, pt.id, offerId)} status={pt.orderId ? customerStatus(orders.find(o => o.id === pt.orderId)!) : undefined} />)}

      {pr.bookedAt && <>
        <SectionHeader title="Nachrichten" />
        <AutoSwitch />
        <ChatFeed chat={projectOrders.flatMap(o => o.chat ?? []).sort((a, b) => a.at - b.at)} />
        <SectionHeader title="Testbelege je Teil" />
        {active.map(pt => (
          <Card key={pt.id} padded style={{ gap: 6 }}>
            <Kicker>{`Testbeleg ${PART_LABEL[pt.kind]} · Vertragspartner: ${partnerName(pr, pt)} (Beispiel)`}</Kicker>
            <T size={13} w="semibold" color={C.orange}>Testbeleg – keine Zahlung, kein Vertrag</T>
            <PriceBreakdown lines={partLines(pr, pt)} total={partTotal(pr, pt)} />
          </Card>
        ))}
      </>}
      <Info tone="grey">Prototyp: keine echte Buchung, keine Zahlung, keine Benachrichtigung an echte Personen. Gebühren außerhalb des Transports sind Annahmen.</Info>

      {confirm && (
        <Sheet visible onClose={() => setConfirm(false)} title="Buchung abschließen"
          actions={<><Button label="Zahlungspflichtig buchen (Test)" onPress={book} /><Button label="Zurück" kind="link" onPress={() => setConfirm(false)} /></>}>
          {active.map((pt, i) => (
            <Card key={pt.id} padded style={{ gap: 6 }}>
              <Kicker>{`Vertrag ${i + 1}: ${PART_LABEL[pt.kind]} mit ${partnerName(pr, pt)}`}</Kicker>
              <PriceBreakdown lines={partLines(pr, pt)} total={partTotal(pr, pt)} />
            </Card>
          ))}
          {skipped.map(pt => <T key={pt.id} size={13.5} color={C.muted}>{`${PART_LABEL[pt.kind]}: weggelassen – kein Vertrag, kein Auftrag, kein Preis.`}</T>)}
          <Card padded><View style={{ flexDirection: 'row' }}><T w="bold" style={{ flex: 1 }}>Gesamt</T><T w="extrabold" size={18} color={C.navy}>{money(projectTotal(pr))}</T></View></Card>
          <Info icon="info">Eine Zahlung für dich, intern getrennte Posten je Vertrag. BringMove vermittelt nur – Kauf, Transport und Aufbau schließt du direkt mit den Anbietern. Im Prototyp wird nichts bezahlt.</Info>
        </Sheet>
      )}
    </ProtoScreen>
  );
}

function partnerName(pr: Project, pt: Part) {
  if (pt.kind === 'purchase') return listingOf(pr).seller;
  const o = pt.offers.find(x => x.id === pt.chosen);
  return (o && providerById(o.providerId)?.name) ?? PARTNER_LABEL[pt.kind];
}

/** Stand der aktuellen Suche – anonym: keine Namen, keine persönlichen Gründe */
function SearchStatus({ pt }: { pt: Part }) {
  const { simTime } = useProto();
  const cur = pt.invites.filter(iv => iv.search === pt.search);
  const n = (st: string) => cur.filter(iv => iv.status === st).length;
  const notInvited = excludedSummary((pt.run?.excluded ?? []).filter(x => x.group !== 'already'));
  const parts = [`${cur.length} eingeladen`, n('offered') && `${n('offered')} Angebot${n('offered') === 1 ? '' : 'e'}`, n('declined') && `${n('declined')} abgesagt`, n('invited') && `${n('invited')} ${n('invited') === 1 ? 'wartet' : 'warten'} noch`].filter(Boolean);
  return (
    <View style={{ gap: 4 }}>
      <T size={13.5} w="semibold" color={C.navy}>{`Runde ${pt.wave ?? 1} von ${MAX_ROUNDS}${(pt.search ?? 1) > 1 ? ` · Suche ${pt.search}` : ''}: ${parts.join(' · ')}`}</T>
      {pt.wave === MAX_ROUNDS && pt.rounds?.at(-1)?.run.invited.length === 0 && <T size={13} color={C.muted}>{`In Runde ${MAX_ROUNDS} hat niemand Neues alle Prüfungen bestanden – BringMove füllt nicht mit unpassenden Anbietern auf.`}</T>}
      {n('invited') > 0 && pt.due != null && <T size={13} color={C.muted}>{simTime < pt.due
        ? `Antwortfrist bis ${hm(pt.due)} Uhr (simuliert). Anbieter entscheiden selbst, ob sie ein Angebot machen.`
        : 'Antwortfrist abgelaufen. Angebote, die noch kommen, kannst du trotzdem wählen – sie sind als verspätet markiert.'}</T>}
      {notInvited.length > 0 && <T size={13} color={C.muted}>{`Nicht eingeladen: ${notInvited.map(x => `${x.n} × ${x.label}`).join(' · ')}`}</T>}
    </View>
  );
}

function PartCard({ pr, pt, onChoose, status }: { pr: Project; pt: Part; onChoose: (offerId: string) => void; status?: string }) {
  const { skipProjectPart, undoSkip, decideLater } = useProto();
  const [log, setLog] = useState(false);
  const [again, setAgain] = useState(false);
  const l = listingOf(pr);
  const cheapest = pt.offers.length >= 2 ? [...pt.offers].sort((a, b) => a.price - b.price)[0]?.id : undefined;
  const best = pt.offers.length >= 2 ? [...pt.offers].sort((a, b) => (providerById(b.providerId)?.rating ?? 0) - (providerById(a.providerId)?.rating ?? 0))[0]?.id : undefined;
  const decide = !pr.bookedAt && needsDecision(pt);
  const stillOpen = pt.invites.some(iv => iv.status === 'invited');
  return (
    <FadeIn>
      <Card padded style={[{ gap: 10 }, pt.skipped && { opacity: 0.75 }]}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <IconBubble name={PART_ICON[pt.kind]} size={38} />
          <View style={{ flex: 1 }}><T w="bold" size={16} color={C.navy}>{PART_LABEL[pt.kind]}</T>
            <T size={13} color={C.muted}>{pt.kind === 'purchase' ? `${l.seller} · ${l.district}` : pt.need ? `${pt.need.day} ${pt.need.slot}` : ''}</T></View>
          {status ? <Chip label={status} tone="green" />
            : pt.skipped ? <Chip label="Weggelassen" tone="grey" />
            : decide ? <Chip label="Kein Angebot" tone="orange" />
            : pt.kind !== 'purchase' && <Chip label={pt.chosen ? 'Ausgewählt' : `${pt.offers.length} Angebot${pt.offers.length === 1 ? '' : 'e'}`} tone={pt.chosen ? 'green' : 'grey'} />}
        </View>

        {pt.kind === 'purchase' ? <>
          <PriceBreakdown lines={partLines(pr, pt)} total={partTotal(pr, pt)} />
          <T size={13} color={C.muted}>{pr.bookedAt ? 'Reserviert (simuliert) – Übergabe an den Fahrer bei der Abholung.' : 'Wird mit der Buchung reserviert.'}</T>
        </> : pt.skipped ? <>
          <T size={14}>Weggelassen – dafür entsteht kein Auftrag, kein Vertrag und kein Preisanteil.</T>
          {pt.kind === 'transport' && <T size={13} color={C.muted}>Ohne Transport holst du den Artikel selbst ab.</T>}
          {!pr.bookedAt && <Button small kind="link" label="Doch nicht weglassen" onPress={() => undoSkip(pr.id, pt.id)} />}
        </> : <>
          {!pr.bookedAt && <SearchStatus pt={pt} />}

          {decide && (
            <View style={{ gap: 8, backgroundColor: C.soft2, borderRadius: 12, padding: 12 }}>
              <T w="semibold" size={15} color={C.navy}>{`Für ${pt.kind === 'transport' ? 'den Transport' : 'den Aufbau'} hat sich niemand gemeldet.`}</T>
              <T size={13.5}>{pt.later ? 'Du entscheidest später. Buchen kannst du, sobald jeder Teil ein gewähltes Angebot hat oder weggelassen ist.' : 'Du entscheidest selbst, wie es weitergeht. Der Rest des Projekts bleibt erhalten.'}</T>
              {stillOpen && <T size={13} color={C.muted}>Eingeladene können noch verspätet anbieten – das siehst du dann hier.</T>}
              <Button small label="Erneut suchen (anderer Tag oder Zeitfenster)" onPress={() => setAgain(true)} />
              <Button small kind="outline" label="Diesen Teil weglassen" onPress={() => skipProjectPart(pr.id, pt.id)} />
              {!pt.later && <Button small kind="link" label="Später entscheiden" onPress={() => decideLater(pr.id, pt.id)} />}
            </View>
          )}

          {pt.offers.map(o => {
            const pv = providerById(o.providerId)!;
            const on = pt.chosen === o.id;
            return (
              <Card key={o.id} onPress={pr.bookedAt ? undefined : () => onChoose(o.id)} accessibilityLabel={`Angebot von ${pv.name} wählen`}
                style={[{ padding: 12, gap: 6 }, on && { borderColor: C.blue, borderWidth: 2 }]}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Avatar initials={pv.initials} color={pv.color} size={36} />
                  <View style={{ flex: 1 }}><T w="semibold" color={C.navy}>{pv.name}</T><T size={12.5} color={C.muted}>★ {pv.rating.toLocaleString('de-DE')} · {pv.title}</T></View>
                  <T w="extrabold" size={16} color={C.navy}>{money(o.price)}</T>
                </View>
                <T size={13.5}>„{o.note}“</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Chip label={o.simulated ? 'Simuliert (automatisch)' : 'Test – von dir als Anbieter abgegeben'} tone="grey" />
                  {o.late && <Chip label="Verspätet eingegangen" tone="orange" />}
                  {o.id === cheapest && <Chip label="Günstigste" tone="green" />}
                  {o.id === best && o.id !== cheapest && <Chip label="Beste Bewertung" tone="blue" />}
                  {on && <Chip label="Deine Wahl" tone="blue" dot />}
                </View>
              </Card>
            );
          })}
          {pt.chosen && !pr.bookedAt && <T size={13} color={C.muted}>{pt.kind === 'transport' ? 'Preis des Fahrers, im Beleg kommt die Servicepauschale von 2 € dazu.' : 'Preis des Monteurs. Eine BringMove-Gebühr ist noch nicht festgelegt.'}</T>}
        </>}

        {pt.kind !== 'purchase' && !!pt.rounds?.length && (
          <View style={{ gap: 6 }}>
            <Button small kind="link" label={log ? 'Team-Protokoll ausblenden' : 'Team-Protokoll (nur für das BringMove-Team)'} onPress={() => setLog(!log)} />
            {log && <View style={{ gap: 6, backgroundColor: C.soft2, borderRadius: 12, padding: 10 }}>
              <T size={12.5} w="semibold" color={C.slate}>Nur für das Team: Namen und Gründe. Die Kundin sieht nur die anonyme Zusammenfassung.</T>
              {pt.rounds.map(r => (
                <View key={`${r.search}-${r.wave}`} style={{ gap: 4 }}>
                  <T size={12.5} w="semibold">{`Suche ${r.search} · Runde ${r.wave} · ${hm(r.at)} Uhr (simuliert)`}</T>
                  {!r.run.invited.length && <T size={12.5}>Niemand Neues besteht alle Prüfungen – es wird nicht aufgefüllt.</T>}
                  {r.run.invited.map(c => <T key={c.providerId} size={12.5}>✓ {providerById(c.providerId)?.name} · Punkte {Math.round(c.score)} · {money(c.price)} ({c.priceNote}) – {c.reasons.join(', ')}</T>)}
                  {r.run.waiting.map(c => <T key={c.providerId} size={12.5} color={C.slate}>○ {providerById(c.providerId)?.name} · Punkte {Math.round(c.score)} – passt, aber nicht unter den ersten drei (nicht eingeladen)</T>)}
                  {r.run.excluded.map(x => <T key={x.providerId} size={12.5} color={C.muted}>✗ {providerById(x.providerId)?.name}: {x.reason}</T>)}
                </View>
              ))}
              {(pt.log ?? []).filter(e => !e.text.startsWith('✗') && !e.text.startsWith('Runde')).map((e, i) => <T key={i} size={12.5} color={C.slate}>{`${hm(e.at)} · ${e.text}`}</T>)}
              <T size={12} color={C.muted}>{pt.run?.rules.join(' · ')}</T>
            </View>}
          </View>
        )}
      </Card>
      {again && <SearchAgainSheet pr={pr} pt={pt} onClose={() => setAgain(false)} />}
    </FadeIn>
  );
}

/** B1: erneut suchen – anderer Tag oder anderes Zeitfenster, mit erneuter Zustimmung */
function SearchAgainSheet({ pr, pt, onClose }: { pr: Project; pt: Part; onClose: () => void }) {
  const { searchPartAgain } = useProto();
  const [day, setDay] = useState(pt.need?.day ?? DAYS[0]);
  const [slot, setSlot] = useState<Slot>(pt.need?.slot ?? '16–18 Uhr');
  const [consent, setConsent] = useState(false);
  const transport = pr.parts.find(x => x.kind === 'transport' && !x.skipped);
  // Aufbau erst nach der Lieferung (gleicher Tag): nur spätere Zeitfenster
  const slots = pt.kind === 'assembly' && transport?.need && transport.need.day === day ? SLOTS.filter(s => s > transport.need!.slot) : [...SLOTS];
  const okSlot = slots.includes(slot);
  const same = day === pt.need?.day && slot === pt.need?.slot;
  return (
    <Sheet visible onClose={onClose} title="Erneut suchen"
      actions={<><Button label="Suche starten" disabled={!consent || !okSlot} onPress={() => { searchPartAgain(pr.id, pt.id, day, slot, consent); onClose(); }} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
      <T size={14}>{`${PART_LABEL[pt.kind]} neu suchen. Wer für diesen Teil schon eingeladen war, wird nicht noch einmal angefragt.`}</T>
      <T w="semibold" size={14} color={C.navy}>Tag</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{DAYS.map(d => <Pill key={d} label={d} on={day === d} onPress={() => setDay(d)} />)}</View>
      <T w="semibold" size={14} color={C.navy}>Zeitfenster</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{slots.map(x => <Pill key={x} label={x} icon="clock" on={slot === x} onPress={() => setSlot(x)} />)}</View>
      {!okSlot && <T size={13} color={C.orange}>Bitte wähle ein Zeitfenster.</T>}
      {same && <T size={13} color={C.muted}>Gleicher Tag und gleiches Zeitfenster: Es werden nur Anbieter gefragt, die noch nicht eingeladen waren.</T>}
      <ShareConsent value={consent} onChange={setConsent} />
    </Sheet>
  );
}
