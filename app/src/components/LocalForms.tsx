/* Eingaben im Editor der eigenen Webseite, je Bereich ein Formular (app/local/edit.tsx) */
import { useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Button, ChoiceChips, Field, LinkBtn, RadioList, Select, T } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { HoursEditor } from '@/components/HoursEditor';
import { C, R } from '@/lib/theme';
import { uploadPhoto } from '@/lib/api';
import { pickAndUpload } from '@/lib/hooks';
import { pickPhotos, preparePhoto } from '@/lib/photos';
import { useSession } from '@/lib/session';
import { addDays, dayKey, isoToDmy } from '@/lib/format';
import { move, onWhite, type LocalDoc, type LocalOptions, type Part, type SocialId } from '@/lib/local';

export type FormProps = { doc: LocalDoc; o: LocalOptions; issues: Record<string, string>; img: (id: string | null) => string | null; addImg: (id: string, url: string) => void; set: (p: Partial<LocalDoc>) => void };
const Left = ({ children }: { children: ReactNode }) => <View style={{ alignItems: 'flex-start' }}>{children}</View>;
const Note = ({ children }: { children: ReactNode }) => <T size={14} color={C.muted}>{children}</T>;

function useUpload(addImg: FormProps['addImg']) {
  const { showToast } = useSession(), [busy, setBusy] = useState(false);
  const guard = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e) { showToast({ title: e instanceof Error ? e.message : 'Das Bild konnte nicht geladen werden.' }); } finally { setBusy(false); } };
  return { busy,
    one: (set: (id: string) => void, logo = false) => guard(async () => {
      if (!logo) { const u = await pickAndUpload('library'); if (u) { addImg(u.id, u.local); set(u.id); } return; }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }); if (r.canceled || !r.assets?.[0]) return;
      const uri = await onWhite(r.assets[0].uri), u = await uploadPhoto(uri, 'image/jpeg'); addImg(u.id, uri); set(u.id);
    }),
    many: (max: number, add: (ids: string[]) => void) => guard(async () => { const ids: string[] = []; for (const p of await pickPhotos(max)) { const u = await preparePhoto(p); addImg(u.id, u.uri); ids.push(u.id); } if (ids.length) add(ids); }),
  };
}
function Picture({ label, id, p, onChange, logo, h = 130 }: { label: string; id: string | null; p: FormProps; onChange: (id: string | null) => void; logo?: boolean; h?: number }) {
  const up = useUpload(p.addImg), url = p.img(id);
  return <View style={{ gap: 6 }}>
    <T w="medium" size={14} color={C.navySoft}>{label}</T>
    <Pressable onPress={() => up.one(onChange, logo)} accessibilityRole="button" accessibilityLabel={`${label} ${url ? 'ändern' : 'hochladen'}`} style={{ height: h, width: logo ? h : '100%', borderRadius: R.card, overflow: 'hidden', borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: url ? '#fff' : C.soft2 }}>
      {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode={logo ? 'contain' : 'cover'} /> : <><Icon name="upload" size={24} color={C.navySoft} /><T size={14} color={C.navySoft}>{up.busy ? 'Lädt …' : 'Hochladen'}</T></>}
    </Pressable>
    {url && <View style={{ flexDirection: 'row', gap: 18 }}><LinkBtn size={14} label={up.busy ? 'Lädt …' : 'Ändern'} onPress={() => up.one(onChange, logo)} /><LinkBtn size={14} color={C.muted} label="Entfernen" onPress={() => onChange(null)} /></View>}
  </View>;
}
export const Tool = ({ icon, label, onPress, off }: { icon: IconName; label: string; onPress: () => void; off?: boolean }) => <Pressable onPress={onPress} disabled={off} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.25 : 1 }}><Icon name={icon} size={19} color={C.navySoft} /></Pressable>;
function Items<X>({ list, onChange, max, name, add, blank, children }: { list: X[]; onChange: (l: X[]) => void; max: number; name: string; add: string; blank: X; children: (x: X, set: (p: Partial<X>) => void) => ReactNode }) {
  return <View style={{ gap: 18 }}>
    {list.map((x, i) => <View key={i} style={{ gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 12 : 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="semibold" color={C.navy} style={{ flex: 1 }}>{name} {i + 1}</T>
        <Tool icon="up" label={`${name} ${i + 1} nach oben`} off={!i} onPress={() => onChange(move(list, i, -1))} /><Tool icon="down" label={`${name} ${i + 1} nach unten`} off={i === list.length - 1} onPress={() => onChange(move(list, i, 1))} /><Tool icon="trash" label={`${name} ${i + 1} löschen`} onPress={() => onChange(list.filter((_, n) => n !== i))} /></View>
      {children(x, p => onChange(list.map((y, n) => n === i ? { ...y, ...p } : y)))}
    </View>)}
    {list.length < max ? <Button kind="outline" icon="plus" label={add} onPress={() => onChange([...list, blank])} /> : <Note>Mehr als {max} sind auf der kostenlosen Seite nicht möglich.</Note>}
  </View>;
}
const Ideas = ({ list, onPick }: { list: string[]; onPick: (s: string) => void }) => list.length ? <View style={{ gap: 8 }}><Note>Vorschläge für deine Branche. Tippe nur an, was es bei dir wirklich gibt.</Note><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map(s => <Pressable key={s} onPress={() => onPick(s)} accessibilityRole="button" accessibilityLabel={`${s} hinzufügen`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: R.pill, borderWidth: 1, borderColor: C.lineStrong }}><Icon name="plus" size={15} color={C.blue} /><T w="medium" size={14} color={C.navy}>{s}</T></Pressable>)}</View></View> : null;

