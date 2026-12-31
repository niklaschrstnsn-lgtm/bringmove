/* Anzeige aus Foto: eigene Zustimmung beim ersten Mal, Vorschlag füllt nur leere Felder, Preis kommt nicht von der KI, Zurücknehmen im Profil. */
import { test, expect } from '@playwright/test';
import { back, btn, email, fill, open, register, sell, verifyCustomer, watchErrors, withPhoto } from './helpers';

const seen = (page: import('@playwright/test').Page, t: string) => page.getByText(t).filter({ visible: true }).last();
const shot = async (page: import('@playwright/test').Page, name: string) => { if (process.env.KI_BILDER) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.KI_BILDER}/${name}.png` }); } };

test('Anzeige aus Foto', async ({ page }) => {
  const errors = watchErrors(page), sent: string[] = [];
  await page.addInitScript(() => { localStorage.setItem('bringmove.preview.ki', '1'); localStorage.setItem('bringmove.preview.market', '1'); localStorage.setItem('bringmove.kiask', 'no'); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://api.eu.mistral.ai/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    sent.push(r.request().postData() ?? '');
    return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ usage: { prompt_tokens: 3000, completion_tokens: 80 },
      choices: [{ message: { content: JSON.stringify({ title: 'Graues Ecksofa', description: 'Ein graues Ecksofa mit Stoffbezug und hellen Kissen.', category: null }) } }] }) });
  });
  await open(page); await register(page, 'customer', { first: 'Fina', last: 'Beispiel', email: email('kifoto') }); await verifyCustomer(page);
  await page.getByRole('button', { name: 'Marktplatz' }).filter({ visible: true }).first().click(); await sell(page);
  await withPhoto(page, () => btn(page, 'Fotos hinzufügen').click()); await expect(seen(page, 'Titelbild')).toBeVisible();
  await fill(page, 'Beschreibung', 'Meine eigene Beschreibung');
  await btn(page, 'Anzeige aus dem Titelbild ausfüllen').click();
  await expect(seen(page, 'Fotografiere nur den Gegenstand.')).toBeVisible(); await shot(page, 'foto-zustimmung');
  await btn(page, 'Selbst schreiben').click(); expect(sent).toHaveLength(0);
  await btn(page, 'Anzeige aus dem Titelbild ausfüllen').click(); await btn(page, 'Fotos für die KI erlauben').click();
  await expect(seen(page, 'Von der KI vorgeschlagen, bitte prüf alles.')).toBeVisible();
  await expect(page.getByLabel('Titel', { exact: true }).filter({ visible: true })).toHaveValue('Graues Ecksofa');
  await expect(page.getByLabel('Beschreibung', { exact: true }).filter({ visible: true })).toHaveValue('Meine eigene Beschreibung');
  await shot(page, 'foto-vorschlag');
  expect(sent).toHaveLength(1); expect(sent[0]).toContain('data:image/'); expect(sent[0]).not.toContain('Fina');
  expect(errors).toEqual([]);
});

test('Foto im KI-Chat: Zustimmung, Gegenstand und Größe, danach geht das Gespräch weiter', async ({ page }) => {
  const errors = watchErrors(page), sent: string[] = [];
  await page.addInitScript(() => { localStorage.setItem('bringmove.preview.ki', '1'); localStorage.setItem('bringmove.kiask', 'no'); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://api.eu.mistral.ai/**', r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    sent.push(r.request().postData() ?? '');
    return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ usage: { prompt_tokens: 3000, completion_tokens: 30 }, choices: [{ message: { content: JSON.stringify({ title: 'Graues Sofa', size: 'L' }) } }] }) });
  });
  await open(page); await register(page, 'customer', { first: 'Franz', last: 'Beispiel', email: email('kichatfoto') }); await verifyCustomer(page);
  await btn(page, 'Menü öffnen').click(); await btn(page, 'KI-Assistent').click(); await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page);
  await btn(page, 'Menü öffnen').click(); await btn(page, 'KI-Assistent').click();
  await btn(page, 'Foto schicken').click();
  await expect(seen(page, 'Fotografiere nur den Gegenstand.')).toBeVisible();
  await btn(page, 'Fotos für die KI erlauben').click();
  await withPhoto(page, () => btn(page, 'Aus der Galerie').click());
  await expect(seen(page, 'Auf dem Foto sehe ich: Graues Sofa, groß, wie ein Sofa oder Schrank.')).toBeVisible();
  await expect(seen(page, 'Wo holen wir es ab?')).toBeVisible();
  await shot(page, 'foto-chat');
  expect(sent).toHaveLength(1); expect(sent[0]).toContain('data:image/jpeg;base64,');
  expect(errors).toEqual([]);
});
