import { useFees } from '@/lib/fees';
import { useState } from 'react';
import { MODE_ICON, ModeLine } from '@/components/Modes';
import { openLegal, showWithdrawal, useTermsLive } from '@/lib/legal';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Bell, Button, Card, Empty, Icon, IconFill, Info, List, Row, Screen, Sheet, T, Toggle } from '@/components/ui';
import { C } from '@/lib/theme';
import { useSession, marketPath, queryClient } from '@/lib/session';
import { marketLive } from '@/lib/market';
import { shopsLive } from '@/lib/shops';
import { sitesLive } from '@/lib/local';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { del, patch, post, type Me } from '@/lib/api';
import { wantsEasy } from '@/lib/easy';
import { dmy, floorLabel } from '@/lib/format';
import { ContactCheck } from '@/components/ContactCheck';
import { CheckLine } from '@/components/CheckLine';
import { Soon } from '@/components/Soon';
import { HintCard } from '@/components/HintCard';
import { IdentityNotice } from '@/components/IdentityNotice';
import { AccountEnd } from '@/components/AccountEnd';
import { LimitBar } from '@/components/PrivateLimit';

export default function Profile() {
  const { direct } = useFees();
  const { token, me, switchProfile } = useSession();
  const termsLive = useTermsLive();
  const { run } = useAction();
  const [sheet, setSheet] = useState<'avatar' | 'easy' | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, minHeight: 62 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={me?.role === 'driver' ? 'wheel' : 'user'} size={26} color={C.blue} /><T w="bold" size={17} color={C.navy}>Profil</T></View>
      {me && <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><Bell /><Avatar initials={me.initials ?? me.firstName[0]} size={38} color={C.navySoft} uri={me.avatarUrl} /></View>}
    </View>
  );
  if (!token || !me) return <Screen header={header}><Empty icon="user" title="Nicht angemeldet" text="Melde dich an, um dein Profil zu sehen."><Button label="Anmelden" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: 10 }} /></Empty></Screen>;
  const d = me.driver;
  // Menü in Gruppen: Postfach, Verlauf & Marktplatz · Einstellungen · Hilfe & Rechtliches · Konto
  const group = (title: string) => <T w="bold" size={13} color={C.muted} style={{ letterSpacing: 0.6, marginTop: 6, marginBottom: -6 }}>{title.toUpperCase()}</T>;
  const menu = (
    <>
      {group(marketLive() ? (me?.role === 'customer' ? 'Postfach, Aufträge & Marktplatz' : 'Postfach & Marktplatz') : me?.role === 'customer' ? 'Postfach & Aufträge' : 'Postfach')}
      <List>
        <Row icon="mail" label="Postfach" right={(me?.unreadMessages ?? 0) + (me?.unreadNotifications ?? 0) ? <T w="bold" size={14} color={C.blue}>{(me?.unreadMessages ?? 0) + (me?.unreadNotifications ?? 0)} neu</T> : undefined} onPress={() => router.push('/inbox')} />
        {me?.role === 'customer' && <Row icon="doc" label="Meine Aufträge & Belege" onPress={() => router.navigate('/customer/orders' as any)} />}
        {marketLive() ? <>
          <Row icon="tag" label="Marktplatz" onPress={() => router.navigate(marketPath(me) as any)} />
          <Row icon="box" label="Mein Marktplatz" onPress={() => router.push('/market/mine')} />
        </> : <Row icon="tag" label="Marktplatz" right={<Soon long />} />}
        {(shopsLive() || sitesLive()) && <Row icon="store" label="Läden aus der Region" onPress={() => router.push('/shops' as any)} />}
        {shopsLive() && me.hasShop && <Row icon="briefcase" label="Mein Laden" onPress={() => router.push('/shops/mine' as any)} />}
      </List>
      {group('Einstellungen')}
      <List>
        <Row icon="bell" label="Benachrichtigungen einstellen" onPress={() => router.push('/settings')} />
        <Row icon="lock" label="Passwort" onPress={() => router.push('/password')} />
        <Row icon="shield" label="Sicherheit & Sitzungen" onPress={() => router.push('/security')} />
        {me?.role === 'driver' && <Row icon="pin" label="Live-Standort & Datenschutz" value={d?.locationSharing ? 'Aktiv' : 'Aus'} onPress={() => router.push('/driver/location')} />}
        {me?.role === 'customer' && <>
          <Row icon="pin" label={<T size={15.5} color={C.greyText}>Gespeicherte Adressen</T>} right={<Soon long />} />
          <Row icon="card" label={<T size={15.5} color={C.greyText}>Zahlungsarten</T>} right={<Soon long />} />
          <Row icon="expand" label={<View><T size={15.5}>Ansicht „Einfach & groß“</T><T size={13} color={C.muted}>Große Schrift und einfache Seiten</T></View>} right={<Toggle value={wantsEasy(me)} label="Ansicht Einfach und groß" onChange={() => setSheet('easy')} />} />
        </>}
      </List>
      {group('Hilfe & Rechtliches')}
      <List>
        <Row icon="headset" label="Hilfe & Support" onPress={() => router.push('/help')} />
        <Row icon="doc" label="Datenschutz & meine Daten" onPress={() => router.push('/privacy')} />
        {termsLive && <Row label="AGB" onPress={() => openLegal('agb')} />}
        <Row label="Impressum" onPress={() => openLegal('impressum')} />
        {me?.role === 'customer' && showWithdrawal() && <Row label="Widerrufsbelehrung" onPress={() => router.push('/withdrawal')} />}
      </List>
      {group('Konto')}
      <List>
        {me && (me.profiles?.length ?? 0) > 1 && <Row icon={me.role === 'driver' ? 'user' : 'wheel'} label={me.role === 'driver' ? 'Auch als Kunde nutzen' : 'Zurück zum Kurierprofil'} onPress={() => { const to = me.role === 'driver' ? 'customer' : 'driver'; void run(() => switchProfile(to), { title: to === 'customer' ? 'Du nutzt jetzt dein Kundenprofil' : 'Du nutzt jetzt dein Kurierprofil', text: to === 'customer' ? 'Zurück geht es unter Profil → Konto.' : undefined }).then(ok => { if (ok) router.replace(to === 'customer' ? '/customer' : '/driver'); }); }} />}
        <AccountEnd me={me} />
      </List>
    </>
  );
  const toEasy = me ? !wantsEasy(me) : false;
  /** Erst nach der Rückfrage umstellen; gespeichert am Konto, gilt deshalb auf jedem Gerät */
  async function switchLook() {
    setSheet(null);
    const next = await run(() => patch<Me>('/me', { settings: { easy: toEasy } }));
    if (!next) return;
    router.navigate('/customer');
    queryClient.setQueryData(['me'], next);
  }
  async function changePhoto(source: 'camera' | 'library') {
    setSheet(null); setPhotoBusy(true);
    try {
      // Fehler beim Hochladen sichtbar machen (früher still verschluckt)
      const up = await run(() => pickAndUpload(source, true, true));
      if (up) await run(() => post('/me/avatar', { uploadId: up.id }));
    } finally { setPhotoBusy(false); }
  }
  async function removePhoto() {
    setSheet(null); setPhotoBusy(true);
    try { await run(() => del('/me/avatar')); } finally { setPhotoBusy(false); }
  }
  const nameRow = <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, backgroundColor: C.soft2 }}><Icon name="lock" size={22} /><View><T w="bold" size={16} color={C.navy}>{me.firstName} {me.lastName}</T><T size={13} color={C.muted}>Änderung nur über den Support</T></View></View>;
  return (
    <Screen header={header}>
      {(
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Pressable onPress={() => setSheet('avatar')} accessibilityRole="button" accessibilityLabel={me.avatarUrl ? 'Profilbild ändern' : 'Profilbild hinzufügen'} style={{ width: 92, height: 92 }}>
            <Avatar initials={me.initials} size={92} uri={me.avatarUrl} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: C.blue, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              {photoBusy ? <T size={11} w="bold" color="#fff">…</T> : <Icon name="camera" size={17} color="#fff" />}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSheet('avatar')} hitSlop={8}><T w="semibold" size={14} color={C.blue}>{me.avatarUrl ? 'Profilbild ändern' : 'Profilbild hinzufügen'}</T></Pressable>
        </View>
      )}
      <Card onPress={() => router.push('/bio')} accessibilityLabel={me.bio ? 'Über mich ändern' : 'Über mich hinzufügen'}>
        <Row top label={<View style={{ gap: 2 }}><T w="bold" color={C.navy}>Über mich</T>
          <T size={14} color={me.bio ? C.ink : C.muted} numberOfLines={3}>{me.bio || (d ? 'Erzähl Kunden kurz, wer du bist – das schafft Vertrauen.' : 'Erzähl kurz etwas über dich – andere sehen es im Marktplatz.')}</T></View>}
          right={<T w="semibold" size={14} color={C.blue}>{me.bio ? 'Ändern' : 'Hinzufügen'}</T>} />
      </Card>
      <ContactCheck me={me} what={d ? 'Angebote abzugeben und Geld zu bekommen' : 'zu buchen'} />
      <IdentityNotice me={me} />
      {d?.hint && <HintCard hint={d.hint} />}
      <T w="bold" size={18} color={C.navy}>Persönliche Daten</T>
      {!d ? <>
        <List>
          {nameRow}
          <Row icon="userPlus" label={me.middleName || 'Zweiter Vorname (optional)'} right={<Pressable onPress={() => router.push('/edit/middleName')} accessibilityRole="button" accessibilityLabel={me.middleName ? 'Zweiten Vornamen ändern' : 'Zweiten Vornamen hinzufügen'} hitSlop={8}><T w="semibold" size={14} color={C.blue}>{me.middleName ? 'Ändern' : 'Hinzufügen'}</T></Pressable>} />
          <Row icon="mail" label={<T size={15.5} numberOfLines={1} ellipsizeMode="middle">{me.email}</T>} right={<Pressable onPress={() => router.push('/edit/email')} accessibilityRole="button" accessibilityLabel="E-Mail-Adresse ändern" hitSlop={8}><T w="semibold" size={14} color={C.blue}>Ändern</T></Pressable>} />
          <Row icon="phone" label={me.phone ?? 'Keine Handynummer'} right={<Pressable onPress={() => router.push('/edit/phone')} accessibilityRole="button" accessibilityLabel="Handynummer ändern" hitSlop={8}><T w="semibold" size={14} color={C.blue}>Ändern</T></Pressable>} />
        </List>
        <T w="bold" size={18} color={C.navy}>Meine Lieferadresse</T>
        {me.homeAddress ? <Card onPress={() => router.push('/address/home')}>
            <Row top label={<View style={{ flexDirection: 'row', gap: 10 }}><IconFill name="pin" size={22} /><View><T w="bold">{me.homeAddress.street}</T><T>{me.homeAddress.zip} {me.homeAddress.district}</T>
              <T size={13} color={C.muted}>{floorLabel(me.homeAddress.floor)}{me.homeAddress.floor > 0 ? (me.homeAddress.elevator ? ' · mit Aufzug' : ' · ohne Aufzug') : ''}</T></View></View>}
              right={<T w="semibold" size={14} color={C.blue}>Ändern</T>} />
          </Card>
          : <Pressable accessibilityRole="button" onPress={() => router.push('/address/home')} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft, borderRadius: 10, padding: 14 }}><Icon name="plus" size={20} color={C.blue} /><T w="semibold" size={16} color={C.blue}>Lieferadresse hinterlegen</T></Pressable>}
        <T size={13} color={C.muted}>Wird bei neuen Anfragen automatisch als Ziel eingetragen. Die Abholadresse gibst du bei jedem Auftrag neu an.</T>
      </> : <>
        <List>{nameRow}{me.birthDate ? <Row icon="cal" label="Geburtsdatum" value={me.birthDate} /> : null}</List>
        {me.company && <>
          <T w="bold" size={18} color={C.navy}>Unternehmen</T>
          <Card padded style={{ gap: 12 }}>
            {([
              ['truck', 'Firma', me.company.legalForm && !me.company.name.includes(me.company.legalForm) ? `${me.company.name} (${me.company.legalForm})` : me.company.name],
              ['pin', 'Anschrift', me.company.street ? `${me.company.street}, ${me.company.zip} ${me.company.city}` : null],
              ['doc', me.company.vatId ? 'USt-IdNr.' : 'Steuernummer', me.company.vatId ?? me.company.taxNo],
              ['id', 'Handelsregister', me.company.registerNo ? `${me.company.registerNo}, ${me.company.registerCourt}` : null],
              ['car', 'Fahrzeuge', me.company.fleetSize ? `${me.company.fleetSize}${me.company.heavyVehicles ? ' (auch über 3,5 t)' : ''}` : null],
            ] as const).filter(([, , v]) => !!v).map(([icon, label, value]) => (
              <View key={label} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <Icon name={icon} size={22} color={C.navy} />
                <View style={{ flex: 1 }}><T size={13} color={C.muted}>{label}</T><T w="semibold" size={15.5}>{value}</T></View>
              </View>
            ))}
          </Card>
          <Info tone="grey">{me.company.submitted ? 'Änderungen an den Firmendaten bitte über den Support.' : 'Die Firmendaten fehlen noch. Reiche sie über „Unterlagen einreichen“ ein.'}</Info>
        </>}
        {me.company && <>
          <T w="bold" size={18} color={C.navy}>Team</T>
          <Card onPress={() => router.push('/driver/team')} accessibilityLabel="Team verwalten">
            <Row icon="users" label={<View style={{ gap: 2 }}><T size={15.5}>{d.teamSize ? `${d.teamSize} ${d.teamSize === 1 ? 'Kurier' : 'Kuriere'} im Team` : 'Noch keine Kuriere im Team'}</T><T size={13.5} color={C.muted}>Kuriere einladen und Lieferfahrten zuweisen</T></View>} right={<Icon name="right" size={18} />} />
          </Card>
        </>}
        {me.employer && <>
          <T w="bold" size={18} color={C.navy}>Unternehmen</T>
          <Card padded style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="truck" size={22} color={C.navy} /><T w="semibold" size={16}>{`Du fährst für ${me.employer.name}`}</T></View>
            <T size={14} color={C.muted}>Dein Unternehmen gibt Angebote ab, teilt dir Lieferfahrten zu und bekommt die Auszahlung.</T>
          </Card>
        </>}
        {d.privateLimit && <>
          <T w="bold" size={18} color={C.navy}>Privat ohne Gewerbe</T>
          <Card padded onPress={() => router.push('/driver/private')} accessibilityLabel="Stand der Jahresgrenze und Gewerbe hinzufügen" style={{ gap: 10 }}>
            <LimitBar l={d.privateLimit} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T w="semibold" size={14.5} color={C.blue}>{d.privateLimit.request?.status === 'pending' ? 'Gewerbenachweis wird geprüft' : 'Gewerbe hinzufügen'}</T><Icon name="right" size={18} /></View>
          </Card>
        </>}
        <T w="bold" size={18} color={C.navy}>Einsatzgebiet</T>
        <Card onPress={() => router.push('/driver/area')}>
          <Row icon="pin" label={<View style={{ gap: 2 }}><T size={15.5}>{d.workArea?.baseDistrict ?? 'Kein fester Standort'}</T><T size={13.5} color={C.muted}>{`Umkreis ${d.workArea?.radiusKm ?? 10} km${d.workArea?.notifyOffline ? ' · auch offline benachrichtigen' : ''}`}</T></View>} right={<Icon name="right" size={18} />} />
        </Card>
        <T w="bold" size={18} color={C.navy}>Verfügbarkeit</T>
        <Card onPress={() => router.push('/driver/availability')} accessibilityLabel="Verfügbarkeit bearbeiten">
          <Row icon="cal" label={<View style={{ gap: 2 }}><T size={15.5}>{d.availability?.limited ? 'Feste Zeiten' : 'Immer verfügbar'}</T><T size={13.5} color={C.muted}>{d.availability?.limited ? d.availability.summary : (d.availability?.summary !== 'Immer verfügbar' && d.availability?.summary) || 'Anfragen zu allen Zeiten'}</T></View>} right={<Icon name="right" size={18} />} />
        </Card>
        {d.accountType === 'individual' && <>
          <T w="bold" size={18} color={C.navy}>Transportarten</T>
          <Card onPress={() => router.push('/driver/modes')} accessibilityLabel="Transportarten bearbeiten">
            <Row icon={MODE_ICON[(d.modes ?? ['car'])[0]]} label={<View style={{ gap: 4 }}><ModeLine modes={d.modes ?? ['car']} color={C.navy} /><T size={13.5} color={C.muted}>Benachrichtigt wirst du nur bei passenden Aufträgen.</T></View>} right={<Icon name="right" size={18} />} />
          </Card>
        </>}
        {(d.modes ?? ['car']).includes('car') && <>
        <T w="bold" size={18} color={C.navy}>Fahrzeug</T>
        <Card>
          <Row icon="car" label="Fahrzeug" value={d.vehicle.name && d.vehicle.name !== d.vehicle.type ? `${d.vehicle.name}\n${d.vehicle.type ?? ''}` : d.vehicle.type ?? '–'} />
          <View style={{ borderTopWidth: 1, borderTopColor: C.line }}><Row icon="expand" label="Ladefläche" value={d.vehicle.cargo || d.vehicle.area || '–'} /></View>
          <View style={{ borderTopWidth: 1, borderTopColor: C.line }}><Row icon="id" label="Kennzeichen" value={d.vehicle.plate ?? '–'} /></View>
          <Pressable accessibilityRole="button" onPress={() => router.push('/driver/vehicle')} style={{ flexDirection: 'row', gap: 6, alignSelf: 'flex-end', padding: 12, paddingHorizontal: 16 }}><Icon name="pencil" size={16} color={C.blue} /><T w="semibold" color={C.blue}>Bearbeiten</T></Pressable>
        </Card>
        <Info>Änderungen an Fahrzeug oder Kennzeichen lösen eine kurze Neuprüfung aus.</Info>
        </>}
        {!me.employer && <>
          <T w="bold" size={18} color={C.navy}>Preise & Einnahmen</T>
          <List>
            <Row icon="truck" label="Meine Festpreis-Angebote" onPress={() => router.push('/driver/listings')} />
            <Row icon="chart" label="Meine Einnahmen" onPress={() => router.push('/driver/earnings')} />
            {!direct && <Row icon="card" label="Auszahlungskonto" onPress={() => router.push('/driver/payout-account')} />}
            {!me.company && <Row icon="tag" label="Kurier-Abo (freiwillig)" right={<Soon long />} onPress={showWithdrawal() ? () => router.push('/driver/subscription') : undefined} />}
          </List>
          {!me.company && <>
            <T w="bold" size={18} color={C.navy}>Für ein Unternehmen fahren</T>
            <List><Row icon="users" label="Einladungscode eingeben" onPress={() => router.push('/driver/join')} /></List>
          </>}
        </>}
        <T w="bold" size={18} color={C.navy}>Verifizierung</T>
        <Card padded style={{ gap: 10 }}>
          <CheckLine label="Ausweis" state={d.checks.id} />
          <CheckLine label="Live-Selfie" state={d.checks.selfie} />
          {d.checks.vehicle && <CheckLine label="Fahrzeug" state={d.checks.vehicle} />}
          {['incomplete', 'rejected'].includes(d.verification) && !me.employer && <Button label="Unterlagen einreichen" kind="outline" onPress={() => router.push('/driver/onboarding')} />}
          {d.lastSelfieAt && d.checks.selfie !== 'missing' && <View style={{ flexDirection: 'row', gap: 12 }}><Icon name="cal" size={20} color={C.muted} /><T size={16}>Letzte Selfie-Prüfung: {dmy(d.lastSelfieAt)}</T></View>}
        </Card>
        <T w="bold" size={18} color={C.navy}>Bewertungen</T>
        <Card onPress={() => router.push(`/reviews/${me.id}`)} accessibilityLabel="Bewertungen ansehen">
          <Row icon="star" label={d.ratingCount ? `${String(d.rating?.toFixed(1)).replace('.', ',')} von 5 · ${d.ratingCount} Bewertung${d.ratingCount === 1 ? '' : 'en'}` : 'Noch keine Bewertungen'} right={<Icon name="right" size={18} />} />
        </Card>
        <T w="bold" size={18} color={C.navy}>Mehr</T>
      </>}
      {menu}
      <Sheet visible={sheet === 'easy'} onClose={() => setSheet(null)} title={toEasy ? 'Sind Sie sicher?' : 'Zurück zur normalen Ansicht?'} actions={<>
        <Button label={toEasy ? 'Ja, einschalten' : 'Ja, umstellen'} onPress={switchLook} /><Button label="Nein, so lassen" kind="link" onPress={() => setSheet(null)} /></>}>
        <T>{toEasy ? 'Die App zeigt dann große Schrift, große Knöpfe und einfache Seiten. Ihre Aufträge und Nachrichten bleiben unverändert.' : 'Schrift und Seiten sehen dann wieder aus wie vorher. Ihre Aufträge und Nachrichten bleiben unverändert.'}</T>
        <T>{toEasy ? 'Das bleibt für Ihr Konto gespeichert. Sie können es hier jederzeit wieder ausschalten.' : 'Sie können die einfache Ansicht hier jederzeit wieder einschalten.'}</T>
      </Sheet>
      <Sheet visible={sheet === 'avatar'} onClose={() => setSheet(null)} title="Profilbild" actions={<>
        <Button label="Foto aufnehmen" disabled={photoBusy} onPress={() => changePhoto('camera')} />
        <Button label="Aus Mediathek wählen" kind="outline" disabled={photoBusy} onPress={() => changePhoto('library')} />
        {me.avatarUrl ? <Button label="Profilbild entfernen" kind="link" disabled={photoBusy} onPress={removePhoto} /> : null}
        <Button label="Abbrechen" kind="link" onPress={() => setSheet(null)} />
      </>}><T>Das Bild erscheint in deinem Profil in der App. Bitte lade nur ein Foto von dir hoch – keine Fotos anderer Personen.</T></Sheet>
    </Screen>
  );
}
