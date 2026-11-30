/* BringMove Website – zentrale Konfiguration
 *
 * Alles, was vor der Veröffentlichung noch festgelegt werden muss, steht hier.
 * Leere Werte ('' / null) bedeuten: noch nicht vorhanden. Die Website blendet die
 * zugehörigen Elemente dann aus oder zeigt einen sauberen Hinweis – es werden nie Platzhalter-Links erzeugt.
 * `npm run check:release` listet alle noch offenen Punkte.
 */
export default {
  /** Öffentliche Adresse der Website, ohne Schrägstrich am Ende. Pflicht für Canonical-URLs, Sitemap und Social-Vorschau.
   *  OFFEN: Die endgültige Domain ist noch nicht festgelegt. Per Umgebungsvariable SITE_URL setzen. */
  siteUrl: (process.env.SITE_URL || '').replace(/\/$/, ''),

  /** Basis der API für das Wartelisten-Formular. '' = gleiche Domain (/api/...), empfohlen. */
  apiBase: process.env.API_BASE || '',

  /** App-Store-Links. Solange sie leer sind, zeigt die Website „Demnächst“ und bietet die Warteliste an. */
  apps: {
    ios: process.env.APP_STORE_URL || '',      // z. B. https://apps.apple.com/de/app/…
    android: process.env.PLAY_STORE_URL || '', // z. B. https://play.google.com/store/apps/details?id=…
  },

  /** Kontakt – OFFEN: keine echten Kontaktdaten hinterlegt. Bitte eintragen, sobald vorhanden. */
  contact: {
    email: process.env.CONTACT_EMAIL || '',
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
    impressum: false,
    datenschutz: false,
    agb: false,
  },
};
