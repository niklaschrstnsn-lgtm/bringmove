/* Eigener, vollständig getrennter Schlüssel für gespeicherte SEPA-Exportdateien (Auszahlungsschutz, Entscheidung S-1 a).
 *
 * - Verschlüsselt ausschließlich `sepa_exports.xml_enc`. IBANs im Konto, `payouts.iban_enc` und Zwei-Faktor-Geheimnisse
 *   bleiben bei `encrypt`/`decrypt` in payouts.ts mit `config.payoutKey` – dieses Modul liest `config.payoutKey` nie und
 *   importiert `encrypt`/`decrypt` nicht.
 * - `SEPA_EXPORT_KEY`: genau 32 zufällige Bytes (64 Hex-Zeichen oder Base64/Base64url). Verschlüsselt wird nur damit.
 * - `SEPA_EXPORT_KEY_PREVIOUS`: frühere Schlüssel (durch Komma getrennt), nur zum Entschlüsseln älterer Exporte.
 * - Schlüsselwerte werden nie ausgegeben (Protokoll, audit_log, API, Fehlermeldungen); sichtbar ist nur die Kennung.
 * Nur createHmac/createCipheriv/createDecipheriv/createHash – gibt es auch in der Browser-Demo. */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { config } from './config.ts';

const ENC_LABEL = 'bringmove-sepa-export-v1:encryption';
const ID_LABEL = 'bringmove-sepa-export-v1:key-id';
const DEV_LABEL = 'bringmove-sepa-export-dev';

export type KeyProblem = 'missing' | 'format' | 'repeated' | 'reused';
const PROBLEM_TEXT: Record<KeyProblem, string> = {
  missing: 'SEPA_EXPORT_KEY ist nicht gesetzt.',
  format: 'falsches Format (erwartet: genau 32 Bytes als 64 Hex-Zeichen oder Base64)',
  repeated: 'besteht aus nur einem wiederholten Byte',
  reused: 'gleich einem anderen Geheimnis (PAYOUT_ENCRYPTION_KEY, JWT_SECRET oder ADMIN_KEY)',
};

/** 64 Hex-Zeichen oder Base64/Base64url, das zu genau 32 Bytes dekodiert; sonst null */
export function decodeKey(raw: string): Buffer | null {
  const s = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(s)) return Buffer.from(s, 'hex');
  if (!/^[A-Za-z0-9+/_-]{43}={0,1}$/.test(s)) return null;
  const url = /[-_]/.test(s), std = /[+/]/.test(s);
  if (url && std) return null;
  const b = Buffer.from(s.replace(/=+$/, ''), url ? 'base64url' : 'base64');
  if (b.length !== 32) return null;
  // nur kanonische Darstellung (kein „fast passender“ Wert)
  if (b.toString(url ? 'base64url' : 'base64').replace(/=+$/, '') !== s.replace(/=+$/, '')) return null;
  return b;
}

/** Andere Geheimnisse, mit denen der SEPA-Schlüssel nicht übereinstimmen darf (nur zum Vergleich, F 3) */
const otherSecrets = () => [process.env.PAYOUT_ENCRYPTION_KEY ?? '', config.jwtSecret, config.adminKey].map(s => (s ?? '').trim()).filter(Boolean);

/** Prüft einen Wert nach F 3; liefert die Bytes oder den Grund – nie den Wert */
export function checkKey(raw: string): { bytes: Buffer } | { problem: KeyProblem } {
  const bytes = decodeKey(raw);
  if (!bytes) return { problem: 'format' };
  if (bytes.every(b => b === bytes[0])) return { problem: 'repeated' };
  for (const o of otherSecrets()) {
    if (o === raw.trim()) return { problem: 'reused' };
    const ob = decodeKey(o);
    if (ob && ob.equals(bytes)) return { problem: 'reused' };
  }
  return { bytes };
}

