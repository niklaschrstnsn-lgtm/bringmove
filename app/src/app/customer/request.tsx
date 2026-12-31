/* Transport anfragen – 4 Schritte: Gegenstand & Tragehilfe · Abholung (mit Stockwerk) · Lieferung (mit Stockwerk) & Zeit · Übersicht */
import { useFees } from '@/lib/fees';
import { SIZE_SHORT, comesWith } from '@/components/ListingCard';
import { ContactCheck } from '@/components/ContactCheck';
import { ContractNotice } from '@/components/ContractNotice';
import { PriceBreakdown, WithdrawalCheck } from '@/components/Legal';
import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Check, ChoiceChips, Field, HeaderSub, Icon, IconFill, Info, Label, Lines, RadioList, Screen, Select, Sheet, Soft, StepTitle, T, Thumb, TileChoice, ErrorText, Photo, PhotoBusy } from '@/components/ui';
import { Glyph, type IconName } from '@/components/Icon';
import { AiFill } from '@/components/AiFill';
import { KiAsk } from '@/components/KiAsk';
import type { AiSuggestion } from '@/lib/ai';
import { fillFrom, readAd, splitAd, type AdInfo } from '@/lib/adfill';
import { QuickTiles, QUICK, autoTitle, FURNITURE_SIZE, More, FurnitureChips, Handling, handlingLine, PickupDetails, DropDetails, detailErrors, detailsLine, type Details } from '@/components/RequestDetails';
import { C, R, easy, paint, line } from '@/lib/theme';
import { useSession, refreshAll, MAX_DRAFTS, type SavedDraft } from '@/lib/session';
import { ApiError, type BusinessOwn, type Listing, type MarketItem, type Order, type Purchase } from '@/lib/api';
import type { Shop } from '@/lib/shops';
import { pickAndUpload, useUpload, tick } from '@/lib/hooks';
import { ModeLine, type Mode } from '@/components/Modes';
import { expressOpenNow, expressUntil, expressOffersUntil, EXPRESS_HINT } from '@/components/Express';
import { VehicleNeedPicker, effectiveNeed, NEED_LABEL } from '@/components/VehicleNeed';
import { ItemsEditor, itemsTitle, itemLine, largestSize, piecesIn, type ItemIn } from '@/components/Items';
import { CATEGORIES, SIZES, SLOTS, DISTRICTS, FLOORS, WEIGHTS, ASSEMBLY_OPTIONS, ASSEMBLY_LABEL, availableSlots, fitsSchedule, money, carryLong, weightLabel, adLinkOk, adGuess, textGuess, sizeName, dmy, addDays, isoDate } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { get, post } from '@/lib/api';

import { usePlace, zipOk, zipProblem, type Place } from '@/lib/places';
import { publishDraft, saveRequest, dimsBody, reqFromOrder, reqFromTalk, dayToDate, dateToDay, dayText, isDay, isIsoDay, MAX_DAYS, type Req } from '@/lib/draft';
import { spokenFor } from '@/lib/gespraech';
import { DayPicker } from '@/components/DayPicker';
import { ASK_ITEM, forbiddenItem, FORBIDDEN_TEXT, itemRule } from '@/lib/regeln';

/** Unklare Bezeichnung („Messer“): Frage, die der Kunde bestätigt. Transport aus Kauf: schon im Marktplatz geprüft */
const askItem = (r: Req) => { if (r.purchaseId) return null; const asks = (r.multi ? (r.items ?? []).map(i => i.name) : [r.title]).map(itemRule).flatMap(i => i?.kind === 'ask' ? [ASK_ITEM[i.group]] : []); return [...new Set(asks)].join(' ') || null; };

function errorsFor(r: Req, step: number, slotsOn: (day: string) => string[], pl: { pickup?: Place; drop?: Place }) {
  const e: Record<string, string> = {};
  // Transport aus Kauf: Gegenstand und Abholung stehen fest (kommen aus dem Kauf)
  if (step === 1 && !r.purchaseId && r.multi) {
    // Mehrere Gegenstände: jede Position braucht eine Bezeichnung (Fehler je Position: item0, item1 …)
    (r.items ?? []).forEach((it, i) => {
      if (it.name.trim().length < 3) e['item' + i] = 'Bitte gib eine Bezeichnung ein.';
      else if (forbiddenItem(it.name)) e['item' + i] = FORBIDDEN_TEXT;
    });
    if (!r.category) e.category = 'Bitte wähle eine Kategorie.';
  } else if (step === 1 && !r.purchaseId) {
    if (Object.values(r.dims ?? {}).some(v => v && !(/^\d{1,3}$/.test(v.trim()) && +v >= 1 && +v <= 600))) e.dims = 'Bitte Maße als ganze Zentimeter angeben (1 bis 600).';
    if (r.title.trim().length < 3) e.title = 'Bitte gib eine Bezeichnung ein.';
    else if (forbiddenItem(r.title)) e.title = FORBIDDEN_TEXT;
    if (!r.category) e.category = 'Bitte wähle eine Kategorie.';
    if (!r.size) e.size = 'Bitte wähle eine Größe.';
  }
  if (step === 1 && askItem(r) && r.itemOk !== askItem(r) && !Object.keys(e).some(k => k === 'title' || k.startsWith('item'))) e.itemOk = 'Bitte bestätige das, damit wir den Gegenstand annehmen können.';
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
  Object.assign(e, detailErrors(r.details, step));
  return e;
}

function ZipHint({ zip }: { zip: string }) { const p = usePlace(zip, 'order').data; const name = DISTRICTS[zip] ?? (p?.serviced ? p.name : null); return name ? <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: -8 }}><Icon name="check" size={16} color={C.green} /><T size={13.5} color={C.green}>{name} – im Servicegebiet</T></View> : null; }
function Sum({ icon, label, value, onPress, image, big }: { icon: IconName; label: string; value: string; onPress?: () => void; image?: string; big?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: big ? 'center' : 'flex-start', gap: 14, paddingVertical: 11, paddingHorizontal: 14 }}>
      {big ? (image ? <Thumb uri={image} size={72} h={56} /> : <View style={{ width: 56, height: 56, borderRadius: R.field, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Glyph name={icon} size={32} /></View>) : <Glyph name={icon} size={22} />}
      <View style={{ flex: 1 }}><T w={big ? 'bold' : 'semibold'} size={big ? 17 : 15} color={C.navy}>{label}</T><T size={14.5} color={C.navySoft}>{value}</T></View>{onPress && <T w="medium" size={14} color={C.blue} style={big ? { alignSelf: 'flex-start' } : undefined}>Bearbeiten</T>}
    </Pressable>
  );
}
const STEPS = ['Gegenstand', 'Abholung', 'Lieferung', 'Übersicht'];
const CAT_ICON: Record<string, IconName> = { 'Möbel': 'sofa', 'Elektrogeräte': 'washer', 'Kartons & Kisten': 'box', 'Fahrrad & Sport': 'bike', 'Sonstiges': 'more' };
type Kind = NonNullable<Req['kind']>;
const KIND_TILES: { value: Kind; label: string; icon: IconName; a11y?: string }[] = [
  { value: 'einzeln', label: 'Einzelner Gegenstand', icon: 'box' }, { value: 'moebel', label: 'Möbel', icon: 'sofa' },
  { value: 'mehrere', label: 'Mehrere Gegenstände', icon: 'boxes', a11y: 'Mehrere Gegenstände in einem Transport' }, { value: 'waren', label: 'Waren abholen', icon: 'store' },
];
/** Gewählte Kachel; ohne ausdrückliche Wahl folgt sie der Kategorie */
const kindOf = (r: Req): Kind => r.multi ? 'mehrere' : r.kind === 'waren' || r.kind === 'einzeln' ? r.kind : r.category === 'Möbel' ? 'moebel' : 'einzeln';
/** Einstieg über die Liste der Startseite (?art=…): wählt nur vor, alles bleibt änderbar */
const KIND: Record<string, Partial<Req>> = {
  einzeln: { kind: 'einzeln', category: '', size: '' }, moebel: { kind: 'moebel', category: 'Möbel' }, waren: { kind: 'waren', category: '', size: '', details: { pickupPlace: 'shop' } },
  privat: { kind: 'einzeln', category: '', size: '' }, sonstiges: { kind: 'einzeln', category: 'Sonstiges' },
  mehrere: { multi: true, items: [{ name: '', quantity: 1, size: 'M' }, { name: '', quantity: 1, size: 'S' }], size: 'M' },
};

