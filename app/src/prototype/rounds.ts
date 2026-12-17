/*
 * Vermittlungsrunden (Phase 4a) – reine Funktionen ohne React, Speicher oder Netz, damit sie testbar sind und später
 * unverändert ins Backend wandern können (dort: Hintergrundaufgabe über jobs.ts statt Uhr-Knopf).
 *
 * Regeln (Entscheidung des Eigentümers, 17.12.2026):
 *  - Vor jeder Einladung ist die ausdrückliche Zustimmung der Kundin nötig (auch bei „Erneut suchen“).
 *  - Runde 1: höchstens 3 Anbieter, nur wer alle harten Prüfungen besteht – nie aufgefüllt.
 *  - Runde 2 nur bei weniger als 2 Angeboten: sofort, wenn alle Eingeladenen geantwortet haben, sonst nach 30 Minuten.
 *    Vor der zweiten Runde wird jeder Anbieter neu geprüft (Verfügbarkeit, Pause, Kapazität, Tageslimit),
 *    und jede Einladung zählt zum Tageslimit des simulierten Tages.
 *  - Höchstens 2 automatische Runden je Suche; danach entscheidet die Kundin (B1: erneut suchen, weglassen, später).
 *  - Niemand wird für denselben Teil zweimal eingeladen – auch nicht bei erneuter Suche, verspäteten Antworten oder Tageswechsel.
 *  - Verspätete Angebote (nach Ablauf der Frist) gehen ein und sind wählbar, solange nicht gebucht ist – gekennzeichnet.
 *  - Ein weggelassener Teil erzeugt weder Auftrag noch Vertrag noch Preisanteil.
 */
import { MAX_ROUNDS, MIN_OFFERS, ROUND_MINUTES, invitationText, matchNeed, type Need } from './ai/network';
import { capOf, type Capability } from './data/capabilities';
import { providerById, type Provider, type Slot } from './data/providers';
import type { Invite, Part, PartOffer } from './project';

const MIN = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');
/** Kalendertag (lokal) eines Zeitpunkts – Grundlage für das Tageslimit */
export const simDay = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/** Eintrag im Einladungsprotokoll (für Tageslimits; enthält keine Daten der Kundin) */
export type InviteLogEntry = { providerId: string; day: string; projectId: string; partId: string };

/** Umgebung einer Runde: Anbieter mit aktuellem Profil, Matching-Profile, laufende Aufträge, Tageszähler, (simulierte) Uhr */
export type RoundEnv = {
  providers: Provider[];
  caps: (id: string) => Capability | undefined;
  load: (id: string) => number;
  /** Einladungen eines Anbieters an einem Tag (Beispielwert + Einladungsprotokoll) */
  sentOn: (id: string, day: string) => number;
  now: number;
};

/** Tageszähler: am ersten Demo-Tag zählt der Beispielwert aus dem Profil mit, danach nur das Protokoll */
export const sentCounter = (log: InviteLogEntry[], firstDay: string) => (id: string, day: string) =>
  (day === firstDay ? capOf(id)?.sentToday ?? 0 : 0) + log.filter(e => e.providerId === id && e.day === day).length;

const capsAt = (env: RoundEnv) => {
  const day = simDay(env.now);
  return (id: string): Capability | undefined => { const c = env.caps(id); return c && { ...c, sentToday: env.sentOn(id, day) }; };
};
const names = (ids: string[]) => ids.map(id => providerById(id)?.name ?? id).join(', ');

/** Öffnet eine Runde: neu prüfen, schon Eingeladene ausschließen, höchstens 3 einladen. Gibt die neuen Einladungen zurück. */
export function openRound(pt: Part, need: Need, env: RoundEnv, search: number, wave: number): { part: Part; invited: string[] } {
  const already = new Set(pt.invites.map(iv => iv.providerId));
  const run = matchNeed(need, env.providers, capsAt(env), env.load, already);
  const day = simDay(env.now);
  const due = env.now + ROUND_MINUTES * MIN;
  const fresh: Invite[] = run.invited.map(c => ({
    providerId: c.providerId, wave, search, at: env.now, due, day, status: 'invited', cand: c,
    text: invitationText(providerById(c.providerId)!, need, c),
  }));
  const log = [
    ...(pt.log ?? []),
    { at: env.now, search, wave, text: fresh.length ? `Runde ${wave}: eingeladen ${names(fresh.map(i => i.providerId))}` : `Runde ${wave}: niemand weiteres besteht alle Prüfungen` },
    ...run.excluded.map(x => ({ at: env.now, search, wave, text: `✗ ${providerById(x.providerId)?.name ?? x.providerId}: ${x.reason}` })),
  ];
  const part: Part = {
    ...pt, need, run, search, wave, due, exhausted: false, later: false,
    invites: [...pt.invites, ...fresh], rounds: [...(pt.rounds ?? []), { search, wave, at: env.now, run }], log,
  };
  return { part, invited: fresh.map(i => i.providerId) };
}

