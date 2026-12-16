/*
 * Gegenseitiges Matching (regelbasiert, ohne Sprachmodell): Ein Bedarf („Teil“ eines Projekts) sucht passende Anbieter –
 * und Anbieter bekommen nur Einladungen, die zu ihrem Profil passen.
 *
 * Ablauf: 1. harte Prüfungen (Fähigkeit, Fahrzeug, Nachweise, Gebiet/Strecke, Zeitfenster, Pause, Tageslimit, Mindestbetrag)
 *         2. Gewichtung der übrigen (Nähe bzw. Strecke 30 · Bewertung 25 · Zuverlässigkeit 20 · Preis 15 · Nachweise 10)
 *         3. Einladung in Wellen (erst die besten zwei, weitere nur bei zu wenig Angeboten)
 *         4. Protokoll jeder Entscheidung mit Grund (für das Team prüfbar)
 * Preise kommen immer aus der Preisregel des Anbieters. Niemand wird automatisch verpflichtet, die Kundin wählt selbst.
 */
import { distKm } from '../data/shops';
import { MODES, type Provider, type Slot } from '../data/providers';
import { SKILL_LABEL, type Skill } from '../data/categories';
import type { Capability, Pt } from '../data/capabilities';

export type PartKind = 'purchase' | 'transport' | 'assembly';
export type Need = {
  kind: Exclude<PartKind, 'purchase'>; title: string;
  from: Pt; to: Pt; fromDistrict: string; toDistrict: string;
  size: 'XS' | 'S' | 'M' | 'L'; floor: number; lift: boolean; hours: number; slot: Slot; day: string;
};
export type Candidate = { providerId: string; score: number; reasons: string[]; price: number; priceNote: string; km: number; detourKm?: number };
export type Excluded = { providerId: string; reason: string };
export type MatchRun = { invited: Candidate[]; waiting: Candidate[]; excluded: Excluded[]; rules: string[] };

/** So viele Anbieter werden in der ersten Welle eingeladen */
export const WAVE = 2;
/** Tätigkeiten, die nie über einfache Montage vermittelt werden (Sperrliste) */
export const BLOCKED_WORK = ['Elektroanschlüsse', 'Wasser- und Gasanschlüsse', 'Arbeiten an tragenden Wänden'];

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const de = (n: number) => n.toLocaleString('de-DE');
const skillFor = (n: Need): Skill => (n.kind === 'transport' ? 'furniture_transport' : 'assembly');
/** Stockwerke, die getragen werden müssen (mit Aufzug keine) */
const floorsToCarry = (n: Need) => (n.lift ? 0 : n.floor);

/** Umweg in km, wenn der Anbieter eine feste Strecke fährt und Abholung + Lieferung mitnimmt */
export function detourKm(route: { from: Pt; to: Pt }, n: Need) {
  return r1(Math.max(0, distKm(route.from, n.from) + distKm(n.from, n.to) + distKm(n.to, route.to) - distKm(route.from, route.to)));
}

/** Preis aus der eigenen Preisregel des Anbieters (Fahrerpreis bzw. Monteurpreis, ohne Gebühren) */
export function priceFor(c: Capability, p: Provider, n: Need): { price: number; note: string } {
  const r = c.price;
  if (r.kind === 'transport') {
    const km = distKm(n.from, n.to) + distKm(p, n.from) * 0.3;
    const floors = floorsToCarry(n);
    const price = r1(r.base + r.perKm * km + r.perFloor * floors);
    return { price, note: `${de(r.base)} € Grundpreis + ${de(r.perKm)} €/km${floors ? ` + ${floors} Stockwerk${floors > 1 ? 'e' : ''} × ${de(r.perFloor)} €` : ''}` };
  }
  const hours = Math.max(r.minHours, n.hours);
  const travel = Math.max(0, distKm(p, n.to) - r.freeKm) * r.perKm;
  const price = r2(r.hourly * hours + travel);
  return { price, note: `${de(hours)} Std. × ${de(r.hourly)} €${travel > 0 ? ` + Anfahrt ${de(r2(travel))} €` : ''}` };
}

/** Harte Prüfungen: erster Grund, der einen Anbieter ausschließt – sonst null */
function hardCheck(p: Provider, c: Capability | undefined, n: Need, load: number): string | null {
  if (!c) return 'Kein Matching-Profil hinterlegt';
  if (!p.skills.includes(skillFor(n))) return `„${SKILL_LABEL[skillFor(n)]}“ nicht im Profil`;
  if (n.kind === 'transport' && !(p.modes ?? []).some(m => MODES[m].maxSize === 'L' || n.size !== 'L')) return `Fahrzeug zu klein (${(p.modes ?? []).map(m => MODES[m].label).join(', ')})`;
  if (n.kind === 'assembly' && !(c.proofs.trade && c.proofs.liability)) return 'Montage beim Kunden nur mit Gewerbe und Betriebshaftpflicht – Nachweis fehlt';
  if (n.kind === 'transport' && !c.proofs.liability) return 'Haftpflicht-Nachweis für Möbeltransport fehlt';
  if (c.prefs.paused) return 'Hat Einladungen pausiert';
  const onRoute = c.route && c.route.slot === n.slot && detourKm(c.route, n) <= 3;
  const near = distKm(p, n.kind === 'transport' ? n.from : n.to) <= p.radiusKm;
  if (!near && !onRoute) return `Außerhalb des Einsatzgebiets (${p.radiusKm} km)`;
  if (!p.slots.includes(n.slot)) return `Zeitfenster ${n.slot} nicht in der Verfügbarkeit`;
  if (load >= p.capacity) return 'Kapazität für den Tag ausgeschöpft';
  if (c.sentToday >= c.prefs.maxPerDay) return `Tageslimit erreicht (${c.sentToday} von ${c.prefs.maxPerDay} Einladungen) – wird nicht gestört`;
  if (priceFor(c, p, n).price < c.prefs.minEarn) return `Unter dem eigenen Mindestbetrag (${de(c.prefs.minEarn)} €)`;
  return null;
}

