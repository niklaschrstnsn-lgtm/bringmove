/*
 * Anbieterbereich mit eigener KI: Konto wählen (Geschäft, Fahrer, Dienstleister), neue Aufträge, KI-Vorschläge passender
 * Kundenanfragen (Fähigkeit · Standort · Verfügbarkeit · Kapazität), Angebote erstellen, Profil und Einnahmen.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Chip, ChoiceChips, Empty, Field, HeaderTitle, Info, Row, SectionHeader, Sheet, Soft, T, Task, Toggle } from '@/prototype/kit/ui';
import { CountUp, GrowBar, PulseDot } from '@/components/anim';
import { C, F } from '@/lib/theme';
import { money, hm } from '@/lib/format';
import { p } from '../config';
import { backend } from '../adapter';
import { SKILL_LABEL, type Skill } from '../data/categories';
import { KIND_LABEL, MODES, SLOTS, type Mode, type Provider, type Slot } from '../data/providers';
import { shopById } from '../data/shops';
import type { Match } from '../ai/matching';
import { DECLINE_REASONS } from '../ai/network';
import { FEE_OPEN, providerView, type Invite, type Part, type Project } from '../project';
import { IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { PIcon } from '../components/ProtoIcon';
import { Kicker, PriceBreakdown, Timeline } from '../components/Cards';
import { actionable, earningFor, finished, nextFor, ordersOf, roleIn, useProto, type Order } from '../store';
import { cardLabel } from '../persist';


/* ---------- Kontowahl ---------- */
function AccountSwitch() {
  const { provider, providers, setProvider, orders, projects } = useProto();
  const [open, setOpen] = useState(false);
  const groups: { label: string; list: Provider[] }[] = [
    { label: 'Geschäfte', list: providers.filter(x => x.kind === 'shop') },
    { label: 'Fahrer', list: providers.filter(x => x.kind === 'driver') },
    { label: 'Dienstleister & private Helfer', list: providers.filter(x => x.kind === 'service') },
  ];
  // Schnellwahl: Beteiligte der letzten Bestellung zuerst
  const last = orders[0];
  // … und alle, die zum neuesten Projekt eingeladen wurden
  const invited = new Set(projects[0]?.parts.flatMap(pt => pt.invites.map(iv => iv.providerId)) ?? []);
  const quick = providers.filter(x => (last && roleIn(last, x.id)) || invited.has(x.id));
  return (
    <>
      <Card onPress={() => setOpen(true)} accessibilityLabel={`Anbieterkonto: ${provider.name}. Wechseln`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
        <Avatar initials={provider.initials} color={provider.color} size={46} />
        <View style={{ flex: 1 }}>
          <T size={12.5} color={C.muted}>Angemeldet als (Beispielkonto)</T>
          <T w="bold" size={16.5} color={C.navy}>{provider.name}</T>
          <T size={13} color={C.muted}>{KIND_LABEL[provider.kind]} · {provider.title}</T>
        </View>
        <T w="semibold" size={14} color={C.blue}>Wechseln</T>
      </Card>
      {quick.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quick.map(x => <Pressable key={x.id} onPress={() => setProvider(x.id)} accessibilityRole="button" accessibilityLabel={`Als ${x.name} ansehen`} accessibilityState={{ selected: x.id === provider.id }}
            style={[{ flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: x.id === provider.id ? C.blue : C.line, backgroundColor: x.id === provider.id ? C.soft : '#fff', paddingVertical: 6, paddingHorizontal: 10 }]}>
            <Avatar initials={x.initials} color={x.color} size={22} /><T w="semibold" size={13.5} color={C.navy}>{x.name}</T></Pressable>)}
        </View>
      )}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Anbieterkonto wählen">
        <T color={C.muted}>Beispielkonten – so sieht BringMove für Geschäfte, Fahrer und Dienstleister aus.</T>
        {groups.map(g => (
          <View key={g.label} style={{ gap: 6 }}>
            <Kicker>{g.label}</Kicker>
            {g.list.map(x => (
              <Pressable key={x.id} onPress={() => { setProvider(x.id); setOpen(false); }} accessibilityRole="button" accessibilityLabel={x.name}
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 }}>
                <Avatar initials={x.initials} color={x.color} size={36} />
                <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{x.name}</T><T size={12.5} color={C.muted}>{x.title}</T></View>
                {x.id === provider.id && <PIcon name="check" size={20} color={C.blue} />}
              </Pressable>
            ))}
          </View>
        ))}
      </Sheet>
    </>
  );
}

