/* Transport anfragen – 4 Schritte: Gegenstand & Tragehilfe · Abholung (mit Stockwerk) · Lieferung (mit Stockwerk) & Zeit · Übersicht */
import { ContactCheck } from '@/components/ContactCheck';
import { ContractNotice } from '@/components/ContractNotice';
import { PriceBreakdown, WithdrawalCheck } from '@/components/Legal';
import { WishPrice, wishSuggestion, wishError, parseWish } from '@/components/WishPrice';
import { useFees } from '@/lib/fees';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Check, ChoiceChips, Field, HeaderSub, Icon, IconFill, Info, Label, Lines, RadioList, Screen, Segmented, Select, Sheet, Soft, StepTitle, T, Thumb, TileChoice, ErrorText } from '@/components/ui';
import type { IconName } from '@/components/Icon';
import { C, R } from '@/lib/theme';
import { useSession, refreshAll } from '@/lib/session';
import { ApiError, type BusinessOwn, type Listing, type MarketItem, type Order, type Purchase } from '@/lib/api';
import { pickAndUpload } from '@/lib/hooks';
import { ModeLine, type Mode } from '@/components/Modes';
import { expressOpenNow, expressUntil, expressOffersUntil, EXPRESS_HINT } from '@/components/Express';
import { VehicleNeedPicker, effectiveNeed, NEED_LABEL } from '@/components/VehicleNeed';
import { ItemsEditor, itemsTitle, itemLine, largestSize, piecesIn, type ItemIn } from '@/components/Items';
import { CATEGORIES, SIZES, SLOTS, DISTRICTS, FLOORS, WEIGHTS, ASSEMBLY_OPTIONS, ASSEMBLY_LABEL, availableSlots, fitsSchedule, money, carryLong, weightLabel, adLinkOk, adGuess, textGuess, sizeName } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { get, post } from '@/lib/api';

import { usePlace, zipOk, zipProblem, type Place } from '@/lib/places';
import { publishDraft, dayToDate, DAYS, type Req } from '@/lib/draft';
const PROHIBITED = /(gefahr|benzin|gasflasche|tier|hund|katze|lebensmittel|waffe|munition|feuerwerk|medikament)/i;

function errorsFor(r: Req, step: number, slotsOn: (day: string) => string[], pl: { pickup?: Place; drop?: Place }) {
  const e: Record<string, string> = {};
  // Transport aus Kauf: Gegenstand und Abholung stehen fest (kommen aus dem Kauf)
  if (step === 1 && !r.purchaseId && r.multi) {
    // Mehrere Gegenstände: jede Position braucht eine Bezeichnung (Fehler je Position: item0, item1 …)
    (r.items ?? []).forEach((it, i) => {
      if (it.name.trim().length < 3) e['item' + i] = 'Bitte gib eine Bezeichnung ein.';
      else if (PROHIBITED.test(it.name)) e['item' + i] = 'Dieser Gegenstand darf nicht transportiert werden.';
    });
    if (!r.category) e.category = 'Bitte wähle eine Kategorie.';
  } else if (step === 1 && !r.purchaseId) {
    if (r.title.trim().length < 3) e.title = 'Bitte gib eine Bezeichnung ein.';
    else if (PROHIBITED.test(r.title)) e.title = 'Dieser Gegenstand darf nicht transportiert werden.';
    if (!r.category) e.category = 'Bitte wähle eine Kategorie.';
    if (!r.size) e.size = 'Bitte wähle eine Größe.';
  }
  if (step === 1) {
    const v = Number(r.value.replace(',', '.'));
    if (r.value.trim() && !(v >= 0)) e.value = 'Bitte prüfe den Warenwert.';
    if (r.adUrl && !adLinkOk(r.adUrl)) e.adUrl = 'Erlaubt sind Links zu Kleinanzeigen, eBay, Facebook Marketplace, Vinted und markt.de.';
  }
  if (step === 2 && !r.purchaseId) {
    if (r.pickupStreet.trim().length < 5 || !/\d/.test(r.pickupStreet)) e.pickupStreet = 'Bitte Straße und Hausnummer angeben.';
    if (!DISTRICTS[r.pickupZip] && !pl.pickup?.serviced) e.pickupZip = !zipOk(r.pickupZip) ? 'Bitte gültige PLZ angeben.' : zipProblem(r.pickupZip, pl.pickup) ?? (pl.pickup ? 'Diese PLZ liegt außerhalb des Servicegebiets.' : 'PLZ wird geprüft …');
    if (!r.noSellerPhone && r.sellerPhone.replace(/\D/g, '').length < 9) e.sellerPhone = r.sellerPhone.trim() ? 'Bitte gültige Handynummer angeben.' : 'Bitte gib die Handynummer an – oder wähle unten, dass der Verkäufer keine angeben möchte.';
  }
  if (step === 3) {
    if (r.dropStreet.trim().length < 5 || !/\d/.test(r.dropStreet)) e.dropStreet = 'Bitte Straße und Hausnummer angeben.';
    if (!DISTRICTS[r.dropZip] && !pl.drop?.serviced) e.dropZip = !zipOk(r.dropZip) ? 'Bitte gültige PLZ angeben.' : zipProblem(r.dropZip, pl.drop) ?? (pl.drop ? 'Diese PLZ liegt außerhalb des Servicegebiets.' : 'PLZ wird geprüft …');
    if (!(r.express && !r.listingId && expressOpenNow()) && !slotsOn(r.day).includes(r.slot)) e.slot = 'Bitte wähle ein Zeitfenster.';
    if (r.toCustomer && !r.listingId) {
      if ((r.recipientName ?? '').trim().length < 2) e.recipientName = 'Bitte gib den Namen des Empfängers an.';
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test((r.recipientEmail ?? '').trim())) e.recipientEmail = 'Bitte gib eine gültige E-Mail-Adresse an.';
    }
  }
  return e;
}