function Top(p: FormProps) {
  const { doc, set, o } = p, idea = o.branches.find(b => b.id === doc.branch)?.tagline;
  return <>
    <Field label="Name deines Geschäfts" value={doc.name} onChangeText={name => set({ name })} />
    <Field label="Kurzer Spruch" value={doc.tagline} onChangeText={tagline => set({ tagline })} placeholder={idea} />
    {!doc.tagline && idea ? <Left><LinkBtn size={14} label={`„${idea}“ übernehmen`} onPress={() => set({ tagline: idea })} /></Left> : null}
    <Picture label="Logo" logo id={doc.logo} p={p} onChange={logo => set({ logo })} h={110} />
    {doc.layout === 'ruhig' ? <Note>Dein Aufbau zeigt kein Titelbild. Das änderst du unter „Farben und Aufbau“.</Note> : <Picture label="Titelbild" id={doc.cover} p={p} onChange={cover => set({ cover })} h={150} />}
  </>;
}
function Design({ doc, o, set }: FormProps) {
  return <>
    <Select label="Vorlage für deine Branche" value={doc.branch} options={o.branches.map(b => ({ value: b.id, label: b.name }))} onChange={id => { const b = o.branches.find(x => x.id === id)!; set({ branch: id, palette: b.palette, font: b.font, layout: b.layout, sections: b.order.map(x => doc.sections.find(s => s.id === x)!) }); }} />
    <Note>Eine neue Vorlage ändert Farbe, Schrift und Reihenfolge. Deine Texte und Bilder bleiben.</Note>
    <T w="medium" size={14} color={C.navySoft}>Farbe</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{o.palettes.map(c => { const on = c.id === doc.palette; return <Pressable key={c.id} onPress={() => set({ palette: c.id })} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Farbe ${c.name}`} style={{ width: 74, alignItems: 'center', gap: 5 }}>
      <View style={{ width: 74, height: 44, borderRadius: R.field, borderWidth: 2, borderColor: on ? C.navy : C.line, flexDirection: 'row', overflow: 'hidden' }}><View style={{ flex: 2, backgroundColor: c.main, alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={18} color="#fff" />}</View><View style={{ flex: 1, backgroundColor: c.soft }} /></View><T size={13} w={on ? 'semibold' : 'regular'} color={C.navy}>{c.name}</T></Pressable>; })}</View>
    <T w="medium" size={14} color={C.navySoft}>Schrift</T>
    <ChoiceChips value={doc.font} onChange={font => set({ font })} options={Object.entries(o.fonts).map(([value, label]) => ({ value, label }))} />
    <T w="medium" size={14} color={C.navySoft}>Aufbau oben</T>
    <RadioList value={doc.layout} onChange={layout => set({ layout })} options={Object.entries(o.layouts).map(([value, label]) => ({ value, label }))} />
  </>;
}
function About(p: FormProps) {
  const { doc, set } = p, n = doc.about.text.trim().length;
  return <><Field label="Dein Text" multiline value={doc.about.text} onChangeText={text => set({ about: { ...doc.about, text } })} placeholder="Wer seid ihr, seit wann gibt es euch, was ist bei euch besonders?" />
    <Note>{n < 80 ? `Noch ${80 - n} Zeichen. Schreib so, wie du es einem Kunden erzählen würdest.` : 'Eigene, ehrliche Sätze helfen auch bei Google.'}</Note>
    <Picture label="Bild dazu" id={doc.about.image} p={p} onChange={image => set({ about: { ...doc.about, image } })} h={150} /></>;
}
function Contact({ doc, set, issues }: FormProps) {
  const c = doc.contact, f = (k: keyof typeof c) => (v: string) => set({ contact: { ...c, [k]: v } });
  return <><Field label="Straße und Hausnummer" value={c.street} onChangeText={f('street')} />
    <View style={{ flexDirection: 'row', gap: 10 }}><View style={{ width: 110 }}><Field label="PLZ" value={c.zip} onChangeText={v => f('zip')(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><Field label="Ort" value={c.city} onChangeText={f('city')} /></View></View>
    <Field label="Telefon" value={c.phone} onChangeText={f('phone')} keyboardType="phone-pad" /><Field label="E-Mail" value={c.email} onChangeText={f('email')} keyboardType="email-address" autoCapitalize="none" />
    <Field label="Andere Webseite (freiwillig)" value={c.website} onChangeText={f('website')} autoCapitalize="none" keyboardType="url" placeholder="www.beispiel.de" error={issues['contact.website']} />
    <Note>Diese Angaben sieht jeder, der deine Seite besucht. Den Knopf „Route“ gibt es automatisch dazu.</Note></>;
}
function Services({ doc, o, set }: FormProps) {
  const l = doc.services, ideas = (o.branches.find(b => b.id === doc.branch)?.ideas ?? []).filter(i => !l.some(x => x.name === i));
  return <>{l.length < o.limits.services && <Ideas list={ideas} onPick={name => set({ services: [...l.filter(x => x.name), { name, text: '' }] })} />}
    <Items list={l} onChange={services => set({ services })} max={o.limits.services} name="Leistung" add="Leistung hinzufügen" blank={{ name: '', text: '' }}>{(x, s) => <><Field label="Name" value={x.name} onChangeText={name => s({ name })} /><Field label="Kurz erklärt (freiwillig)" value={x.text} onChangeText={text => s({ text })} /></>}</Items></>;
}
function Highlights(p: FormProps) {
  const { doc, o, set } = p;
  return <><Note>Ein Schaufenster, kein Online-Verkauf: Besucher sehen Bild und Preis und kommen zu dir in den Laden.</Note>
    <Items list={doc.highlights} onChange={highlights => set({ highlights })} max={o.limits.highlights} name="Highlight" add="Highlight hinzufügen" blank={{ name: '', text: '', price: '', image: null }}>{(x, s) => <>
      <Picture label="Bild" id={x.image} p={p} onChange={image => s({ image })} h={120} /><Field label="Name" value={x.name} onChangeText={name => s({ name })} /><Field label="Preis (freiwillig)" value={x.price} onChangeText={price => s({ price })} placeholder="z. B. ab 24,90 €" /><Field label="Kurz beschrieben (freiwillig)" value={x.text} onChangeText={text => s({ text })} /></>}</Items></>;
}
function Offers(p: FormProps) {
  const { doc, o, set } = p, [today] = useState(() => dayKey(Date.now()));
  return <><Note>Mit Enddatum verschwindet ein Angebot von allein. So steht nie etwas Altes auf deiner Seite.</Note>
    <Items list={doc.offers} onChange={offers => set({ offers })} max={o.limits.offers} name="Eintrag" add="Angebot oder Neuigkeit hinzufügen" blank={{ title: '', text: '', until: addDays(today, 14), image: null }}>{(x, s) => <>
      <Field label="Überschrift" value={x.title} onChangeText={title => s({ title })} /><Field label="Text" multiline value={x.text} onChangeText={text => s({ text })} />
      <T w="medium" size={14} color={C.navySoft}>{x.until ? `${x.until < today ? 'Abgelaufen am' : 'Sichtbar bis'} ${isoToDmy(x.until)}` : 'Ohne Enddatum'}</T>
      <ChoiceChips value={x.until ? Math.round((Date.parse(x.until) - Date.parse(today)) / 86400_000) : 0} onChange={d => s({ until: d ? addDays(today, d) : '' })} options={[7, 14, 30].map(d => ({ value: d, label: `${d} Tage` })).concat({ value: 0, label: 'Ohne Ende' })} />
      <Picture label="Bild (freiwillig)" id={x.image} p={p} onChange={image => s({ image })} h={120} /></>}</Items></>;
}
function Gallery(p: FormProps) {
  const { doc, o, set } = p, g = doc.gallery, up = useUpload(p.addImg), max = o.limits.gallery, save = (gallery: LocalDoc['gallery']) => set({ gallery });
  return <><Note>{g.length} von {max} Bildern. Nimm nur Bilder, die du selbst gemacht hast oder verwenden darfst.</Note>
    {g.map((x, i) => <View key={x.image} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Image source={{ uri: p.img(x.image) ?? undefined }} style={{ width: 84, height: 84, borderRadius: R.field, backgroundColor: C.soft2 }} />
      <View style={{ flex: 1 }}><Field label="Was ist zu sehen?" value={x.alt} onChangeText={alt => save(g.map((y, n) => n === i ? { ...y, alt } : y))} />
        <View style={{ flexDirection: 'row' }}><Tool icon="up" label={`Bild ${i + 1} nach vorn`} off={!i} onPress={() => save(move(g, i, -1))} /><Tool icon="down" label={`Bild ${i + 1} nach hinten`} off={i === g.length - 1} onPress={() => save(move(g, i, 1))} /><Tool icon="trash" label={`Bild ${i + 1} löschen`} onPress={() => save(g.filter((_, n) => n !== i))} /></View></View></View>)}
    {g.length < max && <Button kind="outline" icon="image" label="Bilder hinzufügen" loading={up.busy} onPress={() => up.many(max - g.length, ids => save([...g, ...ids.map(image => ({ image, alt: '' }))]))} />}</>;
}
function Social({ doc, o, set, issues }: FormProps) {
  return <>{(Object.keys(o.social) as SocialId[]).map(k => <Field key={k} label={o.social[k]} value={doc.social[k]} onChangeText={v => set({ social: { ...doc.social, [k]: v } })} autoCapitalize="none" placeholder={k === 'whatsapp' ? 'Handynummer' : 'Dein Name oder Link'} error={issues['social.' + k]} />)}<Note>Auf deiner Seite stehen nur Links. Instagram und Co. bekommen erst Daten, wenn jemand darauf tippt.</Note></>;
}
function Legal({ doc, o, set }: FormProps) {
  const i = doc.imprint, f = (k: keyof typeof i) => (v: string) => set({ imprint: { ...i, [k]: v } }), register = !!i.legalForm && !o.noRegister.includes(i.legalForm);
  return <><Note>Eine Geschäftsseite braucht ein Impressum. Adresse, Telefon und E-Mail kommen aus „Adresse und Kontakt“.</Note>
    <Field label="Firma oder Inhaber" value={i.company} onChangeText={f('company')} /><Select label="Rechtsform" value={i.legalForm} options={o.legalForms.map(x => ({ value: x, label: x }))} onChange={f('legalForm')} /><Field label="Vertreten durch (Vor- und Nachname)" value={i.representative} onChangeText={f('representative')} />
    {register && <><Field label="Registergericht" value={i.registerCourt} onChangeText={f('registerCourt')} placeholder="Amtsgericht Darmstadt" /><Field label="Registernummer" value={i.registerNo} onChangeText={f('registerNo')} placeholder="HRB 12345" /></>}
    <Field label="USt-IdNr. (falls vorhanden)" value={i.vatId} onChangeText={f('vatId')} placeholder="DE123456789" />
    <Note>Je nach Beruf können weitere Angaben nötig sein, zum Beispiel Kammer oder Aufsichtsbehörde. Schreib sie unter „Über uns“ dazu.</Note></>;
}
function Google({ doc, set, o }: FormProps) {
  const b = o.branches.find(x => x.id === doc.branch), title = `${doc.name || 'Dein Geschäft'}${b && b.id !== 'other' ? ` – ${b.name}` : ''}${doc.contact.city ? ` in ${doc.contact.city}` : ''}`, text = (doc.seo || [doc.tagline, doc.about.text].filter(Boolean).join('. ') || 'Hier steht deine Beschreibung.').slice(0, 155);
  return <><Note>So könnte dein Eintrag bei Google aussehen. Ob und an welcher Stelle er erscheint, entscheidet Google.</Note>
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 14, gap: 3 }}><T size={13} color={C.muted}>bringmove.de › geschaefte</T><T size={18} color="#1a0dab">{title}</T><T size={14} color={C.navySoft}>{text}</T></View>
    <Field label="Eigene Beschreibung (freiwillig)" multiline value={doc.seo} onChangeText={seo => set({ seo: seo.slice(0, 155) })} placeholder="Was findet man bei dir, und wo?" /><Note>{doc.seo.length} von 155 Zeichen. Ohne eigene Beschreibung nehmen wir den Anfang von „Über uns“.</Note></>;
}
const Hours = ({ doc, set, issues }: FormProps) => <><HoursEditor value={doc.hours} onChange={hours => set({ hours })} />{issues.hours && <T size={14} color={C.red}>{issues.hours}</T>}</>;
export const FORMS: Record<Part, (p: FormProps) => ReactNode> = { top: Top, design: Design, about: About, hours: Hours, contact: Contact, services: Services, highlights: Highlights, offers: Offers, gallery: Gallery, social: Social, legal: Legal, google: Google };
/** Zurück vom Zusatz: eigene Überschrift eines Abschnitts */
export function SectionTitle({ part, doc, o, set }: FormProps & { part: Part }) {
  const s = doc.sections.find(x => x.id === part); if (!s) return null;
  return <Field label="Überschrift auf der Seite" value={s.title} onChangeText={title => set({ sections: doc.sections.map(x => x.id === part ? { ...x, title } : x) })} placeholder={part === 'highlights' ? o.branches.find(b => b.id === doc.branch)?.highlights : o.sections[s.id].title} />;
}