/* ---------- Startseite Anbieter ---------- */
export function ProviderHome() {
  const { provider, orders, requests, offers, dismissed, profiles, updateProfile, advance, projects, capFor } = useProto();
  const [offerFor, setOfferFor] = useState<Match | null>(null);
  const [inviteFor, setInviteFor] = useState<{ pr: Project; pt: Part; iv: Invite } | null>(null);
  const invites = projects.flatMap(pr => pr.parts.flatMap(pt => pt.invites.filter(iv => iv.providerId === provider.id).map(iv => ({ pr, pt, iv }))));
  const cap = capFor(provider.id);
  const mine = ordersOf(orders, provider.id);
  const todo = mine.filter(o => { const r = roleIn(o, provider.id)!; return !!nextFor(o, r); });
  const active = mine.filter(o => !finished(o));
  const load = active.length;
  const online = profiles[provider.id]?.online ?? true;
  const feed = backend.providerFeed(provider, requests.filter(r => !dismissed.includes(`${provider.id}:${r.id}`)), load);
  const earned = mine.reduce((n, o) => n + earningFor(o, roleIn(o, provider.id)!), 0);

  return (
    <ProtoScreen header={<HeaderTitle title="Anbieterbereich" sub="Aufträge finden mit der BringMove-KI" right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{online ? <PulseDot size={10} /> : null}<Toggle value={online} onChange={v => updateProfile(provider.id, { online: v })} label="Online für neue Aufträge" /></View>} />}>
      <AccountSwitch />

      {todo.map(o => {
        const r = roleIn(o, provider.id)!; const n = nextFor(o, r)!;
        const isNew = !o.steps.some(s => s.who === r && s.done);
        return (
          <Task key={o.id} icon={isNew ? 'alert' : 'task'} kicker={isNew ? 'Neuer Auftrag über BringMove' : 'Nächster Schritt'} title={o.title}
            text={`${r === 'driver' ? `Abholung: ${shopById(o.offer.shopId)?.name ?? 'Verkäufer'} → ${o.address}` : o.card ? `Grußkarte: ${cardLabel(o.card)}` : o.address} · ${o.slot}`}>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <Button small label={n.label} onPress={() => advance(o.id, n.key)} style={{ flex: 1 }} />
              <Button small kind="outline" label="Details" onPress={() => router.push(p(`/provider/job/${o.id}`))} style={{ flex: 1 }} />
            </View>
          </Task>
        );
      })}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card onPress={() => router.push(p('/provider/earnings'))} accessibilityLabel="Einnahmen ansehen" style={{ flex: 1, padding: 14, gap: 2 }}>
          <T size={13} color={C.muted}>Einnahmen (Test)</T>
          <CountUp value={earned} format={n => money(n)} style={{ fontFamily: F.extrabold, fontSize: 22, color: C.navy }} />
          <T size={12.5} color={C.muted}>nach 10 % Provision</T>
        </Card>
        <Card style={{ flex: 1, padding: 14, gap: 2 }}>
          <T size={13} color={C.muted}>Kapazität heute</T>
          <T w="extrabold" size={22} color={C.navy}>{load} / {provider.capacity}</T>
          <T size={12.5} color={C.muted}>laufende Aufträge</T>
        </Card>
      </View>

 {cap && <>
        <SectionHeader title="Einladungen" action="Matching-Einstellungen" onAction={() => router.push(p('/provider/matching'))} />
        <T size={13.5} color={C.muted}>{`Nur Anfragen, die zu deinem Profil passen – heute ${cap.sentToday} von max. ${cap.prefs.maxPerDay}. Du entscheidest selbst, ob du ein Angebot machst.`}</T>
        {cap.prefs.paused && <Info tone="grey">Einladungen sind pausiert.</Info>}
        {!invites.length && <T color={C.muted}>Gerade keine Einladung. Starte als Kundin ein Projekt „Kaufen – Liefern – Aufbauen“, dann erscheinen passende Einladungen hier.</T>}
        {invites.map(x => <InviteCard key={`${x.pr.id}:${x.pt.id}`} {...x} onOffer={() => setInviteFor(x)} />)}
      </>}

      <SectionHeader title="Für dich vorgeschlagen" action="Profil & Fähigkeiten" onAction={() => router.push(p('/provider/profile'))} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><PIcon name="sparkles" size={16} color={C.blue} /><T size={13.5} color={C.muted} style={{ flex: 1 }}>Die BringMove-KI prüft Fähigkeit, Entfernung, Verfügbarkeit und freie Kapazität.</T></View>
      {!online && <Info tone="grey">Du bist offline – Vorschläge werden pausiert.</Info>}
      {online && !feed.length && <Empty icon="search" title="Gerade nichts Passendes" text="Ergänze Fähigkeiten oder Zeitfenster in deinem Profil, dann findet die KI mehr Aufträge." />}
      {online && feed.map(m => <MatchCard key={m.request.id} m={m} provider={provider} sent={offers.some(o => o.requestId === m.request.id && o.providerId === provider.id)} onOffer={() => setOfferFor(m)} />)}

      <SectionHeader title="Meine Aufträge" />
      {!mine.length && <T color={C.muted}>Noch keine Aufträge. Sobald eine Kundin bei dir bestellt, erscheint der Auftrag hier.</T>}
      {mine.map(o => <JobRow key={o.id} o={o} provider={provider} />)}
      {offerFor && <OfferSheet m={offerFor} provider={provider} onClose={() => setOfferFor(null)} />}
      {inviteFor && <InviteSheet {...inviteFor} provider={provider} onClose={() => setInviteFor(null)} />}
    </ProtoScreen>
  );
}

