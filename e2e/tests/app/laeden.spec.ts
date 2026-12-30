/* Laden-Profile (vorerst aus): Laden anlegen, Artikel, sichtbar nach Freigabe, folgen, bewerten, antworten, liefern lassen */
import { test, expect, type Page } from '@playwright/test';
import { open, login, register, verifyCustomer, email, watchErrors, btn, fill, withPhoto, PASSWORD, account } from './helpers';

const text = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
async function accounts(page: Page) {
  return page.evaluate(async PASSWORD => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => {
      const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body);
      if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    const tag = String(Date.now()).slice(-6);
    const account = async (first: string, k: number, role = 'customer') => {
      const email = `${first.toLowerCase()}${tag}@e2e.test`;
      const { token, user } = await R('POST', '/auth/register', undefined, { role, firstName: first, lastName: 'Test', email, password: PASSWORD, acceptTerms: true, phone: `0151 6${tag}${k}` });
      const { devCode } = await R('POST', '/me/phone/send-code', token, {}); await R('POST', '/me/phone/verify', token, { code: devCode });
      const { devToken } = await R('POST', '/me/email/send-verification', token, {}); await R('POST', '/auth/email/verify', undefined, { token: devToken });
      return { email, token, id: user.id };
    };
    const shop = await account('Berta', 1, 'shop'), kunde = await account('Kim', 2);
    await R('PUT', '/market/business', shop.token, { name: 'Blumen Test', legalForm: 'Einzelunternehmen', street: 'Testweg 3', zip: '64283', city: 'Darmstadt', email: 'laden@e2e.test', phone: '06151 654321',
      representative: 'Berta Test (Inhaberin)', registerCourt: '', registerNo: '', vatId: '', smallBusiness: true, withdrawal: 'Widerrufsbelehrung: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.', confirm: true });
    return { shop, kunde };
  }, PASSWORD);
}
const approve = (page: Page, id: string) => page.evaluate(i => (globalThis as any).__BM_DB.run(`UPDATE business_sellers SET status = 'approved' WHERE user_id = ?`, [i]), id);
/** Testzeitraum direkt eintragen, sonst übernimmt das die Konsole */
const grant = (page: Page, plan: string, token: string) => page.evaluate(async ([p, t]) => {
  (globalThis as any).__BM_DB.run(`INSERT OR REPLACE INTO shop_subscriptions (shop_id, plan, interval, started_at, ends_at, updated_at) SELECT id, ?, 'grant', 1, ?, 1 FROM shops`, [p, Date.now() + 9e8]);
  await (globalThis as any).BringMoveDemo.request('GET', '/api/notifications', { Authorization: 'Bearer ' + t }); // Demo speichert erst nach einer Anfrage
}, [plan, token]);
/** Konto wechseln: gleicher Browser, gleiche Datenbank */
async function as(page: Page, token: string) {
  await page.waitForTimeout(500); // Demo speichert die Datenbank kurz verzögert
  await page.evaluate(t => localStorage.setItem('bringmove.token', t), token);
  await page.goto('/');
  await btn(page, 'Läden in deiner Nähe').click();
}

/** Laden-Konto: landet direkt im eigenen Bereich mit eigener Leiste */
async function asShop(page: Page, token: string) {
  await page.waitForTimeout(500);
  await page.evaluate(t => localStorage.setItem('bringmove.token', t), token);
  await page.goto('/');
  await expect(tab(page, 'Mein Laden')).toBeVisible();
}
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).filter({ visible: true }).last();

