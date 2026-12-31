/* KI-Assistent auf der Startseite (customer/ki.tsx): fragt nach, bis die Anfrage fertig ist. Die Antwort von Mistral ist nachgestellt, es geht nichts ins Internet. */
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { du, measureIn, routeIn, withAiLater } from '../../../app/src/lib/kichat';
import { hear, newTalk, type Env } from '../../../app/src/lib/gespraech';
import { btn, back, email, open, register, verifyCustomer, watchErrors } from './helpers';

const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();
const iso = (n: number) => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function mistral(page: Page, answer: object | null) {
  const sent: string[] = []; await page.addInitScript(() => localStorage.setItem('bringmove.preview.ki', '1'));
  await page.route('https://api.eu.mistral.ai/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent.push(r.request().postData() ?? '');
    return answer ? r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ usage: { prompt_tokens: 500, completion_tokens: 50 }, choices: [{ message: { content: JSON.stringify(answer) } }] }) }) : r.fulfill({ status: 500, headers: cors, body: '{}' }); });
  return sent;
}
const shot = async (page: Page, name: string) => { if (process.env.KI_BILDER) { await page.waitForTimeout(name === 'start' ? 3500 : 700); await page.screenshot({ path: `${process.env.KI_BILDER}/${name}.png` }); } };
const wish = (page: Page) => page.getByLabel('Was brauchst du?', { exact: true }).filter({ visible: true }).last(), field = (page: Page) => page.getByLabel('Deine Antwort').filter({ visible: true }).last();
const write = async (page: Page, t: string) => { await field(page).fill(t); await btn(page, 'Senden').click(); };
const start = async (page: Page, first: string) => { await open(page); await register(page, 'customer', { first, last: 'Beispiel', email: email('kichat') }); await verifyCustomer(page); await btn(page, 'KI-Assistent einschalten').click(); await btn(page, 'KI-Hilfe einschalten').click(); await expect(seen(page, 'Die KI-Hilfe ist an')).toBeVisible(); await back(page); await expect(wish(page)).toBeVisible(); };

