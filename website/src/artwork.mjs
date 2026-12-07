/* Gestaltete Bildflächen für Foto-Plätze, solange keine echten Fotos vorliegen.
 * Sobald src/assets/img/photos/<name>.jpg existiert, ersetzt der Build die Grafik automatisch durch das Foto.
 *
 * Die SVGs werden mit „slice“ formatfüllend skaliert. Wichtige Elemente liegen deshalb in einer
 * sicheren Mitte (x ≈ 250–500 im 600×450-Raster), weil links im Hero das Telefon-Mockup liegt. */
import { ICONS } from './icons.mjs';

const ic = (name, x, y, s = 24, color = 'currentColor', w = 1.75) =>
  `<g transform="translate(${x} ${y}) scale(${s / 24})" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;
const bubble = (cx, cy, r, name, fill, stroke) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>${ic(name, cx - r * 0.55, cy - r * 0.55, r * 1.1, stroke, 1.6)}`;

let n = 0;
function backdrop(id, glowX = '.8', glowY = '.2') {
  return `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1f5b"/><stop offset="1" stop-color="#18338c"/></linearGradient>
  <radialGradient id="${id}r" cx="${glowX}" cy="${glowY}" r=".75"><stop offset="0" stop-color="#4d7dff" stop-opacity=".55"/><stop offset="1" stop-color="#4d7dff" stop-opacity="0"/></radialGradient>
  <pattern id="${id}p" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#fff" stroke-opacity=".06"/></pattern></defs>
  <rect x="-300" y="-300" width="1200" height="1050" fill="url(#${id}g)"/><rect x="-300" y="-300" width="1200" height="1050" fill="url(#${id}r)"/><rect x="-300" y="-300" width="1200" height="1050" fill="url(#${id}p)"/>`;
}
const rings = (cx, cy) => [70, 130, 195, 265].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-opacity="${0.13 - i * 0.025}" stroke-width="1.5"/>`).join('');

export function artwork(kind, a = {}) {
  const id = `aw${++n}`;
  const item = a.item || 'sofa';

  if (kind === 'driver') {
    return `<svg viewBox="0 0 600 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${backdrop(id, '.75', '.25')}
  ${rings(370, 230)}
  <path d="M120 360 C 220 360, 260 250, 370 250 S 480 150, 520 120" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="30" stroke-linecap="round"/>
  <path d="M120 360 C 220 360, 260 250, 370 250 S 480 150, 520 120" fill="none" stroke="#4d7dff" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>
  <g transform="translate(300 180)"><rect width="140" height="100" rx="30" fill="#fff"/>${ic('car', 30, 10, 80, '#0b1f5b', 1.5)}</g>
  ${bubble(255, 330, 30, 'box', '#4d7dff', '#fff')}
  ${bubble(468, 140, 28, 'home', '#fff', '#0b1f5b')}
  <g font-family="Instrument, system-ui, sans-serif" font-weight="600" font-size="15">
    <rect x="300" y="300" width="164" height="42" rx="21" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".3"/>
    <circle cx="322" cy="321" r="8" fill="#2fc46b"/><text x="338" y="326" fill="#fff">Du bist online</text>
  </g>
</svg>`;
  }

  // Standard (Hero Startseite): rechtsbündig, weil links das Telefon-Mockup liegt
  return `<svg viewBox="0 0 600 450" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${backdrop(id, '.9', '.1')}
  ${rings(465, 225)}
  <path d="M360 470 C 380 360, 420 290, 465 225 S 540 110, 560 -20" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="30" stroke-linecap="round"/>
  <path d="M360 470 C 380 360, 420 290, 465 225 S 540 110, 560 -20" fill="none" stroke="#4d7dff" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/>
  <g transform="translate(427 187)"><rect width="76" height="76" rx="24" fill="#fff"/>${ic('car', 15, 15, 46, '#0b1f5b', 1.7)}</g>
  <circle cx="465" cy="225" r="54" fill="none" stroke="#4d7dff" stroke-opacity=".5" stroke-width="2"/>
</svg>`;
}
