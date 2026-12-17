/* Phase 4a ohne Browser: Vermittlungsrunden, Frist, Neuprüfung, Tageslimit, keine Doppel-Einladungen, B1 (Teil weglassen)
 * und die Datenschutzversprechen der Zustimmung („Anbieter sehen … / sehen nicht …“). Reine Funktionen aus rounds.ts. */
import { expect, test } from '@playwright/test';
import { MAX_ROUNDS, ROUND_MINUTES, WAVE, excludedSummary, matchNeed } from '../../../app/src/prototype/ai/network';
import { capOf, type Capability } from '../../../app/src/prototype/data/capabilities';
import { PROVIDERS } from '../../../app/src/prototype/data/providers';
import { LISTINGS } from '../../../app/src/prototype/data/listings';
import {
  NOT_SHARED_INFO, SHARED_INFO, activeParts, capWith, needsDecision, needsFor, partLines, platformRevenue, projectTotal, providerView, readyToBook,
  type Part, type Project,
} from '../../../app/src/prototype/project';
import { answerPart, progressPart, searchAgain, sentCounter, simDay, skipPart, startPart, type InviteLogEntry, type RoundEnv } from '../../../app/src/prototype/rounds';

const MIN = 60_000;
const T0 = new Date(2026, 11, 17, 10, 0).getTime();
const wardrobe = LISTINGS.find(l => l.id === 'l-wardrobe')!;
const ADDRESS = 'Musterweg 12, 64283 Darmstadt';
const input = { listingId: wardrobe.id, address: ADDRESS, floor: 2, lift: false, day: 'Morgen', slot: '14–16 Uhr' as const, assemblySlot: '16–18 Uhr' as const, selfPickup: false, withAssembly: true };
const [tNeed, aNeed] = needsFor(input, wardrobe, 'Innenstadt');

/** Umgebung wie im Store: Profile (mit Änderungen), Last, Einladungsprotokoll für das Tageslimit, Uhr */
function env(now: number, opts: { caps?: Record<string, Partial<Capability>>; log?: InviteLogEntry[]; load?: Record<string, number> } = {}): RoundEnv {
  return { providers: PROVIDERS, caps: opts.caps ? capWith(opts.caps) : capOf, load: id => opts.load?.[id] ?? 0, sentOn: sentCounter(opts.log ?? [], simDay(T0)), now };
}
const part = (kind: 'transport' | 'assembly'): Part => ({ id: kind === 'transport' ? 'pt-1' : 'pt-2', kind, title: kind, need: kind === 'transport' ? tNeed : aNeed, invites: [], offers: [] });
const ids = (pt: Part) => pt.invites.map(iv => iv.providerId);
let n = 0; const nid = () => `o${++n}`;
const offer = (pt: Part, id: string, now: number) => answerPart(pt, id, { price: 50, note: 'ok' }, now, true, nid);
const decline = (pt: Part, id: string, now: number) => answerPart(pt, id, { decline: 'Keine Zeit' }, now, true, nid);

test('Runde 1: höchstens drei Einladungen, nur wer alle Prüfungen besteht', () => {
  for (const k of ['transport', 'assembly'] as const) {
    const { part: pt } = startPart(part(k), env(T0), true);
    expect(pt.invites.length).toBeGreaterThan(0);
    expect(pt.invites.length).toBeLessThanOrEqual(WAVE);
    const excluded = new Set(pt.run!.excluded.map(x => x.providerId));
    for (const id of ids(pt)) expect(excluded.has(id)).toBe(false);
    expect(pt.invites.every(iv => iv.wave === 1 && iv.search === 1 && iv.due === T0 + ROUND_MINUTES * MIN)).toBe(true);
  }
});