function MatchCard({ m, provider, sent, onOffer }: { m: Match; provider: Provider; sent: boolean; onOffer: () => void }) {
  const { dismiss } = useProto();
  const r = m.request;
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <IconBubble name={r.icon} />
        <View style={{ flex: 1 }}>
          <T w="bold" size={15.5} color={C.navy}>{r.title}</T>
          <T size={13} color={C.muted}>{r.own ? 'Sophie (Beispielkundin)' : r.customer} · {r.district} · {r.slot}</T>
        </View>
        <View style={{ alignItems: 'center', backgroundColor: m.score >= 85 ? C.greenBg : C.soft, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
          <T w="extrabold" size={17} color={m.score >= 85 ? C.green : C.blue}>{m.score} %</T>
          <T size={11} color={m.score >= 85 ? C.green : C.blue}>passend</T>
        </View>
      </View>
      <T size={14}>{r.text}</T>
      <View style={{ gap: 4 }}>
        {m.reasons.map(x => <View key={x} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}><PIcon name="check" size={15} color={C.green} strokeWidth={3} /><T size={13.5} style={{ flex: 1 }}>{x}</T></View>)}
        {m.warnings.map(x => <View key={x} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}><PIcon name="warn" size={15} color={C.orange} /><T size={13.5} color={C.orange} style={{ flex: 1 }}>{x}</T></View>)}
      </View>
      <T size={13.5} color={C.muted}>{r.budget ? `Budget der Kundin: ${money(r.budget)}` : `Möglicher Verdienst: ca. ${money(m.earn)}`}</T>
      {sent ? <Chip label="Angebot gesendet" /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Button small label="Angebot erstellen" onPress={onOffer} /></View>
          <Button small kind="link" label="Ausblenden" onPress={() => dismiss(r.id)} />
        </View>
      )}
      {provider.kind === 'shop' && <T size={12} color={C.muted}>Lieferung übernimmt ein BringMove-Fahrer.</T>}
    </Card>
  );
}

