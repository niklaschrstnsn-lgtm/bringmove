/* Laden einrichten: eine Sache pro Bildschirm. Gesendet wird erst am Ende, über dieselben Wege wie die einzelnen Formulare
 * (PUT /market/business, danach PUT /shop/mine). Bis dahin liegt der Stand nur auf diesem Gerät (lib/setupstore.ts). */
import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, Empty, ErrorText, Field, HeaderSub, Icon, Info, LinkBtn, List, Loading, Row, Screen, Select, StepTitle, T } from '@/components/ui';
import { useMyShop } from '@/components/ShopManage';
import type { IconName } from '@/components/Icon';
import { Left } from '@/components/ShopParts';
import { C, R } from '@/lib/theme';
import { ApiError, get, put, type BusinessOwn } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useMe } from '@/lib/session';
import { LEGAL_FORMS, NO_REGISTER } from '@/lib/company';
import { localLive } from '@/lib/local';
import { usePlace } from '@/lib/places';
import { DAYS, hoursLines, shopsLive, type Day, type MyShop } from '@/lib/shops';
import { businessBody, clock, emptySetup, fromBusiness, loadSetup, newTimes, problems, sameBusiness, saveSetup, SETUP, SETUP_STEPS, stepFor, timesProblem, toHours, type Setup, type SetupKey, type Times } from '@/lib/shopsetup';
import { forgetSetup } from '@/lib/setupstore';

/** Amtliches Muster: Anlage 1 zu Artikel 246a EGBGB */
const SAMPLE = 'https://www.gesetze-im-internet.de/bgbeg/art_253anlage_1.html';
const NO_DELIVERY = ['food', 'bakery']; // Lebensmittel dürfen nicht transportiert werden (backend/src/shops.ts)

export default function ShopStart() {
  const live = shopsLive(), me = useMe(), q = useMyShop(live), b = useQuery({ queryKey: ['market-business'], queryFn: () => get<BusinessOwn>('/market/business'), enabled: live });
  const [start, setStart] = useState<{ f: Setup; step: number } | null>(null), [done, setDone] = useState(false);
  const own = b.data, d = q.data, fresh = !!d && !d.shop;
  useEffect(() => {
    if (start || !own || !fresh) return;
    let on = true;
    void loadSetup(me.id).then(s => { if (on) setStart(s ?? { f: fromBusiness(emptySetup(), own), step: 0 }); });
    return () => { on = false; };
  }, [own, start, fresh, me.id]);
  const header = <HeaderSub title="Laden einrichten" />;
  if (!live) return <Redirect href={'/shop' as any} />;
  if (q.isError || b.isError) return <Screen header={header}><Empty icon="alert" title="Nicht verfügbar" text="Bitte versuche es später erneut." /></Screen>;
  if (done && d?.shop) return <Done d={d} />;
  if (d?.shop && !start) return <Redirect href={'/shop' as any} />; // schon eingerichtet: ändern geht unter „Mein Laden“
  if (!d || !start) return <Screen header={header}><Loading /></Screen>;
  return <Wizard uid={me.id} d={d} own={own!} start={start} onDone={() => setDone(true)} />;
}