test('Es wird nie aufgefüllt: nur ein passender Monteur → genau eine Einladung', () => {
  const caps = { 'svc-kraus': { prefs: { ...capOf('svc-kraus')!.prefs, paused: true } }, 'svc-yilmaz': { prefs: { ...capOf('svc-yilmaz')!.prefs, paused: true } }, 'svc-hoffmann': { prefs: { ...capOf('svc-hoffmann')!.prefs, paused: true } } };
  const { part: pt } = startPart(part('assembly'), env(T0, { caps }), true);
  expect(ids(pt)).toEqual(['svc-becker']);
  // ali (ohne Nachweis) und die pausierten werden nicht eingeladen, nur um drei zu erreichen
  expect(ids(pt)).not.toContain('svc-ali');
});

test('Ohne Zustimmung wird niemand eingeladen – weder beim Start noch bei „Erneut suchen“', () => {
  expect(startPart(part('transport'), env(T0), false).part.invites).toHaveLength(0);
  const { part: pt } = startPart(part('transport'), env(T0), true);
  const again = searchAgain(pt, 'Übermorgen', '16–18 Uhr', env(T0 + MIN), false);
  expect(again.part).toBe(pt);
  expect(again.invited).toHaveLength(0);
});

test('Runde 2 erst nach 30 Minuten, wenn noch Antworten fehlen', () => {
  let { part: pt } = startPart(part('assembly'), env(T0), true);
  pt = offer(pt, 'svc-becker', T0 + MIN);
  expect(progressPart(pt, env(T0 + 29 * MIN)).part.wave).toBe(1);
  const r = progressPart(pt, env(T0 + 30 * MIN));
  expect(r.part.wave).toBe(2);
  expect(r.invited).toEqual(['svc-hoffmann']);
  expect(r.part.log!.some(e => /30 Minuten abgelaufen/.test(e.text))).toBe(true);
});

test('Runde 2 sofort, wenn alle geantwortet haben und weniger als zwei Angebote da sind', () => {
  let { part: pt } = startPart(part('assembly'), env(T0), true);
  pt = offer(pt, 'svc-becker', T0 + MIN);
  pt = decline(pt, 'svc-kraus', T0 + MIN);
  pt = decline(pt, 'svc-yilmaz', T0 + 2 * MIN);
  const r = progressPart(pt, env(T0 + 2 * MIN));
  expect(r.part.wave).toBe(2);
  expect(r.part.log!.some(e => /alle Eingeladenen haben geantwortet/.test(e.text))).toBe(true);
});

test('Keine Runde 2 bei zwei Angeboten', () => {
  let { part: pt } = startPart(part('assembly'), env(T0), true);
  pt = offer(pt, 'svc-becker', T0 + MIN);
  pt = offer(pt, 'svc-kraus', T0 + MIN);
  const r = progressPart(pt, env(T0 + 60 * MIN));
  expect(r.part).toBe(pt);
  expect(r.part.wave).toBe(1);
});

test('Neuprüfung vor Runde 2: Pause, Kapazität und Tageslimit greifen, Grund steht im Team-Protokoll', () => {
  const { part: pt } = startPart(part('assembly'), env(T0), true);
  for (const [why, e, group] of [
    ['Pause', env(T0 + 30 * MIN, { caps: { 'svc-hoffmann': { prefs: { ...capOf('svc-hoffmann')!.prefs, paused: true } } } }), /pausiert/],
    ['Kapazität', env(T0 + 30 * MIN, { load: { 'svc-hoffmann': 9 } }), /Kapazität/],
    ['Tageslimit', env(T0 + 30 * MIN, { log: Array.from({ length: 5 }, () => ({ providerId: 'svc-hoffmann', day: simDay(T0), projectId: 'x', partId: 'y' })) }), /Tageslimit/],
  ] as const) {
    const r = progressPart(pt, e);
    expect(r.invited, why).toEqual([]);
    const x = r.part.run!.excluded.find(z => z.providerId === 'svc-hoffmann');
    expect(x?.reason, why).toMatch(group);
    expect(x?.group, why).toBe('unavailable');
    expect(r.part.log!.some(l => l.text.startsWith('✗ Hoffmann')), why).toBe(true);
  }
});