test('Verstehen: Maße und Orte aus dem Satz', () => {
  for (const [s, want] of [['Die ist 2 Meter', '2 Meter'], ['zwei Meter lang', 'zwei Meter lang'], ['etwa 1,80 m breit', '1,80 m breit'], ['200 x 90 cm', '200 x 90 cm'], ['ein Sofa', null], ['64283 Darmstadt', null], ['2 Helfer', null], ['um 14 Uhr', null]] as const) expect.soft(measureIn(s), s).toBe(want);
  expect(routeIn("Ja, von Köln braucht mein Vater 'ne Couch bis nach Darmstadt geliefert. Die ist 2 Meter.")).toEqual({ from: 'Köln', to: 'Darmstadt' });
  expect(routeIn('Mein Sofa von Frankfurt am Main nach Bad')).toMatchObject({ from: 'Frankfurt am Main' }); expect(routeIn('Ein Tisch aus Holz am Samstag')).toEqual({ from: undefined, to: undefined });
});
test('Alle festen Texte klingen mit „du“ richtig', () => {
  const src = ['gespraech', 'wegweiser'].map(f => readFileSync(new URL(`../../../app/src/lib/${f}.ts`, import.meta.url), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const said = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map(m => m[1] ?? m[2]).filter(t => /\b(Sie|Ihre?[nrm]?|Ihnen)\b/.test(t)); expect(said.length).toBeGreaterThan(35);
  for (const t of said) expect.soft(du(t).replace('Sie bekommt den Abholcode', ''), t).not.toMatch(/\b(Sie|Ihre?[nrm]?|Ihnen)\b/);
  expect(du('Bitte sagen Sie Ja oder Nein.')).toBe('Bitte sag Ja oder Nein.'); expect(du('Eine Anfrage kostet nichts. Die Kuriere nennen Ihnen ihren Preis. Sie sehen ihn, bevor Sie zusagen.')).toBe('Eine Anfrage kostet nichts. Die Kuriere nennen dir ihren Preis. Du siehst ihn, bevor du zusagst.');
  expect(du('Ihre Nachrichten finden Sie hier.')).toBe('Deine Nachrichten findest du hier.');
});
test('Spätere Antwort: Die KI hilft nur bei der gestellten Frage', () => {
  const env: Env = { home: null, days: [iso(0), iso(1)], slots: () => ['14:00–16:00'], place: () => undefined }, t = newTalk(); t.d = { title: 'Sofa', titleOk: true, pickup: {}, drop: {} };
  const miss = hear(t, 'na ja so wie halt üblich', env); expect(miss.talk.misses).toBe(1);
  expect(withAiLater(t, miss, { size: 'L', helpers: 2 }, env).talk.d).toEqual({ ...t.d, size: 'L' }); expect(withAiLater(t, miss, { helpers: 2 }, env)).toBe(miss);
});
test('Gespräch bis zur Übersicht: fragt nach, Privates bleibt hier, abgeschickt wird erst mit dem Knopf', async ({ page }) => {
  const errors = watchErrors(page), sent = await mistral(page, { title: 'Couch', size: 'L', assembly: 'none', helpers: 1, day: iso(1), slot: '14:00–16:00' });
  await page.addInitScript(() => { (window as any).webkitSpeechRecognition = undefined; (window as any).SpeechRecognition = class { onresult: any; onend: any; start() { setTimeout(() => this.onresult?.({ results: [[{ transcript: 'bis nach Darmstadt geliefert. Die ist 2 Meter' }]] }), 200); } stop() { this.onend?.(); } abort() { } }; });
  await start(page, 'Wilma'); await expect(page.getByLabel('Was soll transportiert werden?').filter({ visible: true }).last()).toBeVisible();
  await wish(page).fill('Mein Vater braucht eine Couch von Griesheim'); await btn(page, 'Sprechen').click(); await expect(wish(page)).toHaveValue(/2 Meter$/); await shot(page, 'start'); await btn(page, 'Fertig gesprochen').click(); expect(sent.length).toBe(0);
  await btn(page, 'KI-Assistent fragen').click(); await expect(seen(page, 'Alles klar, von Griesheim nach Darmstadt.')).toBeVisible(); await expect(seen(page, /^2 Meter schreibe ich dem Kurier/)).toBeVisible(); await expect(seen(page, 'Es geht um: Couch. Stimmt das?')).toBeVisible(); expect(sent.length).toBe(1); expect(page.url()).not.toContain('Couch');
  await btn(page, 'Ja').click(); await expect(seen(page, /^Wo genau in Griesheim soll es abgeholt werden/)).toBeVisible(); await shot(page, 'chat-1');
  await write(page, 'Pfützenstraße 5, 64347'); await expect(seen(page, /Pfützenstraße 5, 64347 Griesheim. Stimmt das/)).toBeVisible(); await btn(page, 'Ja').click();
  await write(page, 'im zweiten Stock ohne Aufzug'); await write(page, 'Weber'); await btn(page, 'Keine Handynummer').click();
  await expect(seen(page, /^An welche Adresse in Darmstadt darf es gehen/)).toBeVisible(); await write(page, 'Rheinstraße 12, 64283'); await btn(page, 'Ja').click(); await btn(page, 'Erdgeschoss').click(); await shot(page, 'chat-2');
  await expect(seen(page, /^Ich fasse zusammen: Couch/)).toBeVisible(); expect(sent.length).toBe(1); await btn(page, 'Ja').click(); await btn(page, 'Übersicht öffnen').click();
  await expect(btn(page, 'Anfrage veröffentlichen')).toBeVisible(); await expect(seen(page, 'Maße laut Kunde: 2 Meter')).toBeVisible(); await expect(seen(page, /Pfützenstraße 5/)).toBeVisible(); await shot(page, 'uebersicht');
  await btn(page, 'Anfrage veröffentlichen').click(); await expect(page).toHaveURL(/requested/); expect(sent.length).toBe(1); expect(errors).toEqual([]);
});
test('Ort ohne Kuriere, Notfall, andere Wünsche und Ausfall der KI', async ({ page }) => {
  const sent = await mistral(page, null); await start(page, 'Willi');
  await wish(page).fill("Ja, von Köln braucht mein Vater 'ne Couch bis nach Darmstadt geliefert. Die ist 2 Meter."); await btn(page, 'KI-Assistent fragen').click();
  await expect(seen(page, /^In Köln ist BringMove noch nicht gestartet/)).toBeVisible(); await expect(seen(page, /^Es geht um: .*Couch/)).toBeVisible(); await shot(page, 'koeln'); expect(sent.length).toBe(1);
  await btn(page, 'Von vorn beginnen').click(); await write(page, 'Hilfe, ich bin gestürzt'); await expect(btn(page, '112 anrufen')).toBeVisible();
  await btn(page, 'Von vorn beginnen').click(); await write(page, 'Wo bleibt mein Kurier?'); await expect(btn(page, 'Meine Aufträge öffnen')).toBeVisible(); expect(sent.length).toBe(1);
});
