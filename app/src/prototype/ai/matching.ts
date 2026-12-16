/*
 * Simulierte Anbieter-KI: bewertet offene Anfragen für einen Anbieter nach Fähigkeit, Entfernung, Verfügbarkeit und Kapazität
 * und begründet den Vorschlag in Klartext. Punkte: Fähigkeit 45 · Entfernung 25 · Zeitfenster 20 · freie Kapazität 10.
 */
import { SKILL_LABEL } from '../data/categories';
import { distKm } from '../data/shops';
import { MODES, modeFits, type Provider } from '../data/providers';
import type { OpenRequest } from '../data/listings';

export type Match = { request: OpenRequest; score: number; reasons: string[]; warnings: string[]; km: number; earn: number };

export function scoreRequest(p: Provider, r: OpenRequest, load: number): Match {
  const reasons: string[] = [], warnings: string[] = [];
  let score = 0;
  const km = distKm(p, r);
  // Fähigkeit
  const skillOk = p.skills.includes(r.skill) || (r.skill === 'carry' && p.skills.includes('moving'));
  if (skillOk) { score += 45; reasons.push(`Passt zu deiner Fähigkeit „${SKILL_LABEL[r.skill]}“`); } else warnings.push(`Fähigkeit „${SKILL_LABEL[r.skill]}“ fehlt in deinem Profil`);
  // Verkehrsmittel (nur Fahrer)
  if (p.kind === 'driver' && r.size) {
    const mode = (p.modes ?? []).find(m => modeFits(m, r.size!, km + 2));
    if (mode) reasons.push(`${MODES[mode].label} reicht für die Größe`); else { score -= 30; warnings.push('Dein Fahrzeug ist dafür zu klein'); }
  }
  // Entfernung
  if (km <= p.radiusKm) { const pts = Math.round(25 * (1 - km / Math.max(p.radiusKm, 1))); score += Math.max(6, pts); reasons.push(`${km.toLocaleString('de-DE')} km entfernt – in deinem Umkreis (${p.radiusKm} km)`); }
  else warnings.push(`${km.toLocaleString('de-DE')} km entfernt – außerhalb deines Umkreises`);
  // Verfügbarkeit
  if (p.slots.includes(r.slot)) { score += 20; reasons.push(`Du bist ${r.slot} verfügbar`); } else warnings.push(`Zeitfenster ${r.slot} nicht in deiner Verfügbarkeit`);
  // Kapazität
  const free = p.capacity - load;
  if (free > 0) { score += 10; reasons.push(`Noch ${free} von ${p.capacity} Aufträgen frei`); } else { score -= 10; warnings.push('Deine Kapazität für heute ist ausgeschöpft'); }
  const earn = r.budget ?? (r.hours && p.hourly ? r.hours * p.hourly : 10);
  return { request: r, score: Math.max(0, Math.min(100, score)), reasons, warnings, km, earn };
}

/** Vorschläge für den Anbieter: nur ab 60 Punkten, beste zuerst */
export function suggestionsFor(p: Provider, requests: OpenRequest[], load: number) {
  return requests.map(r => scoreRequest(p, r, load)).filter(m => m.score >= 60).sort((a, b) => b.score - a.score);
}