function Wizard({ uid, d, own, start, onDone }: { uid: string; d: MyShop; own: BusinessOwn; start: { f: Setup; step: number }; onDone: () => void }) {
  const [f, setF] = useState(start.f), [step, setStep] = useState(start.step), [tried, setTried] = useState(false), [errorTick, setErrorTick] = useState(0);
  const [edit, setEdit] = useState(false); // aus der Übersicht heraus: nach dem Ändern gleich wieder dorthin
  const [confirm, setConfirm] = useState(false), [terms, setTerms] = useState(!!start.f.terms), { run, busy, error, setError } = useAction();
  const [sent, setSent] = useState(own); // was beim Team liegt
  const key = SETUP[step], bad = problems(key, f), err = (k: keyof Setup) => tried ? bad[k] ?? null : null;
  const set = <K extends keyof Setup>(k: K) => (v: Setup[K]) => setF(x => ({ ...x, [k]: v }));
  useEffect(() => { if (step > 0) void saveSetup(uid, { f, step }); }, [uid, f, step]);
  const go = (n: number, change = false) => { setTried(false); setError(null); setEdit(change); setStep(n); };
  const jump = (k: SetupKey) => { setTried(true); setEdit(true); setStep(SETUP.indexOf(k)); setErrorTick(n => n + 1); };
  const next = () => {
    if (Object.keys(bad).length) { setTried(true); setErrorTick(n => n + 1); return; }
    if (key === 'hours') set('times')(f.times.map(t => ({ ...t, from: clock(t.from), to: clock(t.to), from2: clock(t.from2), to2: clock(t.to2) })));
    if (key === 'contact' && !f.company) set('company')(f.name.trim()); // Vorschlag, meist heißt die Firma wie der Laden
    go(edit ? SETUP_STEPS : step + 1);
  };
  const send = async () => {
    const open = SETUP.find(k => Object.keys(problems(k, f)).length); if (open) { jump(open); return; }
    let where: SetupKey | null = null;
    const ok = await run(async () => {
      try {
        // Klappt der zweite Teil nicht, bleibt der erste gespeichert und wird beim nächsten Versuch nicht noch einmal gesendet
        if (!sameBusiness(f, sent)) { const saved = await put<BusinessOwn>('/market/business', { ...businessBody(f), confirm: true }); setSent(saved); setF(x => fromBusiness(x, saved)); }
        return await put<MyShop>('/shop/mine', { name: f.name.trim(), category: f.category, about: f.about.trim(), website: f.website.trim(), hours: toHours(f.times), delivery: f.delivery && !NO_DELIVERY.includes(f.category), published: true, logoId: null, coverId: null });
      } catch (e) { if (e instanceof ApiError) where = stepFor(e.code, e.message); throw e; }
    });
    if (ok) { await forgetSetup(uid); onDone(); } else if (where) jump(where); else setErrorTick(n => n + 1);
  };
  const last = key === 'check';
  return (
    <Screen key={step} errorTick={errorTick} gap={16}
      header={<HeaderSub title="Laden einrichten" sub={step ? `Schritt ${step} von ${SETUP_STEPS}` : undefined} onBack={() => edit ? go(SETUP_STEPS) : step ? go(step - 1) : router.canGoBack() ? router.back() : router.replace('/shop' as any)} />}
      footer={<>
        {last ? <Button label="Zur Prüfung senden" loading={busy} why="Setze zuerst den Haken." disabled={!confirm} onPress={() => void send()} />
          : <Button label={!step ? 'Los geht’s' : edit ? 'Übernehmen' : 'Weiter'} arrow={!edit} onPress={next} />}
        {step > 0 && !last && !edit && <LinkBtn label="Später weitermachen" size={14.5} color={C.muted} onPress={() => router.replace('/shop' as any)} />}
      </>}>
      {step > 0 && <Progress step={step} />}
      {key === 'hello' && <Hello />}
      {key === 'shop' && <><StepTitle t="Dein Laden" s="So sehen dich Kunden in der App." />
        <Field label="Name des Ladens" value={f.name} onChangeText={set('name')} error={err('name')} />
        <Select label="Kategorie" value={f.category} onChange={set('category')} error={err('category') ?? undefined} options={Object.entries(d.categories).map(([value, label]) => ({ value, label }))} />
        <Field label="Kurz beschrieben (freiwillig)" value={f.about} onChangeText={set('about')} multiline placeholder="Was gibt es bei dir, was macht euch aus?" error={err('about')} />
        {!!f.category && !NO_DELIVERY.includes(f.category) && <Check on={f.delivery} onPress={() => set('delivery')(!f.delivery)} label="Kunden dürfen Gekauftes von einem Kurier bei mir abholen lassen" />}</>}
      {key === 'contact' && <Contact f={f} setF={setF} err={err} />}
      {key === 'hours' && <><StepTitle t="Öffnungszeiten" s="Einmal eingeben und die Tage antippen, für die sie gelten." />
        <HoursStep value={f.times} onChange={set('times')} tried={tried} />
        <ErrorText>{err('times')}</ErrorText></>}
      {key === 'legal' && <><StepTitle t="Rechtliche Angaben" s="Sie stehen im Impressum deines Ladens. Unser Team prüft sie." />
        <Field label="Firma" value={f.company} onChangeText={set('company')} hint="Wie in Gewerbeanmeldung oder Handelsregister" error={err('company')} />
        <Select label="Rechtsform" value={f.legalForm} onChange={set('legalForm')} error={err('legalForm') ?? undefined} options={LEGAL_FORMS.map(l => ({ value: l, label: l }))} />
        <Field label="Vertretungsberechtigte Person" value={f.representative} onChangeText={set('representative')} placeholder="Name und Funktion" error={err('representative')} />
        {!!f.legalForm && !NO_REGISTER.includes(f.legalForm) && <><Field label="Registergericht" value={f.registerCourt} onChangeText={set('registerCourt')} placeholder="Amtsgericht …" error={err('registerCourt')} /><Field label="Registernummer" value={f.registerNo} onChangeText={set('registerNo')} placeholder="HRB …" error={err('registerNo')} /></>}
        {!f.smallBusiness && <Field label="USt-IdNr." value={f.vatId} onChangeText={set('vatId')} autoCapitalize="none" placeholder="DE…" error={err('vatId')} />}
        <Check on={f.smallBusiness} onPress={() => set('smallBusiness')(!f.smallBusiness)} label="Ich bin Kleinunternehmer (§ 19 UStG) und habe keine USt-IdNr." />
        <View style={{ gap: 2 }}><Field label="Widerrufsbelehrung" value={f.withdrawal} onChangeText={set('withdrawal')} multiline placeholder="Vollständigen Text einfügen" error={err('withdrawal')} />
          <Left><LinkBtn label="Amtliches Muster ansehen" icon="doc" size={14.5} onPress={() => { void Linking.openURL(SAMPLE); }} /></Left></View>
        {terms ? <Field label="AGB (freiwillig)" value={f.terms} onChangeText={set('terms')} multiline /> : <Left><LinkBtn label="Eigene AGB hinzufügen (freiwillig)" size={14.5} onPress={() => setTerms(true)} /></Left>}</>}
      {last && <><StepTitle t="Stimmt alles?" s="So geht es an unser Team. Nach der Freigabe ist dein Laden sichtbar." />
        <Part title="Dein Laden" onEdit={() => go(1, true)}><T w="semibold" color={C.navy}>{f.name.trim()}</T><T size={15} color={C.muted}>{d.categories[f.category]}</T>{!!f.about.trim() && <T size={15}>{f.about.trim()}</T>}</Part>
        <Part title="Adresse und Kontakt" onEdit={() => go(2, true)}><T size={15}>{f.street.trim()}</T><T size={15}>{f.zip} {f.city.trim()}</T><T size={15}>{f.phone.trim()}</T><T size={15}>{f.email.trim()}</T>{!!f.website.trim() && <T size={15}>{f.website.trim()}</T>}</Part>
        <Part title="Öffnungszeiten" onEdit={() => go(3, true)}><HoursLines list={f.times} /></Part>
        <Part title="Rechtliche Angaben" onEdit={() => go(4, true)}><T size={15}>{f.company.trim()} ({f.legalForm})</T><T size={15}>{f.representative.trim()}</T>
          {!NO_REGISTER.includes(f.legalForm) && <T size={15}>{f.registerCourt.trim()} {f.registerNo.trim()}</T>}<T size={15}>{f.smallBusiness ? 'Kleinunternehmer nach § 19 UStG' : `USt-IdNr. ${f.vatId.trim()}`}</T><T size={15}>{f.terms.trim() ? 'Widerrufsbelehrung und AGB eingefügt' : 'Widerrufsbelehrung eingefügt'}</T></Part>
        <Check on={confirm} onPress={() => setConfirm(!confirm)} label="Ich verkaufe gewerblich und meine Angaben sind richtig und vollständig." /></>}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}

function Progress({ step }: { step: number }) {
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={`Schritt ${step} von ${SETUP_STEPS}`} style={{ flexDirection: 'row', gap: 6 }}>
    {Array.from({ length: SETUP_STEPS }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? C.fill : C.stepLine }} />)}</View>;
}
/** Kurze Liste mit Symbolen, ohne Kästen */
function Lines({ items }: { items: [IconName, string][] }) {
  return <View>{items.map(([icon, text], i) => <View key={text} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}><Icon name={icon} size={22} color={C.blue} /><T style={{ flex: 1 }}>{text}</T></View>)}</View>;
}
function Hello() {
  return <>
    <StepTitle t="Bring deinen Laden zu BringMove" s="In fünf kurzen Schritten. Der Eintrag ist kostenlos." />
    <View style={{ gap: 4 }}><T w="bold" size={16} color={C.navy} accessibilityRole="header">Das bekommst du</T>
      <Lines items={[['store', 'Eine eigene Seite in der App, mit Adresse und Öffnungszeiten'], ['tag', 'Platz für deine Artikel, die Kunden reservieren können'], ['grid', 'Einen QR-Code für Tür und Kasse']]} /></View>
    <View style={{ gap: 4 }}><T w="bold" size={16} color={C.navy} accessibilityRole="header">Das solltest du bereithalten</T>
      <Lines items={[['pin', 'Adresse, Telefonnummer und E-Mail für Kunden'], ['doc', 'Rechtsform und USt-IdNr., falls du eine hast'], ['doc', 'Deine Widerrufsbelehrung']]} /></View>
    <T size={14.5} color={C.muted}>Du kannst jederzeit aufhören. Deine Angaben bleiben auf diesem Gerät, bis du sie abschickst oder dich abmeldest.</T>
  </>;
}