function ZipHint({ zip }: { zip: string }) { const p = usePlace(zip, 'order').data; const name = DISTRICTS[zip] ?? (p?.serviced ? p.name : null); return name ? <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: -8 }}><Icon name="check" size={16} color={C.green} /><T size={13.5} color={C.green}>{name} – im Servicegebiet</T></View> : null; }
function Sum({ icon, label, value, onPress, image }: { icon: IconName; label: string; value: string; onPress?: () => void; image?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 11, paddingHorizontal: 14 }}>
      {image ? <Thumb uri={image} size={56} /> : <Icon name={icon} size={20} color={C.blue} />}
      <View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>{label}</T><T size={14.5} color={C.navySoft}>{value}</T></View>{onPress && <T w="semibold" size={14} color={C.blue}>Ändern</T>}
    </Pressable>
  );
}
const STEPS = ['Gegenstand', 'Abholung', 'Lieferung', 'Übersicht'];
const CAT_ICON: Record<string, IconName> = { 'Möbel': 'sofa', 'Elektrogeräte': 'washer', 'Kartons & Kisten': 'box', 'Fahrrad & Sport': 'bike', 'Sonstiges': 'more' };
/** Einstieg über die Liste der Startseite (?art=…): wählt nur vorhandene Felder vor, alles bleibt änderbar */
const KIND: Record<string, Partial<Req>> = {
  einzeln: { category: '', size: '' }, moebel: { category: 'Möbel' }, waren: { category: '', size: '' }, privat: { category: '', size: '' }, sonstiges: { category: 'Sonstiges' },
  mehrere: { multi: true, items: [{ name: '', quantity: 1, size: 'M' }, { name: '', quantity: 1, size: 'S' }], size: 'M' },
};

export default function RequestWizard() {
  const params = useLocalSearchParams<{ step?: string; from?: string; listing?: string; item?: string; purchase?: string; ad?: string; title?: string; art?: string }>();
  const from = useQuery({ queryKey: ['order', params.from], queryFn: () => get<Order>(`/orders/${params.from}`), enabled: !!params.from });
  // Direktbuchung über ein Fahrer-Angebot (Festpreis)
  const listing = useQuery({ queryKey: ['listing', params.listing], queryFn: () => get<Listing>(`/listings/${params.listing}`), enabled: !!params.listing });
  const item = useQuery({ queryKey: ['market-item', params.item], queryFn: () => get<MarketItem>(`/market/items/${params.item}`), enabled: !!params.item });
  // Transport zu einem Marktplatz-Kauf (Verkäufer hat die Abholadresse freigegeben)
  const purchase = useQuery({ queryKey: ['market-purchase', params.purchase], queryFn: () => get<Purchase>(`/market/purchases/${params.purchase}`), enabled: !!params.purchase });
  if ((params.from && !from.data) || (params.listing && !listing.data) || (params.item && !item.data && !item.isError) || (params.purchase && !purchase.data && !purchase.isError)) return <Screen header={<HeaderSub title={listing ? 'Zum Festpreis buchen' : 'Transport anfragen'} />}><View /></Screen>;
  const p = purchase.data?.canBookTransport && purchase.data.pickup ? purchase.data : undefined;
  return <Wizard step0={Number(params.step ?? 1)} from={from.data} listing={listing.data} item={item.data} purchase={p} ad={params.ad} title={params.title} art={params.art} />;
}

const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
// Marktplatz-Kategorie → Transport-Kategorie
const MARKET_CAT: Record<string, string> = { moebel: 'Möbel', haushalt: 'Elektrogeräte', elektronik: 'Elektrogeräte', fahrrad: 'Fahrrad & Sport', sport: 'Fahrrad & Sport' };

/** Gewicht aus der Anzeige übernehmen; „Schwer“ schlägt wie im Formular 1 Helfer vor */
const weightFromItem = (w: string | null | undefined, helpers?: number) => w ? { weight: w, ...(w === 'heavy' && !helpers ? { helpers: 1 } : {}) } : {};

/** Anzeigen-Link übernehmen: Titel, Kategorie und Größe nur vorschlagen, wenn der Kunde dort noch nichts eingetragen hat */
function withAd(x: Req, url: string): Req {
  const g = adGuess(url);
  if (!g) return { ...x, adUrl: url };
  // Noch nichts eingetragen – oder der Titel stammt selbst aus dem vorherigen Link (Kunde tippt/korrigiert den Link)
  const fresh = !x.title.trim() || (!!x.adUrl && x.title === adGuess(x.adUrl)?.title);
  return { ...x, adUrl: url, ...(fresh && g.title ? { title: g.title } : {}), ...(fresh && g.category ? { category: g.category } : {}), ...(fresh && g.size ? { size: g.size } : {}) };
}

