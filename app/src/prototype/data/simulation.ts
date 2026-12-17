/*
 * Simuliertes Antwortverhalten der Beispiel-Anbieter im Automatikmodus („Beteiligte handeln automatisch“).
 * Frei erfunden und überall als „simuliert“ gekennzeichnet. Es macht sichtbar, dass Anbieter selbst entscheiden:
 * manche bieten an, manche sagen mit Grund ab, manche melden sich nicht oder erst nach Ablauf der Frist.
 * Preise simulierter Angebote kommen immer aus der eigenen Preisregel (ai/network.ts priceFor) – nie erfunden.
 * Wer hier fehlt, bietet an.
 */
export type SimReply = { kind: 'offer' } | { kind: 'late' } | { kind: 'silent' } | { kind: 'decline'; reason: string };

export const SIM_REPLY: Record<string, SimReply> = {
  'drv-weber': { kind: 'late' }, // antwortet erst nach Ablauf der 30 Minuten
  'drv-roth': { kind: 'decline', reason: 'Keine Zeit' },
  'svc-kraus': { kind: 'decline', reason: 'Preis passt nicht' },
  'svc-yilmaz': { kind: 'silent' }, // meldet sich nicht
};
export const simReply = (providerId: string): SimReply => SIM_REPLY[providerId] ?? { kind: 'offer' };
