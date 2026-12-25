/* BringMove Website – zentrale Konfiguration
 *
 * Alles, was vor der Veröffentlichung noch festgelegt werden muss, steht hier.
 * Leere Werte ('' / null) bedeuten: noch nicht vorhanden. Die Website blendet die
 * zugehörigen Elemente dann aus oder zeigt einen sauberen Hinweis – es werden nie Platzhalter-Links erzeugt.
 * `npm run build:release` listet alle noch offenen Punkte.
 */
// Eigene Adressen für App und Geschäfte: gelten nur zusammen, wie im Backend
const ownHosts = !!(process.env.APP_HOST && process.env.SHOP_HOST);

export default {
  /** Öffentliche Adresse der Website, ohne Schrägstrich am Ende (Canonical-URLs, Sitemap, Social-Vorschau).
   *  Hauptdomain ist bringmove.de; bringmove.com soll per 301 auf bringmove.de weiterleiten.
   *  Für lokale Tests: SITE_URL=http://localhost:8080 */
  siteUrl: (process.env.SITE_URL ?? 'https://bringmove.de').replace(/\/$/, ''),

  /** Bestätigung für die Google Search Console („HTML-Tag“, nur der Wert aus content="…"). Leer = kein Eintrag. Kein Geheimnis. */
  googleVerification: /^[\w-]{10,100}$/.test(process.env.GOOGLE_SITE_VERIFICATION ?? '') ? process.env.GOOGLE_SITE_VERIFICATION : '',

  /** Basis der API für das Wartelisten-Formular. '' = gleiche Domain (/api/...), empfohlen. */
  apiBase: process.env.API_BASE || '',

  /** App-Store-Links. Solange sie leer sind, zeigt die Website keine Store-Plaketten und bietet die Warteliste an. */
  apps: {
    ios: process.env.APP_STORE_URL || '',      // z. B. https://apps.apple.com/de/app/…
    android: process.env.PLAY_STORE_URL || '', // z. B. https://play.google.com/store/apps/details?id=…
  },

  /** Web-App (gleicher Server, siehe backend WEBAPP_DIR). Buttons „App öffnen“ / „Registrieren“ zeigen hierhin.
   *  Leer ('') = keine Web-App: Die Website bietet dann nur die Warteliste an. */
  webApp: ownHosts && (process.env.WEB_APP_URL !== '' || process.env.LAUNCH_MODE === 'open') ? `https://${process.env.APP_HOST}/` : (process.env.WEB_APP_URL ?? '/app/') || (process.env.LAUNCH_MODE === 'open' ? '/app/' : ''),
  // Bereich für Geschäfte auf eigener Adresse (backend/src/hosts.ts); leer = /laden/
  shopApp: ownHosts ? `https://${process.env.SHOP_HOST}/` : '',

  /** Kontakt */
  contact: {
    email: process.env.CONTACT_EMAIL || 'bringmove.de@gmail.com',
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
    /** Datenschutzerklärung der App (22.12.2026, nicht anwaltlich geprüft; veröffentlicht mit der Öffnung der App) */
    datenschutzApp: true,
    agb: false,
  },
};