export function matchNeed(n: Need, providers: Provider[], caps: (id: string) => Capability | undefined, loadOf: (id: string) => number): MatchRun {
  const pool = providers.filter(p => p.kind === (n.kind === 'transport' ? 'driver' : 'service'));
  const excluded: Excluded[] = [];
  const ok: { p: Provider; c: Capability; price: number; note: string; km: number; detour?: number }[] = [];
  for (const p of pool) {
    const c = caps(p.id);
    // Wer die Fähigkeit gar nicht anbietet, erscheint nicht im Protokoll (wäre nur Rauschen)
    if (!p.skills.includes(skillFor(n)) && !c) continue;
    const why = hardCheck(p, c, n, loadOf(p.id));
    if (why) { excluded.push({ providerId: p.id, reason: why }); continue; }
    const { price, note } = priceFor(c!, p, n);
    const detour = c!.route && c!.route.slot === n.slot ? detourKm(c!.route, n) : undefined;
    ok.push({ p, c: c!, price, note, km: distKm(p, n.kind === 'transport' ? n.from : n.to), detour: detour != null && detour <= 3 ? detour : undefined });
  }
  const cheapest = Math.min(...ok.map(x => x.price));
  const cands: Candidate[] = ok.map(({ p, c, price, note, km, detour }) => {
    const reasons: string[] = [];
    let near: number;
    if (detour != null) { near = 30; reasons.push(`Fährt ${c.route!.days} ohnehin ${c.route!.label} – nur ${de(detour)} km Umweg`); }
    else { near = Math.round(30 * Math.max(0, 1 - km / Math.max(p.radiusKm, 1))); reasons.push(`${de(km)} km entfernt, im Einsatzgebiet (${p.radiusKm} km)`); }
    const rating = Math.round(25 * Math.max(0, Math.min(1, (p.rating - 4) / 1)));
    reasons.push(`Bewertung ${de(p.rating)} aus ${p.done} Aufträgen`);
    const rel = Math.round(20 * c.reliability);
    reasons.push(`${Math.round(c.reliability * 100)} % pünktlich und ohne Problem erledigt`);
    const cheap = Math.round(15 * (cheapest / price));
    const proofs = (c.proofs.trade ? 4 : 0) + (c.proofs.liability ? 4 : 0) + (c.proofs.id ? 2 : 0);
    if (n.kind === 'transport') reasons.push(`${(p.modes ?? []).map(m => MODES[m].label).join(', ')} – passt für Größe ${n.size}`);
    else reasons.push('Gewerbe und Betriebshaftpflicht nachgewiesen');
    return { providerId: p.id, score: Math.min(100, near + rating + rel + cheap + proofs), reasons, price, priceNote: note, km, detourKm: detour };
  }).sort((a, b) => b.score - a.score);
  return {
    invited: cands.slice(0, WAVE), waiting: cands.slice(WAVE), excluded,
    rules: [
      'Harte Prüfungen: Fähigkeit, Fahrzeug, Nachweise, Gebiet oder feste Strecke, Zeitfenster, Kapazität, Pause, Tageslimit, Mindestbetrag',
      'Gewichtung: Nähe/Strecke 30 · Bewertung 25 · Zuverlässigkeit 20 · Preis 15 · Nachweise 10',
      `Erste Welle: die besten ${WAVE}. Weitere nur, wenn nach 30 Minuten weniger als 2 Angebote da sind`,
      'Preise nur aus der Preisregel des Anbieters, nie aus dem Budget der Kundin',
      ...(n.kind === 'assembly' ? [`Sperrliste: ${BLOCKED_WORK.join(', ')} werden nicht vermittelt`] : []),
    ],
  };
}

/** Text der Einladung an den Anbieter (Push bzw. Sammelmeldung) */
export function invitationText(p: Provider, n: Need, c: Candidate) {
  if (n.kind === 'transport') {
    const start = c.detourKm != null
      ? `Du fährst ${n.day.toLowerCase()} ohnehin ${n.slot} ${p.id === 'drv-nadine' ? 'von Arheilgen in die Innenstadt' : 'deine Strecke'}. Auf dem Weg liegt ein Auftrag (nur ${de(c.detourKm)} km Umweg):`
      : 'Neuer Transport in deiner Nähe:';
    return `${start} ${n.title} von ${n.fromDistrict} nach ${n.toDistrict}, ${n.day} ${n.slot}${n.floor && !n.lift ? `, ${n.floor}. Stock ohne Aufzug` : ''}. Nach deiner Preisregel: ${de(c.price)} €. Möchtest du ein Angebot senden?`;
  }
  return `Aufbau gesucht: ${n.title} in ${n.toDistrict}, ca. ${de(n.hours)} Std., ${n.day} ${n.slot}. Anleitung und Schrauben sind dabei. Nach deinem Stundensatz: ${de(c.price)} €. Möchtest du ein Angebot senden?`;
}

/** Gründe, mit denen ein Anbieter eine Einladung ablehnen kann (helfen dem Matching, keine Strafe) */
export const DECLINE_REASONS = ['Keine Zeit', 'Zu weit weg', 'Preis passt nicht', 'Passt nicht zu meinem Fahrzeug/Werkzeug'];
