import { test, expect } from '@playwright/test';
import { open, register, verifyCustomer, email, watchErrors, btn, fill, tap } from './helpers';

// Support-Assistent ohne KI: Thema antippen oder schreiben, „Hilft mir nicht“ zweimal → Übergabe an einen Mitarbeiter im Support-Chat
test('Support-Assistent: Antworten, Freitext, Übergabe an einen Mitarbeiter', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Ada', last: 'Assist', email: email('assist') });
  await verifyCustomer(page);
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await tap(page, 'Hilfe & Support');
  await btn(page, 'Kontakt aufnehmen').click();
  await btn(page, /^Support-Assistent/).click();
  await expect(page.getByText('Hallo Ada! Ich bin der BringMove-Assistent.').filter({ visible: true })).toBeVisible();

  // Thema antippen: noch kein Auftrag
  await btn(page, 'Wo ist mein Kurier?').click();
  await expect(page.getByText('Du hast gerade keinen laufenden Auftrag.').filter({ visible: true })).toBeVisible();
  await btn(page, 'Hilft mir nicht').click();

  // Freitext ohne KI: Stichwort → Thema
  await fill(page, 'Dein Anliegen', 'Was kostet das?');
  await btn(page, 'Senden').click();
  await expect(page.getByText(/Servicegebühr – alles in einer Zahlung/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Testzahlung/).filter({ visible: true }).first()).toBeVisible();

  // Zweites „Hilft mir nicht“ → Übergabe an einen Mitarbeiter
  await btn(page, 'Hilft mir nicht').click();
  await expect(page.getByText('An einen Mitarbeiter übergeben').filter({ visible: true })).toBeVisible();
  await fill(page, 'Was ist passiert?', 'Ich verstehe die Gebühr nicht.');
  await btn(page, 'An Mitarbeiter übergeben').click();

  // Support-Chat: eigene Nachricht mit Thema + Hinweis, dass das Team übernimmt
  await expect(page.getByText(/Thema: Bezahlung & Gebühren/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Nachricht: Ich verstehe die Gebühr nicht\./).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/Ein Mitarbeiter antwortet dir hier im Chat/).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Support-Assistent: Schaden geht sofort an einen Mitarbeiter', async ({ page }) => {
  await open(page);
  await register(page, 'customer', { first: 'Ben', last: 'Bruch', email: email('bruch') });
  await verifyCustomer(page);
  await page.getByRole('tab', { name: 'Profil' }).filter({ visible: true }).last().click();
  await tap(page, 'Hilfe & Support');
  await btn(page, 'Kontakt aufnehmen').click();
  await btn(page, /^Support-Assistent/).click();
  await fill(page, 'Dein Anliegen', 'Mein Tisch ist kaputt angekommen');
  await btn(page, 'Senden').click();
  await expect(page.getByText(/klärt bei uns immer ein Mitarbeiter persönlich/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('An einen Mitarbeiter übergeben').filter({ visible: true })).toBeVisible();
});

test('Support-Chat: Assistent antwortet sofort, auf Wunsch übernimmt ein Mitarbeiter', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Cleo', last: 'Chat', email: email('chat') });
  await verifyCustomer(page);
  await page.getByRole('tab', { name: /^Nachrichten/ }).filter({ visible: true }).last().click();
  await tap(page, 'BringMove Support');
  const see = (t: string | RegExp) => expect(page.getByText(t).filter({ visible: true }).last()).toBeVisible();
  const write = async (t: string) => { await page.getByPlaceholder('Nachricht schreiben …').filter({ visible: true }).fill(t); await page.keyboard.press('Enter'); };

  await write('Ich bekomme keine Angebote');
  await see('BringMove-Assistent'); await see(/legen ihren Preis selbst fest/);
  await expect(btn(page, 'Meine Aufträge')).toBeVisible(); // führt zur passenden Seite
  await btn(page, 'Bezahlung & Gebühren').click(); // Thema antippen statt schreiben
  await see(/Testzahlung/);
  await page.screenshot({ path: 'test-results/support-chat.png' });

  await btn(page, 'Mit einem Mitarbeiter sprechen').click();
  await see(/Ein Mitarbeiter antwortet dir hier im Chat/); await see(/Unser Team hat deine Nachricht/);
  await expect(btn(page, 'Mit einem Mitarbeiter sprechen')).toHaveCount(0);
  const answers = await page.getByText('BringMove-Assistent').filter({ visible: true }).count();
  await write('Es geht um mein Sofa'); await see('Es geht um mein Sofa');
  await expect(page.getByText('BringMove-Assistent').filter({ visible: true })).toHaveCount(answers); // Assistent schweigt jetzt
  expect(errors).toEqual([]);
});