/** Prüft, ob die nächste Runde fällig ist oder die Suche ohne Angebot endet. Ruft niemanden ein zweites Mal auf. */
export function progressPart(pt: Part, env: RoundEnv): { part: Part; invited: string[] } {
  const same = { part: pt, invited: [] as string[] };
  if (pt.kind === 'purchase' || pt.skipped || !pt.need || pt.exhausted || pt.offers.length >= MIN_OFFERS) return same;
  const open = pt.invites.filter(iv => iv.search === pt.search && iv.status === 'invited');
  const deadline = env.now >= (pt.due ?? Infinity);
  if (open.length && !deadline) return same;
  if ((pt.wave ?? 1) < MAX_ROUNDS) {
    const r = openRound(pt, pt.need, env, pt.search ?? 1, (pt.wave ?? 1) + 1);
    const why = open.length ? `${ROUND_MINUTES} Minuten abgelaufen` : 'alle Eingeladenen haben geantwortet';
    r.part.log = [...(pt.log ?? []), { at: env.now, search: pt.search ?? 1, wave: (pt.wave ?? 1) + 1, text: `Weniger als ${MIN_OFFERS} Angebote, ${why} → Runde ${(pt.wave ?? 1) + 1} mit erneuter Prüfung` }, ...(r.part.log ?? []).slice((pt.log ?? []).length)];
    // Niemand Neues und noch kein Angebot: weiter warten wäre sinnlos, wenn auch niemand mehr offen ist
    if (!r.invited.length && !pt.offers.length && !open.length) r.part.exhausted = true;
    if (!r.invited.length) r.part.due = env.now;
    return r;
  }
  if (pt.offers.length) return same; // ein Angebot ist da – die Kundin kann wählen
  return { part: { ...pt, exhausted: true, log: [...(pt.log ?? []), { at: env.now, search: pt.search ?? 1, wave: pt.wave ?? MAX_ROUNDS, text: `Nach ${MAX_ROUNDS} Runden kein Angebot – die Kundin entscheidet (erneut suchen, weglassen, später)` }] }, invited: [] };
}

/** Antwort eines Anbieters: nur auf eine offene eigene Einladung, nicht nach dem Weglassen und nicht nach der Buchung */
export function answerPart(pt: Part, providerId: string, ans: { price: number; note: string } | { decline: string }, now: number, simulated: boolean, newId: () => string): Part {
  if (pt.skipped) return pt;
  const iv = pt.invites.find(x => x.providerId === providerId && x.status === 'invited');
  if (!iv) return pt;
  const late = now > iv.due;
  const invites = pt.invites.map(x => x !== iv ? x : { ...x, status: 'decline' in ans ? 'declined' as const : 'offered' as const, reason: 'decline' in ans ? ans.decline : undefined, late });
  if ('decline' in ans) return { ...pt, invites };
  const offer: PartOffer = { id: newId(), providerId, price: ans.price, note: ans.note, at: now, simulated, late };
  const log = [...(pt.log ?? []), ...(late ? [{ at: now, search: iv.search, wave: iv.wave, text: `Verspätetes Angebot von ${providerById(providerId)?.name ?? providerId} (nach Ablauf der Frist)` }] : [])];
  return { ...pt, invites, offers: [...pt.offers, offer], log };
}

/** B1: Teil weglassen – offene Einladungen werden geschlossen, kein Auftrag, kein Vertrag, kein Preisanteil */
export function skipPart(pt: Part, now: number): Part {
  if (pt.kind === 'purchase') return pt;
  return {
    ...pt, skipped: true, chosen: undefined, later: false,
    invites: pt.invites.map(iv => iv.status === 'invited' ? { ...iv, status: 'closed' as const } : iv),
    log: [...(pt.log ?? []), { at: now, search: pt.search ?? 1, wave: pt.wave ?? 1, text: 'Die Kundin hat diesen Teil weggelassen – offene Einladungen geschlossen' }],
  };
}

/** B1: erneut suchen (anderer Tag oder anderes Zeitfenster) – neue Suche ab Runde 1, nur mit erneuter Zustimmung */
export function searchAgain(pt: Part, day: string, slot: Slot, env: RoundEnv, consent: boolean): { part: Part; invited: string[] } {
  if (!consent || !pt.need || pt.kind === 'purchase') return { part: pt, invited: [] };
  const base: Part = { ...pt, skipped: false, chosen: undefined, invites: pt.invites.map(iv => iv.status === 'invited' ? { ...iv, status: 'closed' as const } : iv) };
  const r = openRound(base, { ...pt.need, day, slot }, env, (pt.search ?? 1) + 1, 1);
  return r.invited.length ? r : progressPart(r.part, env);
}

/** Startet die Suche für einen neuen Teil – ohne Zustimmung wird niemand eingeladen */
export function startPart(pt: Part, env: RoundEnv, consent: boolean): { part: Part; invited: string[] } {
  if (!consent || !pt.need) return { part: pt, invited: [] };
  const r = openRound(pt, pt.need, env, 1, 1);
  return r.invited.length ? r : progressPart(r.part, env);
}
