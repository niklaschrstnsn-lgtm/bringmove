/* Seitenrundgang App: alle 77 Routen aus app/src/app, je Rolle, gegen die Browser-Demo (Backend im Browser, leere Datenbank,
 * keine echten Dienste, Zahlung nur im Testmodus). Daten entstehen nur durch die Bedienung in diesem Lauf.
 * Ergebnis: Bilder + rundgang.jsonl (siehe kamera.ts). Keine Prüfung von Inhalten – das ist ein Katalog, kein Test. */
import { test, expect, type Page } from '@playwright/test';
import { Kamera } from './kamera';
import { open, back, register, verifyCustomer, onboardDriver, login, logout, email, btn, fill, tap, withPhoto, createRequest, itemBasics, sell, skipBoost } from '../../tests/app/helpers';

const idAus = (page: Page) => decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
const sichtbar = (page: Page, t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).first()).toBeVisible();

async function codeLesen(page: Page, near: string | RegExp) {
  await sichtbar(page, near);
  const text = await page.locator('body').innerText();
  const from = typeof near === 'string' ? text.indexOf(near) : text.search(near);
  return text.slice(from).match(/(?:\d\s*){6}/)![0].replace(/\s/g, '');
}
async function uebergabe(page: Page, code: string, knopf: string) {
  await page.getByLabel('6-stelliger Code').last().fill(code);
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Gegenstand/ }).last().click());
  await withPhoto(page, () => page.getByRole('button', { name: /^Foto Zustand/ }).last().click());
  await btn(page, knopf).click();
}

async function abmelden(page: Page, k: Kamera) {
  await k.geh(k.rolle === 'Fahrer' ? '/driver' : '/customer');
  await logout(page);
}