/** Einladung aus dem gegenseitigen Matching: nur das, was der Anbieter vor der Buchung sehen darf (providerView) */
function InviteCard({ pr, pt, iv, onOffer }: { pr: Project; pt: Part; iv: Invite; onOffer: () => void }) {
  const { answerInvite, simTime } = useProto();
  const [decline, setDecline] = useState(false);
  const v = providerView(pr, pt, iv);
  const overdue = simTime > v.due;
  const mine = pt.offers.find(o => o.providerId === iv.providerId);
  const booked = !!pr.bookedAt;
  const won = booked && !!mine && !pt.skipped && pt.chosen === mine.id;
  const closed = iv.status === 'closed' || (iv.status === 'invited' && pt.skipped);
  const status = won ? 'Gebucht' : booked && mine ? 'Nicht gewählt' : closed ? 'Nicht mehr benötigt' : booked ? 'Vergeben' : iv.status === 'offered' ? (iv.late ? 'Angebot gesendet (verspätet)' : 'Angebot gesendet') : iv.status === 'declined' ? 'Abgesagt' : 'Neu';
  const open = iv.status === 'invited' && !booked && !closed;
  return (
    <Card padded style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Kicker>{`${v.kind} · Runde ${v.wave}`}</Kicker>
        <View style={{ flex: 1 }} />
        <Chip label={status} tone={won ? 'green' : booked || closed || iv.status === 'declined' ? 'grey' : iv.status === 'offered' ? 'green' : 'blue'} />
      </View>
      <T w="bold" size={16} color={C.navy}>{v.title}</T>
      <T size={14}>{v.text}</T>
      <T size={13} w="semibold" color={C.slate}>Warum bekomme ich das?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{v.reasons.map(r => <Chip key={r} label={r} tone="grey" />)}</View>
      <T size={13} color={C.muted}>{`Preis nach deiner eigenen Preisregel: ${money(v.price)} (${v.priceNote})`}</T>
      {open && <T size={13} color={overdue ? C.orange : C.muted}>{overdue
        ? `Die Antwortfrist (${hm(v.due)} Uhr, simuliert) ist abgelaufen. Du kannst trotzdem noch anbieten, solange die Kundin nicht gebucht hat – dein Angebot wird als „verspätet“ markiert.`
        : `Antwort erwünscht bis ${hm(v.due)} Uhr (simuliert). Danach sucht BringMove evtl. weiter – dein Angebot kann trotzdem noch ankommen, solange nicht gebucht ist (dann als „verspätet“ markiert).`}</T>}
      {closed && <T size={13} color={C.muted}>Die Kundin braucht diesen Teil nicht mehr. Du musst nichts tun.</T>}
      <T size={12.5} color={C.muted}>Name, genaue Adresse und Kontaktdaten der Kundin siehst du erst nach einer Buchung.</T>
      {mine && <T size={13.5}>{`Dein Angebot: ${money(mine.price)} · ${mine.simulated ? 'automatisch simuliert' : 'Test – von dir abgegeben, niemand wurde benachrichtigt'}`}</T>}
      {open && (decline ? (
        <View style={{ gap: 6 }}>
          <T size={13.5} color={C.muted}>Warum nicht? (hilft, dir künftig Passenderes zu zeigen)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DECLINE_REASONS.map(r => <Button key={r} small kind="outline" label={r} onPress={() => answerInvite(pr.id, pt.id, iv.providerId, { decline: r })} />)}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small label="Angebot senden" onPress={onOffer} style={{ flex: 1 }} />
          <Button small kind="outline" label="Kein Interesse" onPress={() => setDecline(true)} style={{ flex: 1 }} />
        </View>
      ))}
    </Card>
  );
}

