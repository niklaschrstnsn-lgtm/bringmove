/* Regeln des Prototyps ohne Browser: gegenseitiges Matching, Preise nur aus der eigenen Preisregel, Abwägen vor dem Fahrer. */
import { expect, test } from '@playwright/test';
import { matchNeed, priceFor } from '../../../app/src/prototype/ai/network';
import { CAPABILITIES, capOf } from '../../../app/src/prototype/data/capabilities';
import { PROVIDERS, providerById } from '../../../app/src/prototype/data/providers';
import { LISTINGS } from '../../../app/src/prototype/data/listings';
import { needsFor, partLines, partTotal, type Project } from '../../../app/src/prototype/project';
import { MockBackend, matchOption } from '../../../app/src/prototype/adapter';
import { INTENTS } from '../../../app/src/prototype/ai/intents';
import { HANDOVER_DELIVER, HANDOVER_SELF } from '../../../app/src/prototype/ai/proposals';
import { CARD_NOT_STORED, RETENTION_MS, forStorage, isExpired, maskPrivate, stripHouseNumbers } from '../../../app/src/prototype/persist';
import { shareableSlots, wouldShare } from '../../../app/src/prototype/ai/llm';

const wardrobe = LISTINGS.find(l => l.id === 'l-wardrobe')!;
const input = { listingId: wardrobe.id, address: 'x', floor: 2, lift: false, day: 'Morgen', slot: '14–16 Uhr' as const, assemblySlot: '16–18 Uhr' as const, selfPickup: false, withAssembly: true };
const [transport, assembly] = needsFor(input, wardrobe, 'Innenstadt');
const run = (n: typeof transport) => matchNeed(n, PROVIDERS, capOf, () => 0);

test('Transport: nur passende Fahrer, höchstens drei in der ersten Runde', () => {
  const r = run(transport);
  expect(r.invited.length).toBeLessThanOrEqual(3);
  expect(r.invited.length).toBeGreaterThan(0);
  for (const c of [...r.invited, ...r.waiting]) expect(providerById(c.providerId)!.kind).toBe('driver');
  // Rad- und Kurierfahrer ohne Möbeltransport werden mit Grund aussortiert
  const murat = r.excluded.find(x => x.providerId === 'drv-murat');
  expect(murat?.reason).toBeTruthy();
});

test('Tageslimit des Anbieters wird eingehalten', () => {
  const kemal = run(transport).excluded.find(x => x.providerId === 'drv-kemal');
  expect(kemal?.reason).toMatch(/limit|Einladungen/i);
});

test('Preis kommt aus der eigenen Preisregel, nie aus einem Budget', () => {
  for (const c of [...run(transport).invited, ...run(assembly).invited]) {
    const cap = CAPABILITIES.find(x => x.providerId === c.providerId)!;
    const need = providerById(c.providerId)!.kind === 'driver' ? transport : assembly;
    expect(c.price).toBe(priceFor(cap, providerById(c.providerId)!, need).price);
  }
});

test('Montage nur mit Gewerbe- und Haftpflichtnachweis', () => {
  const r = run(assembly);
  expect(r.invited.every(c => capOf(c.providerId)!.proofs.trade)).toBe(true);
  expect(r.excluded.find(x => x.providerId === 'svc-ali')?.reason).toMatch(/Gewerbe|Nachweis/);
});

test('Blumen: Selbstabholung wird vor der Adresse gefragt und spart Fahrer und Adresse', () => {
  const flowers = INTENTS.find(i => i.id === 'flowers')!;
  const slots = { qty: '20', color: 'rot', flower: 'rosen', recipient: 'mutter', budget: '40' };
  expect(MockBackend.missing(flowers, slots)[0].key).toBe('handover');
  const self = { ...slots, handover: HANDOVER_SELF };
  expect(MockBackend.missing(flowers, self).map(q => q.key)).not.toContain('address');
  const fp = MockBackend.flowers({ ...self, slot: '16–18 Uhr' });
  expect(fp.bundles.length).toBeGreaterThan(0);
  expect(fp.bundles.every(b => !b.driverId && !b.lines.some(l => l.label === 'Servicepauschale'))).toBe(true);
});

test('Freie Antworten werden der richtigen Auswahl zugeordnet', () => {
  const opts = [HANDOVER_DELIVER, HANDOVER_SELF];
  expect(matchOption('ich hol sie selber ab', opts)).toBe(HANDOVER_SELF);
  expect(matchOption('lass sie lieber von einem Fahrer liefern', opts)).toBe(HANDOVER_DELIVER);
  expect(matchOption('keine Ahnung', opts)).toBeNull();
});