test('Laden anlegen, Artikel zeigen, folgen, bewerten, antworten und liefern lassen', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const { shop, kunde } = await accounts(page);
  await login(page, shop.email);
  // Eigener Bereich mit eigener Leiste, ohne Kundenfunktionen
  await expect(tab(page, 'Reservierungen')).toBeVisible(); await expect(page.getByRole('button', { name: /^Anfragen/ })).toHaveCount(0);
  await page.evaluate(() => { history.pushState(null, '', '/customer/orders'); dispatchEvent(new PopStateEvent('popstate')); }); await expect(page).toHaveURL(/\/shop$/); await expect(tab(page, 'Mein Laden')).toBeVisible();
  await expect(text(page, /prüft noch deine Angaben/)).toBeVisible();
  await btn(page, 'Laden anlegen').click();
  await btn(page, /^Kategorie/).click(); await btn(page, 'Blumen & Pflanzen').click();
  await fill(page, 'Über den Laden', 'Frische Sträuße.'); await fill(page, 'Webseite (freiwillig)', 'https://www.blumen-test.example');
  await page.getByRole('switch', { name: 'Montag geöffnet' }).click();
  await btn(page, 'Mittagspause hinzufügen').click();
  await expect(page.getByLabel('Von (2)').filter({ visible: true })).toHaveValue('14:00');
  await btn(page, 'Laden anlegen').click();
  await btn(page, 'Artikel zeigen (freiwillig)').click(); await btn(page, 'Artikel hinzufügen').click();
  await withPhoto(page, () => btn(page, 'Foto hinzufügen').click());
  await expect(btn(page, 'Foto ändern')).toBeVisible();
  await fill(page, 'Name', 'Rosenstrauß'); await fill(page, 'Preis (leer = auf Anfrage)', '24,90'); await fill(page, 'Abteilung (freiwillig)', 'Sträuße');
  await btn(page, 'Artikel speichern').click();
  await expect(text(page, '1 von 10')).toBeVisible();

  // Vor der Freigabe nicht zu finden, danach schon
  await as(page, kunde.token);
  await expect(text(page, 'Keinen Laden gefunden')).toBeVisible();
  await approve(page, shop.id);
  await page.getByPlaceholder('Laden oder Artikel suchen').fill('rosen');
  await btn(page, 'Laden Blumen Test').click();
  await page.getByRole('button', { name: 'Folgen', exact: true }).filter({ visible: true }).click(); // genau dieser Knopf, nicht „Blumen Test folgen“ in der Liste darunter
  await expect(btn(page, 'Du folgst')).toBeVisible();
  await btn(page, 'Bewertungen').click(); await btn(page, 'Laden bewerten').click();
  await btn(page, '4 Sterne').click(); await fill(page, 'Was möchtest du sagen? (freiwillig)', 'Schöner Strauß.');
  await btn(page, 'Bewertung veröffentlichen').click();
  await expect(text(page, 'Deine Bewertung')).toBeVisible();
  await btn(page, 'Info').click(); await expect(text(page, 'blumen-test.example')).toBeVisible();
  await btn(page, 'Artikel').click(); await btn(page, 'Artikel Rosenstrauß').click();
  await expect(text(page, /Gekauft und bezahlt wird direkt beim Laden/)).toBeVisible();
  await btn(page, 'Liefern lassen').click();
  await expect(page.getByLabel('Bezeichnung').filter({ visible: true }).last()).toHaveValue('Rosenstrauß');
  await page.waitForTimeout(300);

  // Laden (mit Plus) veröffentlicht eine Neuigkeit und antwortet; der Follower bekommt eine Mitteilung
  await asShop(page, shop.token); await tab(page, 'Artikel').click();
  await btn(page, /^Neuigkeiten/).click(); await expect(text(page, /gibt es mit Plus/)).toBeVisible();
  await grant(page, 'plus', shop.token); await asShop(page, shop.token); await tab(page, 'Artikel').click();
  await btn(page, /^Neuigkeiten/).click(); await fill(page, 'Was gibt es Neues?', 'Heute frische Tulpen.');
  await btn(page, 'Veröffentlichen').click();
  await expect(text(page, 'Noch 3 von 4 in 30 Tagen.')).toBeVisible();
  await tab(page, 'Start').click(); await btn(page, 'Laden ansehen').click(); await btn(page, 'Bewertungen').click();
  await btn(page, 'Antworten').click(); await fill(page, 'Deine Antwort', 'Danke dir!'); await btn(page, 'Antwort veröffentlichen').click();
  await expect(text(page, 'Danke dir!')).toBeVisible();
  const news = await page.evaluate(async t => { const r = await (globalThis as any).BringMoveDemo.request('GET', '/api/notifications', { Authorization: 'Bearer ' + t }); return JSON.stringify(r.body); }, kunde.token);
  expect(news).toContain('Neues von Blumen Test'); expect(news).toContain('Blumen Test hat geantwortet');

  // Laden löschen: erst nach der Rückfrage, danach beginnt es von vorn
  await asShop(page, shop.token); await tab(page, 'Mein Laden').click(); await btn(page, /^Profil und Öffnungszeiten$/).click();
  await btn(page, 'Laden löschen').click(); await btn(page, 'Behalten').click();
  await btn(page, 'Laden löschen').click(); await btn(page, 'Endgültig löschen').click(); await btn(page, 'Ohne Halten bestätigen').click();
  await expect(btn(page, 'Laden anlegen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Abo: testweise buchen, Aktion, Werbeplatz, Mitarbeiter, Reservierung, Artikelliste und kündigen', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => { localStorage.setItem('bringmove.preview.shopprices', '1000,10000,2000,20000'); }); // erfundene Preise
  await open(page);
  const { shop, kunde } = await accounts(page);
  await approve(page, shop.id);
  await page.evaluate(async t => {
    const R = (m: string, u: string, b: any) => (globalThis as any).BringMoveDemo.request(m, '/api' + u, { Authorization: 'Bearer ' + t }, b);
    await R('PUT', '/shop/mine', { name: 'Blumen Test', category: 'flowers', about: '', hours: { mo: [['09:00', '18:00']] }, delivery: true });
    await R('POST', '/shop/articles', { name: 'Rosenstrauß', price: 24.9 });
  }, shop.token);
  // Erst weiter, wenn „Mein Laden“ geladen ist: Die Startseite darunter hat gleichnamige Knöpfe (z. B. „Statistik“)
  const more = async () => { await asShop(page, shop.token); await tab(page, 'Mein Laden').click(); await expect(btn(page, 'Profil und Öffnungszeiten')).toBeVisible(); };

  // Tarife ansehen und Plus testweise buchen
  await more();
  await btn(page, 'Dein Abo').click();
  await expect(text(page, /es wird kein Geld abgebucht/)).toBeVisible();
  // Immer ein Tarif, oben umschalten: Kostenlos ist aktuell, Business zeigt eigene Leistungen
  await btn(page, 'Kostenlos').click(); await expect(text(page, 'Dein aktueller Tarif')).toBeVisible(); await expect(text(page, 'Bis zu 10 Artikel')).toBeVisible();
  await btn(page, 'Business').click(); await expect(btn(page, 'Business wählen')).toBeVisible(); await expect(text(page, /oder 200\s€ im Jahr/)).toBeVisible();
  await btn(page, 'Plus').click(); await expect(text(page, 'Bis zu 10 Artikel')).toHaveCount(0);
  await btn(page, 'Jährlich').click(); await expect(text(page, /20,00\s€ weniger im Jahr/)).toBeVisible();
  await btn(page, 'Monatlich').click(); await btn(page, 'Plus wählen').click();
  await expect(text(page, 'Heute zu zahlen')).toBeVisible();
  await btn(page, 'Testweise buchen').click();
  await expect(text(page, 'Dein aktueller Tarif')).toBeVisible();
  await expect(text(page, /Testzahlung/)).toBeVisible();

  await more(); await btn(page, 'Aktionen').click();
  await fill(page, 'Titel', 'Rosenwoche'); await btn(page, 'Aktion zeigen').click();
  await expect(btn(page, 'Beenden')).toBeVisible();
  await more(); await btn(page, 'Werbeplätze').click(); await btn(page, 'Werbeplatz jetzt einsetzen').click();
  await expect(text(page, /Deine Anzeige läuft bis zum/)).toBeVisible();
  await more(); await btn(page, 'Mitarbeiter').click(); await fill(page, 'Name', 'Kim'); await btn(page, 'Code erstellen').click();
  await expect(text(page, /Kim: [A-Z0-9]{8}/)).toBeVisible();
  await more(); await btn(page, 'Artikelliste hochladen').click();
  await fill(page, 'Oder hier einfügen', 'Tulpen; 9,90; Sträuße\nNelken; abc'); await btn(page, 'Liste prüfen').click();
  await expect(text(page, /1 neue Artikel/)).toBeVisible(); await expect(text(page, /Zeile 2 \(Nelken\)/)).toBeVisible();
  await btn(page, 'Übernehmen').click();
  await more(); await btn(page, 'QR-Code').click(); await expect(page.getByRole('img', { name: 'QR-Code zu deinem Laden' })).toBeVisible();

  // Kunde sieht Anzeige und Aktion und reserviert
  await as(page, kunde.token);
  await expect(text(page, 'Anzeige')).toBeVisible();
  await btn(page, 'Laden Blumen Test').click();
  await expect(text(page, 'Rosenwoche')).toBeVisible();
  await btn(page, 'Artikel Rosenstrauß').click(); await btn(page, 'Reservieren').click();
  await btn(page, 'Anzahl erhöhen').click(); await btn(page, 'Reservierung senden').click();
  await expect(text(page, '2 × Rosenstrauß')).toBeVisible(); await expect(text(page, 'Wartet auf den Laden')).toBeVisible();
  await page.waitForTimeout(500);

  await asShop(page, shop.token); await expect(tab(page, 'Reservierungen, 1 neu')).toBeVisible(); await btn(page, '1 neue Reservierung').click();
  await expect(text(page, /Kim T\./)).toBeVisible(); await btn(page, 'Liegt bereit').click();
  await expect(text(page, /Abholen bis/)).toBeVisible(); await btn(page, 'Abgeholt').click();
  await expect(text(page, 'Keine offenen Reservierungen')).toBeVisible();
  await more(); await btn(page, 'Statistik').click(); await expect(text(page, 'Davon abgeholt')).toBeVisible();

  // Kündigen und zurücknehmen
  await more(); await btn(page, 'Dein Abo').click(); await btn(page, 'Kostenlos').click(); await expect(btn(page, 'Zu Kostenlos wechseln')).toBeVisible();
  await btn(page, 'Plus').click(); await btn(page, 'Abo kündigen').click(); await btn(page, 'Jetzt kündigen').click();
  await expect(text(page, /Gekündigt\. Läuft noch bis zum/)).toBeVisible();
  await btn(page, 'Plus weiterlaufen lassen').click(); await btn(page, 'Abo behalten').click();
  await expect(text(page, /Verlängert sich am/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('Abo per Überweisung: bestellen, Bankdaten, zurückziehen, nach Geldeingang Rechnung', async ({ page }) => {
  const errors = watchErrors(page), shot = async (n: string) => { if (process.env.DIREKT_SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.DIREKT_SHOTS}/${n}.png` }); } };
  await page.addInitScript(() => {
    localStorage.setItem('bringmove.preview.shopprices', '1000,10000,2000,20000'); // erfundene Preise
    (globalThis as any).process = { env: { ADMIN_KEY: 'e2e-schluessel' }, argv: [] }; // Geldeingang wie in der Konsole bestätigen
  });
  await open(page, { paymode: 'direct' });
  const { shop } = await accounts(page);
  await approve(page, shop.id);
  const api = (m: string, u: string, b?: unknown, token?: string) => page.evaluate(async ([m, u, b, t]) => {
    const r = await (globalThis as any).BringMoveDemo.request(m, '/api' + u, t ? { Authorization: 'Bearer ' + t } : { 'x-admin-key': 'e2e-schluessel' }, b); if (r.status >= 300) throw new Error(`${m} ${u} ${r.status} ${JSON.stringify(r.body)}`); return r.body;
  }, [m, u, b, token] as const);
  await api('PUT', '/shop/mine', { name: 'Blumen Test', category: 'flowers', about: '', hours: { mo: [['09:00', '18:00']] }, delivery: true }, shop.token);
  const plan = async () => { await asShop(page, shop.token); await tab(page, 'Mein Laden').click(); await btn(page, 'Dein Abo').click(); };
  const order = async () => {
    await btn(page, 'Plus wählen').click();
    await expect(text(page, 'Zu überweisen')).toBeVisible(); await expect(text(page, /Danach endet es von selbst/)).toBeVisible();
    await shot('5-abo-bestellen');
    await btn(page, 'Zahlungspflichtig bestellen').click();
    await expect(text(page, 'Bitte überweisen')).toBeVisible();
  };
  await plan(); await order();
  await expect(text(page, 'DE89 3704 0044 0532 0130 00')).toBeVisible(); await expect(text(page, 'Beispiel Inhaber')).toBeVisible();
  await shot('6-abo-ueberweisen');
  await btn(page, 'Bestellung zurückziehen').click();
  await expect(page.getByText('Bitte überweisen').filter({ visible: true })).toHaveCount(0);
  // Noch einmal bestellen, Geld geht ein: Abo läuft, endet von selbst, Rechnung liegt bereit
  await order();
  const [o] = await api('GET', '/staff/shop-orders');
  await api('POST', `/staff/shop-orders/${o.id}/paid`, { confirm: true });
  await plan();
  await expect(text(page, /Es verlängert sich nicht von selbst/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abo kündigen' }).filter({ visible: true })).toHaveCount(0);
  await btn(page, /^Rechnung RE-/).click();
  await expect(text(page, 'Rechnungsbetrag')).toBeVisible(); await expect(text(page, /§ 19 UStG/)).toBeVisible(); await expect(text(page, 'Blumen Test')).toBeVisible();
  await shot('7-rechnung');
  expect(errors).toEqual([]);
});

test('Live-Zustand, Läden aus, Geschäftsseiten an: die Seite zeigt nur die Geschäfte', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bringmove.preview.shops', '0'));
  await open(page);
  const { kunde } = await accounts(page);
  await login(page, kunde.email);
  await btn(page, 'Läden in deiner Nähe').click();
  await expect(page.getByPlaceholder('Name, Branche oder Ort').filter({ visible: true })).toBeVisible(); await expect(text(page, 'Noch kein Geschäft gefunden')).toBeVisible();
});

test('Live-Zustand, Läden aus: kein Eintrag für Geschäfte', async ({ page }) => {
  await page.addInitScript(() => { for (const k of ['shops', 'local']) localStorage.setItem('bringmove.preview.' + k, '0'); });
  await open(page);
  const { kunde } = await accounts(page);
  await login(page, kunde.email);
  await expect(page.getByText('Was soll transportiert werden?').filter({ visible: true }).last()).toBeVisible();
  await expect(page.getByText(/^Shops|bald verfügbar/i).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Läden in deiner Nähe' })).toHaveCount(0);
});

test('Demo: Angaben zum Geschäft sind sofort frei, der Laden ist ohne Konsole zu finden', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { autoBusiness: true });
  const { kunde } = await accounts(page);
  await register(page, 'shop', { first: 'Lena', last: 'Laden', email: email('demoladen'), phone: '0151 77776666' });
  await verifyCustomer(page, '0151 77776666');
  await tab(page, 'Artikel').click(); await expect(text(page, 'Richte zuerst deinen Laden ein')).toBeVisible();
  await btn(page, 'Laden einrichten').click(); await btn(page, 'Los geht’s').click();
  await fill(page, 'Name des Ladens', 'Lenas Laden'); await btn(page, /^Kategorie/).click(); await btn(page, 'Blumen & Pflanzen').click(); await btn(page, /^Weiter$/).click();
  await fill(page, 'Straße und Hausnummer', 'Marktplatz 1'); await fill(page, 'PLZ', '64283'); await fill(page, 'Ort', 'Darmstadt');
  await fill(page, 'Telefon', '06151 112233'); await fill(page, 'E-Mail für Kundenanfragen', 'demoladen@e2e.test'); await btn(page, /^Weiter$/).click();
  await btn(page, /^Weiter$/).click();
  await btn(page, /^Rechtsform/).click(); await btn(page, 'Einzelunternehmen').click();
  await fill(page, 'Vertretungsberechtigte Person', 'Lena Laden (Inhaberin)');
  await page.getByRole('checkbox', { name: /Kleinunternehmer/ }).filter({ visible: true }).click();
  await fill(page, 'Widerrufsbelehrung', 'Widerrufsrecht: Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.'); await btn(page, /^Weiter$/).click();
  await page.getByRole('checkbox', { name: /Ich verkaufe gewerblich/ }).filter({ visible: true }).click();
  await btn(page, 'Zur Prüfung senden').click();
  await expect(text(page, 'Dein Laden ist sichtbar')).toBeVisible();
  await btn(page, 'Zu meinem Laden').click();
  await expect(text(page, /prüft noch deine Angaben/)).toHaveCount(0);
  await expect(btn(page, 'Laden ansehen')).toBeVisible();
  // Später ändern geht weiter über das einzelne Formular
  await tab(page, 'Mein Laden').click(); await btn(page, /^Adresse und Impressum/).click(); await btn(page, 'Angaben ändern').click();
  await fill(page, 'Telefon', '06151 445566'); await page.getByRole('checkbox', { name: /Ich verkaufe gewerblich/ }).filter({ visible: true }).click(); await btn(page, 'Zur Prüfung senden').click();
  await expect(page.getByText('Freigegeben', { exact: true }).filter({ visible: true })).toBeVisible(); await expect(text(page, /445566/)).toBeVisible();

  await as(page, kunde.token);
  await btn(page, 'Laden Lenas Laden').click();
  await expect(text(page, 'Lenas Laden')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Kundenkonto: kein „Mein Laden“ im Profil, neuer Laden nur mit eigenem Konto, alter Laden bleibt erreichbar', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const { kunde } = await accounts(page);
  await login(page, kunde.email);
  await account(page);
  await expect(btn(page, 'Läden aus der Region')).toBeVisible(); await expect(page.getByRole('button', { name: 'Mein Laden' })).toHaveCount(0);
  await btn(page, 'Läden aus der Region').click(); await btn(page, /Du hast ein Geschäft/).click();
  await expect(text(page, 'Eigenes Konto für dein Geschäft')).toBeVisible(); await expect(btn(page, /Code eingeben/)).toBeVisible();
  await btn(page, 'Abmelden und Geschäft registrieren').click();
  await expect(page.getByRole('radio', { name: 'Als Geschäft' }).filter({ visible: true }).last()).toHaveAttribute('aria-checked', 'true');

  // Laden aus der Zeit vor dem eigenen Zugang
  await page.evaluate(([id]) => (globalThis as any).__BM_DB.run(`INSERT INTO shops (id, owner_id, name, category, description, street, zip, city, hours, delivery, status, created_at, updated_at) VALUES ('sh_alt', ?, 'Alter Laden', 'other', '', 'Testweg 1', '64283', 'Darmstadt', '{}', 0, 'active', 1, 1)`, [id]), [kunde.id]);
  await page.evaluate(t => (globalThis as any).BringMoveDemo.request('GET', '/api/notifications', { Authorization: 'Bearer ' + t }), kunde.token);
  await as(page, kunde.token); await btn(page, /Mein Laden/).click();
  await expect(page.getByLabel('Name des Ladens').filter({ visible: true }).last()).toHaveValue('Alter Laden');
  expect(errors).toEqual([]);
});