function InviteSheet({ pr, pt, iv, provider, onClose }: { pr: Project; pt: Part; iv: Invite; provider: Provider; onClose: () => void }) {
  const { answerInvite } = useProto();
  const v = providerView(pr, pt, iv);
  const [price, setPrice] = useState(String(v.price));
  const [note, setNote] = useState(pt.kind === 'transport' ? `Ich hole den Artikel ${pt.need?.slot ?? ''} ab und trage ihn hoch.` : `Ich baue den Artikel ${pt.need?.slot ?? ''} auf, Werkzeug bringe ich mit.`);
  const n = Number(price.replace(',', '.'));
  return (
    <Sheet visible onClose={onClose} title="Angebot senden"
      actions={<><Button label="Angebot senden (Test)" disabled={!(n > 0)} onPress={() => { answerInvite(pr.id, pt.id, provider.id, { price: n, note }); onClose(); }} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
      <T w="bold" color={C.navy}>{`${v.kind}: ${v.title}`}</T>
      <Soft style={{ flexDirection: 'row', gap: 8, padding: 12 }}><PIcon name="sparkles" size={18} color={C.blue} /><T size={14} style={{ flex: 1 }}>{`Vorschlag aus deiner Preisregel: ${money(v.price)} (${v.priceNote}). Du kannst ihn frei ändern.`}</T></Soft>
      <Field label="Dein Preis (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" suffix="€" />
      <Field label="Nachricht an die Kundin" value={note} onChangeText={setNote} multiline />
      <T size={13} color={C.muted}>{pt.kind === 'transport' ? 'Die Kundin zahlt zusätzlich 2,00 € Servicepauschale. Von deinem Preis gehen 10 % Provision an BringMove (Beispielrechnung).' : 'Eine BringMove-Gebühr für Montage ist noch nicht festgelegt. Die Kundin sieht deinen Preis und den Hinweis „Gebühr noch nicht festgelegt“.'}</T>
    </Sheet>
  );
}

function OfferSheet({ m, provider, onClose }: { m: Match; provider: Provider; onClose: () => void }) {
  const { sendOffer } = useProto();
  // Vorschlag aus der eigenen Preisregel des Anbieters – nicht aus dem Budget der Kundin
  const own = provider.hourly && m.request.hours ? provider.hourly * m.request.hours : provider.base != null ? provider.base + (provider.perKm ?? 0) * m.km : m.earn;
  const suggested = Math.round(own);
  const [price, setPrice] = useState(String(suggested));
  const [note, setNote] = useState(provider.kind === 'driver' ? `Ich kann ${m.request.slot} liefern.` : `Gern übernehme ich das – Termin ${m.request.slot} passt.`);
  const n = Number(price.replace(',', '.'));
  return (
    <Sheet visible onClose={onClose} title="Angebot erstellen"
      actions={<><Button label="Angebot senden (Test)" disabled={!(n > 0)} onPress={() => { sendOffer(m.request.id, provider.id, n, note); onClose(); }} /><Button label="Abbrechen" kind="link" onPress={onClose} /></>}>
      <T w="bold" color={C.navy}>{m.request.title}</T>
      <Soft style={{ flexDirection: 'row', gap: 8, padding: 12 }}><PIcon name="sparkles" size={18} color={C.blue} /><T size={14} style={{ flex: 1 }}>KI-Preisvorschlag: {money(suggested)} – aus deinen eigenen Preisen und der geschätzten Dauer bzw. Strecke.{m.request.budget ? ` Budget der Kundin: ${money(m.request.budget)} (nur zur Orientierung).` : ''}</T></Soft>
      <Field label="Dein Preis (€)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" suffix="€" />
      <Field label="Nachricht an die Kundin" value={note} onChangeText={setNote} multiline />
      <T size={13} color={C.muted}>Die Kundin zahlt zusätzlich 2,00 € Servicepauschale. Von deinem Preis gehen 10 % Provision an BringMove (Beispielrechnung).</T>
    </Sheet>
  );
}

function JobRow({ o, provider }: { o: Order; provider: Provider }) {
  const r = roleIn(o, provider.id)!; const n = nextFor(o, r); const done = !o.steps.some(s => s.who === r && !s.done);
  return (
    <Card onPress={() => router.push(p(`/provider/job/${o.id}`))} accessibilityLabel={`Auftrag ${o.title}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12 }}>
      <IconBubble name={o.icon} size={46} />
      <View style={{ flex: 1, gap: 3 }}>
        <T w="bold" size={15} color={C.navy} numberOfLines={1}>{o.title}</T>
        <T size={13} color={C.muted}>{o.slot} · {hm(o.createdAt)} Uhr bestellt</T>
        <Chip label={done ? 'Dein Teil ist erledigt' : n ? `Als Nächstes: ${n.label}` : 'Wartet auf andere Beteiligte'} tone={done ? 'green' : n ? 'orange' : 'grey'} dot={!done} />
      </View>
      <T w="bold" size={15} color={C.navy}>{money(earningFor(o, r))}</T>
    </Card>
  );
}

/* ---------- Auftrag im Detail (Anbietersicht) ---------- */
export function ProviderJob() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orders, provider, advance } = useProto();
  const o = orders.find(x => x.id === id);
  const r = o ? roleIn(o, provider.id) : null;
  if (!o || !r) return <ProtoScreen header={<SubHeader title="Auftrag" />}><Empty icon="box" title="Kein Auftrag für dieses Konto" text="Wechsle im Anbieterbereich zum passenden Konto." /></ProtoScreen>;
  const shop = shopById(o.offer.shopId);
  const mySteps = o.steps.filter(s => s.who === r);
  const n = nextFor(o, r);
  const waiting = !n && mySteps.some(s => !s.done);
  const pay = earningFor(o, r);
  return (
    <ProtoScreen header={<SubHeader title={r === 'driver' ? 'Lieferauftrag' : r === 'shop' ? 'Bestellung' : 'Auftrag'} sub={`${provider.name} · Anbietersicht`} />}
      footer={n ? <Button label={n.label} onPress={() => advance(o.id, n.key)} /> : <T center color={waiting ? C.muted : C.green} w="semibold">{waiting ? 'Wartet auf den vorherigen Schritt eines anderen Beteiligten' : 'Dein Teil ist erledigt – danke!'}</T>}>
      <Card style={{ padding: 16, gap: 8 }}>
        <Kicker>{r === 'driver' ? 'Lieferung' : r === 'shop' ? 'Neue Bestellung über BringMove' : 'Kundenauftrag'}</Kicker>
        <T w="extrabold" size={21} color={C.navy}>{o.title}</T>
        <T size={14} color={C.muted}>Kundin: Sophie (Beispiel){o.recipient ? ` · Empfängerin: ${o.recipient === 'mutter' || o.recipient === 'mama' ? 'ihre Mutter' : o.recipient}` : ''}</T>
      </Card>
      <Card style={{ paddingVertical: 2 }}>
        {r === 'driver' && <Row icon="store" label="Abholung" value={shop ? `${shop.name}, ${shop.district}` : 'beim Verkäufer'} />}
        <Row icon="pin" label={r === 'driver' ? 'Lieferung an' : 'Lieferadresse'} value={o.address} />
        <Row icon="clock" label="Zeitfenster" value={o.slot} />
        {o.offer.mode && r === 'driver' && <Row icon={MODES[o.offer.mode].icon} label="Verkehrsmittel" value={MODES[o.offer.mode].label} />}
        {o.card && r !== 'driver' && <Row icon="doc" label="Grußkarte beilegen" value={cardLabel(o.card)} />}
        {o.card && r === 'driver' && <Row icon="doc" label="Grußkarte" value="liegt dem Strauß bei" />}
        {o.details.map(d => <Row key={d} icon="task" label={d} />)}
      </Card>
      <Card padded>
        <PriceBreakdown lines={o.feeOpen ? [{ label: 'Auftragswert (dein Preis)', amount: pay }, FEE_OPEN] : [{ label: r === 'driver' ? 'Lieferpreis' : r === 'shop' ? 'Warenwert' : 'Auftragswert', amount: Math.round(pay / 0.9 * 100) / 100 }, { label: 'Provision BringMove (10 %)', amount: -Math.round(pay / 9 * 100) / 100 }]} total={pay} />
      </Card>
      <SectionHeader title="Ablauf (alle Beteiligten)" />
      <Card padded><Timeline o={o} highlight={r} /></Card>
      {mySteps.filter(s => actionable(o, s)).length === 0 && !finished(o) && <Info tone="grey">Der Ablauf ist für alle gleich: Was das Geschäft oder der Fahrer erledigt, siehst du hier sofort.</Info>}
    </ProtoScreen>
  );
}

/* ---------- Profil, Fähigkeiten, Verfügbarkeit, Kapazität ---------- */
const SKILL_CHOICES: Record<Provider['kind'], Skill[]> = {
  driver: ['courier', 'grocery_delivery', 'errands', 'furniture_transport', 'carry', 'moving'],
  service: ['craft_kitchen', 'craft_electric', 'craft_plumbing', 'cleaning', 'garden', 'assembly', 'carry', 'moving', 'private_help', 'errands'],
  shop: ['florist', 'restaurant', 'grocery_store', 'retail'],
};
export function ProviderProfile() {
  const { provider, updateProfile } = useProto();
  const toggle = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  return (
    <ProtoScreen header={<SubHeader title="Profil & Fähigkeiten" sub={provider.name} />}>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14 }}>
        <Avatar initials={provider.initials} color={provider.color} size={56} />
        <View style={{ flex: 1 }}><T w="bold" size={17} color={C.navy}>{provider.name}</T><T size={13.5} color={C.muted}>{provider.title}</T><T size={13.5}>{provider.text}</T></View>
      </Card>
      <Info>Änderungen wirken sofort auf „Für dich vorgeschlagen“ – so lernt die BringMove-KI, welche Aufträge zu dir passen.</Info>

      <SectionHeader title="Fähigkeiten & Leistungen" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SKILL_CHOICES[provider.kind].map(s => { const on = provider.skills.includes(s);
          return <Pressable key={s} onPress={() => updateProfile(provider.id, { skills: toggle(provider.skills, s) })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={SKILL_LABEL[s]}
            style={{ flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff', paddingVertical: 8, paddingHorizontal: 12 }}>
            {on && <PIcon name="check" size={14} color="#fff" strokeWidth={3} />}<T w="semibold" size={14} color={on ? '#fff' : C.navy}>{SKILL_LABEL[s]}</T></Pressable>; })}
      </View>

      {provider.kind === 'driver' && <>
        <SectionHeader title="Wie bist du unterwegs?" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(MODES) as Mode[]).map(m => { const on = (provider.modes ?? []).includes(m);
            return <Pressable key={m} onPress={() => updateProfile(provider.id, { modes: toggle(provider.modes ?? [], m) })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={MODES[m].label}
              style={{ flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.soft : '#fff', paddingVertical: 10, paddingHorizontal: 12 }}>
              <PIcon name={MODES[m].icon} size={18} color={on ? C.blue : C.navy} /><T w="semibold" size={14} color={C.navy}>{MODES[m].label}</T></Pressable>; })}
        </View>
      </>}

      <SectionHeader title="Verfügbarkeit heute" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SLOTS.map(s => { const on = provider.slots.includes(s);
          return <Pressable key={s} onPress={() => updateProfile(provider.id, { slots: toggle<Slot>(provider.slots, s) })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s}
            style={{ flexGrow: 1, alignItems: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: on ? C.blue : C.field, backgroundColor: on ? C.blue : '#fff', paddingVertical: 10, paddingHorizontal: 12 }}>
            <T w="semibold" size={14} color={on ? '#fff' : C.navy}>{s}</T></Pressable>; })}
      </View>

      <SectionHeader title="Umkreis" />
      <ChoiceChips options={[3, 5, 10, 20, 40].map(v => ({ value: v, label: `${v} km` }))} value={[3, 5, 10, 20, 40].reduce((a, b) => (Math.abs(b - provider.radiusKm) < Math.abs(a - provider.radiusKm) ? b : a))} onChange={v => updateProfile(provider.id, { radiusKm: v })} />

      <SectionHeader title="Kapazität" />
      <T size={14} color={C.muted}>Wie viele Aufträge schaffst du gleichzeitig?</T>
      <ChoiceChips options={[1, 2, 3, 4, 6, 8].map(v => ({ value: v, label: String(v) }))} value={provider.capacity} onChange={v => updateProfile(provider.id, { capacity: v })} />
      <View style={{ height: 10 }} />
    </ProtoScreen>
  );
}

/* ---------- Einnahmen ---------- */
const WEEK = [{ d: 'Mo', v: 0.55 }, { d: 'Di', v: 0.4 }, { d: 'Mi', v: 0.7 }, { d: 'Do', v: 0.62 }, { d: 'Fr', v: 0.9 }, { d: 'Sa', v: 1 }];
export function ProviderEarnings() {
  const { provider, orders } = useProto();
  const mine = ordersOf(orders, provider.id);
  const today = mine.reduce((n, o) => n + earningFor(o, roleIn(o, provider.id)!), 0);
  const open = mine.filter(o => !finished(o)).reduce((n, o) => n + earningFor(o, roleIn(o, provider.id)!), 0);
  const base = provider.kind === 'shop' ? 420 : provider.kind === 'driver' ? 95 : 260; // Beispielwerte der Vorwoche
  return (
    <ProtoScreen header={<SubHeader title="Einnahmen" sub={`${provider.name} · Beispielrechnung`} />}>
      <Card style={{ padding: 16, gap: 4 }}>
        <T size={13.5} color={C.muted}>Heute über BringMove (nach Provision)</T>
        <CountUp value={today} format={n => money(n)} style={{ fontFamily: F.extrabold, fontSize: 32, color: C.navy }} />
        <T size={13.5} color={C.muted}>davon noch offen: {money(open)} · Auszahlung nach Abschluss (simuliert)</T>
      </Card>
      <SectionHeader title="Diese Woche (Beispiel)" />
      <Card style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          {WEEK.map((w, i) => <View key={w.d} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <T size={11.5} color={C.muted}>{Math.round(base * w.v)} €</T>
            <GrowBar ratio={w.v} delay={i * 60} color={i === WEEK.length - 1 ? C.blue : '#9DB3EE'} height={110} />
            <T w="semibold" size={13} color={C.navy}>{w.d}</T>
          </View>)}
        </View>
      </Card>
      <SectionHeader title="Potenzial laut BringMove-KI" />
      <Soft style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><PIcon name="sparkles" size={18} color={C.blue} /><T w="semibold" color={C.navy} style={{ flex: 1 }}>Mit einem weiteren Zeitfenster am Abend und {provider.kind === 'driver' ? 'dem Lastenrad' : 'einer zusätzlichen Leistung'} wären ca. {money(base * 0.35)} pro Woche mehr möglich.</T></View>
        <T size={13.5} color={C.muted}>Beispielrechnung aus Nachfrage, Umkreis und deiner Kapazität.</T>
      </Soft>
      {mine.length > 0 && <SectionHeader title="Aufträge" />}
      {mine.map(o => <Row key={o.id} icon="box" label={o.title} value={money(earningFor(o, roleIn(o, provider.id)!))} onPress={() => router.push(p(`/provider/job/${o.id}`))} />)}
      <View style={{ height: 4 }} />
      <T size={12.5} color={C.muted} center>Keine echten Auszahlungen – alle Beträge sind Beispielwerte.</T>
    </ProtoScreen>
  );
}

/* ---------- Matching-Einstellungen (eigene Regeln des Anbieters) ---------- */
export function ProviderMatching() {
  const { provider, capFor, updateCap } = useProto();
  const cap = capFor(provider.id);
  if (!cap) return <ProtoScreen header={<SubHeader title="Matching" />}><Empty icon="search" title="Kein Matching-Profil" text={`${provider.name} nimmt im Prototyp nicht am gegenseitigen Matching teil (nur Fahrer mit Transporter und Monteure).`} /></ProtoScreen>;
  const pr = cap.price;
  const setPrice = (patch: Record<string, number>) => updateCap(provider.id, { price: { ...pr, ...patch } as typeof pr });
  return (
    <ProtoScreen header={<SubHeader title="Matching-Einstellungen" sub={provider.name} />}>
      <Info tone="grey">Du bestimmst, wann BringMove dich einlädt. Dein Preis kommt immer aus deiner eigenen Regel – nie aus dem Budget der Kundin.</Info>
      <SectionHeader title="Deine Preisregel" />
      <Card padded style={{ gap: 10 }}>
        {pr.kind === 'transport' ? <>
          <NumField label="Grundpreis (€)" value={pr.base} onValue={v => setPrice({ base: v })} suffix="€" />
          <NumField label="Je Kilometer (€)" value={pr.perKm} onValue={v => setPrice({ perKm: v })} suffix="€" />
          <NumField label="Je Stockwerk ohne Aufzug (€)" value={pr.perFloor} onValue={v => setPrice({ perFloor: v })} suffix="€" />
        </> : <>
          <NumField label="Stundensatz (€)" value={pr.hourly} onValue={v => setPrice({ hourly: v })} suffix="€" />
          <NumField label="Mindestens (Stunden)" value={pr.minHours} onValue={v => setPrice({ minHours: v })} />
          <NumField label="Anfahrt frei bis (km)" value={pr.freeKm} onValue={v => setPrice({ freeKm: v })} />
        </>}
      </Card>
      <SectionHeader title="Einladungen" />
      <Card padded style={{ gap: 12 }}>
        <NumField label="Höchstens pro Tag" value={cap.prefs.maxPerDay} onValue={v => updateCap(provider.id, { prefs: { ...cap.prefs, maxPerDay: Math.round(v) } })} />
        <NumField label="Nur ab Verdienst (€)" value={cap.prefs.minEarn} onValue={v => updateCap(provider.id, { prefs: { ...cap.prefs, minEarn: v } })} suffix="€" />
        <T w="semibold" size={14} color={C.navy}>Benachrichtigung</T>
        <ChoiceChips options={[{ value: 'push', label: 'Sofort' }, { value: 'digest', label: 'Gesammelt (2× am Tag)' }]} value={cap.prefs.channel} onChange={v => updateCap(provider.id, { prefs: { ...cap.prefs, channel: v as 'push' | 'digest' } })} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T style={{ flex: 1 }}>Einladungen pausieren</T>
          <Toggle value={cap.prefs.paused} onChange={v => updateCap(provider.id, { prefs: { ...cap.prefs, paused: v } })} label="Einladungen pausieren" />
        </View>
        <T size={13} color={C.muted}>{`Heute erhalten: ${cap.sentToday} von ${cap.prefs.maxPerDay}`}</T>
      </Card>
      {cap.route && <>
        <SectionHeader title="Feste Strecke" />
        <Card padded style={{ gap: 4 }}><T w="semibold" color={C.navy}>{cap.route.label}</T><T size={13.5} color={C.muted}>{`${cap.route.days}, ${cap.route.slot} – Aufträge auf dem Weg bekommst du bevorzugt.`}</T></Card>
      </>}
      <SectionHeader title="Nachweise" />
      <Card padded style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip label={cap.proofs.id ? 'Identität geprüft' : 'Identität fehlt'} tone={cap.proofs.id ? 'green' : 'orange'} />
          <Chip label={cap.proofs.trade ? 'Gewerbe nachgewiesen' : 'Gewerbe fehlt'} tone={cap.proofs.trade ? 'green' : 'orange'} />
          <Chip label={cap.proofs.liability ? 'Betriebshaftpflicht' : 'Haftpflicht fehlt'} tone={cap.proofs.liability ? 'green' : 'orange'} />
        </View>
        <T size={13} color={C.muted}>Nachweise prüft das BringMove-Team. Ohne Gewerbe und Haftpflicht gibt es keine Einladungen für Montage.</T>
      </Card>
    </ProtoScreen>
  );
}

/** Zahlenfeld, das Zwischenstände wie „0,“ beim Tippen erlaubt */
function NumField({ label, value, onValue, suffix }: { label: string; value: number; onValue: (v: number) => void; suffix?: string }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  return <Field label={label} value={text} onChangeText={v => { setText(v); const n = Number(v.replace(',', '.')); if (!Number.isNaN(n)) onValue(n); }} keyboardType="decimal-pad" suffix={suffix} />;
}