test('Montage: Gebühr als eigene Zeile „noch nicht festgelegt“, ohne Betrag und nicht im Gesamtpreis', () => {
  const pr = { id: 'pj', title: 't', createdAt: 0, listingId: wardrobe.id, address: 'x', toDistrict: 'Innenstadt', floor: 2, lift: false, day: 'Morgen', selfPickup: false, withAssembly: true,
    parts: [{ id: 'a', kind: 'assembly', title: 'Aufbau', invites: [], offers: [{ id: 'o', providerId: 'svc-becker', price: 105, note: '', at: 0 }], chosen: 'o' }] } as unknown as Project;
  const lines = partLines(pr, pr.parts[0]);
  expect(lines.map(l => l.open ?? l.amount)).toEqual([105, 'noch nicht festgelegt']);
  expect(lines.some(l => /12/.test(`${l.label} ${l.note ?? ''}`))).toBe(false);
  expect(partTotal(pr, pr.parts[0])).toBe(105);
});

test('Speicherfrist: Demo-Daten verfallen nach 7 Tagen, alte Daten ohne Datum sofort', () => {
  const now = Date.UTC(2026, 11, 16);
  expect(isExpired(now - RETENTION_MS + 1000, now)).toBe(false);
  expect(isExpired(now - RETENTION_MS - 1000, now)).toBe(true);
  expect(isExpired(undefined, now)).toBe(true);
});

test('Gespeichert wird ohne Hausnummer und ohne Grußkartentext', () => {
  const st = forStorage({ orders: [{ address: 'Lindenweg 8, 64285 Darmstadt', card: 'Alles Liebe, Mama!', details: ['Abholung: Am Markt 3b, 64283 Darmstadt'] }], projects: [{ address: 'Heinrichstraße 12, 64283 Darmstadt' }] });
  expect(st.orders[0]).toEqual({ address: 'Lindenweg, 64285 Darmstadt', card: CARD_NOT_STORED, details: ['Abholung: Am Markt, 64283 Darmstadt'] });
  expect(st.projects[0].address).toBe('Heinrichstraße, 64283 Darmstadt');
  expect(stripHouseNumbers('Projekt: Kleiderschrank, 3 Türen')).toBe('Projekt: Kleiderschrank, 3 Türen');
});

test('An Claude: keine Adressen, keine Grußkarte, Adress- und Freitextantworten bleiben lokal', () => {
  const flowers = INTENTS.find(i => i.id === 'flowers')!;
  expect(maskPrivate('schick sie an Lindenweg 8, 64285 Darmstadt bitte')).toBe('schick sie an [Adresse] bitte');
  const slots = shareableSlots({ address: 'Lindenweg 8, 64285 Darmstadt', card: 'Alles Liebe', qty: '20' }, flowers);
  expect(slots).toEqual({ address: '[angegeben]', card: '[angegeben]', qty: '20' });
  expect(wouldShare(flowers.questions.find(q => q.key === 'card'))).toBe(false);
  expect(wouldShare(flowers.questions.find(q => q.kind === 'address'))).toBe(false);
  expect(wouldShare(flowers.questions.find(q => q.kind === 'choice'))).toBe(true);
});

test('KI-Nachrichten: Standard-Rückfragen ohne Zusagen, Preise, Zahlungen oder Kontaktdaten; Buchen nie vorab erlaubt', async () => {
  const { TEMPLATES, NEVER_AUTO, templateIsSafe, contactFindings, replyFor } = await import('../../../app/src/prototype/ai/messages');
  expect(TEMPLATES.length).toBeGreaterThanOrEqual(2);
  for (const t of TEMPLATES) expect(templateIsSafe(t), t.id).toBe(true);
  expect(TEMPLATES.some(t => /buch/i.test(t.id + t.label))).toBe(false);
  expect(NEVER_AUTO[0]).toContain('Buchen');
  expect(contactFindings('Ruf mich an: 0151 2345678')).toContain('Telefonnummer');
  expect(replyFor('seller', 'Meine Nummer 0151 2345678')).toContain('BringMove');
});

test('Speichern: Hausnummern fallen auch aus deinen eigenen Nachrichten weg, fremde Nachrichten bleiben', async () => {
  const { stripMessage } = await import('../../../app/src/prototype/persist');
  const st = forStorage({ orders: [{ address: 'Lindenweg 8, 64285 Darmstadt', details: [], chat: [
    { text: 'Hol es bitte im Lindenweg 8 ab, danke!', mine: true },
    { text: 'Bin gleich da, Hausnummer 8 habe ich.' },
  ] }], projects: [] });
  expect(st.orders[0].chat![0].text).toBe('Hol es bitte im Lindenweg ab, danke!');
  expect(st.orders[0].chat![1].text).toBe('Bin gleich da, Hausnummer 8 habe ich.');
  expect(stripMessage('Am Markt 3b, 64283 Darmstadt')).toBe('Am Markt, 64283 Darmstadt');
  expect(stripMessage('Wann bist du ungefähr da? Danke!')).toBe('Wann bist du ungefähr da? Danke!');
});