test('Tageslimit zählt auch Einladungen der zweiten Runde und gilt je Kalendertag', () => {
  const day = simDay(T0);
  const log: InviteLogEntry[] = [{ providerId: 'svc-hoffmann', day, projectId: 'a', partId: 'pt-2' }];
  const count = sentCounter(log, day);
  expect(count('svc-hoffmann', day)).toBe(1 + capOf('svc-hoffmann')!.sentToday);
  expect(count('svc-hoffmann', simDay(T0 + 24 * 60 * MIN))).toBe(0);
  // Kemal: Beispielwert 5 von 5 am ersten Demo-Tag → ausgeschlossen; am nächsten Tag wieder prüfbar
  const kemal = (now: number) => matchNeed(tNeed, PROVIDERS, id => { const c = capOf(id); return c && { ...c, sentToday: count(id, simDay(now)) }; }, () => 0).excluded.find(x => x.providerId === 'drv-kemal');
  expect(kemal(T0)?.reason).toMatch(/Tageslimit/);
  expect(kemal(T0 + 24 * 60 * MIN)?.reason ?? '').not.toMatch(/Tageslimit/);
});

test('Höchstens zwei Runden, danach entscheidet die Kundin (B1)', () => {
  let { part: pt } = startPart(part('transport'), env(T0), true);
  pt = progressPart(pt, env(T0 + 30 * MIN)).part;
  expect(pt.wave).toBe(2);
  pt = progressPart(pt, env(T0 + 61 * MIN)).part;
  expect(pt.wave).toBe(MAX_ROUNDS);
  expect(pt.exhausted).toBe(true);
  expect(needsDecision(pt)).toBe(true);
  const again = progressPart(pt, env(T0 + 200 * MIN));
  expect(again.part).toBe(pt); // keine dritte Runde
  expect(Math.max(...pt.invites.map(iv => iv.wave))).toBeLessThanOrEqual(MAX_ROUNDS);
});

test('Keine Doppel-Einladung: Runde 2, verspätete Antwort, erneute Suche und Tageswechsel', () => {
  let { part: pt } = startPart(part('transport'), env(T0), true);
  pt = progressPart(pt, env(T0 + 30 * MIN)).part;
  // verspätetes Angebot: geht ein, gekennzeichnet, erzeugt keine neue Einladung
  const before = pt.invites.length;
  pt = offer(pt, 'drv-weber', T0 + 45 * MIN);
  expect(pt.offers.find(o => o.providerId === 'drv-weber')?.late).toBe(true);
  expect(pt.invites.length).toBe(before);
  pt = progressPart(pt, env(T0 + 70 * MIN)).part;
  // erneute Suche am nächsten Tag mit anderem Zeitfenster
  const r = searchAgain(pt, 'Übermorgen', '16–18 Uhr', env(T0 + 24 * 60 * MIN), true);
  const all = ids(r.part);
  expect(new Set(all).size).toBe(all.length);
  for (const id of ids(pt)) expect(r.invited).not.toContain(id);
  expect(r.part.run!.excluded.filter(x => x.group === 'already').map(x => x.providerId).sort()).toEqual([...new Set(ids(pt))].sort());
  // die neue Suche schließt offene Einladungen der alten (anderer Termin)
  expect(r.part.invites.filter(iv => iv.search === 1).every(iv => iv.status !== 'invited')).toBe(true);
});

test('Antworten nur auf eine offene eigene Einladung', () => {
  const { part: pt } = startPart(part('assembly'), env(T0), true);
  expect(offer(pt, 'svc-ali', T0 + MIN)).toBe(pt); // nicht eingeladen
  const once = offer(pt, 'svc-becker', T0 + MIN);
  expect(offer(once, 'svc-becker', T0 + 2 * MIN)).toBe(once); // kein zweites Angebot
});