export default function RequestWizard() {
  const params = useLocalSearchParams<{ step?: string; from?: string; listing?: string; item?: string; purchase?: string; ad?: string; title?: string; art?: string; draft?: string; shop?: string; day?: string; slot?: string; edit?: string; ki?: string }>();
  const { savedDrafts } = useSession();
  // Entwurf nur beim Öffnen lesen: Nach dem Veröffentlichen oder Löschen ist er weg, die Seite aber noch kurz sichtbar
  const [saved] = useState(() => savedDrafts.find(d => d.id === params.draft));
  // Offene Anfrage bearbeiten (?edit=…) oder eine ähnliche neu stellen (?from=…)
  const old = params.edit ?? params.from;
  const from = useQuery({ queryKey: ['order', old], queryFn: () => get<Order>(`/orders/${old}`), enabled: !!old });
  // Direktbuchung über ein Fahrer-Angebot (Festpreis)
  const listing = useQuery({ queryKey: ['listing', params.listing], queryFn: () => get<Listing>(`/listings/${params.listing}`), enabled: !!params.listing });
  const item = useQuery({ queryKey: ['market-item', params.item], queryFn: () => get<MarketItem>(`/market/items/${params.item}`), enabled: !!params.item });
  // Transport zu einem Marktplatz-Kauf (Verkäufer hat die Abholadresse freigegeben)
  const purchase = useQuery({ queryKey: ['market-purchase', params.purchase], queryFn: () => get<Purchase>(`/market/purchases/${params.purchase}`), enabled: !!params.purchase });
  // Lieferung aus einem Laden: Ladenadresse als Abholung
  const store = useQuery({ queryKey: ['shop', params.shop], queryFn: () => get<Shop>(`/shops/${params.shop}`), enabled: !!params.shop });
  if ((params.shop && !store.data && !store.isError) || (old && !from.data) || (params.listing && !listing.data) || (params.item && !item.data && !item.isError) || (params.purchase && !purchase.data && !purchase.isError)) return <Screen header={<HeaderSub title={params.edit ? 'Anfrage bearbeiten' : 'Transport anfragen'} />}><View /></Screen>;
  if (params.edit && !from.data!.canEdit) return <Screen header={<HeaderSub title="Anfrage bearbeiten" />}><Info icon="alert">Diese Anfrage lässt sich nicht mehr ändern, weil schon ein Angebot angenommen ist oder sie beendet wurde.</Info><Button label="Zum Auftrag" onPress={() => router.dismissTo(`/customer/order/${params.edit}`)} /></Screen>;
  const p = purchase.data?.canBookTransport && purchase.data.pickup ? purchase.data : undefined;
  return <Wizard edit={!!params.edit} step0={Number(params.step ?? (params.edit ? 4 : 1))} saved={saved} from={from.data} listing={listing.data} item={item.data} purchase={p} ad={params.ad} title={params.title} art={params.art} ki={!!params.ki} store={store.data} day={params.day} slot={params.slot} />;
}

const RANK: Record<string, number> = { XS: 0, S: 1, M: 2, L: 3 };
// Marktplatz-Kategorie → Transport-Kategorie
const MARKET_CAT: Record<string, string> = { moebel: 'Möbel', haushalt: 'Elektrogeräte', elektronik: 'Elektrogeräte', fahrrad: 'Fahrrad & Sport', sport: 'Fahrrad & Sport' };

/** Gewicht aus der Anzeige übernehmen; „Schwer“ schlägt wie im Formular 1 Helfer vor */
const dimsLine = (d: { length: number; width: number; height: number }) => [d.length, d.width, d.height].map(v => v || '?').join(' × ') + ' cm';
/** Echte Zahl: so viele Kuriere fragen wir an, wenn der Kunde abschickt. Nie Namen, nie „gefunden“. */
function CourierCount({ n, dims, big }: { n: number; dims: boolean; big: boolean }) {
  return <View accessibilityLabel="Passende Kuriere" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 4 }}>
    <Glyph name="users" size={28} />
    <View style={{ flex: 1, gap: 2 }}>
      <T w="semibold" size={15} color={C.navy}>{n ? `${n} ${n === 1 ? 'Kurier' : 'Kuriere'} mit passendem Fahrzeug in der Gegend` : 'Gerade kein passender Kurier gemeldet'}</T>
      <T size={13} color={C.navySoft}>{n ? 'Wenn du abschickst, fragen wir sie an. Zugesagt hat damit noch niemand.' : 'Du kannst trotzdem abschicken. Kuriere, die später online gehen, sehen deine Anfrage.'}{n && big && !dims ? ' Mit Maßen fragen wir nur die an, bei denen es sicher passt.' : ''}</T>
    </View></View>;
}
/** Maße aus dem Inserat (Breite, Tiefe, Höhe in cm), nur was der Verkäufer eingetragen hat */
const dimsFromAttrs = (a?: Record<string, string | number> | null) => { const v = (k: string) => (a?.[k] != null && a[k] !== '' ? String(a[k]) : '');
  return a && (v('width') || v('depth') || v('height')) ? { dims: { length: v('width'), width: v('depth'), height: v('height') } } : {}; };
const weightFromItem = (w: string | null | undefined, helpers?: number) => w ? { weight: w, ...(w === 'heavy' && !helpers ? { helpers: 1 } : {}) } : {};