const hmac = (key: Buffer, label: string) => createHmac('sha256', key).update(label).digest();
/** Nicht geheime Kennung eines Schlüssels: erste 16 Hex-Zeichen von HMAC-SHA256(Schlüssel, „…:key-id“) */
export const sepaKeyId = (bytes: Buffer) => hmac(bytes, ID_LABEL).toString('hex').slice(0, 16);
/** AES-256-Schlüssel für die Dateien: HMAC-SHA256(Schlüssel, „…:encryption“) */
export const sepaEncKey = (bytes: Buffer) => hmac(bytes, ENC_LABEL);

type Ring = { status: 'ok' | 'missing' | 'invalid'; reason?: string; current?: { id: string; key: Buffer }; dev: boolean;
  previous: { id: string; key: Buffer }[]; invalidPrevious: { position: number; reason: string }[] };

function ring(): Ring {
  const previous: Ring['previous'] = [], invalidPrevious: Ring['invalidPrevious'] = [];
  (config.sepaExportKeyPrevious ?? []).forEach((raw, i) => {
    const r = checkKey(raw);
    if ('problem' in r) invalidPrevious.push({ position: i + 1, reason: PROBLEM_TEXT[r.problem] });
    else previous.push({ id: sepaKeyId(r.bytes), key: sepaEncKey(r.bytes) });
  });
  const raw = (config.sepaExportKey ?? '').trim();
  if (!raw) {
    // Nur Entwicklung und Tests: fehlt die Variable, gilt ein Entwicklungsschlüssel. Im Live-Betrieb gibt es diesen Weg nicht.
    if (!config.dev) return { status: 'missing', reason: PROBLEM_TEXT.missing, dev: false, previous, invalidPrevious };
    const bytes = hmac(Buffer.from(config.jwtSecret, 'utf8'), DEV_LABEL);
    return { status: 'ok', current: { id: sepaKeyId(bytes), key: sepaEncKey(bytes) }, dev: true, previous, invalidPrevious };
  }
  const r = checkKey(raw);
  // Ein ungültiger gesetzter Wert wird in jeder Umgebung abgelehnt – kein Rückgriff auf andere Schlüssel
  if ('problem' in r) return { status: 'invalid', reason: `SEPA_EXPORT_KEY ist ungültig: ${PROBLEM_TEXT[r.problem]}.`, dev: false, previous, invalidPrevious };
  return { status: 'ok', current: { id: sepaKeyId(r.bytes), key: sepaEncKey(r.bytes) }, dev: false, previous, invalidPrevious };
}

/** Status ohne jeden Schlüsselwert: aktueller Schlüssel, Kennungen der früheren, ungültige Einträge nur mit Position und Grund */
export function sepaKeyStatus() {
  const r = ring();
  return { status: r.status, reason: r.reason ?? null, keyId: r.current?.id ?? null, dev: r.dev,
    previous: r.previous.map(p => ({ keyId: p.id })), invalidPrevious: r.invalidPrevious };
}

const b64 = (b: Buffer) => b.toString('base64url');
/** Verschlüsselt eine Exportdatei ausschließlich mit SEPA_EXPORT_KEY; ohne gültigen Schlüssel: Fehler (key_config) */
export function sealSepaExport(xml: string) {
  const r = ring();
  if (r.status !== 'ok' || !r.current) throw new Error('key_config');
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', r.current.key, iv);
  const enc = Buffer.concat([c.update(xml, 'utf8'), c.final()]);
  return { xmlEnc: [iv, c.getAuthTag(), enc].map(b64).join('.'), keyId: r.current.id, sha256: sha256(xml) };
}

/** Entschlüsselt eine gespeicherte Datei mit dem Schlüssel, dessen Kennung gespeichert ist (nicht durch Ausprobieren) */
export function openSepaExport(xmlEnc: string, keyId: string) {
  const r = ring();
  const k = [r.current, ...r.previous].find(x => x && x.id === keyId);
  if (!k) throw new Error(`Schlüssel mit Kennung ${keyId} ist nicht gesetzt`);
  const [iv, tag, enc] = xmlEnc.split('.').map(s => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', k.key, iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