test('B1: weggelassener Teil erzeugt keinen Preisanteil, der Rest bleibt buchbar', () => {
  let { part: t } = startPart(part('transport'), env(T0), true);
  let { part: a } = startPart(part('assembly'), env(T0), true);
  t = offer(t, 'drv-sven', T0 + MIN); t = { ...t, chosen: t.offers[0].id };
  a = skipPart(a, T0 + 2 * MIN);
  expect(a.invites.every(iv => iv.status !== 'invited')).toBe(true);
  expect(offer(a, 'svc-becker', T0 + 3 * MIN)).toBe(a); // nach dem Weglassen keine Angebote mehr
  const pr: Project = { id: 'p', title: 'x', createdAt: T0, listingId: wardrobe.id, address: ADDRESS, toDistrict: 'Innenstadt', floor: 2, lift: false, day: 'Morgen', selfPickup: false, withAssembly: true,
    parts: [{ id: 'pt-0', kind: 'purchase', title: 'Kauf', invites: [], offers: [] }, t, a] };
  expect(partLines(pr, a)).toEqual([]);
  expect(platformRevenue(pr, a)).toBe(0);
  expect(readyToBook(pr)).toBe(true);
  expect(activeParts(pr).map(x => x.kind)).toEqual(['purchase', 'transport']);
  const withoutSkipped = projectTotal({ ...pr, parts: pr.parts.slice(0, 2) });
  expect(projectTotal(pr)).toBe(withoutSkipped);
  // ohne Wahl und ohne Weglassen ist nicht buchbar
  expect(readyToBook({ ...pr, parts: [pr.parts[0], t, { ...a, skipped: false }] })).toBe(false);
});

test('Kundin sieht nur eine anonyme Zusammenfassung der Nicht-Eingeladenen', () => {
  const { part: pt } = startPart(part('transport'), env(T0), true);
  const sum = excludedSummary(pt.run!.excluded);
  const text = JSON.stringify(sum);
  for (const p of PROVIDERS) expect(text).not.toContain(p.name);
  expect(text).not.toMatch(/Tageslimit|pausiert|Mindestbetrag|Kapazität/);
  expect(sum.reduce((s, x) => s + x.n, 0)).toBe(pt.run!.excluded.length);
});

test('Datenschutz: Anbieter sehen vor der Buchung nur, was die Zustimmung nennt', () => {
  const { part: t } = startPart(part('transport'), env(T0), true);
  const { part: a } = startPart(part('assembly'), env(T0), true);
  const pr: Project = { id: 'p', title: 'x', createdAt: T0, listingId: wardrobe.id, address: ADDRESS, toDistrict: 'Innenstadt', floor: 2, lift: false, day: 'Morgen', selfPickup: false, withAssembly: true,
    parts: [{ id: 'pt-0', kind: 'purchase', title: 'Kauf', invites: [], offers: [] }, t, a] };
  for (const pt of [t, a]) for (const iv of pt.invites) {
    const seen = JSON.stringify(providerView(pr, pt, iv)) + JSON.stringify(iv);
    // nicht geteilt: Straße, Hausnummer, Postleitzahl (Name, Telefon, E-Mail und Budget gibt es im Projekt gar nicht)
    expect(seen).not.toContain('Musterweg');
    expect(seen).not.toContain('64283');
    expect(seen).not.toMatch(/\b12\b,/);
    expect(seen).not.toMatch(/@|\+49|Budget/i);
    // geteilt: Artikel, Stadtteile, Tag und Zeitfenster, Stockwerk/Aufzug, beim Aufbau die Dauer
    const v = providerView(pr, pt, iv).text;
    expect(v).toContain(pt.need!.title);
    expect(v).toContain('Innenstadt');
    expect(v).toContain(pt.need!.day);
    expect(v).toContain(pt.need!.slot);
    if (pt.kind === 'transport') { expect(v).toContain(wardrobe.district); expect(v).toMatch(/2\. Stock ohne Aufzug/); }
    else expect(v).toMatch(/ca\. 2,5 Std\./);
  }
  expect(SHARED_INFO.length).toBeGreaterThan(0);
  expect(NOT_SHARED_INFO).toEqual(expect.arrayContaining(['deinen Namen', 'Straße, Hausnummer und Postleitzahl', 'dein Budget']));
});