test('Rundgang App: alle Routen in den Rollen Gast, Kunde, Fahrer, Käufer und Verkäufer', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const k = new Kamera(page, 'app');
  const kunde = email('kunde'), fahrer = email('fahrer'), kaeufer = email('kaeufer');

  // ── Gast (nicht angemeldet)
  await open(page);
  await k.bild('index', 'Startseite ohne Anmeldung');
  for (const [r, u] of [['login', '/login'], ['register', '/register?role=customer'], ['forgot', '/forgot'], ['email-confirm', '/email-confirm'], ['privacy', '/privacy'], ['help/index', '/help'], ['help/[cat]', '/help/Bezahlung']])
    await k.springe(r, u, 'ohne Anmeldung', 'gast');
  await open(page);

  // ── Kunde Kim: Registrierung, Handynummer, alle Kundenseiten
  await register(page, 'customer', { first: 'Kim', last: 'Kunde', email: kunde });
  k.rolle = 'Kunde';
  await sichtbar(page, 'Registrierung abschließen');
  await k.bild('customer/verify', 'nach der Registrierung, Handynummer noch nicht bestätigt');
  await verifyCustomer(page);
  await k.bild('customer/(tabs)/index', 'Übersicht nach Bestätigung, noch keine Aufträge');
  for (const [r, u] of [
    ['customer/(tabs)/orders', '/customer/orders'], ['customer/(tabs)/market', '/customer/market'], ['customer/(tabs)/new', '/customer/new'],
    ['customer/(tabs)/messages', '/customer/messages'], ['customer/(tabs)/profile', '/customer/profile'], ['customer/past', '/customer/past'],
    ['customer/request', '/customer/request'], ['inbox', '/inbox'], ['notifications', '/notifications'], ['settings', '/settings'], ['security', '/security'],
    ['password', '/password'], ['bio', '/bio'], ['problem', '/problem'], ['privacy', '/privacy'], ['help/index', '/help'], ['help/[cat]', '/help/Bezahlung'],
    ['edit/[field]', '/edit/email'], ['address/[id]', '/address/home'], ['listings/index', '/listings'],
    ['market/index', '/market'], ['market/location', '/market/location'], ['market/mine', '/market/mine'], ['market/searches', '/market/searches'],
    ['market/sell', '/market/sell'], ['market/business', '/market/business'], ['market/payouts', '/market/payouts'],
  ] as const) await k.springe(r, u, 'Kunde ohne Aufträge');

  // Transportanfrage stellen
  let oid = '';
  await k.springe('customer/(tabs)/index', '/customer', 'Übersicht', 'vor-anfrage');
  await k.versuch('customer/order/[id]', 'Anfrage stellen', async () => {
    await createRequest(page, 'Kommode', { helpers: 2 });
    await k.bild('customer/request', 'Schritt 4 von 4 mit Richtwert', 'Bedienung', 'schritt4');
    await btn(page, 'Anfrage veröffentlichen').click();
    await sichtbar(page, 'Kommode');
    await page.getByText('Kommode', { exact: true }).last().click();
    await page.waitForURL(/\/customer\/(order|offers)\//);
    oid = idAus(page);
    await k.bild('customer/order/[id]', 'Anfrage veröffentlicht, wartet auf Angebote');
  });
  await abmelden(page, k);

  // ── Fahrer Fiona: Anmeldung, Prüfung (Demo gibt automatisch frei), alle Fahrerseiten
  await register(page, 'driver', { first: 'Fiona', last: 'Fahrer', email: fahrer, phone: '0151 11112222' });
  k.rolle = 'Fahrer';
  await sichtbar(page, /Schritt \d von \d/);
  await k.bild('driver/onboarding', 'Schritt 1 der Fahrer-Anmeldung');
  await onboardDriver(page);
  await page.waitForTimeout(1500);
  await k.bild('driver/(tabs)/index', 'nach dem Einreichen (Demo gibt automatisch frei)');
  for (const [r, u] of [
    ['driver/(tabs)/orders', '/driver/orders'], ['driver/(tabs)/market', '/driver/market'], ['driver/(tabs)/messages', '/driver/messages'],
    ['driver/(tabs)/profile', '/driver/profile'], ['driver/(tabs)/ride', '/driver/ride'], ['driver/welcome', '/driver/welcome'], ['driver/area', '/driver/area'],
    ['driver/availability', '/driver/availability'], ['driver/earnings', '/driver/earnings'], ['driver/join', '/driver/join'], ['driver/team', '/driver/team'],
    ['driver/payout-account', '/driver/payout-account'], ['driver/modes', '/driver/modes'], ['driver/selfie', '/driver/selfie'], ['driver/vehicle', '/driver/vehicle'],
    ['driver/listings', '/driver/listings'], ['driver/listing', '/driver/listing'],
  ] as const) await k.springe(r, u, 'geprüfter Fahrer ohne Fahrten');

  // Festpreis-Angebot anlegen (für listings/[id])
  let listingId = '';
  await k.versuch('listings/[id]', 'Festpreis-Angebot anlegen', async () => {
    await k.springe('driver/(tabs)/index', '/driver', 'Start', 'vor-angebot');
    await btn(page, 'Angebot erstellen').click();
    await withPhoto(page, () => btn(page, 'Foto von dir').click());
    await withPhoto(page, () => btn(page, 'Dein Fahrzeug').click());
    await fill(page, 'Titel', 'Kleintransport Darmstadt');
    await fill(page, 'Festpreis', '40');
    await k.bild('driver/listing', 'Formular ausgefüllt', 'Bedienung', 'ausgefuellt');
    await btn(page, 'Veröffentlichen').click();
    await sichtbar(page, 'Meine Festpreis-Angebote');
    await k.bild('driver/listings', 'mit einem Angebot', 'Bedienung', 'mit-angebot');
  });

  // Angebot auf die Anfrage abgeben
  await k.versuch('driver/job/[id]', 'Angebot abgeben', async () => {
    await k.springe('driver/(tabs)/index', '/driver', 'Start', 'offline');
    await btn(page, 'Online gehen').click();
    await k.bild('driver/(tabs)/index', 'online, mit offener Anfrage', 'Bedienung', 'online');
    await page.getByText('Kommode', { exact: true }).last().click();
    await sichtbar(page, 'Dein Angebot');
    await k.bild('driver/job/[id]', 'offene Anfrage, Angebot noch nicht abgegeben');
    await btn(page, 'Angebot abgeben').click();
    await page.waitForTimeout(800);
    await k.bild('driver/job/[id]', 'Angebot abgegeben', 'Bedienung', 'abgegeben');
  });
  await k.versuch('driver/profile', 'eigene Bewertungen', async () => {
    await k.springe('driver/(tabs)/profile', '/driver/profile', 'Profil', 'fuer-bewertungen');
  });
  await abmelden(page, k);

  // ── Kunde: Angebot wählen, buchen, Auftragsseiten
  await login(page, kunde);
  k.rolle = 'Kunde';
  let abholcode = '';
  await k.versuch('customer/offers/[id]', 'Angebote vergleichen und buchen', async () => {
    await page.getByText('Angebote vergleichen', { exact: true }).first().click();
    await sichtbar(page, 'Angebot wählen');
    await k.bild('customer/offers/[id]', 'ein Angebot liegt vor');
    await k.versuch('reviews/[id]', 'Fahrerprofil aus dem Angebot', async () => {
      await page.getByRole('button', { name: /Fahrten$|^Profil von/ }).filter({ visible: true }).first().click({ timeout: 5000 });
      await page.waitForURL(/\/reviews\//, { timeout: 5000 });
      await k.bild('reviews/[id]', 'Profil und Bewertungen des Fahrers aus Kundensicht');
      await back(page);
      await sichtbar(page, 'Angebot wählen');
    });
    await btn(page, 'Angebot wählen').click();
    await sichtbar(page, 'Buchung abschließen');
    await k.bild('customer/offers/[id]', 'Buchung abschließen (Testzahlung)', 'Bedienung', 'buchen');
    await btn(page, 'Zahlungspflichtig buchen').click();
    await sichtbar(page, 'Bestätigt');
    await page.getByText('Kommode', { exact: true }).last().click();
    await page.waitForURL(/\/customer\/order\//);
    oid = idAus(page);
    abholcode = await codeLesen(page, 'Abholcode für den Verkäufer');
    await k.bild('customer/order/[id]', 'gebucht, Abholcode sichtbar (Testdaten)', 'Bedienung', 'gebucht');
  });
  if (oid) {
    for (const [r, u] of [['customer/track/[id]', `/customer/track/${oid}`], ['customer/code/[id]', `/customer/code/${oid}`], ['customer/delay/[id]', `/customer/delay/${oid}`],
      ['customer/reschedule/[id]', `/customer/reschedule/${oid}`]] as const) await k.springe(r, u, 'gebuchter Auftrag vor der Abholung');
  }
  await k.versuch('chat/[thread]', 'Chat mit dem Fahrer', async () => {
    await k.springe('customer/(tabs)/messages', '/customer/messages', 'mit Unterhaltungen', 'mit-chats');
    await page.getByText('Fiona', { exact: false }).filter({ visible: true }).first().click();
    await page.waitForURL(/\/chat\//);
    await k.bild('chat/[thread]', 'Unterhaltung Kunde ↔ Fahrer zum Auftrag');
  });
  await k.versuch('listings/[id]', 'Festpreis-Angebot ansehen', async () => {
    await k.springe('listings/index', '/listings', 'mit einem Angebot', 'mit-angebot');
    await tap(page, 'Kleintransport Darmstadt');
    await page.waitForURL(/\/listings\//);
    listingId = idAus(page);
    await k.bild('listings/[id]', 'Festpreis-Angebot aus Kundensicht');
  });
  await abmelden(page, k);

  // ── Fahrer: Abholung, Navigation, Verspätung, Problem, Lieferung
  await login(page, fahrer);
  k.rolle = 'Fahrer';
  if (oid) {
    for (const [r, u] of [['driver/nav/[id]', `/driver/nav/${oid}`], ['driver/delay/[id]', `/driver/delay/${oid}`], ['driver/issue/[id]', `/driver/issue/${oid}`]] as const)
      await k.springe(r, u, 'gebuchte Fahrt vor der Abholung');
  }
  await k.versuch('driver/pickup/[id]', 'Abholung', async () => {
    await k.springe('driver/(tabs)/ride', '/driver/ride', 'gebuchte Fahrt', 'gebucht');
    await btn(page, 'Ich bin am Abholort').click();
    await expect(page.getByLabel('6-stelliger Code').last()).toBeVisible();
    await k.bild('driver/pickup/[id]', 'am Abholort, Code und Fotos fehlen');
    await uebergabe(page, abholcode, 'Abholung bestätigen');
    await sichtbar(page, /Abholung bestätigt/);
    await btn(page, 'Ich bin am Lieferort').click();
    await sichtbar(page, 'Übergabe-Code des Kunden eingeben');
    await k.bild('driver/drop/[id]', 'am Lieferort, wartet auf den Übergabe-Code');
  });
  await abmelden(page, k);

  // ── Kunde: Übergabe-Code freigeben
  await login(page, kunde);
  k.rolle = 'Kunde';
  let liefercode = '';
  await k.versuch('customer/code/[id]', 'Übergabe-Code freigeben', async () => {
    await page.getByText('Kommode', { exact: true }).last().click();
    await page.getByRole('checkbox', { name: 'Der Gegenstand ist vollständig.' }).last().click({ timeout: 5000 });
    await page.getByRole('checkbox', { name: 'Ich habe keine Schäden festgestellt.' }).last().click();
    await btn(page, 'Code anzeigen').click();
    liefercode = await codeLesen(page, /diesen Code:/);
    await k.bild('customer/code/[id]', 'Übergabe-Code freigegeben (Testdaten)', 'Bedienung', 'freigegeben');
  });
  await abmelden(page, k);

  // ── Fahrer: Übergabe abschließen
  await login(page, fahrer);
  k.rolle = 'Fahrer';
  await k.versuch('driver/complete/[id]', 'Übergabe', async () => {
    await k.springe('driver/(tabs)/ride', '/driver/ride', 'am Lieferort', 'lieferort');
    await btn(page, 'Übergabe bestätigen').click();
    await uebergabe(page, liefercode, 'Übergabe bestätigen');
    await sichtbar(page, 'Fahrt abgeschlossen!');
    await k.bild('driver/complete/[id]', 'Fahrt abgeschlossen, Verdienst (Testgeld)');
    await page.getByRole('button', { name: '5 Sterne' }).last().click();
    await btn(page, 'Nächsten Auftrag finden').click();
  });
  await k.springe('driver/earnings', '/driver/earnings', 'nach einer Testfahrt (Testgeld)', 'nach-fahrt');
  await abmelden(page, k);

  // ── Kunde: bewerten, Beleg, vergangene Aufträge, Bewertungen, Fall
  await login(page, kunde);
  k.rolle = 'Kunde';
  if (oid) {
    await k.springe('customer/rate/[id]', `/customer/rate/${oid}`, 'Fahrt zugestellt, noch nicht bewertet');
    await k.springe('receipt/[id]', `/receipt/${oid}`, 'Beleg der Testfahrt');
    await k.springe('customer/order/[id]', `/customer/order/${oid}`, 'zugestellt', 'zugestellt');
  }
  await k.springe('customer/past', '/customer/past', 'mit einer zugestellten Fahrt', 'mit-fahrt');
  await k.versuch('case/[id]', 'Problem zum Auftrag melden', async () => {
    await k.springe('problem', `/problem?order=${oid}`, 'Problem zu einem Auftrag melden', 'zum-auftrag');
    await page.getByRole('radio', { name: 'Sonstiges' }).filter({ visible: true }).last().click();
    await page.getByPlaceholder('Was ist passiert?').filter({ visible: true }).last().fill('Testmeldung aus dem Seitenrundgang, bitte ignorieren.');
    await btn(page, 'Meldung senden').click();
    await page.waitForURL(/\/case\//);
    await k.bild('case/[id]', 'gemeldetes Problem (Fall) nach dem Absenden');
  });
  await abmelden(page, k);

  // ── Marktplatz: Verkäuferin Kim stellt ein, Käufer Kai kauft privat
  await login(page, kunde);
  k.rolle = 'Verkäuferin';
  let itemId = '';
  await k.versuch('market/item/[id]', 'Artikel einstellen', async () => {
    await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click();
    await sell(page);
    await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click());
    await fill(page, 'Titel', 'Eichenkommode mit drei Schubladen');
    await page.getByRole('button', { name: /Kategorie/ }).filter({ visible: true }).last().click();
    await page.getByText('Möbel & Wohnen', { exact: true }).filter({ visible: true }).last().click();
    await itemBasics(page);
    await fill(page, 'Preis', '80');
    await fill(page, 'PLZ', '64285');
    await k.bild('market/sell', 'Formular ausgefüllt', 'Bedienung', 'ausgefuellt');
    await btn(page, 'Veröffentlichen').click();
    await sichtbar(page, 'Dein Inserat ist online');
    await k.bild('market/item/[id]', 'Werbe-Angebot nach dem Veröffentlichen', 'Bedienung', 'werbung');
    await page.waitForURL(/\/market\/item\//);
    itemId = idAus(page);
    // Werbung mit Testzahlung buchen (Demo: kein echtes Geld), damit es einen Werbebeleg gibt
    const ok = await k.versuch('market/receipt/[id]', 'Werbung buchen (Testzahlung)', async () => {
      await page.getByRole('button', { name: / buchen · / }).filter({ visible: true }).last().click();
      await expect(page.getByText('Dein Inserat ist online').filter({ visible: true })).toHaveCount(0);
      await page.waitForTimeout(800);
      await k.bild('market/item/[id]', 'eigenes Inserat mit gebuchter Werbung (Testzahlung)', 'Bedienung', 'beworben');
      await page.getByRole('button', { name: /^Beleg / }).filter({ visible: true }).first().click();
      await page.waitForURL(/\/market\/receipt\//);
      await k.bild('market/receipt/[id]', 'Beleg der gebuchten Werbung (Testzahlung)');
      await back(page);
    });
    if (!ok && await page.getByText('Dein Inserat ist online').filter({ visible: true }).count()) await skipBoost(page);
    await k.bild('market/item/[id]', 'eigenes Inserat aus Verkäufersicht');
  });
  await abmelden(page, k);

  await register(page, 'customer', { first: 'Kai', last: 'Kauf', email: kaeufer });
  await verifyCustomer(page, '0151 55556666');
  k.rolle = 'Käufer';
  let purchaseId = '';
  await k.versuch('market/purchase/[id]', 'Kaufanfrage', async () => {
    await k.springe('market/index', '/market', 'mit einem Inserat', 'mit-inserat');
    if (itemId) await k.springe('market/item/[id]', `/market/item/${itemId}`, 'fremdes Inserat aus Käufersicht', 'kaeufer');
    const seller = page.getByText('Kim', { exact: false }).filter({ visible: true });
    if (await seller.count()) {
      await seller.first().click();
      await page.waitForURL(/\/market\/seller\//, { timeout: 5000 }).then(async () => { await k.bild('market/seller/[id]', 'Profil der Verkäuferin'); await back(page); }, () => {});
    }
    await btn(page, 'Kaufen für 80,00 €').click();
    await page.getByRole('radio', { name: /Privat beim Verkäufer bezahlen/ }).filter({ visible: true }).click();
    await page.getByRole('checkbox', { name: /Ich zahle privat/ }).filter({ visible: true }).click();
    await k.bild('market/item/[id]', 'Kaufanfrage: private Zahlung gewählt', 'Bedienung', 'kaufanfrage');
    await btn(page, 'Kaufanfrage senden · 80,00 €').click();
    await sichtbar(page, 'Privat – nicht über BringMove');
    if (!/\/market\/purchase\//.test(page.url())) await page.waitForURL(/\/market\/purchase\//, { timeout: 5000 });
    purchaseId = idAus(page);
    await k.bild('market/purchase/[id]', 'Kaufanfrage gesendet, private Zahlung');
  });
  if (purchaseId) {
    await k.springe('market/kaufbeleg/[id]', `/market/kaufbeleg/${purchaseId}`, 'Kaufbeleg vor Abschluss (private Zahlung)');
  }
  await k.springe('market/mine', '/market/mine', 'Käufer mit einem Kauf', 'kaeufer');
});