function Contact({ f, setF, err }: { f: Setup; setF: (fn: (x: Setup) => Setup) => void; err: (k: keyof Setup) => string | null }) {
  const place = usePlace(f.zip).data, town = place?.known ? place.town ?? place.name : null, unknown = place && !place.known ? 'Gibt es nicht' : null;
  const set = (k: 'street' | 'city' | 'email' | 'phone' | 'website') => (v: string) => setF(x => ({ ...x, [k]: v }));
  // Ort aus der Postleitzahl vorschlagen, nie etwas Eingetipptes überschreiben
  useEffect(() => { if (town) setF(x => x.city.trim() ? x : { ...x, city: town }); }, [town, setF]);
  return <><StepTitle t="Adresse und Kontakt" s="Hier finden und erreichen dich Kunden." />
    <Field label="Straße und Hausnummer" value={f.street} onChangeText={set('street')} error={err('street')} />
    <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label="PLZ" value={f.zip} onChangeText={v => setF(x => ({ ...x, zip: v.replace(/\D/g, '').slice(0, 5), city: x.city === town ? '' : x.city }))} keyboardType="number-pad" error={err('zip') ?? unknown} /></View><View style={{ flex: 2 }}><Field label="Ort" value={f.city} onChangeText={set('city')} error={err('city')} /></View></View>
    <Field label="Telefon" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" error={err('phone')} />
    <Field label="E-Mail für Kundenanfragen" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={err('email')} />
    <Field label="Webseite (freiwillig)" value={f.website} onChangeText={set('website')} keyboardType="url" autoCapitalize="none" placeholder="https://" error={err('website')} />
    <T size={14} color={C.muted}>Adresse, Telefon und E-Mail stehen öffentlich im Impressum.</T></>;
}

