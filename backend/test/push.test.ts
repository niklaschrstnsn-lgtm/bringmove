import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.DB_PATH = ':memory:';
const { pushMessage, PUSH_CATEGORY } = await import('../src/messaging.ts');

test('Push: Foto des Gegenstands und Knöpfe je Benachrichtigungstyp', () => {
  const m = pushMessage('ExponentPushToken[x]', 'new_offer', 'Neues Angebot für Sessel', 'Jonas M. bietet 24,50 € an.', { image: 'https://bringmove.de/uploads/a.jpg', link: { screen: 'customer/offers', params: { id: 'o1', offer: 'f1' } } }) as any;
  assert.equal(m.categoryId, 'offer');
  assert.deepEqual(m.richContent, { image: 'https://bringmove.de/uploads/a.jpg' });
  assert.equal(m.mutableContent, true);
  assert.equal(m.data.type, 'new_offer'); assert.equal(m.data.link.params.offer, 'f1');
  assert.equal(m.sound, 'default'); assert.equal(m.channelId, 'default');
  // ohne Foto und ohne Knöpfe
  const plain = pushMessage('t', 'verified', 'Prüfung erfolgreich', 'Willkommen', { image: null }) as any;
  assert.equal(plain.categoryId, undefined); assert.equal(plain.richContent, undefined); assert.equal(plain.mutableContent, undefined);
  // nur echte Adressen als Bild
  assert.equal((pushMessage('t', 'message', 'A', 'B', { image: 'javascript:x' }) as any).richContent, undefined);
  assert.deepEqual(Object.keys(PUSH_CATEGORY).sort(), ['at_dropoff', 'delay', 'direct_booking', 'message', 'new_offer', 'new_request']);
});
