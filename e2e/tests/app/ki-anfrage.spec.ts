/* KI-Hilfe füllt die Anfrage aus (docs/VERSCHMELZEN.md Teil c). Die Antwort von Mistral ist hier nachgestellt, es geht nichts ins Internet. */
import { test, expect, type Page } from '@playwright/test';
import { withAi, hear, newTalk, stepOf, type Env } from '../../../app/src/lib/gespraech';
import { back, btn, email, open, register, verifyCustomer, watchErrors } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
const iso = (n: number) => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
/** answer null = Mistral antwortet mit einem Fehler */
async function mistral(page: Page, answer: object | null) {
  const sent: string[] = []; await page.addInitScript(() => { localStorage.setItem('bringmove.preview.ki', '1'); if (!localStorage.getItem('bringmove.kiask')) localStorage.setItem('bringmove.kiask', 'no'); });
  await page.route('https://api.eu.mistral.ai/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent.push(r.request().postData() ?? '');
    return answer ? r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ usage: { prompt_tokens: 500, completion_tokens: 50 }, choices: [{ message: { content: JSON.stringify(answer) } }] }) }) : r.fulfill({ status: 500, headers: cors, body: '' }); });
  return sent;
}
const shot = async (page: Page, name: string) => { if (process.env.KI_BILDER) { await page.waitForTimeout(3500); await page.screenshot({ path: `${process.env.KI_BILDER}/${name}.png` }); } };
const sentence = (page: Page) => page.getByLabel('Beschreib es in einem Satz').filter({ visible: true }).last();

test('Formular: erst Zustimmung, dann ausfüllen; Privates bleibt hier, eigene Eingaben bleiben stehen', async ({ page }) => {
  const errors = watchErrors(page), sent = await mistral(page, { title: 'Sofa', size: 'L', assembly: null, helpers: 1, day: iso(1), slot: '14:00–16:00' });
  await open(page); await register(page, 'customer', { first: 'Kira', last: 'Beispiel', email: email('kiform') }); await verifyCustomer(page);
  await btn(page, 'Transport selbst anfragen').click(); await expect(sentence(page)).toHaveCount(0);
  await btn(page, 'Mit KI-Hilfe ausfüllen').click(); await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page);
  expect(sent.length).toBe(0); await sentence(page).fill('Mein Sofa für Kira aus der Rheinstraße 12 soll morgen Nachmittag abgeholt werden, ein Helfer wäre gut');
  await btn(page, 'Ausfüllen lassen').click(); await expect(seen(page, /^Ausgefüllt: Sofa, Größe groß, 1 Helfer, morgen, 14:00–16:00 Uhr/)).toBeVisible();
  await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Sofa'); await shot(page, 'form');
  expect(sent.length).toBe(1); for (const s of ['Rheinstra', 'Kira']) expect(sent[0]).not.toContain(s);
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last().fill('Mein altes Ledersofa'); await btn(page, 'Ausfüllen lassen').click();
  await expect(seen(page, /^Ausgefüllt: Größe groß/)).toBeVisible(); await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Mein altes Ledersofa');
  await sentence(page).fill('Hilfe, ich bin gestürzt'); await btn(page, 'Ausfüllen lassen').click(); await expect(btn(page, '112 anrufen')).toBeVisible(); expect(sent.length).toBe(2); expect(errors).toEqual([]);
});
test('Ausfall der KI: Hinweis, Eingaben bleiben, das Formular geht normal weiter', async ({ page }) => {
  await mistral(page, null); await open(page); await register(page, 'customer', { first: 'Kai', last: 'Beispiel', email: email('kiweg') }); await verifyCustomer(page);
  await btn(page, 'Transport selbst anfragen').click(); await btn(page, 'Mit KI-Hilfe ausfüllen').click(); await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page);
  await page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last().fill('Kommode'); await sentence(page).fill('Eine Kommode abholen'); await btn(page, 'Ausfüllen lassen').click();
  await expect(seen(page, /gerade nicht verfügbar/)).toBeVisible(); await expect(page.getByLabel('Bezeichnung', { exact: true }).filter({ visible: true }).last()).toHaveValue('Kommode');
  await btn(page, 'Weiter').click(); await expect(seen(page, 'Wo holt der Kurier den Gegenstand ab?')).toBeVisible();
});
test('Sprechen: Vorschlag ergänzt nur, was fehlt und möglich ist, der Gegenstand wird bestätigt', () => {
  const days = [iso(0), iso(1)], env: Env = { home: null, days, slots: d => d === iso(1) ? ['14:00–16:00'] : [], place: () => undefined }, t = newTalk();
  const said = 'Mein Sofa soll morgen abgeholt werden', h = hear(t, said, env), x = withAi(t, h, { title: 'Couch', size: 'L', day: iso(1), slot: '14:00–16:00' }, env);
  expect(x.talk.d).toMatchObject({ title: h.talk.d.title, titleOk: false, size: 'L', day: iso(1), slot: '14:00–16:00' }); expect(stepOf(x.talk, env)).toBe('wasOk');
  let n = hear(x.talk, 'ja', env); expect(stepOf(n.talk, env)).toBe('montage');
  n = hear(x.talk, 'nein', env); expect(n.talk.d.size).toBeUndefined(); expect(stepOf(n.talk, env)).toBe('was');
  expect(withAi(t, h, { day: '2020-01-01', slot: '14:00–16:00' }, env).talk.d.day).toBeUndefined(); expect(withAi(t, h, { day: iso(0), slot: '14:00–16:00' }, env).talk.d.slot).toBeUndefined();
  const miss = hear(t, 'wie bitte ist das', env); expect(withAi(t, miss, { title: 'Pistole' }, env).talk.d.title).toBeUndefined(); expect(withAi(t, miss, { title: 'Sessel' }, env).talk.d.title).toBe('Sessel');
});
test('Einfach & groß: Hinweis auf die KI, ein Satz beantwortet mehrere Fragen', async ({ page }) => {
  const sent = await mistral(page, { title: 'Sofa', size: 'L', assembly: 'none', helpers: 2, day: iso(1), slot: '14:00–16:00' }); await page.addInitScript(() => { delete (window as any).SpeechRecognition; delete (window as any).webkitSpeechRecognition; });
  await open(page); await register(page, 'customer', { first: 'Hanna', last: 'Senior', email: email('kisenior') }, { easy: true }); await verifyCustomer(page);
  await btn(page, 'Sprache').click(); await btn(page, 'KI-Hilfe ansehen').click(); await expect(seen(page, /was Sie schreiben oder sagen/)).toBeVisible(); await shot(page, 'senior-text');
  await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page); await expect(seen(page, /Eine KI hilft, Ihren ersten Satz zu verstehen/)).toBeVisible();
  await btn(page, 'Gespräch beginnen').click(); await page.getByLabel('Oder hier schreiben').filter({ visible: true }).last().fill('Mein Sofa soll morgen Nachmittag abgeholt werden'); await btn(page, 'Antwort senden').click();
  await expect(seen(page, /^Ich habe mir gemerkt: .*zwischen 14 und 16 Uhr/)).toBeVisible(); await expect(page.getByRole('heading', { name: /Stimmt das/ }).filter({ visible: true }).last()).toBeVisible(); await shot(page, 'senior-frage'); expect(sent.length).toBe(1);
});