function Wizard({ step0, from, listing, item, purchase, ad, title, art }: { step0: number; from?: Order; listing?: Listing; item?: MarketItem; purchase?: Purchase; ad?: string; title?: string; art?: string }) {
  const { token, me, draft, saveDraft, showToast } = useSession();
  const home = me?.homeAddress;
  // Geschäfte → Kunden: freigegebenes Händlerprofil (Geschäftsadresse übernehmen, an einen Empfänger liefern)
  const biz = useQuery({ queryKey: ['market-business'], queryFn: () => get<BusinessOwn>('/market/business'), enabled: !!token, retry: false });
  const shop = biz.data?.status === 'approved' ? biz.data.profile ?? null : null;
  // Direktbuchung: nur Zeiten, zu denen der Anbieter fährt
  const sched = listing?.schedule;
  const slotsOn = (day: string) => availableSlots(dayToDate(day)).filter(s => fitsSchedule(sched, dayToDate(day), s));
  const firstDay = DAYS.find(d => slotsOn(d).length) ?? 'Morgen';
  const [r, setR] = useState<Req>(() => {
    const base: Req = { title: '', category: 'Möbel', size: 'M', value: '', photos: [], pickupStreet: '', pickupZip: '', sellerName: '', sellerPhone: '',
      dropStreet: '', dropZip: '', notes: '', day: firstDay, slot: '' };
    if (from) return { ...base, title: from.title, category: from.category, size: from.size, value: from.value != null ? String(from.value).replace('.', ',') : '', pickupStreet: from.pickup.street ?? '', pickupZip: from.pickup.zip,
      sellerName: from.pickup.sellerName ?? '', sellerPhone: from.pickup.sellerPhone ?? '', noSellerPhone: !from.pickup.sellerPhone, dropStreet: from.drop.street ?? '', dropZip: from.drop.zip, notes: from.notes, ...(from.carry ?? {}),
      weight: from.weight ?? undefined, adUrl: from.ad?.url ?? '',
      ...(from.items ? { multi: true, items: from.items.list.map(i => ({ name: i.name, quantity: i.quantity, size: i.size })) } : {}) };
    // Neue Anfrage: Ziel ist die hinterlegte Lieferadresse
    const withHome = home ? { ...base, dropStreet: home.street, dropZip: home.zip, dropFloor: home.floor, dropElevator: home.elevator } : base;
    // Kauf mit freigegebener Abholadresse: alles außer Lieferung, Zeit und Tragehilfe steht fest
    if (purchase) { const it = purchase.item, pk = purchase.pickup!;
      return { ...withHome, purchaseId: purchase.id, title: it.title.slice(0, 80), category: MARKET_CAT[it.category] ?? 'Sonstiges', size: it.size, value: String(purchase.price).replace('.', ','),
        pickupStreet: pk.street, pickupZip: it.zip, pickupFloor: pk.floor, pickupElevator: pk.elevator, sellerName: purchase.other?.name ?? '', sellerPhone: '', noSellerPhone: false,
        notes: `Marktplatz-Kauf „${it.title}“. Bezahlung des Artikels privat, nicht beim Kurier.`, ...weightFromItem(it.weight, withHome.helpers) }; }
    // Marktplatz-Kauf: Artikel und Stadtteil des Verkäufers übernehmen
    if (item) return { ...withHome, title: item.title.slice(0, 80), category: MARKET_CAT[item.category] ?? 'Sonstiges', size: item.size, pickupZip: item.zip, sellerName: item.seller?.name ?? '',
      value: item.price ? String(item.price).replace('.', ',') : '', notes: `Marktplatz-Kauf „${item.title}“. Bezahlung des Artikels privat, nicht beim Kurier.`, ...weightFromItem(item.weight, withHome.helpers) };
    // Start mit Anzeigen-Link (z. B. /customer/request?ad=…): neue Anfrage, Vorschlag aus dem Link
    // … oder mit einer Bezeichnung aus dem Suchfeld der Startseite (?title=…); unbekannte Begriffe: Kategorie und Größe wählt der Kunde selbst
    const start = ad && adGuess(ad) ? withAd(withHome, ad) : title?.trim() ? { ...withHome, title: title.trim().slice(0, 80), ...(textGuess(title) ?? { category: '', size: '' }) }
      : art && KIND[art] ? { ...withHome, ...KIND[art], ...(art === 'mehrere' ? { title: itemsTitle(KIND.mehrere.items!) } : {}) } : (draft as Req) ?? withHome;
    if (!listing) return start.listingId ? { ...start, listingId: undefined } : start;
    // Direktbuchung: Größe und Helfer an das Angebot anpassen
    return { ...start, day: firstDay, slot: '', listingId: listing.id, size: RANK[start.size] > RANK[listing.maxSize] ? listing.maxSize : start.size, helpers: Math.min(start.helpers ?? 0, listing.helpers) };
  });
  // Grobe Preisspanne vor dem Veröffentlichen (Gesamtkosten inkl. Servicegebühr; Fahrer nennen ihren eigenen Preis)
  // Fahrzeug auswählen: nur eine Stufe, die zur Größe passt (sonst „Passend“)
  // Sofort-Transport: nur ohne Festpreis-Angebot und zwischen 8 und 18 Uhr (Lieferung bis 20 Uhr)
  const canExpress = !listing && expressOpenNow();
  const isExpress = canExpress && !!r.express;
  const need = listing ? 'any' : effectiveNeed(r.vehicleNeed, r.size, r.multi ? r.items : null);
  const estBody = { size: r.size, weight: r.weight ?? 'unknown', category: r.category, helpers: r.helpers ?? 0, pickupFloor: r.pickupFloor ?? 0, pickupElevator: !!r.pickupElevator,
    dropFloor: r.dropFloor ?? 0, dropElevator: !!r.dropElevator, pickupZip: r.pickupZip, dropZip: r.dropZip, assembly: r.assembly ?? 'none',
    ...(need !== 'any' ? { vehicleNeed: need } : {}),
    ...(r.multi && r.items?.length ? { items: r.items.map(i => ({ quantity: i.quantity, size: i.size })) } : {}) };
  const estimate = useQuery({ queryKey: ['estimate', JSON.stringify(estBody)], queryFn: () => post<{ min: number; max: number; modes?: Mode[] }>('/orders/estimate', estBody), enabled: !listing && !!r.category && !!r.size, staleTime: 60_000 });
  const [step, setStep] = useState(step0);
  const [showErr, setShowErr] = useState(false);
  const [netErr, setNetErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [photoInfo, setPhotoInfo] = useState(false);
  const [consent, setConsent] = useState(false);
  const fees = useFees();
  // Wunschpreis: Eingabe des Kunden, sonst Vorschlag aus dem Richtwert (keine Kopie in den Zustand nötig)
  const suggestion = wishSuggestion(estimate.data, fees.serviceFee);
  const wishText = r.wishPrice ?? (suggestion == null ? '' : String(suggestion).replace('.', ','));
  const wishErr = !listing && step === 4 && wishText !== '' ? wishError(parseWish(wishText)) : null;
  useEffect(() => { if (!token) void saveDraft(r); }, [r, token, saveDraft]); // Gäste: Entwurf lokal sichern

  const set = (k: keyof Req) => (v: any) => setR(x => ({ ...x, [k]: v }));
  // Mehrere Gegenstände: Titel und Größe folgen der Liste (wie im Backend), damit Richtwert und Übersicht stimmen
  const setItems = (items: ItemIn[]) => setR(x => ({ ...x, items, title: itemsTitle(items), size: largestSize(items) }));
  const toggleMulti = () => setR(x => {
    if (x.multi) return { ...x, multi: false };
    const items = x.items?.length ? x.items : [{ name: x.title.trim(), quantity: 1, size: x.size || 'M' }, { name: '', quantity: 1, size: 'S' }];
    return { ...x, multi: true, items, title: itemsTitle(items), size: largestSize(items) };
  });
  const [adNote, setAdNote] = useState(() => !!ad && !!adGuess(ad)?.title);
  const pickupPlace = usePlace(r.pickupZip, 'order').data, dropPlace = usePlace(r.dropZip, 'order').data;
  const zipPlaces = { pickup: zipOk(r.pickupZip) ? pickupPlace : undefined, drop: zipOk(r.dropZip) ? dropPlace : undefined };
  const zipName = (z: string) => DISTRICTS[z] ?? (z === r.pickupZip ? pickupPlace?.name : dropPlace?.name) ?? z;
  const errs: Record<string, string> = showErr ? errorsFor(r, step, slotsOn, zipPlaces) : {};
  const itemErrs = Object.fromEntries(Object.entries(errs).filter(([k]) => k.startsWith('item')).map(([k, v]) => [Number(k.slice(4)), v]));
  const slots = slotsOn(r.day);

  async function addPhoto() {
    try {
      if (!token) {
        const ImagePicker = await import('expo-image-picker');
        const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
        if (!res.canceled && res.assets[0]) set('photos')([...r.photos, { url: res.assets[0].uri, local: res.assets[0].uri }]);
        return;
      }
      const up = await pickAndUpload('library');
      if (up) set('photos')([...r.photos, { id: up.id, url: up.url, local: up.local }]);
    } catch (e) { showToast({ title: e instanceof ApiError ? e.message : 'Foto konnte nicht hinzugefügt werden.' }); }
  }

  async function next() {
    const e = errorsFor(r, step, slotsOn, zipPlaces);
    if (Object.keys(e).length) { setShowErr(true); return; }
    setShowErr(false);
    if (step < 4) { setStep(step + 1); return; }
    if (wishErr) { setShowErr(true); return; }
    if (!token && !purchase) { await saveDraft(r); router.replace({ pathname: '/login', params: { publish: '1' } }); return; }
    if (me && me.registration.done < me.registration.steps) { await saveDraft(r); router.replace('/customer/verify'); return; }
    setBusy(true); setNetErr(null);
    try {
      const o = await publishDraft(r, listing ? { withdrawalConsent: consent } : wishText === '' ? {} : { wishPrice: parseWish(wishText) });
      await saveDraft(null); await refreshAll();
      if (purchase) {
        showToast({ title: 'Transport angefragt', text: 'Der Verkäufer ist informiert. Kuriere in der Nähe machen dir Angebote.' });
        router.back();
      } else if (listing) {
        showToast({ title: 'Buchung gesendet', text: `${listing.driver?.company ?? listing.driver?.name ?? 'Der Kurier'} bestätigt sie in Kürze.` });
        router.dismissTo('/customer'); router.push(`/customer/order/${o.id}`);
      } else {
        showToast({ title: 'Anfrage veröffentlicht', text: 'Kuriere in deiner Nähe werden informiert.' });
        router.dismissTo('/customer');
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setNetErr(e.message);
      else { const msg = e instanceof ApiError ? e.message : 'Etwas ist schiefgelaufen.'; showToast({ title: msg }); }
    } finally { setBusy(false); }
  }
  const back = () => { if (step > 1) { setStep(step - 1); setShowErr(false); setNetErr(null); } else router.back(); };

  const Stepper = (
    <View style={{ flexDirection: 'row', marginTop: 4, marginBottom: 6 }}>
      {STEPS.map((l, k) => { const i = k + 1, on = i <= step; return <View key={l} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
        {i > 1 && <View style={{ position: 'absolute', top: 13, right: '50%', marginRight: 18, left: '-50%', marginLeft: 18, height: 1, backgroundColor: on ? C.blue : C.lineStrong }} />}
        <View style={{ width: 27, height: 27, borderRadius: 14, borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.blue : '#fff' }}>
          {i < step ? <Icon name="check" size={14} color="#fff" strokeWidth={3} /> : <T w="semibold" size={13.5} color={on ? '#fff' : C.muted}>{i}</T>}
        </View><T w={i === step ? 'semibold' : 'regular'} size={12.5} color={i === step ? C.blue : C.muted} accessible={false}>{l}</T></View>; })}
    </View>
  );

  const label = step < 4 ? 'Weiter' : netErr ? 'Erneut versuchen' : !token ? (listing ? 'Anmelden und buchen' : 'Anmelden und veröffentlichen') : listing ? 'Zahlungspflichtig buchen' : 'Anfrage veröffentlichen';
  const directBanner = listing && <Soft style={{ gap: 4 }}><T w="bold" color={C.navy}>Direktbuchung · Festpreis {money(listing.price)}</T><T size={14}>„{listing.title}“ von {listing.driver?.company ?? listing.driver?.name}. {listing.area === 'all' ? 'Ganzes Einsatzgebiet' : `Nur ${listing.area.map(a => a.name).join(', ')}`}, bis Größe {listing.maxSize}.</T></Soft>;
  return (
    <Screen header={<HeaderSub title="Transport anfragen" sub={`Schritt ${step} von 4`} onBack={back} right={<Pressable accessibilityRole="button" onPress={() => setDiscard(true)} hitSlop={10} accessibilityLabel="Abbrechen"><Icon name="home" size={24} /></Pressable>} />}
      footer={<>{step === 4 && listing && !!token && <WithdrawalCheck on={consent} onChange={setConsent} />}
        <Button label={label} onPress={next} loading={busy} arrow={step < 4 && !netErr} disabled={step === 4 && !!listing && !!token && !consent} /></>}>
      {Stepper}
      {directBanner}
      {purchase && <Soft style={{ gap: 4 }}><T w="bold" color={C.navy}>Transport für deinen Kauf</T><T size={14}>„{purchase.item.title}“ von {purchase.other?.name}. Abholadresse und Verkäufer-Handynummer kommen direkt aus dem Kauf – du musst nichts abtippen. Den Abholcode bekommt der Verkäufer per SMS.</T></Soft>}
      {step === 1 && <>
        <StepTitle t="Gegenstand" s={purchase ? 'Das holt der Kurier für dich ab.' : 'Was sollen wir für dich transportieren?'} />
        {!purchase && <View style={{ gap: 8 }}>
          <Label>Online gekauft? Link einfügen</Label>
          <Field icon="send" label="Link zur Anzeige (optional)" value={r.adUrl ?? ''} onChangeText={(v: string) => { setAdNote(!!adGuess(v)?.title && (!r.title.trim() || (!!r.adUrl && r.title === adGuess(r.adUrl)?.title))); setR(x => (adGuess(v) ? withAd(x, v) : { ...x, adUrl: v })); }} autoCapitalize="none" keyboardType="url" placeholder="z. B. kleinanzeigen.de/s-anzeige/…" error={errs.adUrl} />
          {adGuess(r.adUrl ?? '') ? <T size={13} color={C.green}>{`Link von ${adGuess(r.adUrl ?? '')!.site} erkannt.${adNote ? ' Bezeichnung, Kategorie und Größe haben wir vorgeschlagen – bitte prüfen.' : ''} Der Kurier sieht Fotos und Maße in der Anzeige.`}</T>
            : <T size={13} color={C.muted}>Kleinanzeigen, eBay, Facebook Marketplace, Vinted, markt.de. Der Kurier sieht Fotos, Maße und Beschreibung selbst – du musst den Verkäufer nicht extra fragen.</T>}
        </View>}
        {purchase ? <Sum icon="box" label="Artikel aus deinem Kauf" value={`${r.title} · ${r.category} · Größe ${r.size}`} /> : <>
        <TileChoice value={r.multi ? 'multi' : 'one'} onChange={v => { if ((v === 'multi') !== !!r.multi) toggleMulti(); }}
          options={[{ value: 'one', label: 'Einzelner Gegenstand', icon: 'box' }, { value: 'multi', label: 'Mehrere Gegenstände', icon: 'grid', a11y: 'Mehrere Gegenstände in einem Transport' }]} />
        {r.multi ? <ItemsEditor items={r.items ?? []} onChange={setItems} maxSize={listing?.maxSize} errors={itemErrs} />
          : <Field icon="box" label="Bezeichnung" value={r.title} onChangeText={set('title')} placeholder="Was soll transportiert werden?" error={errs.title} />}
        <Label>Kategorie</Label>
        <TileChoice value={r.category} onChange={v => setR(x => ({ ...x, category: v, assembly: v === 'Möbel' ? x.assembly : undefined }))} options={CATEGORIES.map(c => ({ value: c, label: c, icon: CAT_ICON[c] ?? 'box', a11y: `Kategorie ${c}` }))} />
        <ErrorText>{errs.category}</ErrorText>
        {!r.multi && <Select icon="expand" label="Größe (ca.)" value={r.size} onChange={set('size')} options={Object.entries(SIZES).filter(([k]) => !listing || RANK[k] <= RANK[listing.maxSize]).map(([k, l]) => ({ value: k, label: l }))} error={errs.size} />}
        <Field icon="tag" label={r.multi ? 'Warenwert aller Teile zusammen (optional)' : 'Warenwert (optional)'} value={r.value} onChangeText={set('value')} keyboardType="decimal-pad" suffix="€" error={errs.value} /></>}
        {!listing && <VehicleNeedPicker value={need} onChange={set('vehicleNeed')} size={r.size} items={r.multi ? r.items : null} />}
        <Label>{r.multi && !purchase ? 'Wie schwer ist das schwerste Teil ungefähr?' : 'Wie schwer ist es ungefähr?'}</Label>
        <RadioList value={r.weight ?? 'unknown'} options={Object.entries(WEIGHTS).map(([value, w]) => ({ value, label: w.label, hint: w.hint, a11y: `${w.label} – ${w.hint}` }))} onChange={k => setR(x => {
          // Schwer: einen Helfer vorschlagen (sofern erlaubt und noch keiner gewählt)
          const maxHelpers = listing ? listing.helpers : 2;
          return { ...x, weight: k, helpers: k === 'heavy' && !(x.helpers ?? 0) && maxHelpers > 0 ? 1 : x.helpers };
        })} />
        {r.weight === 'heavy' && (listing ? listing.helpers > 0 : true) && <T size={13} color={C.muted}>Wir haben 1 Helfer vorgeschlagen – in Schritt 3 bei „Tragehilfe“ änderbar.</T>}
        {!purchase && <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T w="bold" size={16} color={C.navy}>Fotos (optional, aber hilfreich)</T><Pressable accessibilityRole="button" accessibilityLabel="Tipps zu Fotos" onPress={() => setPhotoInfo(true)} hitSlop={8}><IconFill name="info" size={20} /></Pressable></View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {r.photos.map((p, i) => <View key={i} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 8, overflow: 'hidden' }}><Image source={{ uri: p.local ?? p.url }} style={{ width: '100%', height: '100%' }} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} entfernen`} onPress={() => set('photos')(r.photos.filter((_, k) => k !== i))} style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(11,31,91,.75)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14} color="#fff" /></Pressable></View>)}
          {r.photos.length < 3 && <Pressable accessibilityRole="button" onPress={addPhoto} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B8C3DC', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="camera" size={24} color={C.blue} /><T size={13.5} center>Fotos{'\n'}hinzufügen</T></Pressable>}
          {Array.from({ length: Math.max(0, 2 - r.photos.length) }).map((_, i) => <View key={'s' + i} style={{ flex: 1 }} />)}
        </View>
        </>}
        <Info>{'Kleinteile ohne Maße sind erlaubt.\nNicht erlaubt: Gefahrstoffe, Tiere, Lebensmittel, Waffen.\nBringMove vermittelt nur – für den Gegenstand und seinen Wert bist du selbst verantwortlich.'}</Info>
      </>}
      {step === 2 && purchase && <>
        <StepTitle t="Abholung" s="Vom Verkäufer freigegeben." />
        <Sum icon="pin" label="Abholadresse" value={`${r.pickupStreet}, ${zipName(r.pickupZip)}${r.pickupFloor ? ` · ${r.pickupFloor}. Stock${r.pickupElevator ? ' mit Aufzug' : ''}` : ''}`} />
        <Sum icon="user" label="Verkäufer" value={`${r.sellerName} · Handynummer bestätigt`} />
        <Info>Der Verkäufer erhält per SMS einen 6-stelligen Abholcode, sobald ein Kurier bestätigt ist. Ändert er die Adresse, übernehmen wir sie automatisch.</Info>
      </>}
      {step === 2 && !purchase && <>
        <StepTitle t="Abholung" s="Wo holt der Kurier den Gegenstand ab?" />
        {shop && <Button label={`Adresse von ${shop.name} übernehmen`} kind="outline" onPress={() => setR(x => ({ ...x, pickupStreet: shop.street, pickupZip: shop.zip, sellerName: shop.name, sellerPhone: '', noSellerPhone: true }))} />}
        <Field icon="pin" label="Straße und Hausnummer" value={r.pickupStreet} onChangeText={set('pickupStreet')} placeholder="Straße und Hausnummer" error={errs.pickupStreet} />
        <Field label="PLZ" value={r.pickupZip} onChangeText={set('pickupZip')} keyboardType="number-pad" placeholder="PLZ" error={errs.pickupZip} />
        <ZipHint zip={r.pickupZip} />
        <Select icon="stairs" label="Stockwerk" value={String(r.pickupFloor ?? 0)} onChange={(v: string) => set('pickupFloor')(Number(v))} options={FLOORS} />
        {(r.pickupFloor ?? 0) > 0 && <Check on={!!r.pickupElevator} onPress={() => set('pickupElevator')(!r.pickupElevator)} label="Es gibt einen Aufzug, in den der Gegenstand passt" />}
        <Label>Verkäufer</Label>
        <Field icon="user" label="Name an der Klingel (optional)" value={r.sellerName} onChangeText={set('sellerName')} placeholder="Nachname" />
        {!r.noSellerPhone && <Field icon="phone" label="Handynummer des Verkäufers" value={r.sellerPhone} onChangeText={set('sellerPhone')} keyboardType="phone-pad" error={errs.sellerPhone} />}
        <Check on={!!r.noSellerPhone} onPress={() => setR(x => ({ ...x, noSellerPhone: !x.noSellerPhone }))} label="Der Verkäufer möchte keine Handynummer angeben" />
        <Info>{r.noSellerPhone
          ? 'Kein Problem: Nach der Bestätigung siehst du den 6-stelligen Abholcode in der App und schickst ihn dem Verkäufer selbst – z. B. im Kleinanzeigen-Chat. Er nennt ihn dem Kurier bei der Übergabe.'
          : 'Der Verkäufer erhält per SMS einen 6-stelligen Abholcode. Erst damit kann der Kurier die Abholung bestätigen. Die Nummer nutzen wir nur für diesen Auftrag.'}</Info>
      </>}
      {step === 3 && <>
        <StepTitle t="Lieferung & Zeit" s="Wohin soll der Gegenstand gebracht werden?" />
        {home && (r.dropStreet === home.street && r.dropZip === home.zip
          ? <T size={13} color={C.muted}>Deine hinterlegte Lieferadresse – für diesen Auftrag änderbar.</T>
          : <Pressable onPress={() => setR(x => ({ ...x, dropStreet: home.street, dropZip: home.zip, dropFloor: home.floor, dropElevator: home.elevator }))} accessibilityRole="button" style={{ flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 }}>
              <Icon name="pin" size={16} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Meine Lieferadresse einsetzen</T></Pressable>)}
        <Field icon="flag" label="Straße und Hausnummer" value={r.dropStreet} onChangeText={set('dropStreet')} placeholder="Straße und Hausnummer" error={errs.dropStreet} />
        <Field label="PLZ" value={r.dropZip} onChangeText={set('dropZip')} keyboardType="number-pad" placeholder="PLZ" error={errs.dropZip} />
        <ZipHint zip={r.dropZip} />
        <Select icon="stairs" label="Stockwerk" value={String(r.dropFloor ?? 0)} onChange={(v: string) => set('dropFloor')(Number(v))} options={FLOORS} />
        {(r.dropFloor ?? 0) > 0 && <Check on={!!r.dropElevator} onPress={() => set('dropElevator')(!r.dropElevator)} label="Es gibt einen Aufzug, in den der Gegenstand passt" />}
        <Field icon="doc" label="Hinweise für den Kurier (optional)" value={r.notes} onChangeText={set('notes')} placeholder="z. B. Hinterhaus, 2. Stock" />
        {shop && !listing && <>
          <Check on={!!r.toCustomer} onPress={() => set('toCustomer')(!r.toCustomer)} label="An einen Kunden liefern – Empfänger per E-Mail informieren" />
          {r.toCustomer && <>
            <Field icon="user" label="Name des Empfängers" value={r.recipientName ?? ''} onChangeText={set('recipientName')} placeholder="Vor- und Nachname" error={errs.recipientName} />
            <Field icon="mail" label="E-Mail des Empfängers" value={r.recipientEmail ?? ''} onChangeText={set('recipientEmail')} keyboardType="email-address" autoCapitalize="none" placeholder="name@beispiel.de" error={errs.recipientEmail} />
            <Info tone="grey">Nach der Buchung bekommt der Empfänger eine E-Mail mit Liefercode und einem Link zur Sendungsverfolgung. Er braucht kein Konto. Der Kurier sieht nur den Namen, und erst nach der Abholung.</Info>
          </>}
        </>}
        <Label>Abholzeitfenster</Label>
        {canExpress && <RadioList value={r.express ? 'now' : 'plan'} onChange={v => set('express')(v === 'now')} options={[
          { value: 'now', label: 'Soforttransport', hint: `Abholung und Lieferung bis ca. ${expressUntil()} Uhr`, icon: 'clock' }, { value: 'plan', label: 'Geplanter Transport', hint: 'Tag und Uhrzeit wählen', icon: 'cal' }]} />}
        {isExpress ? <Info tone="grey">{`Angebote bis ${expressOffersUntil()} Uhr. ${EXPRESS_HINT}`}</Info> : <>
        <Segmented options={DAYS.map(d => ({ value: d, label: d }))} value={r.day} onChange={d => setR(x => ({ ...x, day: d, slot: slotsOn(d).includes(x.slot) ? x.slot : '' }))} />
        <ChoiceChips options={SLOTS.map(s => ({ value: s, label: s }))} value={r.slot} onChange={set('slot')} disabled={s => !slots.includes(s)} /></>}
        <ErrorText>{errs.slot}</ErrorText>
        {sched && (sched.limited || sched.awayUntil) && <Info tone="grey">{`Der Anbieter fährt: ${sched.summary ?? ''}. Andere Zeiten sind ausgegraut.`}{!DAYS.some(d => slotsOn(d).length) ? ' In den nächsten Tagen ist kein passendes Zeitfenster frei – schreib dem Anbieter oder frag einen Transport für alle Kuriere an.' : ''}</Info>}
        <View style={{ height: 1, backgroundColor: C.line, marginTop: 4 }} />
        <Label>Zusatzleistungen (optional)</Label>
        <T w="semibold" size={15} color={C.navy}>Tragehilfe</T>
        <ChoiceChips options={[{ value: 0, label: 'Keine' }, { value: 1, label: '1 Helfer' }, { value: 2, label: '2 Helfer' }]} value={r.helpers ?? 0} onChange={set('helpers')} disabled={listing ? (v => v > listing.helpers) : undefined} />
        {r.category === 'Möbel' && !listing && <>
          <T w="semibold" size={15} color={C.navy}>Abbau und Aufbau</T>
          <ChoiceChips options={ASSEMBLY_OPTIONS} value={r.assembly ?? 'none'} onChange={set('assembly')} />
          <T size={13} color={C.muted}>{(r.assembly ?? 'none') === 'none' ? 'Schrank, Bett oder Regal muss zerlegt werden? Der Kurier baut es mit eigenem Werkzeug ab und am Ziel wieder auf (ca. 15 € je Seite). Keine Arbeiten an Strom-, Gas- oder Wasseranschlüssen.' : `${ASSEMBLY_LABEL[r.assembly!]} – der Kurier bringt Werkzeug mit und rechnet es in seinem Angebot ein. Keine Arbeiten an Strom-, Gas- oder Wasseranschlüssen.`}</T>
        </>}
        <T size={13} color={C.muted}>{listing ? (listing.helpers ? `Bei diesem Angebot sind bis zu ${listing.helpers} Helfer im Festpreis enthalten.` : 'Bei diesem Angebot ist keine Tragehilfe dabei.') : 'Für schwere oder sperrige Stücke bringt der Kurier Helfer mit. Das macht das Angebot meist etwas teurer (ca. 15 € je Helfer).'}</T>
      </>}
      {step === 4 && <>
        <StepTitle t="Übersicht" s="Prüfe deine Anfrage." />
        <Lines>
        <Sum icon="box" label={r.multi && !purchase ? `Gegenstände (${piecesIn(r.items ?? [])} Teile)` : 'Gegenstand'} value={r.multi && !purchase ? `${(r.items ?? []).map(itemLine).join('\n')}\n${r.category}` : `${r.title} · ${r.category}`} image={r.photos[0] ? r.photos[0].local ?? r.photos[0].url : undefined} onPress={purchase ? undefined : () => setStep(1)} />
        <Sum icon="expand" label="Größe & Gewicht" value={`${r.multi && !purchase ? `Größtes Teil: ${sizeName(r.size)}` : sizeName(r.size)} · ${weightLabel(r.weight ?? 'unknown')}`} onPress={() => setStep(1)} />
        {need !== 'any' && <Sum icon="truck" label="Fahrzeug" value={NEED_LABEL[need]} onPress={() => setStep(1)} />}
        {!!r.value.trim() && <Sum icon="shield" label="Warenwert" value={money(Number(r.value.replace(',', '.')))} onPress={() => setStep(1)} />}
        {!!r.adUrl?.trim() && <Sum icon="send" label="Anzeige" value={r.adUrl.trim()} onPress={() => setStep(1)} />}
        <Sum icon="pin" label="Abholung" value={`${r.pickupStreet}, ${zipName(r.pickupZip)}`} onPress={purchase ? undefined : () => setStep(2)} />
        <Sum icon="flag" label="Lieferung" value={`${r.dropStreet}, ${zipName(r.dropZip)}`} onPress={() => setStep(3)} />
        <Sum icon="clock" label="Abholzeitfenster" value={isExpress ? `Sofort · heute bis ca. ${expressUntil()} Uhr` : `${r.day}, ${r.slot} Uhr`} onPress={() => setStep(3)} />
        {r.toCustomer && shop && !listing && <Sum icon="user" label="Empfänger" value={`${(r.recipientName ?? '').trim()} · ${(r.recipientEmail ?? '').trim()}\nbekommt nach der Buchung eine E-Mail`} onPress={() => setStep(3)} />}
        {(r.assembly ?? 'none') !== 'none' && <Sum icon="grid" label="Montage" value={ASSEMBLY_LABEL[r.assembly!]} onPress={() => setStep(3)} />}
        <Sum icon="users" label="Tragehilfe" value={carryLong({ helpers: r.helpers ?? 0, pickupFloor: r.pickupFloor ?? 0, pickupElevator: !!r.pickupElevator, dropFloor: r.dropFloor ?? 0, dropElevator: !!r.dropElevator })} onPress={() => setStep(3)} />
        </Lines>
        {listing && <PriceBreakdown total={listing.price} partner={listing.driver?.company ?? listing.driver?.name} />}
        {!listing && estimate.data && <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14, borderRadius: R.card, backgroundColor: C.soft }}>
          <Icon name={need === 'any' ? 'tag' : 'truck'} size={22} color={C.blue} />
          <View style={{ flex: 1 }}><T w="bold" color={C.navy}>{`Richtwert: ca. ${money(estimate.data.min / 100)} – ${money(estimate.data.max / 100)}`}</T>
            <T size={13} color={C.muted}>Inkl. Servicegebühr. Unverbindliche Orientierung – den Preis vereinbarst du frei mit dem Kurier.</T>
            {(estimate.data.modes?.length ?? 0) > 1 && <View style={{ marginTop: 8, gap: 4 }}><T size={13} w="semibold" color={C.navy}>Liefern können:</T><ModeLine modes={estimate.data.modes!} color={C.navy} /></View>}</View>
        </View>}
        {!listing && <WishPrice value={wishText} onChange={set('wishPrice')} error={showErr ? wishErr : null} />}
        {netErr ? <Soft style={{ flexDirection: 'row', gap: 14 }}><Icon name="wifiOff" size={40} /><View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>Verbindung unterbrochen</T><T color={C.muted}>Deine Eingaben bleiben gespeichert. Bitte versuche es erneut.</T></View></Soft>
          : <Info>{listing ? `Nur ${listing.driver?.company ?? listing.driver?.name} sieht deine Buchung – zunächst nur mit Stadtteil. Nach der Bestätigung gilt der Festpreis von ${money(listing.price)}. Kann der Kurier nicht, wird deine Anfrage für alle Kuriere sichtbar.` : 'Kuriere sehen vorerst nur den Stadtteil. Die genaue Adresse wird erst nach deiner Bestätigung freigegeben.'}</Info>}
        {!listing && <ContractNotice variant="request" />}
        {listing && me && <ContactCheck me={me} what="zu buchen" />}
      </>}
      <Sheet visible={discard} onClose={() => setDiscard(false)} title="Anfrage verwerfen?" actions={<><Button label="Verwerfen" kind="danger" onPress={async () => { await saveDraft(null); setDiscard(false); router.dismissTo('/customer'); }} /><Button label="Weiter bearbeiten" kind="outline" onPress={() => setDiscard(false)} /></>}>
        <T>Deine Eingaben gehen verloren.</T>
      </Sheet>
      <Sheet visible={photoInfo} onClose={() => setPhotoInfo(false)} title="Warum Fotos?" actions={<Button label="Verstanden" onPress={() => setPhotoInfo(false)} />}>
        <T>Fotos helfen Kurieren, Größe und Gewicht besser einzuschätzen – so bekommst du passendere Angebote. Bitte nur den Gegenstand fotografieren.</T>
      </Sheet>
    </Screen>
  );
}
