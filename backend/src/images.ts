/* Metadaten aus hochgeladenen Fotos entfernen (Masterplan „Fundament“, DSGVO: Handyfotos enthalten oft den
 * GPS-Standort, Gerät und Uhrzeit). Ohne Bildbibliothek, rein auf Bytes:
 *   - JPEG: APP1 (Exif/XMP), APP13 (IPTC) und Kommentare entfallen. Die Drehung (Exif-Orientierung) bleibt
 *     erhalten, sonst stünden Fotos auf dem Kopf: dafür wird ein minimaler Exif-Block nur mit diesem Wert geschrieben.
 *   - PNG: Text-, Zeit- und Exif-Blöcke (tEXt, zTXt, iTXt, tIME, eXIf) entfallen.
 *   - WebP: EXIF- und XMP-Blöcke entfallen (Kopf und Gesamtlänge werden angepasst).
 *   - HEIC bleibt unverändert (Container zu komplex ohne Bibliothek) – die App wandelt Fotos ohnehin in JPEG um.
 * Größenvarianten (Vorschaubilder) kommen mit dem Objektspeicher (H-15). Kaputte oder unbekannte Dateien
 * werden unverändert zurückgegeben – lieber ein Foto mit Metadaten als ein verlorenes Foto. */

const u16 = (b: Uint8Array, i: number, le = false) => le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1];
const u32 = (b: Uint8Array, i: number, le = false) => le ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const concat = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

/** Exif-Orientierung (1–8) aus einem APP1-Segment lesen; null, wenn keine */
function exifOrientation(seg: Uint8Array): number | null {
  if (seg.length < 14 || ascii(seg, 0, 6) !== 'Exif\0\0') return null;
  const t = 6, le = seg[t] === 0x49; // „II“ = little endian, „MM“ = big endian
  if (u16(seg, t + 2, le) !== 42) return null;
  const ifd = t + u32(seg, t + 4, le);
  if (ifd + 2 > seg.length) return null;
  const n = u16(seg, ifd, le);
  for (let k = 0; k < n; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > seg.length) return null;
    if (u16(seg, e, le) === 0x0112) { const v = u16(seg, e + 8, le); return v >= 1 && v <= 8 ? v : null; }
  }
  return null;
}
/** Minimaler APP1-Block, der nur die Orientierung enthält */
function orientationApp1(o: number) {
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([0xff, 0xe1, 0, body.length + 2, ...body]);
}

function stripJpeg(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2, orientation: number | null = null;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return b;                   // unerwartet → lieber unverändert lassen
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }             // Füllbytes
    if (m === 0xda || m === 0xd9) { parts.push(b.subarray(i)); break; } // Bilddaten: Rest unverändert
    if (m >= 0xd0 && m <= 0xd7) { parts.push(b.subarray(i, i + 2)); i += 2; continue; }
    const len = u16(b, i + 2);
    if (len < 2 || i + 2 + len > b.length) return b;
    const seg = b.subarray(i, i + 2 + len);
    if (m === 0xe1) orientation ??= exifOrientation(seg.subarray(4));
    else if (m !== 0xed && m !== 0xfe) parts.push(seg); // APP13 (IPTC) und Kommentare entfallen, alles andere bleibt
    i += 2 + len;
  }
  if (orientation && orientation !== 1) parts.splice(1, 0, orientationApp1(orientation));
  return concat(parts);
}

function stripPng(b: Uint8Array): Uint8Array {
  const drop = new Set(['tEXt', 'zTXt', 'iTXt', 'tIME', 'eXIf']);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = u32(b, i), type = ascii(b, i + 4, 4), end = i + 12 + len;
    if (end > b.length) return b;
    if (!drop.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return concat(parts);
}

function stripWebp(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let i = 12, changed = false;
  while (i + 8 <= b.length) {
    const type = ascii(b, i, 4), len = u32(b, i + 4, true), end = i + 8 + len + (len & 1);
    if (end > b.length) return b;
    if (type === 'EXIF' || type === 'XMP ') changed = true;
    else if (type === 'VP8X') { const c = b.slice(i, end); c[8] &= ~0x0c; parts.push(c); } // Flags „Exif“ und „XMP“ löschen
    else parts.push(b.subarray(i, end));
    i = end;
  }
  if (!changed) return b;
  const body = concat(parts), head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  const size = body.length + 4;
  head[4] = size & 255; head[5] = (size >> 8) & 255; head[6] = (size >> 16) & 255; head[7] = (size >>> 24) & 255;
  return concat([head, body]);
}

/** Entfernt Metadaten; gibt bei unbekanntem Format oder Fehler die Originaldaten zurück */
export function stripMetadata(b: Uint8Array): Uint8Array {
  try {
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) return stripJpeg(b);
    if (b.length > 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return stripPng(b);
    if (b.length > 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return stripWebp(b);
  } catch { /* unverändert */ }
  return b;
}
