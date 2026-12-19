/* BringMove Website – zentrale Konfiguration
 *
 * Alles, was vor der Veröffentlichung noch festgelegt werden muss, steht hier.
 * Leere Werte ('' / null) bedeuten: noch nicht vorhanden. Die Website blendet die
 * zugehörigen Elemente dann aus oder zeigt einen sauberen Hinweis – es werden nie Platzhalter-Links erzeugt.
 * `npm run build:release` listet alle noch offenen Punkte.
 */
export default {
  /** Öffentliche Adresse der Website, ohne Schrägstrich am Ende (Canonical-URLs, Sitemap, Social-Vorschau).
   *  Hauptdomain ist bringmove.de; bringmove.com soll per 301 auf bringmove.de weiterleiten.
   *  Für lokale Tests: SITE_URL=http://localhost:8080 */
  siteUrl: (process.env.SITE_URL ?? 'https://bringmove.de').replace(/\/$/, ''),

  /** Basis der API für das Wartelisten-Formular. '' = gleiche Domain (/api/...), empfohlen. */
  apiBase: process.env.API_BASE || '',

  /** App-Store-Links. Solange sie leer sind, zeigt die Website „Demnächst“ und bietet die Warteliste an. */
  apps: {
    ios: process.env.APP_STORE_URL || '',      // z. B. https://apps.apple.com/de/app/…
    android: process.env.PLAY_STORE_URL || '', // z. B. https://play.google.com/store/apps/details?id=…
  },

  /** Web-App (gleicher Server, siehe backend WEBAPP_DIR). Buttons „App öffnen“ / „Registrieren“ zeigen hierhin.
   *  Leer ('') = keine Web-App: Die Website bietet dann nur die Warteliste an. */
  webApp: process.env.WEB_APP_URL ?? '/app/',

  /** Preise, wie die Website sie nennt (Entscheidung des Eigentümers, 17.12.2026):
   *  Der Anbieter bekommt seinen Preis voll, BringMove schlägt 8 % Vermittlungsprovision auf den Kundenpreis auf,
   *  keine Servicepauschale mehr. Achtung: Der App-Code (backend/src/pricing.ts) rechnet noch mit 10 % + 2 € –
   *  sobald er umgestellt ist, kann dieser Wert wieder aus dem Backend gelesen werden.
   *  Marktplatz unverändert: Käufer zahlen bei Zahlung über BringMove 5 % Servicegebühr (mind. 0,50 €). */
  pricing: {
    commissionPercent: 8,
    marketBuyerFeePercent: 5,
    marketBuyerFeeMin: 0.5,
  },

  /** Kontakt */
  contact: {
    email: process.env.CONTACT_EMAIL || 'bringmove@gmail.com',
  },

  /** Social-Media-Profile – nur eintragen, wenn die Profile existieren. */
  social: {
    instagram: '',
    tiktok: '',
    facebook: '',
  },

  /** Tracking / Conversion-Messung – standardmäßig AUS.
   *  Sobald hier eine ID steht, erscheint automatisch ein Einwilligungsbanner (Opt-in, § 25 TDDDG / DSGVO).
   *  Skripte der Anbieter werden erst nach Zustimmung geladen. Datenschutzerklärung und CSP vorher anpassen! */
  tracking: {
    metaPixelId: '',
    tiktokPixelId: '',
    ga4Id: '',
  },

  /** Rechtstexte: auf true setzen, sobald der finale, geprüfte Text in src/pages/… eingefügt ist.
   *  Solange false, wird die Seite mit „noindex“ ausgeliefert und als Entwurf gekennzeichnet. */
  legalReady: {
    impressum: true,
    datenschutz: true,
    agb: false,
  },
};