function HoursStep({ value, onChange, tried }: { value: Times[]; onChange: (v: Times[]) => void; tried: boolean }) {
  const edit = (i: number, p: Partial<Times>) => onChange(value.map((t, n) => n === i ? { ...t, ...p } : t));
  // Ein Tag gehört immer nur zu einer Zeit: Antippen holt ihn hierher, noch einmal antippen nimmt ihn heraus
  const pick = (i: number, days: Day[], on: boolean) => onChange(value.map((t, n) => ({ ...t, days: n === i && on ? [...new Set([...t.days, ...days])] : t.days.filter(d => !days.includes(d)) })));
  const free = DAYS.filter(([d]) => !value.some(t => t.days.includes(d))).map(([d]) => d), week = DAYS.slice(0, 5).map(([d]) => d);
  return <>
    {value.map((t, i) => { const wrong = timesProblem(t), name = i ? ` (${i + 1})` : '';
      return <View key={i} style={{ gap: 12, paddingTop: i ? 16 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
        {i > 0 && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={16} color={C.navy}>Andere Zeiten</T><LinkBtn label="Entfernen" size={14} color={C.muted} onPress={() => onChange(value.filter((_, n) => n !== i))} /></View>}
        <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label={`Von${name}`} value={t.from} onChangeText={from => edit(i, { from })} placeholder="09:00" /></View><View style={{ flex: 1 }}><Field label={`${t.pause ? 'Pause ab' : 'Bis'}${name}`} value={t.to} onChangeText={to => edit(i, { to })} placeholder={t.pause ? '13:00' : '18:00'} /></View></View>
        {t.pause && <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Field label={`Pause bis${name}`} value={t.from2} onChangeText={from2 => edit(i, { from2 })} placeholder="14:00" /></View><View style={{ flex: 1 }}><Field label={`Bis${name}`} value={t.to2} onChangeText={to2 => edit(i, { to2 })} placeholder="18:00" /></View></View>}
        <Check on={t.pause} onPress={() => edit(i, t.pause ? { pause: false, to: t.to2 } : { pause: true, to: '13:00', from2: '14:00', to2: t.to })} label="Mit Mittagspause" />
        {!!wrong && !tried && t.days.length > 0 && <T size={13.5} color={C.muted}>{wrong}</T>}
        <View style={{ flexDirection: 'row', gap: 6 }}>{DAYS.map(([d, label]) => { const on = t.days.includes(d);
          return <Pressable key={d} onPress={() => pick(i, [d], !on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${label}${name}`}
            style={{ flex: 1, height: 46, borderRadius: R.field, borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, backgroundColor: on ? C.fill : C.card, alignItems: 'center', justifyContent: 'center' }}><T w="semibold" size={15} color={on ? '#fff' : C.navy}>{label.slice(0, 2)}</T></Pressable>; })}</View>
        {i === 0 && !t.days.length && <Left><LinkBtn label="Montag bis Freitag auswählen" size={14.5} onPress={() => pick(i, week, true)} /></Left>}
      </View>; })}
    {value[value.length - 1].days.length > 0 && free.length > 0 && value.length < 7 && <Left><LinkBtn label="Andere Zeiten für weitere Tage" icon="plus" size={14.5} onPress={() => onChange([...value, newTimes()])} /></Left>}
    <View style={{ gap: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line }}><T w="bold" size={16} color={C.navy}>So steht es bei deinem Laden</T><HoursLines list={value} /></View>
  </>;
}
function HoursLines({ list }: { list: Times[] }) {
  const h = toHours(list);
  if (!Object.keys(h).length) return <T size={15} color={C.muted}>Noch keine Öffnungszeiten. Du kannst sie auch später eintragen.</T>;
  return <View style={{ gap: 4 }}>{hoursLines(h).map(x => <View key={x.days} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 14 }}><T size={15}>{x.days}</T><T size={15} style={{ flexShrink: 1, textAlign: 'right' }} color={x.time === 'Geschlossen' ? C.muted : C.navy}>{x.time}</T></View>)}</View>;
}

function Part({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return <View style={{ gap: 3, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="bold" size={16} color={C.navy} accessibilityRole="header">{title}</T>
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${title} ändern`} hitSlop={12}><T w="semibold" size={15} color={C.blue}>Ändern</T></Pressable></View>
    {children}</View>;
}

/** Danach: was gerade passiert und was man in der Zwischenzeit machen kann */
function Done({ d }: { d: MyShop }) {
  const home = () => router.replace('/shop' as any), open = (to: string) => () => { router.replace('/shop' as any); router.push(to as any); };
  return <Screen header={<HeaderSub title="Laden einrichten" onBack={home} />} gap={18} footer={<Button label="Zu meinem Laden" onPress={home} />}>
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingTop: 6 }}><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.greenFill, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={24} color="#fff" strokeWidth={2.6} /></View>
      <View style={{ flex: 1 }}><StepTitle t={d.visible ? 'Dein Laden ist sichtbar' : 'Alles abgeschickt'} s={d.shop!.name} /></View></View>
    {!d.visible && <Info>Unser Team prüft jetzt deine Angaben. Du bekommst eine Mitteilung, sobald dein Laden sichtbar ist.</Info>}
    <View style={{ gap: 10 }}><T w="bold" size={16} color={C.navy} accessibilityRole="header">{d.visible ? 'So geht es weiter' : 'Das kannst du schon vorbereiten'}</T>
      <List>
        <Row icon="tag" label="Ersten Artikel anlegen" onPress={open('/shop/items')} />
        <Row icon="grid" label="QR-Code für Tür und Kasse" onPress={open('/shops/more/qr')} />
        {localLive() && <Row icon="monitor" label="Eigene Webseite anlegen" onPress={open('/local')} />}
      </List>
      {!d.visible && <T size={14} color={C.muted}>Der QR-Code funktioniert, sobald dein Laden sichtbar ist.</T>}</View>
  </Screen>;
}
