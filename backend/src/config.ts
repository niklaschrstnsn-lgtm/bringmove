import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const env = process.env;
/** Bezahlen direkt untereinander, keine Gebühren (directpay.ts). PAYMENT_MODE=platform stellt alles wieder auf Servicegebühr, Provision und Zahlung über BringMove */
const directPay = env.PAYMENT_MODE !== 'platform';

/** Entwicklung: dauerhaftes Geheimnis in data/.dev-secret, damit Anmeldungen einen Neustart überleben */
function devSecret() {
  if (env.NODE_TEST_CONTEXT || env.DB_PATH === ':memory:') return 'test-secret-' + randomBytes(8).toString('hex');
  const f = 'data/.dev-secret';
  try { if (existsSync(f)) return readFileSync(f, 'utf8').trim(); mkdirSync('data', { recursive: true }); const s = randomBytes(32).toString('hex'); writeFileSync(f, s); return s; }
  catch { return 'dev-secret-' + randomBytes(8).toString('hex'); }
}

export const config = {
  port: Number(env.PORT ?? 4000),
  host: env.HOST ?? '0.0.0.0',
  /** Öffentliche Basis-URL, unter der Uploads ausgeliefert werden */
  publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 4000}`).replace(/\/$/, ''),
  dbPath: env.DB_PATH ?? 'data/bringmove.db',
  uploadDir: env.UPLOAD_DIR ?? 'data/uploads',
  /** Prüfunterlagen (Ausweis, Führerschein, Selfie, Gewerbenachweis): eigener Ordner AUSSERHALB von uploadDir,
   *  wird nie statisch ausgeliefert (files.ts). Standard: neben uploadDir, z. B. /var/data/uploads-private */
  privateDir: env.PRIVATE_DIR ?? `${(env.UPLOAD_DIR ?? 'data/uploads').replace(/\/+$/, '')}-private`,
  /** Tägliche Datensicherung neben der Datenbank: so viele Tage aufheben (0 = aus) */
  backupDays: Number(env.BACKUP_DAYS ?? 7),
  jwtSecret: env.JWT_SECRET ?? (env.NODE_ENV === 'production' ? '' : devSecret()),
  tokenTtlDays: Number(env.TOKEN_TTL_DAYS ?? 30),
  /** Entwicklungsmodus: SMS landen im Outbox-Log, Prüfungen können automatisch bestätigt werden */
  dev: env.NODE_ENV !== 'production',
  /** Hinter einem Proxy (Render): echte Client-IP aus X-Forwarded-For. Lokal aus, damit niemand die IP fälschen kann. */
  trustProxy: env.TRUST_PROXY ? env.TRUST_PROXY === 'true' : env.NODE_ENV === 'production',
  /** Admin-Endpunkte ohne Anmeldung – nur lokal und nur ausdrücklich (DEV_OPEN_ADMIN=true) oder in Tests */
  devOpenAdmin: env.NODE_ENV !== 'production' && (env.DEV_OPEN_ADMIN === 'true' || !!env.NODE_TEST_CONTEXT),
  autoApproveIdentity: env.AUTO_APPROVE_IDENTITY === 'true',
  autoApproveDrivers: env.AUTO_APPROVE_DRIVERS === 'true',
  /** Angaben zum Geschäft (Händlerprofil) ohne Prüfung durch das Team freigeben – nur für die Browser-Demo, im Live-Betrieb nie */
  autoApproveBusiness: env.AUTO_APPROVE_BUSINESS === 'true' && env.NODE_ENV !== 'production',
  /** E-Mail und Handynummer müssen bestätigt sein (terms.ts). Abschaltbar nur zum Ausprobieren in der Demo – im Live-Betrieb immer an */
  contactCheck: env.NODE_ENV === 'production' || env.CONTACT_CHECK !== 'off',
  /** Läden (shops.ts) für alle: nur in Demo, Entwicklung und Tests – im Live-Betrieb aus, bis der Eigentümer es freigibt */
  shops: env.NODE_ENV !== 'production' && env.SHOPS !== 'off',
  /** Diese Konten sehen Läden und Abos auch im Live-Betrieb (E-Mail-Adressen, mit Komma getrennt; E-Mail muss bestätigt sein). Ohne Eintrag:
   *  die Konten des Eigentümers aus PHONE_EXEMPT_EMAILS. SHOPS=off schaltet auch das ab. Nur auf Render eintragen, nie ins Repo schreiben */
  shopsPreviewEmails: env.SHOPS === 'off' ? [] : (env.SHOPS_PREVIEW_EMAILS || env.PHONE_EXEMPT_EMAILS || '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean),
  /** BringMove Local (local.ts): kostenlose Webseiten für Geschäfte. Im Live-Betrieb aus, bis LOCAL=on gesetzt ist; LOCAL=off schaltet auch die Vorschau ab */
  local: env.LOCAL === 'on' || (env.NODE_ENV !== 'production' && env.LOCAL !== 'off'),
  /** Gruppen für Orte und Hochschulen (groups.ts). Im Live-Betrieb aus, bis GROUPS=on gesetzt ist */
  groups: env.GROUPS === 'on' || (env.NODE_ENV !== 'production' && env.GROUPS !== 'off'),
  /** Marktplatz (market.ts). Im Live-Betrieb aus, bis der Inhaber ihn in der Konsole einschaltet (switches.ts) oder MARKET=on gesetzt ist */
  market: env.MARKET === 'on' || (env.NODE_ENV !== 'production' && env.MARKET !== 'off'),
  /** „In deiner Nähe“ (nearby.ts). Im Live-Betrieb aus, bis der Inhaber es in der Konsole einschaltet oder NEARBY=on gesetzt ist */
  nearby: env.NEARBY === 'on' || (env.NODE_ENV !== 'production' && env.NEARBY !== 'off'),
  /** Helfer & Handwerker (services.ts). Im Live-Betrieb aus, bis der Inhaber es in der Konsole einschaltet oder SERVICES=on gesetzt ist */
  services: env.SERVICES === 'on' || (env.NODE_ENV !== 'production' && env.SERVICES !== 'off'),
  /** Anzeigen von Geschäften (bizads.ts). Im Live-Betrieb aus, bis der Inhaber sie in der Konsole einschaltet oder ADS=on gesetzt ist */
  ads: env.ADS === 'on' || (env.NODE_ENV !== 'production' && env.ADS !== 'off'),
  /** Preise der Anzeigen für 7 Tage in Cent, auf dem Server änderbar: erst Startseite klein, mittel, groß, dann Community klein, mittel, groß.
   *  Mittel (19,90 € und 14,90 €) hat der Eigentümer am 25.12.2026 festgelegt, klein und groß sind Vorschläge */
  adPrices: (env.AD_PRICES || '990,1990,3490,790,1490,2490,790,1490,2490').trim(),
  /** Nur Demo (dort gibt es keine Konsole): Wer als Erstes beitritt, ist Admin der Gruppe */
  groupsFirstAdmin: env.GROUPS_FIRST_ADMIN === 'true' && env.NODE_ENV !== 'production',
  /** Diese Konten können vorher schon bauen (dieselben wie bei den Läden), die Seiten sind dann nur über den Vorschau-Link zu sehen */
  localPreviewEmails: env.LOCAL === 'off' ? [] : (env.SHOPS_PREVIEW_EMAILS || env.PHONE_EXEMPT_EMAILS || '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean),
  /** Ohne bestätigte E-Mail-Adresse und Handynummer kommt niemand in die App (terms.ts contactOpen, Eigentümer 22.12.2026).
   *  Im Live-Betrieb immer an; die älteren Backend-Tests schalten nur diese Eingangssperre ab (CONTACT_GATE=off) */
  contactGate: env.NODE_ENV === 'production' || (env.CONTACT_CHECK !== 'off' && env.CONTACT_GATE !== 'off'),
  /** Konten ohne Handynummer-Pflicht (E-Mail-Adressen, mit Komma getrennt; die E-Mail muss trotzdem bestätigt sein).
   *  Nur auf Render eintragen, nie ins Repo schreiben – es ist öffentlich */
  /** Testkonten (testorders.ts): sehen Testaufträge, ihre Bestellungen gelten als Test. Leer = PHONE_EXEMPT_EMAILS. Nur auf Render eintragen */
  testerEmails: (env.TESTER_EMAILS || env.PHONE_EXEMPT_EMAILS || '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean),
  phoneExemptEmails: (env.PHONE_EXEMPT_EMAILS ?? '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean),
  adminKey: env.ADMIN_KEY ?? '',
  /** SMS-Versand: 'brevo' (nutzt BREVO_API_KEY, SMS-Guthaben bei Brevo nötig), 'twilio' oder leer = Entwicklungs-Postausgang.
   *  Ohne SMS_PROVIDER wird Twilio genommen, sobald TWILIO_* gesetzt sind. */
  sms: {
    provider: env.SMS_PROVIDER ?? (env.TWILIO_ACCOUNT_SID ? 'twilio' : ''),
    /** Absendername (max. 11 Zeichen, nur Buchstaben/Ziffern) */
    /** Erlaubte Ländervorwahlen für Bestätigungs-SMS (Schutz vor teurem SMS-Missbrauch ins Ausland), z. B. "49,43,41" */
    countries: (env.SMS_COUNTRIES ?? '49').split(',').map(c => c.trim().replace(/\D/g, '')).filter(Boolean),
    /** Höchstzahl Bestätigungs-SMS pro Tag insgesamt (Kostenbremse) */
    dailyLimit: Number(env.SMS_DAILY_LIMIT ?? 300),
    sender: (env.SMS_SENDER ?? 'BringMove').replace(/[^A-Za-z0-9]/g, '').slice(0, 11) || 'BringMove',
  },
  twilio: {
    sid: env.TWILIO_ACCOUNT_SID ?? '',
    token: env.TWILIO_AUTH_TOKEN ?? '',
    from: env.TWILIO_FROM ?? '',
  },
  /** Optionaler Expo-Access-Token für den Push-Versand */
  expoAccessToken: env.EXPO_ACCESS_TOKEN ?? '',
  pushEnabled: env.PUSH_ENABLED !== 'false',
  /** Optional: Ordner der gebauten Website (z. B. ../website/dist). Leer = API liefert keine Website aus. */
  websiteDir: env.WEBSITE_DIR ?? '',
  /** Optional: Ordner der exportierten Web-App (app/dist, gebaut mit EXPO_BASE_URL=/app). Wird unter /app/ ausgeliefert. */
  webAppDir: env.WEBAPP_DIR ?? '',
  /** Eigene Adressen für App und Geschäfte, z. B. app.bringmove.de und laden.bringmove.de; leer = bringmove.de/app und /laden (hosts.ts) */
  appHost: (env.APP_HOST ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
  shopHost: (env.SHOP_HOST ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
  /** Ordner der Support-Konsole (ausgeliefert unter /console/). Leer = keine Konsole. */
  consoleDir: env.CONSOLE_DIR ?? 'console',
  /** Jarvis (persönlicher Sprachassistent des Inhabers in der Konsole, jarvis.ts): ElevenLabs-Agent und optional ein API-Schlüssel.
   * Mit Schlüssel bekommt die Konsole nur kurzlebige, signierte Gesprächs-Links; ohne nur die Agent-ID. */
  jarvisAgentId: env.JARVIS_AGENT_ID ?? 'agent_8801ma82scgbf8vs9pfrc8g9859x',
  elevenlabsApiKey: env.ELEVENLABS_API_KEY ?? '',
  /** Passkeys (Fingerabdruck-Anmeldung der Konsole): Domain, für die die Schlüssel gelten – Standard: Host aus PUBLIC_URL ohne www. */
  webauthnRpId: env.WEBAUTHN_RP_ID ?? '',
  /** Öffentliche Adresse der Website – Ziel der Links in E-Mails (Bestätigen, Passwort zurücksetzen, Abmelden) */
  websiteUrl: (env.WEBSITE_URL ?? env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 4000}`).replace(/\/$/, ''),
  /** E-Mail-Versand. Ohne Anbieter landen Mails im Postausgang (GET /api/admin/emails). */
  email: {
    provider: env.EMAIL_PROVIDER ?? '',            // 'brevo' oder leer
    brevoKey: env.BREVO_API_KEY ?? '',
    fromAddress: env.EMAIL_FROM_ADDRESS ?? '',     // z. B. hallo@bringmove.de (Domain mit SPF/DKIM/DMARC)
    fromName: env.EMAIL_FROM_NAME ?? 'BringMove',
    replyTo: env.EMAIL_REPLY_TO ?? '',
    /** Absenderangaben im Fuß jeder Mail (Name, Anschrift) – Pflicht vor dem Livegang */
    footerAddress: env.EMAIL_FOOTER_ADDRESS ?? '',
    /** Ordner mit den Bildern der Mails (öffentliche https-Adresse). Standard: <Website>/assets/img/mail */
    imageUrl: env.EMAIL_IMAGE_URL ?? '',
  },
  /** Optional: OpenRouteService-Schlüssel für Fahrzeit über echte Straßen und genaue Adress-Koordinaten. Leer = Schätzung */
  orsKey: env.ORS_API_KEY ?? '',
  /** KI-Hilfe (ai.ts): aus, solange hier nicht ausdrücklich „test“ (nur freigegebene Konten) oder „on“ steht, auch in der Entwicklung */
  assistant: (env.ASSISTANT_ENABLED === 'on' || env.ASSISTANT_ENABLED === 'test' ? env.ASSISTANT_ENABLED : 'off') as 'off' | 'test' | 'on',
  mistralKey: env.MISTRAL_API_KEY ?? '',
  /** Anzeige aus Foto für alle mit KI-Hilfe; sonst nur Testkonten, bis die Datenschutzerklärung die Fotos nennt */
  aiPhoto: env.AI_PHOTO === 'on',
  aiPreviewEmails: (env.AI_PREVIEW_EMAILS || env.PHONE_EXEMPT_EMAILS || '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean),
  /** Monatsbudget in Euro. Mehr als 10 € nur nach Entscheidung des Eigentümers (31.12.2026) */
  aiMonthlyEuro: Math.min(10, Math.max(0, Number(env.AI_MONTHLY_EURO ?? 10) || 0)),
  /** Nur Browser-Demo: Fahrt wird simuliert, weil Kunde und Fahrer im selben Browser sind (kein echtes GPS) */
  simulateDrive: env.DEMO_SIMULATE_DRIVE === 'true' && env.NODE_ENV !== 'production',
  /** Zahlungsanbieter für die Kundenzahlung: 'test' (Testmodus, kein Geld) oder 'stripe' (sobald eingerichtet) */
  paymentProvider: env.PAYMENT_PROVIDER ?? 'test',
  /** true = Kunden zahlen direkt an Kurier bzw. Verkäufer, ohne Gebühren (Eigentümer 24.12.2026) */
  directPay,
  /** Laden-Abos (shopplans.ts): Preise in Cent „Plus Monat,Plus Jahr,Business Monat,Business Jahr“. Leer = Preise offen, keine Buchung.
   *  Nur auf dem Server eintragen, nicht ins Repo schreiben – es ist öffentlich */
  shopPlanPrices: (env.SHOP_PLAN_PRICES ?? '').trim(),
  /** Rechnungsangaben für die Laden-Abos per Überweisung (planorders.ts). Alle Angaben nur auf dem Server eintragen, nie ins Repo schreiben.
   *  vat: 'klein' (§ 19 UStG, keine Umsatzsteuer) oder Prozentsatz, der im Preis enthalten ist, z. B. '19'. Fehlt etwas, gibt es keine Bestellung. */
  invoice: { name: (env.INVOICE_NAME ?? '').trim(), address: (env.INVOICE_ADDRESS ?? '').trim(), iban: (env.INVOICE_IBAN ?? '').replace(/\s/g, '').toUpperCase(), taxId: (env.INVOICE_TAX_ID ?? '').trim(), vat: (env.INVOICE_VAT ?? '').trim() },
  /** Geschlossene Testphase: Registrierung nur mit diesem Einladungscode (leer = offen für alle) */
  betaCode: (env.BETA_CODE ?? '').trim(),
  /** Vorstart: App unter /app nur mit Zugangscode (BETA_CODE), sonst Seite „Die App startet bald“ (appgate.ts) */
  appClosed: env.LAUNCH_MODE === 'waitlist',
  /** AGB veröffentlicht? Nicht im Vorstart (LAUNCH_MODE=waitlist) und nicht bei „offen ohne AGB“ (open) → keine AGB-Zustimmung.
   * Sobald geprüfte AGB auf der Website stehen: LAUNCH_MODE entfernen, dann stimmen alle Konten einmal zu (terms.ts). */
  termsLive: !['waitlist', 'open'].includes(env.LAUNCH_MODE ?? ''),
  /** Aktuelle AGB-Fassung: bei geänderten AGB hochzählen → alle Konten stimmen beim nächsten Öffnen neu zu (terms.ts) */
  termsVersion: (env.TERMS_VERSION ?? '1').trim() || '1',
  /** „Mit Google anmelden“: OAuth-Client-ID (Typ Webanwendung) aus der Google Cloud Console; leer = aus */
  googleClientId: (env.GOOGLE_CLIENT_ID ?? '').trim(),
  /** „Mit Apple anmelden“: Services-ID aus dem Apple-Developer-Konto (z. B. de.bringmove.web); leer = aus */
  appleClientId: (env.APPLE_CLIENT_ID ?? '').trim(),
  /** Bei Apple hinterlegte Rückkehr-Adresse (Return URL); Standard: <Adresse der App>/login */
  appleRedirectUri: (env.APPLE_REDIRECT_URI ?? '').trim(),
  /** Vermittlungsprovision vom Lieferpreis in Prozent, trägt der Kurier; je Auftrag bei Bestätigung festgeschrieben (orders.fee_percent) */
  platformFeePercent: directPay ? 0 : Number(env.PLATFORM_FEE_PERCENT ?? 8),
  /** Feste Servicegebühr je Buchung, zahlt der Auftraggeber zusätzlich zum Lieferpreis (pricing.ts) */
  serviceFeeCents: directPay ? 0 : Number(env.SERVICE_FEE_CENTS ?? 299),
  /** Unverbindlicher Richtwert für reine Fahrtkosten bei privaten Mitnahmen mit dem Auto (Cent je km) – kein Höchstpreis */
  costGuideCentsPerKm: Math.max(1, Math.round(Number(env.COST_GUIDE_CENTS_PER_KM ?? 35)) || 35),
  /** Identitätsprüfung (kyc.ts): 'manual' = Team prüft in der Konsole; externer Dienstleister ist vorbereitet, aber nicht angeschlossen */
  kycProvider: (env.KYC_PROVIDER ?? 'manual').trim() || 'manual',
  /** Frist zur Stellungnahme bei Rückforderungen (Tage). Kein fester Standard: bis zur anwaltlichen Festlegung (H-21) gibt das Team
   *  die Frist je Fall an; ist CLAIM_STATEMENT_DAYS gesetzt, wird sie vorgeschlagen. 0 = nicht gesetzt. */
  claimStatementDays: Math.max(0, Math.round(Number(env.CLAIM_STATEMENT_DAYS ?? 0)) || 0),
  minPayoutCents: Math.round(Number(env.MIN_PAYOUT_EUR ?? 10) * 100),
  /** Schlüssel zum Verschlüsseln gespeicherter IBANs (Standard: abgeleitet vom JWT_SECRET) */
  payoutKey: env.PAYOUT_ENCRYPTION_KEY ?? '',
  sepa: { name: env.SEPA_DEBTOR_NAME ?? 'BringMove', iban: (env.SEPA_DEBTOR_IBAN ?? '').replace(/\s/g, '') },
  /** Auszahlungsschutz: Testverdienst und Fahrten ohne echte Kundenzahlung sind nicht auszahlbar – genau im Live-Betrieb.
   *  Umgehungsrisiko: Ohne NODE_ENV=production ist der Guthabenschutz aus (docs/SECURITY.md). Die SEPA-Prüfung gilt immer. */
  blockTestPayouts: env.NODE_ENV === 'production',
  /** Eigener Schlüssel nur für gespeicherte SEPA-Exportdateien (sepa-crypto.ts); im Live-Betrieb Pflicht für SEPA-Exporte */
  sepaExportKey: env.SEPA_EXPORT_KEY ?? '',
  /** Frühere SEPA-Exportschlüssel, nur zum Entschlüsseln älterer Exporte (durch Komma getrennt) */
  sepaExportKeyPrevious: (env.SEPA_EXPORT_KEY_PREVIOUS ?? '').split(',').map(s => s.trim()).filter(Boolean),
};
if (!config.payoutKey) config.payoutKey = 'payout:' + config.jwtSecret;

if (!config.jwtSecret) throw new Error('JWT_SECRET muss in Produktion gesetzt sein');
