/* Kurze Geräusche zu den Filmen, hier im Code erzeugt (keine fremden Aufnahmen). Töne in C-Dur, passend zur Musik.
 * Zeiten wie in szenen/<film>.js (Szenenbeginn + Zeitpunkt in der Szene). Ändert sich dort der Schnitt, hier mitziehen.
 * geraeusche(datei, dauer, film) schreibt eine Stereo-WAV mit 48 kHz. */
import { writeFileSync } from 'node:fs';
const SR = 48000, VOR = .5, PI2 = Math.PI * 2, C5 = 523.25, E5 = 659.26, G5 = 783.99, C6 = 1046.5, E6 = 1318.51, G6 = 1567.98, C7 = 2093;
let saat = 7; const rausch = () => ((saat = (saat * 16807) % 2147483647) / 1073741823.5) - 1; // immer gleich, damit der Film wiederholbar ist
const neu = s => new Float32Array(Math.ceil(s * SR));
/** Bandpass mit wandernder Mittenfrequenz (f und g sind Funktionen von 0..1) */
const band = (sek, f, q, g) => { const o = neu(sek); let lo = 0, bp = 0; for (let i = 0; i < o.length; i++) { const p = i / o.length, k = 2 * Math.sin(Math.PI * Math.min(f(p), 9000) / SR); lo += k * bp; bp += k * (rausch() - lo - q * bp); o[i] = bp * g(p); } return o; };
const ton = (sek, f, abkl, obertoene = [[1, 1]]) => { const o = neu(sek); for (const [m, a] of obertoene) for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] += a * Math.sin(PI2 * f * m * t) * Math.exp(-t * abkl * Math.sqrt(m)) * Math.min(1, t / .003); } return o; };
const misch = (...a) => { const o = new Float32Array(Math.max(...a.map(([x, , ab = 0]) => x.length + Math.round(ab * SR)))); for (const [x, g = 1, ab = 0] of a) { const s = Math.round(ab * SR); for (let i = 0; i < x.length; i++) o[s + i] += x[i] * g; } return o; };
const GLOCKE = [[1, 1], [2, .28], [3.01, .12], [4.2, .05]];
const KLANG = {
  wisch: () => band(.62, p => 350 + 3200 * Math.sin(Math.PI * p) ** 2, .75, p => Math.sin(Math.PI * p) ** 2.4),
  flug: () => band(.34, p => 700 + 1900 * p, .8, p => Math.sin(Math.PI * p) ** 2),
  aufsetzen: () => { const o = neu(.32); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.sin(PI2 * (62 * t + 1.9 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 15) * Math.min(1, t / .004); } return misch([o], [band(.07, () => 420, 1, p => (1 - p) ** 3), .5]); },
  plopp: (f = C6) => { const o = neu(.13); let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; ph += PI2 * f * (.55 + .45 * Math.min(1, t / .035)) / SR; o[i] = Math.sin(ph) * Math.exp(-t * 34) * Math.min(1, t / .003); } return o; },
  tippen: () => misch([band(.018, () => 2600, .7, p => (1 - p) ** 2)], [ton(.05, 1150, 95), .35]),
  taste: f => misch([band(.012, () => 3400, .7, p => (1 - p) ** 2), .5], [ton(.09, f, 45), .5]),
  kamera: () => misch([band(.03, () => 3000, .6, p => (1 - p) ** 2)], [band(.05, () => 1700, .6, p => (1 - p) ** 2), .9, .075], [band(.09, () => 5200, .8, p => Math.sin(Math.PI * p)), .22, .01]),
  hinweis: (a = G5, b = C6) => misch([ton(.5, a, 9, GLOCKE), .8], [ton(.8, b, 7, GLOCKE), 1, .1]),
  gut: (f = E6) => ton(.7, f, 8, GLOCKE),
  tuerglocke: () => misch(...[0, .11, .25, .42].map((ab, i) => [ton(1.1, [E6, G6, E6, G6][i], 6, [[1, 1], [2.76, .35], [5.4, .12]]), [1, .7, .45, .25][i], ab])),
  klingel: () => misch(...[0, .07, .14, .3, .37, .44].map(ab => [ton(.7, C7, 9, [[1, 1], [1.51, .4], [2.6, .25]]), .8, ab])),
  schimmer: () => misch(...[C5, E5, G5, C6, E6].map((f, i) => [ton(1.6, f, 3.2, GLOCKE), .6, i * .055])),
};
/** [Zeit, Klang, Lautstärke in dB, Seite −1…1, Wert] */
const wischer = (...z) => z.map(t => [t - .31, 'wisch', -17, 'zug']);
const code = zeiten => zeiten.map((t, i) => [t, 'taste', -21, .15, [C6, E6, G6, C6, E6, C7][i]]); // sechs Ziffern
const PLAN = { vorstellung: [...wischer(3.75, 9.95, 17.4, 22.55, 29, 34.25, 42.9, 50.8, 57.65),
  [2.05, 'aufsetzen', -19, 0], [2.4, 'plopp', -21, .4, G5], [3.9, 'klingel', -26, .1], [8.6, 'gut', -25, .3],                               // Sofa, Fragezeichen, Fahrrad, gebracht
  [10.33, 'tippen', -19, 0], [11.79, 'tippen', -20, 0], [12.5, 'plopp', -22, -.4, C6], [12.85, 'plopp', -22, .4, E6], [13.3, 'plopp', -22, -.4, G6], // Anfrage: Was, Wo, Wann
  [14.6, 'plopp', -22, -.4, C6], [14.8, 'plopp', -22, 0, E6], [15, 'plopp', -22, .4, G6], [15.75, 'flug', -25, 0], [16, 'tippen', -19, 0], // Fotos, Link
  [17.6, 'plopp', -22, .2, C6], [17.92, 'plopp', -22, .2, E6], [18.24, 'plopp', -22, .2, G6], [19, 'gut', -25, .2, E6],                    // Angebote
  [20.35, 'tippen', -20, 0], [20.7, 'tippen', -20, 0], [21.1, 'gut', -24, 0, C6],                                                          // Preis vor dem Buchen
  ...code([24.53, 24.72, 24.91, 25.1, 25.3, 25.49]), [25.85, 'gut', -25, 0, G6], [27.7, 'kamera', -17, 0], [28, 'gut', -26, -.3, E6], // Code, Foto
  [29.5, 'hinweis', -25, 0], [33.75, 'gut', -26, .3, G5], [36.42, 'aufsetzen', -17, 0], [36.45, 'gut', -26, 0, C6],                        // Karte, 0 €
  [38.8, 'flug', -24, -.5], [39.05, 'aufsetzen', -21, 0], [39.6, 'flug', -24, .5], [40.5, 'flug', -24, 0],                                 // Sofa, Waschmaschine, Handy
  [46, 'plopp', -23, -.4, C6], [46.6, 'plopp', -23, .4, E6], [48, 'hinweis', -25, 0], [53.6, 'klingel', -26, .1],                          // einfache Ansicht, Sprechen, Fahrrad
  [55.65, 'taste', -21, 0, C6], [55.97, 'taste', -21, 0, E6], [56.29, 'taste', -21, 0, G6], [56.61, 'taste', -21, 0, C7],                  // Preis
  [57.95, 'tuerglocke', -25, .3], [60.6, 'plopp', -23, 0, G5], [62.55, 'plopp', -23, 0, C6], [63.45, 'plopp', -23, 0, E6],                 // Laden, eigene Seite
  [65, 'schimmer', -25, 0], [66.15, 'plopp', -22, 0, C6], [67.2, 'plopp', -25, -.3, E6], [67.5, 'plopp', -25, .3, G6], [67.8, 'plopp', -25, -.2, C7], [69, 'flug', -25, 0]], // Städte, Schluss
kurier: [...wischer(5, 10.4, 14.15, 23.4, 27.3, 30.4, 38.8, 42.9),
  [1.5, 'klingel', -26, .1], [5.6, 'hinweis', -25, 0], [7, 'tippen', -19, 0], [8.4, 'taste', -21, 0, C6], [8.72, 'taste', -21, 0, E6], [9.04, 'taste', -21, 0, G6], [9.36, 'taste', -21, 0, C7], // Aufträge, Preis
  [10.95, 'plopp', -21, -.3, C6], [11.17, 'plopp', -21, .4, E6], [12.15, 'gut', -26, 0, E6], [12.65, 'plopp', -22, 0, G5], [13.15, 'flug', -23, -.5], // Tage, Auftrag ja und nein
  [14.55, 'plopp', -22, -.4, C6], [18.5, 'gut', -26, 0, C6], [20.15, 'plopp', -22, -.3, C6], [21.2, 'plopp', -22, -.3, E6], [22.05, 'plopp', -22, .4, G6], // Privat, Grenze, Auto, Fahrrad, zu Fuß
  [23.8, 'plopp', -22, .4, C6], [27.8, 'hinweis', -25, 0], [29.95, 'gut', -26, .3, G5],                                                  // Gewerbe, Karte
  [33.2, 'kamera', -17, 0], [33.5, 'gut', -26, -.3, E6], ...code([35.68, 35.85, 36.01, 36.18, 36.34, 36.51]), [36.85, 'gut', -25, 0, G6], // Foto, Code
  [40.77, 'aufsetzen', -17, 0], [40.8, 'gut', -26, 0, C6], [43.1, 'schimmer', -25, 0]],
bewegt: [...wischer(5.98, 8.64, 11.27, 15.42, 18.12, 20.3),
  [.02, 'aufsetzen', -19, 0], [1.2, 'flug', -22, -.6], [1.95, 'aufsetzen', -20, 0], [6.1, 'schimmer', -26, 0], [7.6, 'tippen', -21, 0], [8.2, 'gut', -26, .2, E6],   // Schrank, Waschmaschine, Logo, Anfrage
  [10.1, 'tippen', -20, 0], [13.3, 'plopp', -23, -.3, C6], [13.95, 'plopp', -23, .3, E6], [14.7, 'plopp', -23, 0, G6], [16.4, 'klingel', -27, .1], [20.45, 'schimmer', -25, 0]] };                                                  // 0 €, Schluss
export function geraeusche(datei, dauer, film) {
  const n = Math.round(dauer * SR), L = new Float32Array(n), R = new Float32Array(n);
  for (const [t, art, db, seite, wert] of PLAN[film]) {
    const x = KLANG[art](wert), spitze = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6), g = 10 ** (db / 20) / spitze, s = Math.round((t + VOR) * SR);
    for (let i = 0; i < x.length && s + i < n; i++) { if (s + i < 0) continue; const w = ((seite === 'zug' ? -.7 + 1.4 * i / x.length : seite) + 1) * Math.PI / 4; L[s + i] += x[i] * g * Math.cos(w) * Math.SQRT2; R[s + i] += x[i] * g * Math.sin(w) * Math.SQRT2; }
  }
  const b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const z = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767); for (let i = 0; i < n; i++) { b.writeInt16LE(z(L[i]), 44 + i * 4); b.writeInt16LE(z(R[i]), 46 + i * 4); }
  writeFileSync(datei, b); return PLAN[film];
}