/** Anzeigen-Link übernehmen: Titel, Kategorie und Größe nur vorschlagen, wenn der Kunde dort noch nichts eingetragen hat */
function Wizard({ ki, edit, step0, saved, from, listing, item, purchase, ad, title, art, store, day, slot }: { /** Angaben aus dem KI-Assistenten (customer/ki.tsx), beginnt in der Übersicht */ ki?: boolean; /** from ist eine offene Anfrage, die geändert wird */ edit?: boolean; /** Schon gewählt in „Ihre Anfrage“ (einfache Ansicht) */ day?: string; slot?: string; store?: Shop; step0: number; saved?: SavedDraft; from?: Order; listing?: Listing; item?: MarketItem; purchase?: Purchase; ad?: string; title?: string; art?: string }) {
  const fees = useFees();
  const { token, me, draft, saveDraft, keepDraft, dropDraft, showToast } = useSession();
  const { upload, uploading } = useUpload();
  const home = me?.homeAddress;
  // Geschäfte → Kunden: freigegebenes Händlerprofil (Geschäftsadresse übernehmen, an einen Empfänger liefern)
  const biz = useQuery({ queryKey: ['market-business'], queryFn: () => get<BusinessOwn>('/market/business'), enabled: !!token, retry: false });
  const shop = biz.data?.status === 'approved' ? biz.data.profile ?? null : null;
  // Direktbuchung: nur Zeiten, zu denen der Anbieter fährt
  const sched = listing?.schedule;
  const slotsOn = (day: string) => availableSlots(dayToDate(day)).filter(s => fitsSchedule(sched, dayToDate(day), s));
  const nextDays = Array.from({ length: MAX_DAYS + 1 }, (_, i) => dateToDay(addDays(isoDate(), i))), hasDay = nextDays.some(d => slotsOn(d).length);
  const firstDay = nextDays.find(d => slotsOn(d).length) ?? 'Morgen';
  // Entwurf von einem anderen Tag oder mit abgelaufener Zeit: „Morgen“ meint jetzt einen anderen Tag → Tag und Zeit neu wählen lassen
  const [oldTime] = useState(() => !!saved && ((isIsoDay(saved.data.day) ? !slotsOn(saved.data.day).length : dmy(saved.at) !== dmy(Date.now())) || (!!saved.data.slot && !slotsOn(saved.data.day).includes(saved.data.slot))));
  // Nur wenn die wartende Anfrage hier geöffnet wurde, darf Speichern oder Verwerfen sie ablösen
  const [fromWaiting] = useState(() => !saved && !from && !purchase && !item && !store && !(ad && adGuess(ad)) && !title?.trim() && !(art && KIND[art]) && !!draft);
  const [r, setR] = useState<Req>(() => {
    const base: Req = { title: '', category: 'Möbel', size: 'M', value: '', photos: [], pickupStreet: '', pickupZip: '', sellerName: '', sellerPhone: '',
      dropStreet: '', dropZip: '', notes: '', day: firstDay, slot: '' };
    const told = ki ? spokenFor(me?.id) : null;
    if (told) { const x = reqFromTalk(told), atHome = !!home && x.pickupStreet === home.street.trim() && x.pickupZip === home.zip;
      return { ...base, ...x, category: x.assembly && x.assembly !== 'none' ? 'Möbel' : textGuess(told.title ?? '')?.category ?? 'Sonstiges', notes: [told.note && `Maße laut Kunde: ${told.note}`, told.time && `Wunschzeit: ${told.time} Uhr`].filter(Boolean).join('. '), ...(atHome ? { sellerName: me?.lastName ?? '' } : {}) }; }
    if (saved) return { ...base, ...(saved.data as Req), ...(oldTime ? { day: firstDay, slot: '', express: undefined } : {}) };
    if (from) { const same: Req = { ...base, ...reqFromOrder(from) };
      if (!edit) return same;
      // Bearbeiten: Fotos, Termin und die schon beantwortete Rückfrage („Messer“) bleiben, wie sie sind
      return { ...same, day: dateToDay(from.window.date), slot: from.window.slot, itemOk: askItem(same) ?? undefined, photos: (from.photoIds ?? []).map((pid, i) => ({ id: pid, url: from.photos[i] })) }; }
    // Neue Anfrage: Ziel ist die hinterlegte Lieferadresse
    const withHome = home ? { ...base, dropStreet: home.street, dropZip: home.zip, dropFloor: home.floor, dropElevator: home.elevator } : base;
    // Kauf mit freigegebener Abholadresse: alles außer Lieferung, Zeit und Tragehilfe steht fest
    if (purchase) { const it = purchase.item, pk = purchase.pickup!;
      return { ...withHome, purchaseId: purchase.id, title: it.title.slice(0, 80), category: MARKET_CAT[it.category] ?? 'Sonstiges', size: it.size, value: String(purchase.price).replace('.', ','),
        pickupStreet: pk.street, pickupZip: it.zip, pickupFloor: pk.floor, pickupElevator: pk.elevator, sellerName: purchase.other?.name ?? '', sellerPhone: '', noSellerPhone: false,
        notes: `Marktplatz-Kauf „${it.title}“. Bezahlung des Artikels privat, nicht beim Kurier.`, ...weightFromItem(it.weight, withHome.helpers) }; }
    // Laden-Profil: abgeholt wird im Laden, bezahlt wird die Ware dort
    if (store?.delivery && store.street) return { ...withHome, kind: 'waren', category: '', size: '', details: { pickupPlace: 'shop' }, title: (title ?? '').slice(0, 80), pickupStreet: store.street, pickupZip: store.zip ?? '',
      sellerName: store.name, sellerPhone: store.businessInfo?.phone ?? '', notes: `Abholung im Laden „${store.name}“. Die Ware ist direkt beim Laden bezahlt, nicht beim Kurier.` };
    // Marktplatz-Kauf: Artikel und Stadtteil des Verkäufers übernehmen
    if (item) return { ...withHome, title: item.title.slice(0, 80), category: MARKET_CAT[item.category] ?? 'Sonstiges', size: item.size, pickupZip: item.zip, sellerName: item.seller?.name ?? '',
      value: item.price ? String(item.price).replace('.', ',') : '', notes: `Marktplatz-Kauf „${item.title}“. Bezahlung des Artikels privat, nicht beim Kurier.`, ...weightFromItem(item.weight, withHome.helpers), ...dimsFromAttrs(item.attrs) };
    // Start mit Anzeigen-Link (z. B. /customer/request?ad=…): neue Anfrage, Vorschlag aus dem Link
    // … oder mit einer Bezeichnung aus dem Suchfeld der Startseite (?title=…); unbekannte Begriffe: Kategorie und Größe wählt der Kunde selbst
    const start = ad && adGuess(ad) ? fillFrom({ ...withHome, adUrl: ad }, {}, readAd(ad, '')).req : title?.trim() ? { ...withHome, title: title.trim().slice(0, 80), ...(textGuess(title) ?? { category: '', size: '' }) }
      : art && KIND[art] ? { ...withHome, ...KIND[art], ...(art === 'mehrere' ? { title: itemsTitle(KIND.mehrere.items!) } : {}) } : (draft as Req) ?? withHome;
    if (day && isDay(day)) Object.assign(start, { day, slot: slot && availableSlots(dayToDate(day)).includes(slot) ? slot : '' }, art === 'waren' ? { kind: 'waren', details: { pickupPlace: 'shop' } } : {});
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
  const estimate = useQuery({ queryKey: ['estimate', JSON.stringify(estBody)], queryFn: () => post<{ min: number; max: number; modes?: Mode[] }>('/orders/estimate', estBody), enabled: (!listing || listing.mode !== 'car') && !!r.category && !!r.size, staleTime: 60_000 });
  // Wie viele Kuriere würden wir anfragen? (cargo.ts) Gleiche Regeln wie die Meldung beim Abschicken, nur die Zahl
  const fitBody = { ...estBody, dims: r.multi ? null : dimsBody(r.dims), ...(r.day && r.slot && !isExpress ? { date: dayToDate(r.day), slot: r.slot } : {}) };
  const fit = useQuery({ queryKey: ['fit', JSON.stringify(fitBody)], queryFn: () => post<{ couriers: number | null; checkedDims?: boolean }>('/orders/fit', fitBody), enabled: !listing && !edit && /^\d{5}$/.test(r.pickupZip) && !!r.size, staleTime: 30_000 });
  // Festpreis mit Rad oder zu Fuß: vor dem Buchen sagen, wenn Strecke, Gewicht oder Stückzahl nicht passen (prüft auch das Backend)
  const tooMuch = !!listing?.limits && !!estimate.data?.modes && !estimate.data.modes.includes(listing.mode);
  const [step, setStep] = useState(saved ? Math.min(saved.step, oldTime ? 3 : 4) : ki && !spokenFor(me?.id) ? 1 : step0);
  const [showErr, setShowErr] = useState(false);
  const [errorTick, setErrorTick] = useState(0); // jedes „Weiter“ mit Fehler springt zum ersten fehlerhaften Feld
  const [netErr, setNetErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [photoInfo, setPhotoInfo] = useState(false);
  const [consent, setConsent] = useState(false), { width } = useWindowDimensions();
  useEffect(() => { if (!token) void saveDraft(r); }, [r, token, saveDraft]); // Gäste: Entwurf lokal sichern

  const set = (k: keyof Req) => (v: any) => setR(x => ({ ...x, [k]: v }));
  // Mehrere Gegenstände: Titel und Größe folgen der Liste (wie im Backend), damit Richtwert und Übersicht stimmen
  const setItems = (items: ItemIn[]) => setR(x => ({ ...x, items, title: itemsTitle(items), size: largestSize(items) }));
  const toggleMulti = () => setR(x => {
    if (x.multi) return { ...x, multi: false };
    const items = x.items?.length ? x.items : [{ name: x.title.trim(), quantity: 1, size: x.size || 'M' }, { name: '', quantity: 1, size: 'S' }];
    return { ...x, multi: true, items, title: itemsTitle(items), size: largestSize(items) };
  });
  const setDetails = (d: Details) => setR(x => ({ ...x, details: d }));
  const kind = kindOf(r);
  const setKind = (k: Kind) => {
    if (k === kind) return;
    if (k === 'mehrere') { toggleMulti(); return; }
    setR(x => {
      // Von „Möbel“ zu etwas anderem: Kategorie neu wählen lassen statt still „Möbel“ zu behalten
      const category = k === 'moebel' ? 'Möbel' : kind === 'moebel' ? '' : x.category;
      const furniture = category === 'Möbel' ? x.details?.furnitureType : undefined;
      const place = k === 'waren' ? 'shop' : kind === 'waren' && x.details?.pickupPlace === 'shop' ? undefined : x.details?.pickupPlace;
      return { ...x, multi: false, kind: k, category, assembly: category === 'Möbel' ? x.assembly : undefined, details: { ...x.details, furnitureType: furniture, pickupPlace: place } };
    });
  };
  const setCategory = (v: string) => setR(x => ({ ...x, category: v, kind: x.kind ?? 'einzeln', assembly: v === 'Möbel' ? x.assembly : undefined, details: { ...x.details, furnitureType: v === 'Möbel' ? x.details?.furnitureType : undefined } }));
  const pickQuick = (q: (typeof QUICK)[number]) => setR(x => ({ ...x, title: autoTitle(x.title) ? q.title : x.title, category: q.category, size: q.size, assembly: undefined, details: { ...x.details, furnitureType: undefined } }));
  // Größe zum Möbelstück vorschlagen, solange der Kunde sie nicht selbst gewählt hat (Festpreis: höchstens, was das Angebot erlaubt)
  const [ownSize, setOwnSize] = useState((!!saved && saved.data.size !== 'M') || !!from);
  const sizeFor = (f?: string) => { const s = f ? FURNITURE_SIZE[f] : undefined; return s && listing && RANK[s] > RANK[listing.maxSize] ? listing.maxSize : s; };
  const pickFurniture = (f?: string) => setR(x => ({ ...x, size: !ownSize && !x.multi ? sizeFor(f) ?? x.size : x.size, title: f && f !== 'Sonstige Möbel' && !x.multi && autoTitle(x.title) ? f : x.title, details: { ...x.details, furnitureType: f } }));
  // Anzeige → Formular (lib/adfill.ts): was zuletzt erkannt wurde, was davon übernommen ist und der eingefügte Text (bleibt auf dem Gerät)
  const [adInfo, setAdInfo] = useState<AdInfo>(() => readAd(r.adUrl ?? '', ''));
  const [adFilled, setAdFilled] = useState<string[]>(() => ad ? fillFrom({ ...r, title: '', weight: undefined, helpers: 0, details: {} }, {}, readAd(ad, '')).filled : []);
  const [adText, setAdText] = useState('');
  const applyAd = (urlIn: string, textIn: string) => {
    // Geteilter Text mit Link darin: Link herauslösen, den Rest als Anzeigentext lesen
    const u = splitAd(urlIn), t = splitAd(textIn);
    const url = u?.rest ? u.url : !urlIn.trim() && t ? t.url : urlIn, text = u?.rest && !textIn.trim() ? u.rest : textIn;
    const info = readAd(url, text), f = fillFrom({ ...r, adUrl: url }, adInfo, info, listing ? { maxSize: listing.maxSize, fixedHelpers: listing.helpers } : {});
    setAdText(text); setAdInfo(info); setAdFilled(f.filled); setR(f.req);
  };
  // KI-Hilfe: eigene Eingaben bleiben, übernommen wird nur in leere, vorbelegte oder zuletzt von ihr gefüllte Felder
  const [aiTitle, setAiTitle] = useState('');
  const applyAi = (s: AiSuggestion) => {
    const filled: string[] = [], x = { ...r }, own = !!r.title.trim() && r.title !== aiTitle;
    if (s.title && !own) { x.title = s.title; setAiTitle(s.title); x.category = textGuess(s.title)?.category ?? (s.assembly && s.assembly !== 'none' ? 'Möbel' : 'Sonstiges'); x.kind = undefined; x.details = { ...x.details, furnitureType: undefined }; filled.push(s.title); }
    if (s.size && !ownSize) { x.size = s.size; filled.push(`Größe ${sizeName(s.size).toLowerCase()}`); }
    if (s.assembly && s.assembly !== 'none' && x.category === 'Möbel') { x.assembly = s.assembly; filled.push('Montage'); }
    if (s.helpers && !x.helpers) { x.helpers = s.helpers; filled.push(s.helpers === 1 ? '1 Helfer' : `${s.helpers} Helfer`); }
    const day = s.day ? dateToDay(s.day) : x.day;
    if (s.day && slotsOn(day).length) { x.day = day; if (!slotsOn(day).includes(x.slot)) x.slot = ''; filled.push(day === 'Heute' || day === 'Morgen' || day === 'Übermorgen' ? day.toLowerCase() : dayText(day)); }
    if (s.slot && x.day === day && slotsOn(day).includes(s.slot)) { x.slot = s.slot; filled.push(`${s.slot} Uhr`); }
    setR(x); return filled;
  };
  const adOpen = [!r.category && 'Kategorie', !r.multi && !r.size && 'Größe', (!r.pickupStreet.trim() || !r.pickupZip) && 'Abholadresse', !r.dropStreet.trim() && 'Lieferadresse', !r.slot && !r.express && 'Zeit'].filter(Boolean).join(', ');
  const pickupPlace = usePlace(r.pickupZip, 'order').data, dropPlace = usePlace(r.dropZip, 'order').data;
  const zipPlaces = { pickup: zipOk(r.pickupZip) ? pickupPlace : undefined, drop: zipOk(r.dropZip) ? dropPlace : undefined };
  const zipName = (z: string) => DISTRICTS[z] ?? (z === r.pickupZip ? pickupPlace?.name : dropPlace?.name) ?? z;
  const errs: Record<string, string> = showErr ? errorsFor(r, step, slotsOn, zipPlaces) : {};
  const itemErrs = Object.fromEntries(Object.entries(errs).filter(([k]) => k.startsWith('item')).map(([k, v]) => [Number(k.slice(4)), v]));
  const slots = slotsOn(r.day);

  const addPhoto = () => upload('photo', async picked => {
    try {
      if (!token) {
        const ImagePicker = await import('expo-image-picker');
        const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
        if (!res.canceled && res.assets[0]) set('photos')([...r.photos, { url: res.assets[0].uri, local: res.assets[0].uri }]);
        return;
      }
      const up = await pickAndUpload('library', false, false, false, picked);
      if (up) setR(x => ({ ...x, photos: [...x.photos, { id: up.id, url: up.url ?? up.local, local: up.local }] }));
    } catch (e) { showToast({ title: e instanceof ApiError ? e.message : 'Foto konnte nicht hinzugefügt werden.' }); }
  });

  // Nur bei normalen Anfragen: Festpreis-Buchung und Marktplatz-Kauf hängen an einem Angebot, das sich ändern kann
  const canKeep = !listing && !purchase && !edit;
  async function keep() {
    // Gäste: Die Anfrage liegt schon auf dem Gerät und steht auf der Startseite
    if (!token) { await saveDraft(r); setDiscard(false); showToast({ title: 'Entwurf gespeichert', text: 'Du findest ihn auf der Startseite.' }); router.dismissTo('/'); return; }
    // Hochgeladene Fotos liegen auf dem Server, die Kopie auf dem Gerät wäre nur groß
    const res = await keepDraft({ ...r, photos: r.photos.map(p => p.id && p.url ? { id: p.id, url: p.url } : p) }, step, saved?.id);
    if (res !== 'ok') { setDiscard(false); showToast(res === 'full' ? { title: `Du hast schon ${MAX_DRAFTS} Entwürfe`, text: 'Lösche zuerst einen auf der Startseite.' } : { title: 'Entwurf konnte nicht gespeichert werden.', text: 'Deine Eingaben sind noch da.' }); return; }
    if (fromWaiting) await saveDraft(null);
    setDiscard(false); showToast({ title: 'Entwurf gespeichert', text: 'Du findest ihn auf der Startseite und unter Aufträge.' }); router.dismissTo('/customer');
  }
  async function throwAway() {
    if (edit && from) { setDiscard(false); router.dismissTo(`/customer/order/${from.id}`); return; }
    if (saved) await dropDraft(saved.id); else await saveDraft(null);
    setDiscard(false); router.dismissTo('/customer');
  }

  async function next() {
    const e = errorsFor(r, step, slotsOn, zipPlaces);
    if (Object.keys(e).length) { setShowErr(true); setErrorTick(n => n + 1); return; }
    setShowErr(false);
    if (step < 4) { setStep(step + 1); return; }
    if (ki) { const bad = [1, 2, 3].find(s => Object.keys(errorsFor(r, s, slotsOn, zipPlaces)).length); if (bad) { setStep(bad); setShowErr(true); setErrorTick(n => n + 1); return; } } // die Schritte davor hat der Assistent ausgefüllt
    if (edit && from) {
      // Bearbeiten beginnt in der Übersicht: auch die übersprungenen Schritte prüfen (z. B. Zeitfenster inzwischen vorbei)
      const bad = [1, 2, 3].find(s => Object.keys(errorsFor(r, s, slotsOn, zipPlaces)).length);
      if (bad) { setStep(bad); setShowErr(true); setErrorTick(n => n + 1); return; }
      setBusy(true); setNetErr(null);
      try {
        const o = await saveRequest(from.id, r); await refreshAll();
        showToast({ title: 'Anfrage geändert', text: from.offerCount && !o.offerCount ? 'Die Kuriere sind informiert und können ein neues Angebot abgeben.' : undefined });
        router.dismissTo(`/customer/order/${from.id}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) setNetErr(e.message);
        else showToast({ title: e instanceof ApiError ? e.message : 'Etwas ist schiefgelaufen.' });
      } finally { setBusy(false); }
      return;
    }
    if (!token && !purchase) { await saveDraft(r); router.replace({ pathname: '/login', params: { publish: '1' } }); return; }
    if (me && me.registration.done < me.registration.steps) { await saveDraft(r); if (saved) await dropDraft(saved.id); router.replace('/customer/verify'); return; }
    setBusy(true); setNetErr(null);
    try {
      const o = await publishDraft(r, listing ? { withdrawalConsent: consent } : {});
      if (saved) await dropDraft(saved.id); else await saveDraft(null);
      await refreshAll();
      setDone(true); await tick(); // Haken im Knopf, dann weiter
      if (purchase) {
        showToast({ title: 'Transport angefragt', text: 'Der Verkäufer ist informiert. Kuriere in der Nähe machen dir Angebote.' });
        router.back();
      } else if (listing) {
        showToast({ title: 'Buchung gesendet', text: `${listing.driver?.company ?? listing.driver?.name ?? 'Der Kurier'} bestätigt sie in Kürze.` });
        router.dismissTo('/customer'); router.push(`/customer/order/${o.id}`);
      } else {
        router.dismissTo('/customer'); router.push({ pathname: '/customer/requested', params: { id: o.id, n: String(o.notified ?? '') } });
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setNetErr(e.message);
      else { const msg = e instanceof ApiError ? e.message : 'Etwas ist schiefgelaufen.'; showToast({ title: msg }); }
    } finally { setBusy(false); setDone(false); }
  }
  const back = () => { if (step > 1) { setStep(step - 1); setShowErr(false); setNetErr(null); } else router.back(); };

  const slim = width < (easy.on ? 400 : 350); // schmale Handys: Schritt-Namen dürfen sich nicht überlappen
  const Stepper = (
    <View style={{ flexDirection: 'row', marginTop: 4, marginBottom: 6 }}>
      {STEPS.map((l, k) => { const i = k + 1, on = i <= step; return <View key={l} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
        {i > 1 && <View style={{ position: 'absolute', top: 15, right: '50%', marginRight: 21, left: '-50%', marginLeft: 21, height: 1, backgroundColor: on ? C.fill : C.lineStrong }} />}
        <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: on ? C.blue : C.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.fill : paint('#F0F2F7') }}>
          {i < step ? <Icon name="check" size={14} color="#fff" strokeWidth={3} /> : <T w="semibold" size={13.5} color={on ? '#fff' : C.muted}>{i}</T>}
        </View><T w={i === step ? 'semibold' : 'regular'} size={width < 350 && easy.on ? 9.5 : slim ? 11 : 12.5} color={i === step ? C.blue : C.muted} accessible={false} numberOfLines={1}>{l}</T></View>; })}
    </View>
  );

  const carry = carryLong({ helpers: r.helpers ?? 0, pickupFloor: r.pickupFloor ?? 0, pickupElevator: !!r.pickupElevator, dropFloor: r.dropFloor ?? 0, dropElevator: !!r.dropElevator });
  const label = step < 4 ? 'Weiter' : netErr ? 'Erneut versuchen' : edit ? 'Änderungen speichern' : !token ? (listing ? 'Anmelden und buchen' : 'Anmelden und veröffentlichen') : listing ? 'Zahlungspflichtig buchen' : 'Anfrage veröffentlichen';
  const directBanner = listing && <Soft style={{ gap: 4 }}><T w="bold" color={C.navy}>Direktbuchung · Festpreis {money(listing.price)}</T><T size={14}>„{listing.title}“ von {listing.driver?.company ?? listing.driver?.name} · {listing.area === 'all' ? 'Ganzes Einsatzgebiet' : `Nur ${listing.area.map(a => a.name).join(', ')}`}, {SIZE_SHORT[listing.maxSize]}.</T>{listing.mode !== 'car' && <T w="semibold" size={14} color={C.navy}>{comesWith(listing)}</T>}</Soft>;
  return (
    <Screen key={step} errorTick={errorTick} header={<HeaderSub title={edit ? 'Anfrage bearbeiten' : 'Transport anfragen'} sub={`Schritt ${step} von 4`} onBack={back} right={<Pressable accessibilityRole="button" onPress={() => setDiscard(true)} hitSlop={10} accessibilityLabel="Abbrechen"><Icon name="home" size={24} /></Pressable>} />}
      footer={<>{step === 4 && listing && !!token && <WithdrawalCheck on={consent} onChange={setConsent} />}
        <Button label={label} onPress={next} loading={busy || (step === 4 && uploading())} done={done} arrow={step < 4 && !netErr} why={listing && !tooMuch ? 'Setze zuerst den Haken oben.' : null} disabled={step === 4 && !!listing && (tooMuch || (!!token && !consent))} /></>}>
      {Stepper}
      {directBanner}
      {purchase && <Soft style={{ gap: 4 }}><T w="bold" color={C.navy}>Transport für deinen Kauf</T><T size={14}>„{purchase.item.title}“ von {purchase.other?.name}. Abholadresse und Verkäufer-Handynummer kommen direkt aus dem Kauf – du musst nichts abtippen. Den Abholcode bekommt der Verkäufer per SMS.</T></Soft>}
      {step === 1 && <>
        <StepTitle t={purchase ? 'Gegenstand' : 'Was soll transportiert werden?'} s={purchase ? 'Das holt der Kurier für dich ab.' : undefined} />
        {purchase ? <Lines><Sum big icon="box" label="Artikel aus deinem Kauf" value={`${r.title} · ${r.category} · Größe ${r.size}`} /></Lines> : <>
        {!listing && !r.multi && !edit && <AiFill onFill={applyAi} />}
        {!listing && !edit && !ki && !saved && !from && !item && !purchase && !store && step0 === 1 && <KiAsk />}
        <TileChoice value={kind} onChange={setKind} options={KIND_TILES} />
        <More title="Online gekauft? Link einfügen" summary={r.adUrl?.trim() || 'Wir füllen die Anfrage aus der Anzeige für dich aus'} start={!!r.adUrl || kind === 'waren'} force={!!errs.adUrl}>
          <Field icon="send" label="Link zur Anzeige (optional)" value={r.adUrl ?? ''} onChangeText={(v: string) => applyAd(v, adText)} autoCapitalize="none" keyboardType="url" placeholder="z. B. kleinanzeigen.de/s-anzeige/…" error={errs.adUrl} />
          <Field icon="copy" label="Text der Anzeige (optional)" value={adText} onChangeText={(v: string) => applyAd(r.adUrl ?? '', v)} multiline placeholder="Text kopieren und hier einfügen: Preis, Maße, Ort und Stockwerk übernehmen wir auch" />
          {(adFilled.length > 0 || !!adGuess(r.adUrl ?? '')) && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8 }}><IconFill name="ok" size={18} color={C.green} /><View style={{ flex: 1, gap: 2 }}>
            <T size={14} color={C.navy}>{adFilled.length ? `Ausgefüllt: ${adFilled.join(', ')}. Bitte prüfen.` : `Link von ${adGuess(r.adUrl ?? '')!.site} erkannt.`}</T>
            {!!adOpen && <T size={13.5} color={C.muted}>{`Noch offen: ${adOpen}`}</T>}</View></View>}
          <T size={13} color={C.muted}>Kleinanzeigen, eBay, Facebook Marketplace, Vinted, markt.de. Wir öffnen die Anzeige nicht. Der eingefügte Text bleibt auf deinem Gerät, der Kurier bekommt den Link und deine Angaben.</T>
        </More>
        {r.multi ? <ItemsEditor items={r.items ?? []} onChange={setItems} maxSize={listing?.maxSize} errors={itemErrs} />
          : <Field label="Bezeichnung" value={r.title} onChangeText={set('title')} placeholder="z. B. Sofa, Schrank, Kühlschrank …" error={errs.title} />}
        {!!askItem(r) && <View style={{ gap: 4 }}><Check on={r.itemOk === askItem(r)} onPress={() => setR(x => ({ ...x, itemOk: x.itemOk === askItem(x) ? undefined : askItem(x)! }))} label={askItem(r)!} /><ErrorText>{errs.itemOk}</ErrorText></View>}
        {!r.multi && kind !== 'moebel' && <QuickTiles maxSize={listing?.maxSize} title={r.title} onPick={pickQuick} />}
        {kind !== 'moebel' && <><Label>Kategorie</Label>
        <TileChoice small value={r.category} onChange={setCategory} options={CATEGORIES.map(c => ({ value: c, label: c, icon: CAT_ICON[c] ?? 'box', a11y: `Kategorie ${c}` }))} />
        <ErrorText>{errs.category}</ErrorText></>}
        {r.category === 'Möbel' && !r.multi && <FurnitureChips value={r.details?.furnitureType} onChange={pickFurniture} />}
        {!r.multi && <Select icon="expand" label="Größe (ca.)" value={r.size} onChange={v => { setOwnSize(true); set('size')(v); }} options={Object.entries(SIZES).filter(([k]) => !listing || RANK[k] <= RANK[listing.maxSize]).map(([k, l]) => ({ value: k, label: l }))} error={errs.size} />}
        {!r.multi && !ownSize && r.category === 'Möbel' && !!r.details?.furnitureType && sizeFor(r.details.furnitureType) === r.size && <T size={13} color={C.muted}>{`Vorschlag für „${r.details.furnitureType}“ – bitte prüfen.`}</T>}
        </>}
        <Label>{r.multi && !purchase ? 'Wie schwer ist das schwerste Teil ungefähr?' : 'Wie schwer ist es ungefähr?'}</Label>
        <RadioList value={r.weight ?? 'unknown'} options={Object.entries(WEIGHTS).filter(([k]) => !listing?.limits || listing.limits.weights.includes(k)).map(([value, w]) => ({ value, label: w.label, hint: w.hint, a11y: `${w.label} – ${w.hint}` }))} onChange={k => setR(x => {
          // Schwer: einen Helfer vorschlagen (sofern erlaubt und noch keiner gewählt)
          const maxHelpers = listing ? listing.helpers : 2;
          return { ...x, weight: k, helpers: k === 'heavy' && !(x.helpers ?? 0) && maxHelpers > 0 ? 1 : x.helpers };
        })} />
        {r.weight === 'heavy' && (listing ? listing.helpers > 0 : true) && <T size={13} color={C.muted}>Wir haben 1 Helfer vorgeschlagen – in Schritt 3 bei „Tragehilfe“ änderbar.</T>}
        {!r.multi && (['M', 'L'].includes(r.size) || r.category === 'Möbel') && <><Label>Maße in cm (optional)</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>{([['length', 'Länge'], ['width', 'Breite'], ['height', 'Höhe']] as const).map(([k, l]) =>
            <Field key={k} half label={l} value={r.dims?.[k] ?? ''} onChangeText={(v: string) => setR(x => ({ ...x, dims: { ...x.dims, [k]: v.replace(/[^\d]/g, '').slice(0, 3) } }))} keyboardType="number-pad" suffix="cm" />)}</View>
          {errs.dims ? <ErrorText>{errs.dims}</ErrorText> : <T size={13} color={C.muted}>Damit fragen wir nur Kuriere an, in deren Fahrzeug es passt.</T>}</>}
        {!purchase && <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T w="bold" size={16} color={C.navy}>Fotos (optional, aber hilfreich)</T><Pressable accessibilityRole="button" accessibilityLabel="Tipps zu Fotos" onPress={() => setPhotoInfo(true)} hitSlop={8}><IconFill name="info" size={20} /></Pressable></View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {r.photos.map((p, i) => <View key={i} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13, overflow: 'hidden' }}><Photo source={{ uri: p.local ?? p.url }} style={{ width: '100%', height: '100%' }} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Foto ${i + 1} entfernen`} onPress={() => set('photos')(r.photos.filter((_, k) => k !== i))} style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(11,31,91,.75)', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14} color="#fff" /></Pressable></View>)}
          {uploading() ? <PhotoBusy style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13 }} /> : r.photos.length < 3 && <Pressable accessibilityRole="button" onPress={addPhoto} style={{ flex: 1, aspectRatio: 1.1, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line('#B8C3DC'), alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="camera" size={24} color={C.blue} /><T size={13.5} center>Fotos{'\n'}hinzufügen</T></Pressable>}
          {Array.from({ length: Math.max(0, 2 - r.photos.length) }).map((_, i) => <View key={'s' + i} style={{ flex: 1 }} />)}
        </View>
        </>}
        <More title="Weitere Angaben" force={!!errs.value} summary={[need !== 'any' && NEED_LABEL[need], !!r.value.trim() && !purchase && `Wert ${r.value.trim()} €`, handlingLine(r.details ?? {})].filter(Boolean).join(' · ') || (listing ? 'Optional: Warenwert, zerbrechlich, verpackt' : 'Optional: Fahrzeug, Warenwert, zerbrechlich, verpackt')}>
          {!listing && <VehicleNeedPicker value={need} onChange={set('vehicleNeed')} size={r.size} items={r.multi ? r.items : null} />}
          {!purchase && <Field icon="tag" label={r.multi ? 'Warenwert aller Teile zusammen (optional)' : 'Warenwert (optional)'} value={r.value} onChangeText={set('value')} keyboardType="decimal-pad" suffix="€" error={errs.value} />}
          <Handling d={r.details ?? {}} onChange={setDetails} />
        </More>
        <Info>{'Kleinteile ohne Maße sind erlaubt.\nNicht erlaubt: Gefahrstoffe, Tiere, Lebensmittel, Waffen.\nBringMove vermittelt nur – für den Gegenstand und seinen Wert bist du selbst verantwortlich.'}</Info>
      </>}
      {step === 2 && purchase && <>
        <StepTitle t="Abholung" s="Vom Verkäufer freigegeben." />
        <Lines><Sum icon="pin" label="Abholadresse" value={`${r.pickupStreet}, ${zipName(r.pickupZip)}${r.pickupFloor ? ` · ${r.pickupFloor}. Stock${r.pickupElevator ? ' mit Aufzug' : ''}` : ''}`} />
        <Sum icon="user" label="Verkäufer" value={`${r.sellerName} · Handynummer bestätigt`} /></Lines>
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
        <PickupDetails d={r.details ?? {}} onChange={setDetails} errors={errs} />
        <Label>Verkäufer</Label>
        <Field icon="user" label="Name an der Klingel (optional)" value={r.sellerName} onChangeText={set('sellerName')} placeholder="Nachname" />
        {!r.noSellerPhone && <Field icon="phone" label="Handynummer des Verkäufers" value={r.sellerPhone} onChangeText={set('sellerPhone')} keyboardType="phone-pad" error={errs.sellerPhone} />}
        <Check on={!!r.noSellerPhone} onPress={() => setR(x => ({ ...x, noSellerPhone: !x.noSellerPhone }))} label="Der Verkäufer möchte keine Handynummer angeben" />
        <Info>{r.noSellerPhone
          ? 'Kein Problem: Nach der Bestätigung siehst du den 6-stelligen Abholcode in der App und schickst ihn dem Verkäufer selbst – z. B. im Kleinanzeigen-Chat. Er nennt ihn dem Kurier bei der Übergabe.'
          : 'Der Verkäufer erhält per SMS einen 6-stelligen Abholcode. Erst damit kann der Kurier die Abholung bestätigen. Die Nummer nutzen wir nur für diesen Auftrag.'}</Info>
      </>}
      {step === 3 && <>
        <StepTitle t="Lieferung & Zeit" s="Wohin soll der Gegenstand gebracht werden – und wann?" />
        {home && (r.dropStreet === home.street && r.dropZip === home.zip
          ? <T size={13} color={C.muted}>Deine hinterlegte Lieferadresse – für diesen Auftrag änderbar.</T>
          : <Pressable onPress={() => setR(x => ({ ...x, dropStreet: home.street, dropZip: home.zip, dropFloor: home.floor, dropElevator: home.elevator }))} accessibilityRole="button" style={{ flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13 }}>
              <Icon name="pin" size={16} color={C.blue} /><T w="semibold" size={14} color={C.blue}>Meine Lieferadresse einsetzen</T></Pressable>)}
        <Field icon="flag" label="Straße und Hausnummer" value={r.dropStreet} onChangeText={set('dropStreet')} placeholder="Straße und Hausnummer" error={errs.dropStreet} />
        <Field label="PLZ" value={r.dropZip} onChangeText={set('dropZip')} keyboardType="number-pad" placeholder="PLZ" error={errs.dropZip} />
        <ZipHint zip={r.dropZip} />
        <Select icon="stairs" label="Stockwerk" value={String(r.dropFloor ?? 0)} onChange={(v: string) => set('dropFloor')(Number(v))} options={FLOORS} />
        {(r.dropFloor ?? 0) > 0 && <Check on={!!r.dropElevator} onPress={() => set('dropElevator')(!r.dropElevator)} label="Es gibt einen Aufzug, in den der Gegenstand passt" />}
        <Field icon="doc" label="Hinweise für den Kurier (optional)" value={r.notes} onChangeText={set('notes')} placeholder="z. B. Hinterhaus, 2. Stock" />
        <DropDetails d={r.details ?? {}} onChange={setDetails} errors={errs} />
        {shop && !listing && <>
          <Check on={!!r.toCustomer} onPress={() => set('toCustomer')(!r.toCustomer)} label="An einen Kunden liefern – Empfänger per E-Mail informieren" />
          {r.toCustomer && <>
            <Field icon="user" label="Name des Empfängers" value={r.recipientName ?? ''} onChangeText={set('recipientName')} placeholder="Vor- und Nachname" error={errs.recipientName} />
            <Field icon="mail" label="E-Mail des Empfängers" value={r.recipientEmail ?? ''} onChangeText={set('recipientEmail')} keyboardType="email-address" autoCapitalize="none" placeholder="name@beispiel.de" error={errs.recipientEmail} />
            <Info tone="grey">Nach der Buchung bekommt der Empfänger eine E-Mail mit Übergabe-Code und einem Link zur Sendungsverfolgung. Er braucht kein Konto. Der Kurier sieht nur den Namen, und erst nach der Abholung.</Info>
          </>}
        </>}
        <View style={{ height: 1, backgroundColor: C.line, marginTop: 4 }} />
        <Label icon="clock">Wann soll der Transport stattfinden?</Label>
        {canExpress && <RadioList value={r.express ? 'now' : 'plan'} onChange={v => set('express')(v === 'now')} options={[
          { value: 'now', label: 'Soforttransport', hint: `Abholung und Lieferung bis ca. ${expressUntil()} Uhr`, icon: 'bolt', badge: 'Verfügbar' }, { value: 'plan', label: 'Geplanter Transport', hint: 'Tag und Uhrzeit wählen', icon: 'cal' }]} />}
        {isExpress ? <Info tone="grey">{`Angebote bis ${expressOffersUntil()} Uhr. ${EXPRESS_HINT}`}</Info> : <>
        <DayPicker value={r.day} free={d => !!slotsOn(d).length} onChange={d => setR(x => ({ ...x, day: d, slot: slotsOn(d).includes(x.slot) ? x.slot : '' }))} />
        <ChoiceChips options={SLOTS.map(s => ({ value: s, label: s }))} value={r.slot} onChange={set('slot')} disabled={s => !slots.includes(s)} /></>}
        <ErrorText>{errs.slot}</ErrorText>
        {sched && (sched.limited || sched.awayUntil) && <Info tone="grey">{`Der Anbieter fährt: ${sched.summary ?? ''}. Andere Zeiten sind ausgegraut.`}{!hasDay ? ' In den nächsten 14 Tagen ist kein passendes Zeitfenster frei – schreib dem Anbieter oder frag einen Transport für alle Kuriere an.' : ''}</Info>}
        <View style={{ height: 1, backgroundColor: C.line, marginTop: 4 }} />
        <Label icon="handshake" note="(optional)">Zusatzleistungen</Label>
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
        <StepTitle t="Übersicht" s={edit ? 'Tippe auf „Bearbeiten“, wo du etwas ändern möchtest.' : 'Prüfe deine Anfrage.'} />
        {edit && !!from?.offerCount && <Info icon="alert">{`Du hast schon ${from.offerCount === 1 ? '1 Angebot' : `${from.offerCount} Angebote`}. Änderst du etwas, das Kuriere vorher sehen (z. B. Gegenstand, Zeit oder Ort), gelten diese nicht mehr. Die Kuriere können dann neu anbieten.`}</Info>}
        {tooMuch && listing?.limits && <Info icon="alert">{`Das passt nicht zu diesem Angebot. ${comesWith(listing).split(' · ')[0]}: höchstens ${listing.limits.pieces} Teile, ${listing.limits.kg}\u00A0kg und ${listing.limits.km}\u00A0km. Ändere deine Angaben oder stell eine normale Anfrage.`}</Info>}
        <Lines>
        <Sum big icon={CAT_ICON[r.category] ?? 'box'} label={r.multi && !purchase ? `Gegenstände (${piecesIn(r.items ?? [])} Teile)` : r.title}
          value={r.multi && !purchase ? `${(r.items ?? []).map(itemLine).join('\n')}\n${r.category} · Größtes Teil: ${sizeName(r.size)} · Gewicht: ${weightLabel(r.weight ?? 'unknown')}` : `1 Stück · ${r.category} · Größe: ${sizeName(r.size)}\nGewicht: ${weightLabel(r.weight ?? 'unknown')}${dimsBody(r.dims) ? `\nMaße: ${dimsLine(dimsBody(r.dims)!)}` : ''}`}
          image={r.photos[0] ? r.photos[0].local ?? r.photos[0].url : undefined} onPress={() => setStep(1)} />
        <Sum icon="pin" label="Abholung" value={`${r.pickupStreet}, ${zipName(r.pickupZip)}`} onPress={purchase ? undefined : () => setStep(2)} />
        <Sum icon="pin" label="Lieferung" value={`${r.dropStreet}, ${zipName(r.dropZip)}`} onPress={() => setStep(3)} />
        <Sum icon="clock" label="Zeit" value={isExpress ? `Sofort · heute bis ca. ${expressUntil()} Uhr` : `Abholung ${dayText(r.day)}, ${r.slot} Uhr`} onPress={() => setStep(3)} />
        {!!detailsLine(r.details, r.category) && <Sum icon="doc" label="Details" value={detailsLine(r.details, r.category)} onPress={() => setStep(1)} />}
        {!!r.notes.trim() && <Sum icon="msg" label="Hinweise an den Kurier" value={r.notes.trim()} onPress={() => setStep(3)} />}
        {!!r.details?.dropContactName?.trim() && <Sum icon="user" label="Ansprechpartner vor Ort" value={`${r.details.dropContactName.trim()}${r.details.dropContactPhone?.trim() ? ` · ${r.details.dropContactPhone.trim()}` : ''}`} onPress={() => setStep(3)} />}
        {!!r.value.trim() && <Sum icon="tag" label="Warenwert" value={money(Number(r.value.replace(',', '.')))} onPress={() => setStep(1)} />}
        {!!r.adUrl?.trim() && <Sum icon="send" label="Anzeige" value={r.adUrl.trim()} onPress={() => setStep(1)} />}
        {r.toCustomer && shop && !listing && <Sum icon="user" label="Empfänger" value={`${(r.recipientName ?? '').trim()} · ${(r.recipientEmail ?? '').trim()}\nbekommt nach der Buchung eine E-Mail`} onPress={() => setStep(3)} />}
        {need !== 'any' && !estimate.data && <Sum icon="truck" label="Fahrzeug" value={NEED_LABEL[need]} onPress={() => setStep(1)} />}
        {(r.assembly ?? 'none') !== 'none' && <Sum icon="wrench" label="Montage" value={ASSEMBLY_LABEL[r.assembly!]} onPress={() => setStep(3)} />}
        {!(r.helpers ?? 0) && <Sum icon="users" label="Tragehilfe" value={carry} onPress={() => setStep(3)} />}
        </Lines>
        {!!r.helpers && <Pressable onPress={() => setStep(3)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, paddingHorizontal: 14, borderRadius: R.card, backgroundColor: C.amberBg }}>
          <Glyph name="users" size={22} color={C.amber} /><View style={{ flex: 1 }}><T w="semibold" size={15} color={C.navy}>Tragehilfe gewünscht</T><T size={14.5} color={C.navySoft}>{carry}</T><T size={13.5} color={C.navySoft}>Kuriere sagen im Angebot, ob und wie weit sie tragen.</T></View><T w="medium" size={14} color={C.blue}>Bearbeiten</T></Pressable>}
        {listing && <PriceBreakdown total={listing.price} partner={listing.driver?.company ?? listing.driver?.name} methods={listing.driver?.payMethods} />}
        {!listing && estimate.data && <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12, paddingHorizontal: 14, borderRadius: R.card, borderWidth: 1, borderColor: line('#CFE0FA'), backgroundColor: C.soft }}>
          <Glyph name="truck" size={44} />
          <View style={{ flex: 1, gap: 1 }}><T w="semibold" size={15} color={C.navy}>{need === 'any' ? 'Passendes Fahrzeug' : NEED_LABEL[need]}</T>
            <T w="bold" size={15.5} color={C.navy}>{`Richtwert: ca. ${money(estimate.data.min / 100)} – ${money(estimate.data.max / 100)}`}</T>
            <T size={13} color={C.navySoft}>{fees.direct ? 'Nur zur Orientierung, ohne Gebühren.' : 'Inkl. Servicegebühr, nur zur Orientierung.'} Kuriere schicken dir ihre eigenen Preise, du wählst aus.</T>
            {(estimate.data.modes?.length ?? 0) > 1 && <View style={{ marginTop: 6, gap: 4 }}><T size={13} w="semibold" color={C.navy}>Liefern können:</T><ModeLine modes={estimate.data.modes!} color={C.navy} /></View>}</View>
        </View>}
        {!listing && !edit && fit.data?.couriers != null && <CourierCount n={fit.data.couriers} dims={!!fit.data.checkedDims} big={['M', 'L'].includes(r.size)} />}
        {netErr ? <Soft style={{ flexDirection: 'row', gap: 14 }}><Icon name="wifiOff" size={40} /><View style={{ flex: 1 }}><T w="bold" size={18} color={C.navy}>Verbindung unterbrochen</T><T color={C.muted}>Deine Eingaben bleiben gespeichert. Bitte versuche es erneut.</T></View></Soft>
          : <Info>{listing ? `Nur ${listing.driver?.company ?? listing.driver?.name} sieht deine Buchung – zunächst nur mit Stadtteil. Nach der Bestätigung gilt der Festpreis von ${money(listing.price)}. Kann der Kurier nicht, wird deine Anfrage für alle Kuriere sichtbar.` : 'Kuriere sehen vorerst nur den Stadtteil. Die genaue Adresse wird erst nach deiner Bestätigung freigegeben.'}</Info>}
        {!listing && !edit && <ContractNotice variant="request" />}
        {listing && me && <ContactCheck me={me} what="zu buchen" />}
      </>}
      <Sheet visible={discard} onClose={() => setDiscard(false)} title={edit ? 'Änderungen verwerfen?' : saved ? 'Entwurf schließen?' : canKeep ? 'Anfrage schließen?' : 'Anfrage verwerfen?'} actions={<>
        {canKeep && <Button label={saved ? 'Änderungen speichern' : 'Als Entwurf speichern'} onPress={keep} />}
        <Button label={saved ? 'Entwurf löschen' : 'Verwerfen'} kind="danger" onPress={throwAway} />
        <Button label="Weiter bearbeiten" kind={canKeep ? 'link' : 'outline'} onPress={() => setDiscard(false)} /></>}>
        <T>{edit ? 'Deine Anfrage bleibt so, wie sie war.' : canKeep ? 'Als Entwurf kannst du später weitermachen. Kuriere sehen ihn nicht.' : 'Deine Eingaben gehen verloren.'}</T>
      </Sheet>
      <Sheet visible={photoInfo} onClose={() => setPhotoInfo(false)} title="Warum Fotos?" actions={<Button label="Verstanden" onPress={() => setPhotoInfo(false)} />}>
        <T>Fotos helfen Kurieren, Größe und Gewicht besser einzuschätzen – so bekommst du passendere Angebote. Bitte nur den Gegenstand fotografieren.</T>
      </Sheet>
    </Screen>
  );
}
