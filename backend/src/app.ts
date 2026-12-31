import Fastify, { type FastifyInstance } from 'fastify';
import { hitsFor, recordHit, clearHits, throttle } from './ratelimit.ts';
import { forgetCancelReasons } from './cancelreasons.ts';
import { carryWanted, carryPledgeOf } from './carry.ts';
import { backupEnabled, backupDatabase } from './backup.ts';
import { registerBusinessRoutes } from './business.ts';
import { registerShopRoutes, forgetShops, shopsFor } from './shops.ts';
import { teamNews } from './teamnews.ts';
import { forgetServices, registerServiceRoutes, serviceActive, servicesLive, servicesTick, serviceThreadAccess, serviceThreadsOf } from './services.ts';
import { cleanupNearby, registerNearbyRoutes } from './nearby.ts';
import { adsTick, forgetAds, registerAdRoutes } from './bizads.ts';
import { registerLocalRoutes, forgetLocal, forgetLocalFollows, localCount, localFor } from './local.ts';
import { assertPhoneFree, assertPrivateAccount, changePhone, confirmPhone, phoneOf, assertShopSignup, forgetShopAccount, isShopAccount, markShopAccount, shopSignupOpen } from './shopaccount.ts';
import { registerShopExtraRoutes, shopReservationsTick } from './shopextras.ts';
import { shopPlansTick } from './shopplans.ts';
import { registerRecipientRoutes } from './recipients.ts';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import { mkdirSync, createWriteStream, unlinkSync } from 'node:fs';
import { assertPrivateDirSafe, filePath, privateName } from './files.ts';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createHash, randomBytes } from 'node:crypto';
import { verifyGoogleToken, googleEnabled } from './google.ts';
import { verifyAppleToken, appleEnabled } from './apple.ts';
import { paymentConfirmed } from './payments.ts';
import { registerTipRoutes } from './tips.ts';
import { privateLimitOut, requestTrade, rememberPrivateUsage, cleanupPrivateLimit } from './privatelimit.ts';
import { licenseFrom, courierStatus, withoutTrade, saveTradeFromOnboarding, uploadTrade, tradeOut, assertTradeReady, tradeOfDriver } from './trade.ts';
import { termsStamp, termsRequired, requireTerms, acceptTerms, requireVerifiedContact, contactOpen, assertContactDone, phoneExempt } from './terms.ts';
import { config } from './config.ts';
import { all, one, run, tx, id, now } from './db.ts';
import { HttpError, fail, str, num, isEmail, normPhone, nameProblem, maskPhone, district, street, strongPassword, shortName, berlinDate, addDays, SLOTS, CATEGORIES, DISTRICTS, slotAvailable, slotEnd, plateFrom, money } from './domain.ts';
import { birthDateProblem, plateFormat, realDate } from './regeln.ts';
import { hashPassword, verifyPassword, createSession, signToken, requireAuth, requireAdmin, hashCode, type Auth } from './auth.ts';
import { notify, postMessage, readChatNotes, unreadNotes, sendSms, smsConfigured } from './messaging.ts';
import * as O from './orders.ts';
import { registerAppGate } from './appgate.ts';
import { appBase, hostsOn, redirectFor, rewriteHost, setupHosts } from './hosts.ts';
import { registerWaitlist, cleanupWaitlist } from './waitlist.ts';
import { registerEmailRoutes, sendVerification, onEmailChanged, onPasswordChanged } from './email.ts';
import * as P from './payouts.ts';
import { setMethods } from './directpay.ts';
import { registerStaffRoutes, audit, requireStaff } from './staff.ts';
import { registerReceiptRoutes } from './receipts.ts';
import { registerRefundRoutes } from './refunds.ts';
import { liveTrack, navRoute } from './tracking.ts';
import { cleanupSharing, currentShare, endOnLogout, endSharingOf, recordPosition, setSharing, sharingOut } from './location.ts';
import { setArea, areaOf, RADIUS_OPTIONS } from './area.ts';
import { setAvailability, availabilityOut, availabilityOf, availabilitySummary } from './availability.ts';
import { canDrive, registerTeamRoutes, employerOf } from './team.ts';
import { reportIssue, reschedule, ISSUE_REASONS } from './issues.ts';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { stripMetadata } from './images.ts';
import { classifyCase } from './triage.ts';
import { registerServiceAreaRoutes } from './serviceareas.ts';
import { aiOut, cleanupAi, forgetAi, registerAiRoutes } from './ai.ts';
import { loadSwitches, registerSwitchRoutes } from './switches.ts';
import { registerCockpit } from './cockpit.ts';
import { registerActivity } from './activity.ts';
import { registerJarvis } from './jarvis.ts';
import { registerCampaigns } from './campaigns.ts';
import { registerSellerPayoutRoutes, openSellerMoney, onPayeeAccountDeleted } from './sellerpay.ts';
import { purgeChats, purgeThread } from './chatpurge.ts';
import { registerJob, pokeJobs, jobStatus, runDueJobs } from './jobs.ts';
import { sendDigests } from './email.ts';
import { messageFindings } from './contact.ts';
import { assertReply, freeText, isReply, repliesFor } from './chatreplies.ts';
import { assertChatOpen, assertIdentity, blockedAttempt, chatLocked, cleanupWatch, finishIdentity, forgetWatch, identityRequestOut, rememberSuspended } from './watch.ts';
import { cleanupGroups, forgetGroups, ownPhoto, registerGroupRoutes } from './groups.ts';
import { addPhoto, assertPersonMessage, cleanupPeople, forgetPeople, personHead, personThreadAccess, personThreadsOf, photosIn, readUntil, registerPeopleRoutes, touchPersonThread } from './people.ts';
import { refreshAllProviders, refreshProvider, rollingTotals, yearTotals } from './psttg.ts';
import { openHint, registerHintRoutes } from './hints.ts';
import { registerSupportBotRoutes, answerHandover, answerInChat, chatHelp, supportRole } from './supportbot.ts';
import { registerSubscriptionRoutes } from './subscription.ts';
import { kycProvider, driverChecks } from './kyc.ts';
import { customerCents, serviceCents } from './pricing.ts';
import { registerModerationRoutes, isReportReason, reportLabel } from './moderation.ts';
import { vehicleFromBody, vehicleInfo, catalog as vehicleCatalog } from './vehicles.ts';
import { driverModes, modesFrom, limitsOut, MODE_LABEL, type Mode } from './modes.ts';
import { registerListingRoutes, listingThreadAccess, listingThreadsOf, pauseListings } from './listings.ts';
import { addDocument, reviewSelfie, cleanupDocuments, cleanupOrphanDocuments, forgetDocumentsOf, removeDocumentFiles } from './documents.ts';
import { registerPrivacyRoutes } from './privacy.ts';
import { chatPerson, customerPublic, setBio } from './profile.ts';
import { registerSnippetRoutes } from './snippets.ts';
import { registerMarketRoutes, marketTick, checkSavedSearches, itemThreadAccess, itemThreadsOf, onAccountDeleted, assertItemMessage, touchItemThread, transportFor, linkTransport, remindPromotions } from './market.ts';
import { registerCompanyRoutes, createCompany, companyOut, saveCompanyDetails, companyName } from './company.ts';
import * as WP from './webpush.ts';
import { webPushEnabled } from './webpush.ts';

/** Die eine Lieferadresse (bei Altbeständen: „Lieferadresse“ bevorzugt, sonst die erste) */
function homeAddress(uid: string) {
  const a = one(`SELECT street, zip, district, floor, elevator FROM addresses WHERE user_id = ? ORDER BY (label = 'Lieferadresse') DESC, rowid LIMIT 1`, uid);
  return a ? { street: a.street, zip: a.zip, district: a.district, floor: a.floor ?? 0, elevator: !!a.elevator } : null;
}

let webAppFallback: ((reply: any) => any) | null = null, shopFallback: ((req: any, reply: any) => any) | null = null;
/** Aktuelles JS-Paket der Web-App (z. B. /app/_expo/static/js/web/entry-abc.js) – alte, noch offene App-Versionen laden sich damit neu (app/src/lib/update.ts) */
let webBundle: string | null = null, shopBundle: string | null = null;
const bundleIn = (html: string) => /\/_expo\/static\/js\/web\/[^"']+\.js/.exec(html)?.[0] ?? null;

export async function buildApp(): Promise<FastifyInstance> {
  webAppFallback = null; webBundle = null; shopBundle = null; shopFallback = null;
  setupHosts();
  const app = Fastify({ rewriteUrl: req => rewriteHost(req), trustProxy: config.trustProxy, logger: config.dev && !process.env.NODE_TEST_CONTEXT ? { level: 'info' } : false, bodyLimit: 1_000_000 });
  // HSTS: Browser nutzen ein Jahr lang nur noch https. Bewusst ohne includeSubDomains/preload: andere Dienste unter bringmove.de (Mail, one.com) bleiben unberührt
  if (config.publicUrl.startsWith('https://')) app.addHook('onRequest', async (_req, reply) => { reply.header('strict-transport-security', 'max-age=31536000'); });
  // Alte Adressen (bringmove.de/app, /laden) und Seiten der Website auf den eigenen Adressen. 302: lässt sich jederzeit zurücknehmen
  app.addHook('onRequest', async (req, reply) => { const to = req.method === 'GET' || req.method === 'HEAD' ? redirectFor(req, req.originalUrl) : null; if (to) return reply.header('cache-control', 'no-store').redirect(to); });
  await app.register(cors, { origin: true, credentials: true, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });
  await app.register(multipart, { limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
  mkdirSync(config.uploadDir, { recursive: true });
  // Prüfunterlagen: eigener Ordner, nie statisch ausgeliefert (files.ts); nur der Server-Nutzer darf hinein
  assertPrivateDirSafe(); mkdirSync(config.privateDir, { recursive: true, mode: 0o700 });
  await app.register(staticFiles, { root: resolve(config.uploadDir), prefix: '/uploads/', decorateReply: false,
    setHeaders: res => { res.header('x-content-type-options', 'nosniff'); res.header('content-security-policy', "default-src 'none'; sandbox"); } }); // Fotos sind nur Fotos, nie eine Seite

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) });
    if (err.validation || err.statusCode === 400) return reply.status(400).send({ error: 'bad_request', message: err.message });
    if (err.code === 'FST_REQ_FILE_TOO_LARGE') return reply.status(413).send({ error: 'too_large', message: 'Das Foto ist zu groß (max. 8 MB).' });
    app.log.error(err);
    return reply.status(500).send({ error: 'server', message: 'Unerwarteter Fehler. Bitte versuche es erneut.' });
  });

  const B = (req: any) => (req.body ?? {}) as Record<string, any>;
  // commit: welcher Stand läuft (setzt Render beim Build), damit sich ein Deploy von außen prüfen lässt
  app.get('/api/health', async () => ({ ok: true, time: now(), commit: (process.env.RENDER_GIT_COMMIT ?? '').slice(0, 7) || null }));
  app.get('/api/vehicles', async () => vehicleCatalog());
  app.get('/api/meta', async () => ({ categories: CATEGORIES, slots: SLOTS, districts: Object.entries(DISTRICTS).map(([zip, d]) => ({ zip, name: d.name })), today: berlinDate(), maxValue: 100, paymentTest: !config.directPay && config.paymentProvider !== 'stripe', paymentMode: config.directPay ? 'direct' : 'platform', // direct = Kunden zahlen direkt an Kurier und Verkäufer, keine Gebühren (directpay.ts)
    beta: !!config.betaCode, shopSignup: shopSignupOpen(), /* ohne Einladungscode, auch im Vorstart */ shopOpen: config.local || (config.shops && !config.betaCode && !config.appClosed), local: config.local, /* öffentliche Seiten von Geschäften */ localSites: localCount(), groups: config.groups, market: config.market, ads: config.ads, nearby: config.nearby, services: servicesLive(), /* Wegbeschreibung in der App */ navigation: !!config.orsKey, contactGate: config.contactGate, terms: config.termsLive, googleClientId: googleEnabled() ? config.googleClientId : null, apple: appleEnabled() ? { clientId: config.appleClientId, redirectUri: config.appleRedirectUri || `${appBase()}/login` } : null, webBundle, shopBundle, webPush: webPushEnabled() ? WP.vapid().publicKey : null,
    // Auftraggeber: Lieferpreis + Servicegebühr; Kurier: Lieferpreis − Provision (pricing.ts). costGuide = unverbindlicher Fahrtkosten-Richtwert
    fees: { serviceFee: config.serviceFeeCents / 100, commissionPercent: config.platformFeePercent }, costGuide: { perKm: config.costGuideCentsPerKm / 100 } }));

  /* ================= Konto ================= */
  /** as = Profil dieser Sitzung. Ein Kurierkonto kann zusätzlich als Kunde genutzt werden (POST /api/me/profile): gleiches Konto, gleiche Nummer */
  function me(uid: string, as?: string) {
    const u = one('SELECT * FROM users WHERE id = ?', uid) ?? fail(404, 'not_found', 'Konto nicht gefunden.');
    const role = u!.role === 'driver' && as === 'customer' ? 'customer' : u!.role;
    const d = role === 'driver' ? one('SELECT * FROM drivers WHERE user_id = ?', uid) : null;
    const out: Record<string, any> = {
      id: u!.id, role, profiles: u!.role === 'driver' ? ['driver', 'customer'] : [u!.role], email: u!.email, firstName: u!.first_name, lastName: u!.last_name, middleName: u!.middle_name,
      initials: (u!.first_name[0] + u!.last_name[0]).toUpperCase(), phone: maskPhone(phoneOf(u!)), phoneVerified: !!u!.phone_verified,
      emailVerified: !!u!.email_verified,
      avatarUrl: u!.avatar_upload ? O.uploadUrl(one('SELECT file FROM uploads WHERE id = ?', u!.avatar_upload)?.file ?? null) : null,
      avatarId: u!.avatar_upload ?? null, // Upload-ID, damit das Profilbild auch im Festpreis-Angebot genutzt werden kann
      bio: u!.bio ?? null,
      identityStatus: u!.identity_status, birthDate: u!.birth_date, settings: JSON.parse(u!.settings),
      contactCheck: config.contactCheck, registration: { steps: 2, done: 1 + (u!.phone_verified || !config.contactCheck || phoneExempt(u!.email) ? 1 : 0) }, // Konto + Handynummer; Kunden ohne Ausweisprüfung
      addresses: all('SELECT id, label, street, zip, district FROM addresses WHERE user_id = ?', uid),
      homeAddress: homeAddress(uid),
      unreadNotifications: unreadNotes(uid),
      unreadMessages: unreadMessages(uid),
      termsRequired: termsRequired(u!),
      ai: aiOut(uid), // KI-Hilfe: verfügbar und eingeschaltet? null = nichts zeigen (ai.ts)
      shops: shopsFor(uid), // Läden und Abos sichtbar? (live nur für die Vorschau-Konten)
      local: localFor(uid), // eigene Webseite bauen (local.ts)
      shopAccount: isShopAccount(uid), // Konto nur für ein Geschäft: eigener Bereich in der App (shopaccount.ts)
      hasShop: !!one('SELECT 1 FROM shops WHERE owner_id = ? UNION SELECT 1 FROM shop_staff WHERE user_id = ?', uid, uid), hasSite: !!one('SELECT 1 FROM local_sites WHERE owner_id = ?', uid),
      identityRequest: identityRequestOut(uid), // Ausweis vom Team angefordert (watch.ts)
      contactOpen: contactOpen(u!), // Eingangssperre: was noch bestätigt werden muss (null = drin)
    };
    if (d) {
      const pub = O.driverPublic(uid)!;
      out.driver = {
        verification: d.verification, rejectReason: d.reject_reason, caseId: d.case_id, selfieStatus: d.selfie_status, lastSelfieAt: d.last_selfie_at,
        // Was wirklich geprüft ist – „ok“ erst nach der Freigabe, nie allein wegen des Selfie-Standardwerts
        checks: driverChecks(d), hint: openHint(uid),
        online: !!d.online, vehicle: { plate: d.vehicle_plate, area: d.vehicle_area, custom: d.vehicle_custom, ...vehicleInfo(d) }, modes: driverModes(d), workArea: areaOf(d),
        availability: { ...availabilityOf(d), summary: availabilitySummary(availabilityOf(d)) },
        rating: pub.rating, ratingCount: pub.ratingCount, completedRides: pub.rides,
        // Live-Standort: nur gesetzt, solange der Kurier ihn für einen Auftrag teilt
        locationSharing: currentShare(uid),
        accountType: d.account_type, trade: tradeOut(d), privateLimit: privateLimitOut(uid),
      };
      // Teamfahrer: für welches Unternehmen; Firmenkonto: Größe des Teams
      if (d.account_type === 'employee' && d.company_id) out.employer = { id: d.company_id, name: companyName(d.company_id) };
      if (d.account_type === 'company') out.driver.teamSize = one(`SELECT COUNT(*) n FROM drivers WHERE company_id = ? AND account_type = 'employee'`, uid)!.n;
      if (d.account_type === 'company') out.company = companyOut(uid);
    }
    out.accountType = d?.account_type === 'company' ? 'company' : role;
    return out;
  }

  /* Registrierung: role = 'customer' | 'driver' | 'company' (Transportunternehmen = Fahrerkonto mit Firmendaten) | 'shop' (Geschäft, shopaccount.ts) */
  /** Vorstart: neue Konten nur mit Einladungscode. Geschäfte brauchen keinen, sobald LOCAL=on ist (eigener Eingang, appgate.ts) */
  function assertInvited(b: Record<string, any>) {
    if (b.role === 'shop' && config.local) return;
    if (config.betaCode && String(b.betaCode ?? '').trim().toLowerCase() !== config.betaCode.toLowerCase()) fail(403, 'beta_code', 'Für die Registrierung brauchst du im Moment einen Einladungscode. Bitte gib einen gültigen Einladungscode ein.');
    if (!config.betaCode && config.appClosed) fail(403, 'app_closed', 'Die App startet bald. Trag dich auf bringmove.de auf die Warteliste ein, dann sagen wir dir Bescheid.');
  }
  /** Neues Konto anlegen (Registrierung mit Passwort oder über Google) */
  async function createAccount(b: Record<string, any>, opts: { email: string; passwordHash: string; firstName: string; lastName: string; googleSub?: string; appleSub?: string; device?: string }) {
    const kind = b.role === 'company' ? 'company' : b.role === 'driver' ? 'driver' : b.role === 'shop' ? 'shop' : 'customer';
    const role = kind === 'customer' || kind === 'shop' ? 'customer' : 'driver';
    assertInvited(b);
    if (b.acceptTerms !== true) fail(400, 'terms', 'Bitte stimme den AGB und der Datenschutzerklärung zu.');
    if (kind === 'shop') assertShopSignup(opts.email);
    if (one('SELECT 1 FROM users WHERE email = ?', opts.email)) fail(409, 'email_taken', kind === 'shop' ? 'Zu dieser E-Mail gibt es bereits ein Konto. Nimm für dein Geschäft bitte eine andere E-Mail-Adresse.' : 'Zu dieser E-Mail gibt es bereits ein Konto.');
    if (!opts.firstName || !opts.lastName) fail(400, 'validation', 'Bitte gib Vor- und Nachnamen an.');
    const badName = nameProblem(opts.firstName) ?? nameProblem(opts.lastName); if (badName) fail(400, 'name', badName);
    const uid = id('u');
    if (!b.phone && !phoneExempt(opts.email)) {
      if (kind === 'shop') fail(400, 'phone', 'Bitte gib eine Handynummer an. Es darf dieselbe sein wie in deinem privaten Konto.');
      if (kind !== 'customer') fail(400, 'phone', 'Bitte gib eine Handynummer an, damit Kunden dich bei der Übergabe erreichen.');
      if (config.contactGate) fail(400, 'phone', 'Bitte gib deine Handynummer an. Wir schicken dir einen Code per SMS.');
    }
    const phone = b.phone ? normPhone(String(b.phone)) : null;
    tx(() => {
      run('INSERT INTO users (id, role, email, password_hash, first_name, last_name, phone, birth_date, terms_accepted_at, terms_version, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        uid, role, opts.email, opts.passwordHash, opts.firstName, opts.lastName, phone, realDate(str(b, 'birthDate', { optional: true, max: 10 }) || '') ? String(b.birthDate).trim() : null, now(), termsStamp(), now());
      if (opts.googleSub) run('UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ?', opts.googleSub, uid);
      if (opts.appleSub) run('UPDATE users SET apple_sub = ?, email_verified = 1 WHERE id = ?', opts.appleSub, uid);
      if (role === 'driver') run(`INSERT INTO drivers (user_id, verification, account_type) VALUES (?, 'incomplete', ?)`, uid, kind === 'company' ? 'company' : 'individual');
      if (kind === 'company') createCompany(uid, b);
      if (kind === 'shop') markShopAccount(uid);
      postMessage(`support:${uid}`, null, kind === 'company' ? 'Willkommen bei BringMove! Bei Fragen zur Prüfung deines Unternehmens sind wir hier für dich da.' : kind === 'shop' ? 'Willkommen bei BringMove! Bei Fragen zu deinem Laden sind wir hier für dich da.' : 'Willkommen bei BringMove! Bei Fragen zu deinem Transport sind wir hier für dich da.');
    });
    if (!opts.googleSub && !opts.appleSub) await sendVerification(uid);
    const sess = createSession(uid, role, opts.device);
    return { token: sess.token, user: me(uid) };
  }

  app.post('/api/auth/register', async req => {
    const b = B(req);
    // Massen-Registrierung bremsen (nur im Betrieb – Tests und Demo legen viele Konten von einer Adresse an)
    if (!config.dev) throttle('register:' + req.ip, 10, 60 * 60_000, 'Von deinem Anschluss wurden gerade sehr viele Konten angelegt. Bitte versuche es in einer Stunde noch einmal.');
    const email = str(b, 'email', { max: 120 }).toLowerCase(); if (!isEmail(email)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse ein.');
    assertInvited(b);
    if (b.acceptTerms !== true) fail(400, 'terms', 'Bitte stimme den AGB und der Datenschutzerklärung zu.');
    const pw = str(b, 'password', { max: 200 }); strongPassword(pw);
    return createAccount(b, { email, passwordHash: hashPassword(pw), firstName: str(b, 'firstName', { max: 60 }), lastName: str(b, 'lastName', { max: 60 }), device: str(b, 'device', { optional: true, max: 80 }) });
  });

  /* Mit Google/Apple anmelden/registrieren: bekanntes Konto → anmelden; gleiche bestätigte E-Mail → verknüpfen;
     neu ohne role → needsSignup (App zeigt das Registrierungsformular ohne Passwort) */
  async function socialLogin(b: Record<string, any>, col: 'google_sub' | 'apple_sub', ident: { sub: string; email: string; firstName: string; lastName: string }) {
    const device = str(b, 'device', { optional: true, max: 80 });
    let u = one(`SELECT * FROM users WHERE ${col} = ? AND deleted_at IS NULL`, ident.sub);
    if (!u) {
      // Bestehendes Konto mit derselben (vom Anbieter bestätigten) E-Mail: verknüpfen
      u = one(`SELECT * FROM users WHERE email = ? AND deleted_at IS NULL AND ${col} IS NULL`, ident.email);
      if (u) run(`UPDATE users SET ${col} = ?, email_verified = 1 WHERE id = ?`, ident.sub, u.id);
    }
    if (u) {
      if (u.blocked_at) fail(403, 'blocked', 'Dein Konto ist gesperrt. Bitte wende dich an bringmove.de@gmail.com.');
      const sess = createSession(u.id, u.role, device);
      return { token: sess.token, user: me(u.id) };
    }
    if (!b.role) return { needsSignup: true, email: ident.email, firstName: ident.firstName, lastName: ident.lastName };
    const firstName = str(b, 'firstName', { optional: true, max: 60 }) || ident.firstName, lastName = str(b, 'lastName', { optional: true, max: 60 }) || ident.lastName;
    // zufälliges Passwort: wer später eins möchte, nutzt „Passwort vergessen“
    return createAccount(b, { email: ident.email, passwordHash: hashPassword(randomBytes(16).toString('hex') + 'Aa1!'), firstName, lastName, device, ...(col === 'google_sub' ? { googleSub: ident.sub } : { appleSub: ident.sub }) });
  }
  app.post('/api/auth/google', async req => {
    const b = B(req);
    throttle('googleip:' + req.ip, 30, 15 * 60_000, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
    return socialLogin(b, 'google_sub', await verifyGoogleToken(b.credential));
  });
  /* Apple schickt den Namen nur bei der ersten Anmeldung an die App – sie gibt ihn als firstName/lastName mit */
  app.post('/api/auth/apple', async req => {
    const b = B(req);
    throttle('appleip:' + req.ip, 30, 15 * 60_000, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
    const a = await verifyAppleToken(b.credential);
    return socialLogin(b, 'apple_sub', { ...a, firstName: str(b, 'firstName', { optional: true, max: 60 }) || '', lastName: str(b, 'lastName', { optional: true, max: 60 }) || '' });
  });

  app.post('/api/auth/login', async req => {
    const b = B(req); const email = String(b.email ?? '').trim().toLowerCase();
    // Schutz vor Passwort-Raten: 10 Fehlversuche je Adresse oder 50 je Client in 15 Minuten
    const lockMsg = 'Zu viele Fehlversuche. Bitte versuche es in 15 Minuten erneut oder setze dein Passwort zurück.';
    if (hitsFor('login:' + email, 15 * 60_000) >= 10 || hitsFor('loginip:' + req.ip, 15 * 60_000) >= 50) fail(429, 'locked', lockMsg);
    const u = one('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL', email);
    if (!u || !verifyPassword(String(b.password ?? ''), u.password_hash)) { recordHit('login:' + email); recordHit('loginip:' + req.ip); fail(401, 'invalid_login', 'E-Mail oder Passwort ist falsch.'); }
    clearHits('login:' + email);
    if (u!.blocked_at) fail(403, 'blocked', 'Dein Konto ist gesperrt. Bitte wende dich an bringmove.de@gmail.com.');
    const s = createSession(u!.id, u!.role, str(b, 'device', { optional: true, max: 80 }));
    return { token: s.token, user: me(u!.id) };
  });
  app.post('/api/auth/logout', async req => { const a = requireAuth(req); run('UPDATE sessions SET revoked = 1 WHERE id = ?', a.sid); endOnLogout(a.userId); return { ok: true }; });

  app.get('/api/me', async req => (a => me(a.userId, a.role))(requireAuth(req)));
  /** AGB-Zustimmung nachholen (Testkonten zum offiziellen Start, neue AGB-Fassung) */
  app.post('/api/me/terms', async req => {
    const a = requireAuth(req);
    if (B(req).accept !== true) fail(400, 'terms', 'Bitte stimme den AGB zu.');
    acceptTerms(a.userId);
    return me(a.userId, a.role);
  });
  app.patch('/api/me', async req => {
    const a = requireAuth(req), b = B(req);
    if ('middleName' in b) run('UPDATE users SET middle_name = ? WHERE id = ?', str(b, 'middleName', { optional: true, max: 60 }) || null, a.userId);
    if ('email' in b) {
      const e = str(b, 'email').toLowerCase(); if (!isEmail(e)) fail(400, 'validation', 'Bitte gib eine gültige E-Mail-Adresse ein.');
      if (one('SELECT 1 FROM users WHERE email = ? AND id != ?', e, a.userId)) fail(409, 'email_taken', 'Diese E-Mail wird bereits verwendet.');
      const old = one('SELECT email FROM users WHERE id = ?', a.userId)!.email as string;
      run('UPDATE users SET email = ? WHERE id = ?', e, a.userId);
      if (old.toLowerCase() !== e) await onEmailChanged(a.userId, old);
    }
    if ('phone' in b) changePhone(normPhone(str(b, 'phone')), a.userId);
    if (b.settings) {
      const cur = JSON.parse(one('SELECT settings FROM users WHERE id = ?', a.userId)!.settings);
      for (const k of ['updates', 'reminders', 'emails', 'easy', 'online']) if (typeof b.settings[k] === 'boolean') cur[k] = b.settings[k];
      if (['blau', 'dunkel', 'gruen', 'glas'].includes(b.settings.design)) cur.design = b.settings.design; // Farben der App
      run('UPDATE users SET settings = ? WHERE id = ?', JSON.stringify(cur), a.userId);
    }
    return me(a.userId, a.role);
  });
  app.post('/api/me/password', async req => {
    const a = requireAuth(req), b = B(req);
    const u = one('SELECT password_hash FROM users WHERE id = ?', a.userId)!;
    if (!verifyPassword(String(b.current ?? ''), u.password_hash)) fail(400, 'wrong_password', 'Das aktuelle Passwort ist falsch.');
    const pw = str(b, 'next'); strongPassword(pw);
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), a.userId);
    run('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?', a.userId, a.sid);
    await onPasswordChanged(a.userId);
    return { ok: true };
  });

  /* Handynummer per SMS bestätigen */
  app.post('/api/me/phone/send-code', async req => {
    const a = requireAuth(req), b = B(req);
    const phone = b.phone ? normPhone(String(b.phone)) : phoneOf(one('SELECT id, phone FROM users WHERE id = ?', a.userId)!) ?? fail(400, 'phone', 'Bitte gib deine Handynummer ein.');
    assertPhoneFree(phone, a.userId);
    const last = one('SELECT expires_at FROM phone_codes WHERE user_id = ?', a.userId);
    if (last && last.expires_at - 9 * 60_000 > now()) fail(429, 'too_fast', 'Bitte warte eine Minute, bevor du einen neuen Code anforderst.');
    // Schutz vor SMS-Missbrauch (jede SMS kostet): nur erlaubte Länder, Limits pro Nummer, Konto, Gerät/IP und Tag
    if (!config.sms.countries.some(c => phone.startsWith('+' + c))) fail(400, 'phone_country', 'Bitte gib eine deutsche Handynummer ein.');
    if (smsConfigured()) {
      const slow = 'Zu viele Codes angefordert. Bitte versuche es in einer Stunde noch einmal.';
      throttle('smsphone:' + phone, 4, 60 * 60_000, slow, 'too_many_codes');
      throttle('smsuser:' + a.userId, 6, 24 * 60 * 60_000, 'Zu viele Codes angefordert. Bitte versuche es morgen noch einmal oder schreib uns.', 'too_many_codes');
      throttle('smsip:' + req.ip, 10, 60 * 60_000, slow, 'too_many_codes');
      throttle('sms:all', config.sms.dailyLimit, 24 * 60 * 60_000, 'Der SMS-Versand ist gerade ausgelastet. Bitte versuche es später noch einmal.', 'sms_busy');
    }
    const code = String(100000 + Math.floor(Math.random() * 900000));
    run('INSERT OR REPLACE INTO phone_codes (user_id, phone, code_hash, expires_at, attempts) VALUES (?,?,?,?,0)', a.userId, phone, hashCode(code), now() + 10 * 60_000);
    const status = await sendSms(phone, `BringMove: Dein Bestätigungscode lautet ${code}. Er ist 10 Minuten gültig.`);
    if (status.startsWith('error')) { run('DELETE FROM phone_codes WHERE user_id = ?', a.userId); fail(502, 'sms_failed', /error 40[123]/.test(status) ? 'Unser SMS-Versand ist gerade gestört. An deiner Nummer liegt es nicht. Bitte versuche es später noch einmal.' : 'Die SMS konnte nicht gesendet werden. Prüfe die Nummer oder versuche es gleich noch einmal.'); }
    return { ok: true, phone: maskPhone(phone), ...(config.dev && !smsConfigured() ? { devCode: code } : {}) };
  });
  app.post('/api/me/phone/verify', async req => {
    const a = requireAuth(req), b = B(req);
    const c = one('SELECT * FROM phone_codes WHERE user_id = ?', a.userId) ?? fail(400, 'no_code', 'Bitte fordere zuerst einen Code an.');
    if (c!.expires_at < now()) fail(400, 'expired', 'Der Code ist abgelaufen. Fordere einen neuen an.');
    if (c!.attempts >= 5) fail(423, 'locked', 'Zu viele Fehlversuche. Fordere einen neuen Code an.');
    if (hashCode(String(b.code ?? '').trim()) !== c!.code_hash) { run('UPDATE phone_codes SET attempts = attempts + 1 WHERE user_id = ?', a.userId); fail(400, 'wrong_code', 'Der Code stimmt nicht.'); }
    assertPhoneFree(c!.phone, a.userId);
    tx(() => { confirmPhone(c!.phone, a.userId); run('DELETE FROM phone_codes WHERE user_id = ?', a.userId); });
    return me(a.userId, a.role);
  });
  /** Profil wechseln: nur Kurierkonten haben zwei (Kurier und Kunde). Gleiche Sitzung, gleiches Konto – Sperre, Nummer und Löschung gelten für beide */
  app.post('/api/me/profile', async req => {
    const a = requireAuth(req), to = B(req).profile;
    if (to !== 'customer' && to !== 'driver') fail(400, 'validation', 'Bitte wähle ein Profil.');
    if (one('SELECT role FROM users WHERE id = ?', a.userId)!.role !== 'driver') fail(403, 'forbidden', 'Zu diesem Konto gibt es kein Kurierprofil.');
    return { token: signToken({ sub: a.userId, sid: a.sid, role: to }), user: me(a.userId, to) };
  });
  /* Identität (Ausweisfotos). Produktiv an einen Ident-Dienst anbinden; hier Prüfung durch Admin oder automatisch im Dev-Modus */
  app.post('/api/me/identity', async req => {
    const a = requireAuth(req), b = B(req);
    if (!Array.isArray(b.photoIds) || b.photoIds.length < 1) fail(400, 'photos', 'Bitte fotografiere deinen Ausweis.');
    tx(() => {
      // Ausweisfotos als Prüfunterlage speichern (nur in der Support-Konsole sichtbar, nicht öffentlich)
      b.photoIds.slice(0, 4).forEach((pid: string, i: number) => addDocument(a.userId, String(pid), i === 0 ? 'id_front' : 'id_back'));
      run('UPDATE users SET identity_status = ? WHERE id = ?', config.autoApproveIdentity ? 'verified' : 'pending', a.userId);
      if (config.autoApproveIdentity) finishIdentity(a.userId);
    });
    return me(a.userId, a.role);
  });

  /* Feste Lieferadresse des Kunden (eine pro Konto): Ziel neuer Anfragen, jederzeit änderbar */
  app.put('/api/me/home-address', async req => {
    const a = requireAuth(req), b = B(req);
    const zip = str(b, 'zip'); const d = district(zip, 'Lieferadresse');
    const floor = b.floor === undefined || b.floor === '' ? 0 : Number(b.floor);
    if (!Number.isInteger(floor) || floor < -1 || floor > 20) fail(400, 'validation', 'Bitte prüfe das Stockwerk.');
    tx(() => {
      run('DELETE FROM addresses WHERE user_id = ?', a.userId);
      run('INSERT INTO addresses (id, user_id, label, street, zip, district, floor, elevator) VALUES (?,?,?,?,?,?,?,?)', id('a'), a.userId, 'Lieferadresse', street(b, 'street', 'Lieferadresse'), zip, d.name, floor, b.elevator ? 1 : 0);
    });
    return homeAddress(a.userId);
  });
  app.delete('/api/me/home-address', async req => { run('DELETE FROM addresses WHERE user_id = ?', requireAuth(req).userId); return { ok: true }; });
  app.get('/api/me/addresses', async req => all('SELECT id, label, street, zip, district FROM addresses WHERE user_id = ?', requireAuth(req).userId));
  app.post('/api/me/addresses', async req => {
    const a = requireAuth(req), b = B(req);
    if (one('SELECT COUNT(*) n FROM addresses WHERE user_id = ?', a.userId)!.n >= 5) fail(400, 'limit', 'Maximal 5 Adressen.');
    const zip = str(b, 'zip'); const aid = id('a');
    run('INSERT INTO addresses (id, user_id, label, street, zip, district) VALUES (?,?,?,?,?,?)', aid, a.userId, str(b, 'label', { max: 40 }), street(b, 'street', 'Adresse'), zip, district(zip, 'Adresse').name);
    return one('SELECT id, label, street, zip, district FROM addresses WHERE id = ?', aid);
  });
  app.patch('/api/me/addresses/:aid', async req => {
    const a = requireAuth(req), b = B(req), { aid } = req.params as any;
    one('SELECT 1 FROM addresses WHERE id = ? AND user_id = ?', aid, a.userId) ?? fail(404, 'not_found', 'Adresse nicht gefunden.');
    const zip = str(b, 'zip');
    run('UPDATE addresses SET label = ?, street = ?, zip = ?, district = ? WHERE id = ?', str(b, 'label', { max: 40 }), street(b, 'street', 'Adresse'), zip, district(zip, 'Adresse').name, aid);
    return one('SELECT id, label, street, zip, district FROM addresses WHERE id = ?', aid);
  });
  app.delete('/api/me/addresses/:aid', async req => { const a = requireAuth(req); run('DELETE FROM addresses WHERE id = ? AND user_id = ?', (req.params as any).aid, a.userId); return { ok: true }; });

  app.get('/api/me/sessions', async req => {
    const a = requireAuth(req);
    return all('SELECT id, device, last_seen_at FROM sessions WHERE user_id = ? AND revoked = 0 ORDER BY last_seen_at DESC', a.userId).map(s => ({ id: s.id, device: s.device, lastSeenAt: s.last_seen_at, current: s.id === a.sid }));
  });
  app.delete('/api/me/sessions/:sid', async req => { const a = requireAuth(req); run('UPDATE sessions SET revoked = 1 WHERE id = ? AND user_id = ?', (req.params as any).sid, a.userId); return { ok: true }; });
  app.delete('/api/me/sessions', async req => { const a = requireAuth(req); run('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?', a.userId, a.sid); return { ok: true }; });
  app.post('/api/me/push-token', async req => {
    const a = requireAuth(req), b = B(req);
    run('INSERT OR REPLACE INTO push_tokens (token, user_id, platform, created_at) VALUES (?,?,?,?)', str(b, 'token', { max: 200 }), a.userId, str(b, 'platform', { optional: true, max: 20 }), now());
    return { ok: true };
  });
  // Web-Push (Browser/Web-App): Abo speichern bzw. entfernen – webpush.ts
  app.post('/api/me/web-push', async req => {
    const a = requireAuth(req);
    if (!webPushEnabled()) fail(503, 'push_off', 'Mitteilungen sind gerade nicht verfügbar.');
    WP.saveSubscription(a.userId, B(req).subscription); return { ok: true };
  });
  app.delete('/api/me/web-push', async req => { const a = requireAuth(req); WP.removeSubscription(str(B(req), 'endpoint', { max: 1000 }), a.userId); return { ok: true }; });
  app.delete('/api/me', async req => {
    const a = requireAuth(req);
    // Konsolen-Zugänge (Mitarbeiter, Inhaber) nie über die App löschen: sonst sperrt sich z. B. der letzte Inhaber selbst aus.
    // Deaktivieren geht in der Konsole unter „Team“ (staff.ts, dort bleibt mindestens ein aktiver Inhaber).
    if (a.role === 'admin' || one(`SELECT 1 FROM users WHERE id = ? AND role = 'admin'`, a.userId) || one('SELECT 1 FROM staff WHERE user_id = ?', a.userId))
      fail(409, 'staff_account', 'Dieses Konto ist ein Zugang zur BringMove-Konsole und kann nicht in der App gelöscht werden. Ein Inhaber kann es in der Konsole unter „Team“ deaktivieren.');
    const active = one(`SELECT 1 FROM orders WHERE (customer_id = ? OR driver_id = ?) AND status IN ('confirmed','at_pickup','in_transit','at_dropoff')`, a.userId, a.userId);
    if (active) fail(409, 'active_order', 'Konto löschen ist nicht möglich, solange ein Auftrag läuft. Schließe zuerst deinen aktiven Auftrag ab.');
    if (serviceActive(a.userId)) fail(409, 'active_order', 'Konto löschen ist nicht möglich, solange eine Arbeit bei „Helfer & Handwerker“ gebucht ist. Schließe sie zuerst ab oder sag sie ab.');
    const open = openSellerMoney(a.userId);
    if (open) fail(409, 'open_sales', `Konto löschen ist noch nicht möglich: ${money(open)} aus Verkäufen sind noch nicht bei dir angekommen. Schließe laufende Verkäufe ab und richte dein Auszahlungskonto ein (Marktplatz → Verkaufserlöse).`);
    // Neue (private) Prüfunterlagen werden mit dem Konto gelöscht, Altbestand vorerst nicht (documents.ts) – Dateien erst nach der Transaktion
    const docFiles = tx(() => {
      run(`UPDATE orders SET status = 'cancelled', cancelled_by = 'customer', cancelled_at = ? WHERE customer_id = ? AND status = 'open'`, now(), a.userId);
      run(`UPDATE offers SET status = 'withdrawn' WHERE driver_id = ? AND status = 'pending'`, a.userId);
      rememberPrivateUsage(a.userId); rememberSuspended(a.userId); forgetWatch(a.userId);
      onAccountDeleted(a.userId); forgetAi(a.userId); forgetServices(a.userId); forgetShops(a.userId); forgetAds(a.userId); run('DELETE FROM nearby_hidden WHERE user_id = ?', a.userId); forgetLocal(a.userId); forgetLocalFollows(a.userId); forgetGroups(a.userId); forgetPeople(a.userId); forgetShopAccount(a.userId);
      onPayeeAccountDeleted(a.userId);
      run(`UPDATE users SET deleted_at = ?, email = ?, first_name = 'Gelöschtes', last_name = 'Konto', phone = NULL, middle_name = NULL, avatar_upload = NULL, bio = NULL, google_sub = NULL, apple_sub = NULL WHERE id = ?`, now(), `deleted-${a.userId}@bringmove.invalid`, a.userId);
      run('UPDATE sessions SET revoked = 1 WHERE user_id = ?', a.userId);
      run('DELETE FROM push_tokens WHERE user_id = ?', a.userId); run('DELETE FROM addresses WHERE user_id = ?', a.userId);
      // Geschäfte → Kunden: Empfängerdaten (Name, E-Mail) der eigenen Lieferungen mit löschen (recipients.ts)
      run('DELETE FROM order_recipients WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)', a.userId);
      run('DELETE FROM order_details WHERE order_id IN (SELECT id FROM orders WHERE customer_id = ?)', a.userId);
      forgetCancelReasons(a.userId);
      return forgetDocumentsOf(a.userId);
    });
    removeDocumentFiles(docFiles);
    return { ok: true };
  });

  /* ================= Profilbild + Über mich (alle Konten, profile.ts) ================= */
  app.put('/api/me/bio', async req => {
    const a = requireAuth(req);
    setBio(a.userId, B(req).bio);
    return me(a.userId, a.role);
  });
  app.post('/api/me/avatar', async req => {
    const a = requireAuth(req);
    const uploadId = str(B(req), 'uploadId', { max: 60 });
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', uploadId, a.userId) ?? fail(400, 'upload', 'Foto nicht gefunden. Bitte lade es erneut hoch.');
    run('UPDATE users SET avatar_upload = ? WHERE id = ?', uploadId, a.userId);
    return me(a.userId, a.role);
  });
  app.delete('/api/me/avatar', async req => {
    const a = requireAuth(req);
    run('UPDATE users SET avatar_upload = NULL WHERE id = ?', a.userId);
    return me(a.userId, a.role);
  });

  /* ================= Fotos ================= */
  app.post('/api/uploads', async req => {
    const a = requireAuth(req);
    throttle('upload:' + a.userId, 120, 60 * 60_000, 'Du hast in der letzten Stunde sehr viele Fotos hochgeladen. Bitte warte etwas.');
    const file = await req.file() ?? fail(400, 'no_file', 'Keine Datei gesendet.');
    if (!/^image\/(jpeg|png|webp|heic)$/.test(file!.mimetype)) fail(400, 'type', 'Nur Fotos (JPG, PNG, WEBP, HEIC) sind erlaubt.');
    // ?purpose=document: Ausweis, Führerschein, Selfie, Gewerbenachweis → ab dem ersten Moment privat, ohne Link (files.ts)
    const isDoc = (req.query as any)?.purpose === 'document';
    // Endung aus dem Bildtyp, nie aus dem mitgeschickten Dateinamen (sonst ließe sich eine .html-Datei ablegen)
    const base = `${randomBytes(16).toString('hex')}${{ 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic' }[file!.mimetype] ?? '.jpg'}`;
    const stored = isDoc ? privateName(base) : base, path = filePath(stored);
    await pipeline(file!.file, createWriteStream(path, isDoc ? { mode: 0o600 } : undefined));
    if (file!.file.truncated) { try { unlinkSync(path); } catch { /* schon weg */ } fail(413, 'too_large', 'Das Foto ist zu groß (max. 8 MB).'); }
    // Standort, Gerät und Aufnahmezeit aus dem Foto entfernen (images.ts) – in der Browser-Demo gibt es keine Datei
    { const raw = readFileSync(path) as unknown;
      if (raw instanceof Uint8Array && raw.length) { const clean = stripMetadata(raw); if (clean !== raw) writeFileSync(path, clean); } }
    const uid = id('up'); run('INSERT INTO uploads (id, user_id, file, mime, created_at) VALUES (?,?,?,?,?)', uid, a.userId, stored, file!.mimetype, now());
    return { id: uid, url: O.uploadUrl(stored) };
  });

  /* ================= Aufträge (Kunde) ================= */
  /** Preis-Richtwert im Buchungsassistenten – auch für Gäste, nichts wird gespeichert */
  app.post('/api/orders/estimate', async req => O.estimateFor(B(req), serviceCents()));
  // Wie viele Kuriere würden wir anfragen? (cargo.ts) Nur eine Zahl, auch für Gäste
  app.post('/api/orders/fit', async req => { throttle('fit:' + req.ip, 120, 60_000); let uid: string | null = null; if (req.headers.authorization) { try { uid = requireAuth(req).userId; } catch { uid = null; } } return O.couriersFor(B(req), uid); });
  app.post('/api/orders', async req => {
    const a = requireAuth(req, 'customer'); assertPrivateAccount(a.userId); const b = B(req); requireTerms(a.userId); assertIdentity(a.userId);
    // Transport zu einem Marktplatz-Kauf: Gegenstand und Abholung kommen aus dem Kauf, nicht vom Käufer
    const pid = b.purchaseId ? String(b.purchaseId) : null;
    if (pid) { Object.assign(b, transportFor(pid, a.userId)); delete b.listingId; }
    if (b.listingId) requireVerifiedContact(a.userId, 'zu buchen');
    const o = O.createOrder(a, b);
    if (pid) linkTransport(pid, o.id, slotEnd(o.win_date, o.win_slot));
    return { ...O.orderView(O.getOrder(o.id)!, a), ...(o.notified === undefined ? {} : { notified: o.notified }) };
  });
  app.get('/api/orders', async req => {
    const a = requireAuth(req, 'customer'); O.expireOrders();
    const q = req.query as any;
    const rows = all('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC', a.userId);
    const list = rows.map(o => O.orderView(o, a));
    if (q.scope === 'active') return list.filter(o => O.isActive(o.status));
    if (q.scope === 'past') return list.filter(o => ['delivered', 'cancelled', 'expired'].includes(o.status));
    return list;
  });
  app.patch('/api/orders/:oid', async req => { const a = requireAuth(req, 'customer'); return O.orderView(O.updateOrder(a, (req.params as any).oid, B(req)), a); });
  app.get('/api/orders/:oid', async req => { const a = requireAuth(req); return O.orderView(O.getOrder((req.params as any).oid)!, a); });
  // Kleines Kundenprofil (profile.ts): nur für Kuriere, und nur zu einem Auftrag, den sie gerade sehen dürfen
  app.get('/api/orders/:oid/customer', async req => { const a = requireAuth(req, 'driver'); const o = O.getOrder((req.params as any).oid)!; O.orderView(o, a); return customerPublic(o.customer_id); });
  app.get('/api/orders/:oid/offers', async req => {
    const a = requireAuth(req, 'customer'); const o = O.getOrder((req.params as any).oid)!;
    if (o.customer_id !== a.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    return all(`SELECT * FROM offers WHERE order_id = ? AND status = 'pending' ORDER BY price_cents`, o.id).map(f => ({ id: f.id, mode: f.mode ?? 'car', price: customerCents(f.price_cents) / 100, deliveryPrice: f.price_cents / 100, kind: f.kind ?? null, helpers: f.helpers ?? o.helpers ?? 0, requestedHelpers: o.helpers ?? 0, carryWanted: carryWanted(o), carryTo: carryPledgeOf(f.id), at: f.updated_at, driver: O.driverPublic(f.driver_id) }));
  });
  app.post('/api/orders/:oid/offers/:fid/accept', async req => { const a = requireAuth(req, 'customer'); requireTerms(a.userId); assertIdentity(a.userId); requireVerifiedContact(a.userId, 'zu buchen'); const p = req.params as any; return O.orderView(O.acceptOffer(a, p.oid, p.fid, B(req))!, a); });
  app.post('/api/orders/:oid/cancel', async req => { const a = requireAuth(req, 'customer'); return O.orderView(O.cancelByCustomer(a, (req.params as any).oid, (req.body ?? {}) as any)!, a); });
  app.post('/api/orders/:oid/reveal-code', async req => { const a = requireAuth(req, 'customer'); return O.orderView(O.revealCode(a, (req.params as any).oid)!, a); });
  app.post('/api/orders/:oid/delay/respond', async req => { const a = requireAuth(req, 'customer'); return O.orderView(O.respondDelay(a, (req.params as any).oid, !!B(req).accept)!, a); });
  app.post('/api/orders/:oid/rating', async req => { const a = requireAuth(req); return O.orderView(O.rateOrder(a, (req.params as any).oid, B(req))!, a); });
  app.get('/api/orders/:oid/track', async req => {
    const a = requireAuth(req); const o = O.getOrder((req.params as any).oid)!;
    if (o.customer_id !== a.userId && !canDrive(o, a.userId)) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    return liveTrack(o, a.userId);
  });
  app.post('/api/orders/:oid/route', async req => { const a = requireAuth(req, 'driver'); return navRoute(O.getOrder((req.params as any).oid)!, a.userId, B(req)); });

  /* ================= Fahrer ================= */
  app.get('/api/driver/market', async req => O.market(requireAuth(req, 'driver'), (req.query as any).sort, (req.query as any).all === '1'));
  app.get('/api/driver/market/others', async req => O.marketOthers(requireAuth(req, 'driver'), (req.query as any).all === '1'));
  app.post('/api/orders/:oid/issue', async req => reportIssue(requireAuth(req, 'driver'), (req.params as any).oid, B(req)));
  app.post('/api/orders/:oid/reschedule', async req => reschedule(requireAuth(req), (req.params as any).oid, B(req)));
  app.get('/api/issue-reasons', async () => ISSUE_REASONS);
  app.patch('/api/driver/area', async req => setArea(requireAuth(req, 'driver').userId, B(req)));
  app.get('/api/driver/availability', async req => availabilityOut(requireAuth(req, 'driver').userId));
  app.patch('/api/driver/availability', async req => { const uid = requireAuth(req, 'driver').userId; O.driverRow(uid); return setAvailability(uid, B(req)); });
  app.get('/api/driver/area', async req => ({ ...areaOf(O.driverRow(requireAuth(req, 'driver').userId)!), radiusOptions: RADIUS_OPTIONS, districts: Object.entries(DISTRICTS).map(([zip, d]) => ({ zip, name: d.name })) }));
  app.get('/api/driver/offers', async req => {
    const a = requireAuth(req, 'driver');
    return all(`SELECT f.*, o.id oid FROM offers f JOIN orders o ON o.id = f.order_id WHERE f.driver_id = ? AND NOT (o.driver_id = ? AND o.status != 'open') ORDER BY f.updated_at DESC`, a.userId, a.userId)
      .map(f => { const o = O.getOrder(f.oid)!; return { id: f.id, price: f.price_cents / 100, helpers: f.helpers ?? o.helpers ?? 0, status: f.status, at: f.updated_at, order: { id: o.id, title: o.title, image: O.uploadUrl(o.image), size: o.size } }; });
  });
  app.get('/api/driver/rides', async req => {
    const a = requireAuth(req, 'driver');
    return all(`SELECT * FROM orders WHERE (driver_id = ? OR assigned_driver_id = ?) AND status IN ('delivered','cancelled') ORDER BY COALESCE(delivered_at, cancelled_at, created_at) DESC`, a.userId, a.userId).map(o => ({ ...O.orderView(o, a), customerRating: one(`SELECT stars FROM ratings WHERE order_id = ? AND from_role = 'customer'`, o.id)?.stars ?? null }));
  });
  app.get('/api/driver/ride', async req => {
    const a = requireAuth(req, 'driver'); const list = O.upcomingRides(a.userId);
    return { ride: list[0] ? O.orderView(list[0], a) : null, upcoming: list.slice(1).map(o => O.orderView(o, a)) };
  });
  app.post('/api/driver/online', async req => {
    const a = requireAuth(req, 'driver'); const on = !!B(req).online;
    if (on) O.assertCanWork(a.userId, false); else endSharingOf(a.userId, 'offline');
    run('UPDATE drivers SET online = ? WHERE user_id = ?', on ? 1 : 0, a.userId); return me(a.userId, a.role);
  });
  app.post('/api/driver/location', async req => {
    const a = requireAuth(req, 'driver'), b = B(req);
    return recordPosition(a.userId, b);
  });
  app.post('/api/driver/onboarding', async req => {
    const a = requireAuth(req, 'driver'), b = B(req);
    const d = O.driverRow(a.userId)!;
    if (!['incomplete', 'rejected'].includes(d.verification)) fail(409, 'state', 'Deine Unterlagen wurden bereits eingereicht.');
    if (d.account_type === 'company') {
      // Firmendaten können im selben Aufruf mitkommen (b.company) oder vorher per PUT /api/company gespeichert sein
      if (b.company) saveCompanyDetails(a.userId, b.company);
      if (!one('SELECT submitted_at FROM companies WHERE user_id = ?', a.userId)?.submitted_at) fail(400, 'company', 'Bitte gib zuerst die Daten deines Unternehmens an.');
    }
    const birthDate = str(b, 'birthDate'), wrong = birthDateProblem(birthDate, berlinDate()); // gleiche Regel wie in der App (regeln.ts)
    if (wrong) fail(400, wrong.code, wrong.text);
    for (const pid of [...(b.idPhotoIds ?? []), b.selfiePhotoId]) one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', String(pid ?? ''), a.userId) ?? fail(400, 'photos', 'Bitte lade Ausweis (2 Fotos) und Selfie hoch.');
    if ((b.idPhotoIds ?? []).length < 2) fail(400, 'photos', 'Bitte fotografiere Vorder- und Rückseite deines Ausweises.');
    // Transportarten: Auto braucht die Bestätigung zum Führerschein (trade.ts), Fahrzeug und Kennzeichen; Fahrrad und zu Fuß nur Ausweis + Selfie
    const modes = b.modes == null ? ['car'] as Mode[] : modesFrom(b.modes);
    const car = modes.includes('car');
    const license = car ? licenseFrom(a.userId, b) : null;
    if (d.account_type === 'individual') saveTradeFromOnboarding(a.userId, b);
    const veh = car ? vehicleFromBody(b) : { type: null, model: null, custom: null, area: null }; // Katalogmodell oder „Anderes Fahrzeug“
    const plate0 = car ? plateFrom(b, 'vehiclePlate') : null;
    const status = kycProvider().start(a.userId).status;
    tx(() => {
      addDocument(a.userId, b.idPhotoIds[0], 'id_front'); addDocument(a.userId, b.idPhotoIds[1], 'id_back'); addDocument(a.userId, b.selfiePhotoId, 'selfie');
      license?.save(d.account_type === 'individual' ? courierStatus(b.trade)! : 'commercial');
    });
    run('UPDATE users SET first_name = ?, last_name = ?, birth_date = ? WHERE id = ?', str(b, 'firstName', { max: 60 }), str(b, 'lastName', { max: 60 }), birthDate, a.userId);
    run(`UPDATE drivers SET verification = ?, verified_at = ?, reject_reason = NULL, selfie_status = 'ok', last_selfie_at = ?, vehicle_type = ?, vehicle_model = ?, vehicle_custom = ?, vehicle_plate = ?, vehicle_area = ?, modes = ? WHERE user_id = ?`,
      status, status === 'verified' ? now() : null, now(), veh.type, veh.model, veh.custom, plate0, veh.area, modes.join(','), a.userId);
    return me(a.userId, a.role);
  });
  app.post('/api/driver/trade', async req => {
    const a = requireAuth(req, 'driver');
    // Privat → Gewerbe: erst nach der Prüfung ohne Grenze (privatelimit.ts); vor der Freigabe des Kontos wie bisher direkt
    if (withoutTrade(a.userId) && O.driverRow(a.userId)!.verification === 'verified') requestTrade(a.userId, B(req).photoId); else uploadTrade(a.userId, B(req).photoId);
    return me(a.userId, a.role);
  });
  app.post('/api/driver/selfie', async req => {
    const a = requireAuth(req, 'driver'), b = B(req);
    one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', b.photoId, a.userId) ?? fail(400, 'photos', 'Bitte nimm ein Selfie auf.');
    addDocument(a.userId, b.photoId, 'selfie');
    // Das Team gleicht das Selfie mit dem Ausweisfoto ab (reviewSelfie). Nur mit AUTO_APPROVE_DRIVERS sofort bestätigt.
    if (config.autoApproveDrivers) {
      run(`UPDATE drivers SET selfie_status = 'ok', last_selfie_at = ? WHERE user_id = ?`, now(), a.userId);
      notify(a.userId, { type: 'selfie_ok', title: 'Live-Selfie bestätigt', body: 'Du kannst wieder online gehen.', important: true });
    } else {
      run(`UPDATE drivers SET selfie_status = 'checking', online = 0 WHERE user_id = ?`, a.userId);
    }
    return me(a.userId, a.role);
  });
  app.patch('/api/driver/vehicle', async req => {
    const a = requireAuth(req, 'driver'), b = B(req); const d = O.driverRow(a.userId)!;
    if (!driverModes(d).includes('car')) fail(409, 'no_car', 'Du bist ohne Auto unterwegs. Ein Auto fügst du unter „Transportarten“ hinzu.');
    const veh = vehicleFromBody(b, { model: 'model', custom: 'custom', type: 'type', area: 'area' });
    const plate = plateFrom(b, 'plate'), oldPlate = plateFormat(d.vehicle_plate ?? '') ?? d.vehicle_plate; // andere Schreibweise ist keine Änderung
    const recheck = veh.type !== d.vehicle_type || plate !== oldPlate || (veh.model ?? null) !== (d.vehicle_model ?? null) || (veh.custom ?? null) !== (d.vehicle_custom ?? null);
    if (recheck && O.activeRide(a.userId)) fail(409, 'active_ride', 'Während einer aktiven Lieferfahrt kannst du Fahrzeugdaten nicht ändern.');
    O.assertRidesFit(a.userId, { vehicle_type: veh.type, vehicle_model: veh.model ?? null, vehicle_custom: veh.custom ?? null, vehicle_area: veh.area ?? null });
    run(`UPDATE drivers SET vehicle_type = ?, vehicle_model = ?, vehicle_custom = ?, vehicle_plate = ?, vehicle_area = ?${recheck && d.verification === 'verified' ? `, verification = 'pending', online = 0` : ''} WHERE user_id = ?`, veh.type, veh.model, veh.custom, plate, veh.area, a.userId);
    // Anderes Fahrzeug (nicht nur Kennzeichen): Festpreis-Angebote brauchen ein neues Foto, unpassende Angebote entfallen
    const changed = veh.type !== d.vehicle_type || (veh.model ?? null) !== (d.vehicle_model ?? null) || (veh.custom ?? null) !== (d.vehicle_custom ?? null);
    const pausedListings = changed ? pauseListings(a.userId, 'vehicle') : 0;
    O.withdrawUnfit(a.userId); // auch bei anderer Ladefläche
    return { recheck, pausedListings, user: me(a.userId, a.role) };
  });
  /** Transportarten ändern. Weglassen geht, sobald keine gebuchte Fahrt mehr damit läuft; das Auto neu dazunehmen braucht die Bestätigung zum Führerschein, das Fahrzeug und eine neue Prüfung */
  app.patch('/api/driver/modes', async req => {
    const a = requireAuth(req, 'driver'), b = B(req); const d = O.driverRow(a.userId)!;
    const modes = modesFrom(b.modes), before = driverModes(d);
    O.assertModeFree(a.userId, before.filter(m => !modes.includes(m)));
    const addsCar = modes.includes('car') && !before.includes('car');
    if (addsCar) {
      if (O.activeRide(a.userId)) fail(409, 'active_ride', 'Während einer aktiven Lieferfahrt kannst du das nicht ändern.');
      const license = licenseFrom(a.userId, b);
      const veh = vehicleFromBody(b); const plate = plateFrom(b, 'vehiclePlate');
      tx(() => license.save(courierStatus(tradeOfDriver(a.userId)) ?? 'commercial'));
      run(`UPDATE drivers SET vehicle_type = ?, vehicle_model = ?, vehicle_custom = ?, vehicle_plate = ?, vehicle_area = ?${d.verification === 'verified' && !config.autoApproveDrivers ? `, verification = 'pending', online = 0` : ''} WHERE user_id = ?`,
        veh.type, veh.model, veh.custom, plate, veh.area, a.userId);
    }
    run('UPDATE drivers SET modes = ? WHERE user_id = ?', modes.join(','), a.userId);
    // Angebote nur mit dem, was der Kurier noch hat; ein neu eingetragenes Auto braucht ein neues Foto
    const pausedListings = pauseListings(a.userId, 'mode') + (addsCar ? pauseListings(a.userId, 'vehicle') : 0);
    O.withdrawUnfit(a.userId);
    return { pausedListings, recheck: addsCar && d.verification === 'verified' && !config.autoApproveDrivers, user: me(a.userId, a.role) };
  });
  app.get('/api/modes', async () => ({ labels: MODE_LABEL, limits: limitsOut() }));
  app.post('/api/orders/:oid/direct/accept', async req => { const a = requireAuth(req, 'driver'); requireVerifiedContact(a.userId, 'Buchungen anzunehmen'); return O.orderView(O.acceptDirect(a, (req.params as any).oid), a); });
  app.post('/api/orders/:oid/direct/decline', async req => { const a = requireAuth(req, 'driver'); return O.orderView(O.declineDirect(a, (req.params as any).oid, B(req)), a); });
  app.post('/api/orders/:oid/offer', async req => { const a = requireAuth(req, 'driver'); requireTerms(a.userId); requireVerifiedContact(a.userId, 'Angebote abzugeben'); return O.makeOffer(a, (req.params as any).oid, B(req)); });
  app.delete('/api/orders/:oid/offer', async req => { const a = requireAuth(req, 'driver'); O.withdrawOffer(a, (req.params as any).oid); return { ok: true }; });
  const rideAction = (path: string, fn: (a: Auth, oid: string, b: any) => any) =>
    app.post(`/api/orders/:oid/${path}`, async req => { const a = requireAuth(req, 'driver'); return O.orderView(fn(a, (req.params as any).oid, B(req)), a); });
  rideAction('set-off', (a, o) => O.setOff(a, o));
  rideAction('arrive-pickup', (a, o, b) => O.arrivePickup(a, o, b));
  rideAction('confirm-pickup', (a, o, b) => O.confirmPickup(a, o, b));
  rideAction('arrive-dropoff', (a, o) => O.arriveDropoff(a, o));
  rideAction('confirm-delivery', (a, o, b) => O.confirmDelivery(a, o, b));
  app.get('/api/driver/location-sharing', async req => sharingOut(requireAuth(req, 'driver').userId));
  app.post('/api/orders/:oid/location-sharing', async req => { const a = requireAuth(req, 'driver'); setSharing(a, (req.params as any).oid, B(req)); return sharingOut(a.userId); });
  rideAction('delay', (a, o, b) => O.reportDelay(a, o, b));
  rideAction('driver-cancel', (a, o, b) => O.cancelByDriver(a, o, b));

  /* Verdienst & Auszahlung */
  app.get('/api/driver/earnings', async req => {
    const a = requireAuth(req, 'driver'); refreshProvider(a.userId);
    return { ...P.earningsOverview(a, Number((req.query as any).week ?? 0) || 0), years: yearTotals(a.userId), rolling: rollingTotals(a.userId) };
  });
  // Teamfahrer werden über ihr Unternehmen bezahlt
  const noEmployee = (uid: string) => { if (employerOf(uid)) fail(403, 'employee', 'Du fährst für ein Unternehmen – ausgezahlt wird an dein Unternehmen.'); };
  app.put('/api/driver/payout-account', async req => { const a = requireAuth(req, 'driver'); noEmployee(a.userId); requireVerifiedContact(a.userId, 'ein Auszahlungskonto zu hinterlegen'); return P.setAccount(a, B(req)); });
  // Womit Kunden den Kurier direkt bezahlen können (directpay.ts)
  app.put('/api/driver/pay-methods', async req => { const a = requireAuth(req, 'driver'); noEmployee(a.userId); return { payMethods: setMethods(a.userId, B(req).methods) }; });
  app.delete('/api/driver/payout-account', async req => P.deleteAccount(requireAuth(req, 'driver')));
  app.post('/api/driver/payouts', async req => { const a = requireAuth(req, 'driver'); noEmployee(a.userId); requireVerifiedContact(a.userId, 'eine Auszahlung zu beantragen'); return P.requestPayout(a); });
  app.get('/api/admin/payouts', async req => { requireAdmin(req); return P.listPayouts((req.query as any).status); });
  // Handelnde Person wie im allgemeinen Audit-Hook (Inhaber/Administration oder „Admin-Schlüssel“) – für die eigenen Protokolleinträge
  const actorOf = (req: any) => { try { return req.staff ?? (req.headers['x-admin-key'] || req.auth ? requireStaff(req) : null); } catch { return null; } };
  app.post('/api/admin/payouts/:pid/:status', async (req) => {
    requireAdmin(req); const { pid, status } = req.params as any;
    if (!['processing', 'paid', 'failed'].includes(status)) fail(400, 'status', 'Unbekannter Status.');
    const b = B(req);
    return P.setPayoutStatus(pid, status, b.reason, actorOf(req), typeof b.expected === 'string' ? b.expected : undefined);
  });
  app.get('/api/admin/payouts.sepa.xml', async (req, reply) => { requireAdmin(req); const xml = P.sepaExport(actorOf(req)); reply.header('content-type', 'application/xml').header('content-disposition', 'attachment; filename="bringmove-auszahlungen.xml"'); return xml; });
  // SEPA in zwei Schritten (Plan 2.8.7): erstellen (Transaktion), danach die gespeicherte Datei abrufen – wiederholbar, ohne Statusänderung
  app.post('/api/admin/sepa-exports', async req => { requireAdmin(req); return P.createSepaExport(actorOf(req)); });
  app.get('/api/admin/sepa-exports', async req => { requireAdmin(req); return P.listSepaExports(); });
  app.get('/api/admin/sepa-exports/:id.xml', async (req, reply) => {
    requireAdmin(req); const f = P.fetchSepaExport((req.params as any).id, actorOf(req));
    reply.header('content-type', 'application/xml').header('content-disposition', `attachment; filename="bringmove-${f.msgId}.xml"`)
      .header('x-sepa-fetch-count', String(f.fetchCount)).header('x-sepa-deviations', String(f.deviations));
    return f.xml;
  });

  app.get('/api/drivers/:did/reviews', async req => {
    requireAuth(req); const did = (req.params as any).did;
    const pub = O.driverPublic(did) ?? fail(404, 'not_found', 'Kurier nicht gefunden.');
    // Freigabe: beide haben bewertet oder 14 Tage vergangen
    const reviews = all(`SELECT r.stars, CASE WHEN r.comment_hidden = 1 THEN NULL ELSE r.comment END AS comment, r.created_at, u.first_name, u.last_name FROM ratings r JOIN orders o ON o.id = r.order_id JOIN users u ON u.id = o.customer_id
      WHERE o.driver_id = ? AND r.from_role = 'customer' AND (EXISTS (SELECT 1 FROM ratings r2 WHERE r2.order_id = r.order_id AND r2.from_role = 'driver') OR r.created_at < ?) ORDER BY r.created_at DESC LIMIT 20`, did, now() - 14 * 86400_000)
      .map(r => ({ name: shortName(r.first_name, r.last_name), stars: r.stars, comment: r.comment, at: r.created_at }));
    return { driver: pub, reviews };
  });

  /* ================= Benachrichtigungen ================= */
  app.get('/api/notifications', async req => {
    const a = requireAuth(req);
    run('DELETE FROM notifications WHERE user_id = ? AND read = 1 AND created_at < ?', a.userId, now() - 90 * 86400_000);
    return all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', a.userId).map(n => ({ id: n.id, type: n.type, title: n.title, body: n.body, ...JSON.parse(n.data), important: !!n.important, read: !!n.read, at: n.created_at }));
  });
  app.delete('/api/notifications', async req => { run('DELETE FROM notifications WHERE user_id = ?', requireAuth(req).userId); return { ok: true }; });
  app.delete('/api/notifications/:nid', async req => { run('DELETE FROM notifications WHERE id = ? AND user_id = ?', (req.params as any).nid, requireAuth(req).userId); return { ok: true }; });
  /** Mehrere auf einmal löschen (Auswahl im Postfach) */
  const picked = (v: unknown): string[] => { if (!Array.isArray(v) || !v.length || v.length > 500 || v.some(x => typeof x !== 'string')) fail(400, 'invalid', 'Bitte wähle aus, was gelöscht werden soll.'); return [...new Set(v as string[])]; };
  app.post('/api/notifications/delete', async req => {
    const a = requireAuth(req), ids = picked((req.body as any)?.ids);
    tx(() => ids.forEach(id => run('DELETE FROM notifications WHERE id = ? AND user_id = ?', id, a.userId)));
    return { ok: true };
  });
  app.post('/api/notifications/read-all', async req => { run('UPDATE notifications SET read = 1 WHERE user_id = ?', requireAuth(req).userId); return { ok: true }; });
  app.post('/api/notifications/:nid/read', async req => { run('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?', (req.params as any).nid, requireAuth(req).userId); return { ok: true }; });

  /* ================= Chat ================= */
  function threadsOf(uid: string) {
    const orders = all(`SELECT id, title, image, customer_id, driver_id, assigned_driver_id, status, win_date, win_slot FROM orders WHERE (customer_id = ? OR driver_id = ? OR assigned_driver_id = ?) AND driver_id IS NOT NULL`, uid, uid, uid);
    const list = orders.map(o => ({ thread: `order:${o.id}`, orderId: o.id, title: o.customer_id === uid ? userNameSafe(o.assigned_driver_id ?? o.driver_id) : `${userNameSafe(o.customer_id)} (Kunde)`, subtitle: o.title, image: O.uploadUrl(o.image), canWrite: O.isRide(o.status), other: { id: (o.customer_id === uid ? o.assigned_driver_id ?? o.driver_id : o.customer_id) as string, photo: null as string | null } }));
    list.unshift({ thread: `support:${uid}`, orderId: null as any, title: 'BringMove Support', subtitle: '', image: null, canWrite: true, other: null as any });
    // other = Gesprächspartner für das Bild in der Liste (ohne: Support und Marktplatz, dort zählt der Gegenstand)
    return [...list, ...listingThreadsOf(uid, userNameSafe), ...itemThreadsOf(uid).map(t => ({ ...t, other: null })), ...personThreadsOf(uid), ...serviceThreadsOf(uid)];
  }
  const userNameSafe = (uid: string) => { const u = one('SELECT first_name, last_name FROM users WHERE id = ?', uid); return u ? shortName(u.first_name, u.last_name) : '–'; };
  function canAccess(uid: string, thread: string) {
    if (thread === `support:${uid}`) return;
    if (thread.startsWith('listing:')) { listingThreadAccess(uid, thread); return; }
    if (thread.startsWith('item:')) { itemThreadAccess(uid, thread); return; }
    if (thread.startsWith('person:')) { if (!personThreadAccess(uid, thread)) fail(404, 'not_found', 'Unterhaltung nicht gefunden.'); return; }
    if (thread.startsWith('service:')) { if (!serviceThreadAccess(uid, thread)) fail(404, 'not_found', 'Unterhaltung nicht gefunden.'); return; }
    const m = thread.match(/^order:(.+)$/);
    const o = m && one('SELECT customer_id, driver_id, assigned_driver_id FROM orders WHERE id = ?', m[1]);
    if (!o || (o.customer_id !== uid && !canDrive(o, uid))) fail(404, 'not_found', 'Unterhaltung nicht gefunden.');
  }
  function unreadMessages(uid: string) {
    return threadsOf(uid).reduce((s, t) => s + unreadIn(uid, t.thread), 0);
  }
  /** Gelöschte Unterhaltung: nur die Ansicht dieses Kontos, Neues danach erscheint wieder. Haben alle Beteiligten gelöscht, verschwinden die Nachrichten endgültig (chatpurge.ts) */
  const hiddenUntil = (uid: string, thread: string): number => one('SELECT hidden_at FROM thread_hides WHERE user_id = ? AND thread = ?', uid, thread)?.hidden_at ?? 0;
  const hideThread = (uid: string, thread: string) => { run('INSERT OR REPLACE INTO thread_hides (user_id, thread, hidden_at) VALUES (?,?,?)', uid, thread, now()); readChatNotes(uid, thread); purgeThread(thread); };
  const unreadIn = (uid: string, thread: string) => {
    const r = one('SELECT last_read_at FROM thread_reads WHERE user_id = ? AND thread = ?', uid, thread);
    return one('SELECT COUNT(*) n FROM messages WHERE thread = ? AND (sender_id IS NULL OR sender_id != ?) AND system = 0 AND created_at > ?', thread, uid, Math.max(r?.last_read_at ?? 0, hiddenUntil(uid, thread)))!.n;
  };
  app.get('/api/threads', async req => {
    const a = requireAuth(req);
    return threadsOf(a.userId).map(({ other, ...t }) => { const last = one('SELECT body, sender_id, created_at FROM messages WHERE thread = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1', t.thread, hiddenUntil(a.userId, t.thread)); return { ...t, person: other ? chatPerson(other.id, other.photo) : null, last: last ? { body: last.body, mine: last.sender_id === a.userId, at: last.created_at } : null, unread: unreadIn(a.userId, t.thread) }; })
      .filter(t => t.last || t.thread.startsWith('support:')).sort((x, y) => (y.last?.at ?? 0) - (x.last?.at ?? 0));
  });
  app.get('/api/threads/:thread/messages', async req => {
    const a = requireAuth(req); const thread = decodeURIComponent((req.params as any).thread); canAccess(a.userId, thread);
    run('INSERT OR REPLACE INTO thread_reads (user_id, thread, last_read_at) VALUES (?,?,?)', a.userId, thread, now());
    readChatNotes(a.userId, thread);
    const read = readUntil(a.userId, thread), photos = thread.startsWith('person:') ? photosIn(thread) : null; // nur private Chats: Häkchen „gelesen“ und Fotos
    return all('SELECT id, sender_id, body, system, created_at FROM messages WHERE thread = ? AND created_at > ? ORDER BY created_at, rowid', thread, hiddenUntil(a.userId, thread)).map(m => ({ id: m.id, body: m.body, system: !!m.system, bot: m.system === 2, mine: m.sender_id === a.userId, fromSupport: !m.sender_id && !m.system, at: m.created_at, ...(photos ? { read: m.sender_id === a.userId && m.created_at <= read, photo: photos.get(m.id) ?? null } : {}) }));
  });
  app.delete('/api/threads/:thread', async req => {
    const a = requireAuth(req); const thread = decodeURIComponent((req.params as any).thread); canAccess(a.userId, thread);
    tx(() => hideThread(a.userId, thread));
    return { ok: true };
  });
  app.post('/api/threads/delete', async req => {
    const a = requireAuth(req), threads = picked((req.body as any)?.threads);
    threads.forEach(t => canAccess(a.userId, t)); // erst alle prüfen, dann alle ausblenden
    tx(() => threads.forEach(t => hideThread(a.userId, t)));
    return { ok: true };
  });
  /** Festpreis-Angebot: nur fertige Nachrichten (chatreplies.ts). Auftrag: fertige Nachrichten und freier Text. Marktplatz und Auftrag: Filter (contact.ts) – vor bestätigter Zahlung keine
   *  Kontaktdaten, nie Absprachen an der Plattform vorbei; Versuche werden gezählt (watch.ts). Support-Chat: frei. */
  const replyRole = (uid: string, thread: string) => {
    const m = thread.match(/^order:(.+)$/);
    if (m) return O.getOrder(m[1])!.customer_id === uid ? 'customer' as const : 'driver' as const;
    return thread.endsWith(':' + uid) ? 'customer' as const : 'driver' as const; // listing:<Angebot>:<Kunde>
  };
  function assertMessageAllowedIn(uid: string, thread: string, body: string) {
    if (thread.startsWith('support:')) return;
    const sv = serviceThreadAccess(uid, thread);
    if (sv) { // Helfer & Handwerker: vor der Buchung keine Kontaktdaten
      if (!sv.canWrite) fail(409, 'closed', 'Dieser Chat ist abgeschlossen.');
      assertChatOpen(uid, thread); const bad = messageFindings(body, sv.released); if (bad.length) blockedAttempt(uid, thread, bad, body);
      return;
    }
    const role = replyRole(uid, thread);
    if (freeText(thread)) {
      if (isReply(thread, role, body)) return; // Knöpfe gehen immer, auch wenn freier Text gesperrt ist
      assertChatOpen(uid, thread);
      const bad = messageFindings(body, paymentConfirmed(thread.slice('order:'.length)));
      if (bad.length) blockedAttempt(uid, thread, bad, body);
      return;
    }
    assertReply(thread, role, body);
    const it = itemThreadAccess(uid, thread); if (!it) return;
    assertChatOpen(uid, thread);
    const buyer = thread.split(':')[2];
    const found = messageFindings(body, !!one(`SELECT 1 FROM purchases WHERE item_id = ? AND buyer_id = ? AND status IN ('accepted','completed','disputed')`, it.item.id, buyer));
    if (found.length) blockedAttempt(uid, thread, found, body);
  }
  /** Womit wird hier geschrieben? replies = Knöpfe (null = nur freier Text), free = Knöpfe und freier Text, locked = freier Text für dieses Konto gesperrt */
  app.get('/api/threads/:thread/replies', async req => {
    const a = requireAuth(req); const thread = decodeURIComponent((req.params as any).thread); canAccess(a.userId, thread);
    return { replies: repliesFor(thread, replyRole(a.userId, thread)), free: freeText(thread), locked: chatLocked(a.userId, thread), ...(thread.startsWith('person:') ? { person: personHead(a.userId, thread) } : {}), ...(thread.startsWith('support:') ? { assistant: chatHelp(a.userId, supportRole(a)) } : {}) };
  });
  app.post('/api/threads/:thread/messages', async req => {
    const a = requireAuth(req); const thread = decodeURIComponent((req.params as any).thread); canAccess(a.userId, thread);
    // Fotos nur im privaten Chat, mit oder ohne Text
    const pt = personThreadAccess(a.userId, thread), photo = pt && B(req).photoId ? ownPhoto(a.userId, B(req).photoId) : null;
    const body = str(B(req), 'body', { max: 1000, optional: !!photo }) || 'Foto';
    if (pt) assertPersonMessage(a.userId, thread, pt.other, body, !!photo);
    assertMessageAllowedIn(a.userId, thread, body);
    // Spam-Schutz: Support-Chat ausgenommen (dort soll niemand ausgebremst werden)
    if (!thread.startsWith('support:')) {
      throttle('msgmin:' + a.userId, 20, 60_000, 'Du schreibst gerade sehr schnell. Bitte warte einen Moment.');
      throttle('msgday:' + a.userId, 400, 24 * 60 * 60_000, 'Du hast heute sehr viele Nachrichten geschrieben. Morgen geht es weiter – bei Fragen hilft dir der Support.');
      // neue Unterhaltungen zu Inseraten: höchstens 30 pro Tag (typisches Spam-Muster)
      if ((thread.startsWith('item:') || thread.startsWith('listing:')) && !one('SELECT 1 FROM messages WHERE thread = ? AND sender_id = ?', thread, a.userId))
        throttle('msgnew:' + a.userId, 30, 24 * 60 * 60_000, 'Du hast heute schon sehr viele Anbieter angeschrieben. Bitte versuche es morgen noch einmal.');
    }
    const lt = listingThreadAccess(a.userId, thread);
    if (lt) notify(lt.other, { type: 'message', title: userNameSafe(a.userId), body: `Zu „${lt.listing.title}“: ${body.slice(0, 100)}`, link: { screen: 'chat', params: { thread } } });
    const sv = serviceThreadAccess(a.userId, thread);
    if (sv) notify(sv.other, { type: 'message', title: userNameSafe(a.userId), body: `Zu „${sv.job.title}“: ${body.slice(0, 100)}`, link: { screen: 'chat', params: { thread } } });
    const it = itemThreadAccess(a.userId, thread);
    if (it) { assertItemMessage(a.userId, it); touchItemThread(thread, it.item); notify(it.other, { type: 'message', title: userNameSafe(a.userId), body: `Marktplatz „${it.item.title}“: ${body.slice(0, 100)}`, link: { screen: 'chat', params: { thread } } }); }
    const m = thread.match(/^order:(.+)$/);
    if (m) {
      const o = O.getOrder(m[1])!;
      if (!O.isRide(o.status)) fail(409, 'closed', 'Dieser Chat ist abgeschlossen.');
      // Kunde schreibt → Anbieter und (bei Firmen mit Team) auch der Kurier, der wirklich fährt
      const others = o.customer_id === a.userId ? [...new Set([o.driver_id, o.assigned_driver_id])].filter((u): u is string => !!u) : [o.customer_id];
      for (const other of others) notify(other, { type: 'message', title: userNameSafe(a.userId), body: body.slice(0, 120), link: { screen: 'chat', params: { thread } } });
    }
    if (pt) { touchPersonThread(thread); notify(pt.other, { type: 'message', title: userNameSafe(a.userId), body: body.slice(0, 120), link: { screen: 'chat', params: { thread } } }); }
    const mid = postMessage(thread, a.userId, body); if (photo) addPhoto(mid, photo);
    if (thread.startsWith('support:')) answerInChat(a.userId, supportRole(a), body);
    run('INSERT OR REPLACE INTO thread_reads (user_id, thread, last_read_at) VALUES (?,?,?)', a.userId, thread, now());
    return { ok: true };
  });

  /** Kunde schickt dem Kurier den Abholcode in den Chat (Wunsch Eigentümer 25.12.2026), z. B. wenn der Verkäufer ihn nicht zur Hand hat.
   *  Steht danach im Verlauf des Auftrags: Der Code kam dann vom Kunden, nicht vom Verkäufer. */
  app.post('/api/orders/:oid/share-pickup-code', async req => {
    const a = requireAuth(req), o = O.getOrder((req.params as any).oid);
    if (o.customer_id !== a.userId) fail(404, 'not_found', 'Auftrag nicht gefunden.');
    if (!o.driver_id || !['confirmed', 'at_pickup'].includes(o.status)) fail(409, 'state', 'Der Abholcode wird gerade nicht gebraucht.');
    throttle('sharecode:' + o.id, 5, 60 * 60_000, 'Du hast den Code schon mehrmals geschickt. Er steht im Chat.');
    const thread = `order:${o.id}`;
    postMessage(thread, a.userId, `Abholcode: ${o.pickup_code}`);
    O.event(o.id, 'Kunde hat dem Kurier den Abholcode geschickt');
    for (const uid of new Set([o.driver_id, o.assigned_driver_id])) if (uid) notify(uid, { type: 'message', title: userNameSafe(a.userId), body: `Der Abholcode für „${o.title}“ ist da.`, link: { screen: 'chat', params: { thread } } });
    return O.orderView(O.getOrder(o.id), a);
  });

  /** Gesprächspartner melden (Belästigung, Betrugsversuch, Spam). Landet in der Konsole unter Marktplatz → „Gemeldete Nutzer“,
   *  mit den letzten Nachrichten des Gemeldeten als Beleg. Support-Chats kann man nicht melden. */
  app.post('/api/threads/:thread/report', async req => {
    const a = requireAuth(req); const thread = decodeURIComponent((req.params as any).thread); canAccess(a.userId, thread);
    const b = B(req);
    let other: string | null = null;
    if (thread.startsWith('item:')) other = itemThreadAccess(a.userId, thread)?.other ?? null;
    else if (thread.startsWith('person:')) other = personThreadAccess(a.userId, thread)?.other ?? null;
    else if (thread.startsWith('service:')) other = serviceThreadAccess(a.userId, thread)?.other ?? null;
    else if (thread.startsWith('listing:')) other = listingThreadAccess(a.userId, thread)?.other ?? null;
    else { const m = thread.match(/^order:(.+)$/); const o = m && O.getOrder(m[1]); if (o) other = o.customer_id === a.userId ? (o.assigned_driver_id ?? o.driver_id) : o.customer_id; }
    if (!other) fail(400, 'validation', 'In diesem Chat kannst du niemanden melden.');
    const reason = String(b.reason ?? ''); if (!isReportReason(reason)) fail(400, 'validation', 'Bitte wähle einen Grund.');
    throttle('chatreport:' + a.userId, 10, 60 * 60_000, 'Zu viele Meldungen. Bitte versuche es später erneut.');
    if (one(`SELECT 1 FROM reports WHERE reporter_id = ? AND target_type = 'user' AND target_id = ? AND status = 'open'`, a.userId, other)) return { ok: true, duplicate: true };
    const note = str(b, 'details', { optional: true, max: 1000 });
    const proof = all('SELECT body, created_at FROM messages WHERE thread = ? AND sender_id = ? ORDER BY created_at DESC LIMIT 10', thread, other).reverse()
      .map(m => `${new Date(m.created_at).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}: ${String(m.body).slice(0, 300)}`);
    const details = [note, `Chat: ${thread}`, proof.length ? 'Letzte Nachrichten des Gemeldeten:\n' + proof.join('\n') : 'Keine Nachrichten des Gemeldeten in diesem Chat.'].filter(Boolean).join('\n\n');
    run(`INSERT INTO reports (id, target_type, target_id, reporter_id, reason, details, status, created_at) VALUES (?,?,?,?,?,?,'open',?)`, id('rp'), 'user', other, a.userId, reason, details.slice(0, 5000), now());
    notify(a.userId, { type: 'message', title: 'Meldung eingegangen', body: `Danke! Unser Team prüft den Chat (${reportLabel(reason)}). Antworte nicht auf Zahlungsaufforderungen oder Links.` });
    return { ok: true };
  });

  registerModerationRoutes(app);
  registerHintRoutes(app);
  registerSupportBotRoutes(app);
  registerSubscriptionRoutes(app);

  /* ================= Support-Fälle ================= */
  const caseOut = (c: any) => ({ id: c.id, orderId: c.order_id, orderTitle: c.order_id ? O.getOrder(c.order_id)!.title : 'Allgemeines Anliegen', type: c.type, description: c.description, step: c.step, question: c.question, answer: c.answer, createdAt: c.created_at,
    photos: all('SELECT u.file FROM case_photos p JOIN uploads u ON u.id = p.upload_id WHERE p.case_id = ?', c.id).map(r => O.uploadUrl(r.file)),
    history: all('SELECT text, created_at at FROM case_events WHERE case_id = ? ORDER BY id', c.id) });
  app.post('/api/cases', async req => {
    const a = requireAuth(req), b = B(req);
    const orderId = b.orderId || null;
    if (orderId) { const o = O.getOrder(orderId)!; if (o.customer_id !== a.userId && !canDrive(o, a.userId)) fail(404, 'not_found', 'Auftrag nicht gefunden.'); }
    const type = str(b, 'type', { max: 80 }), desc = str(b, 'description', { min: 10, max: 2000 });
    const photoIds: string[] = Array.isArray(b.photoIds) ? b.photoIds : [];
    if (/besch\u00e4digt|Abweichung/i.test(type) && !photoIds.length) fail(400, 'photos', 'Bitte füge mindestens ein Foto hinzu.');
    const n = one('SELECT COUNT(*) n FROM cases')!.n;
    const cid = `BM-${2051 + n}`;
    tx(() => {
      const tri = classifyCase(type, desc); // Kategorie + Start-Priorität (triage.ts), änderbar in der Konsole
      run('INSERT INTO cases (id, user_id, order_id, type, description, created_at, updated_at, priority, category) VALUES (?,?,?,?,?,?,?,?,?)', cid, a.userId, orderId, type, desc, now(), now(), tri.priority, tri.category);
      photoIds.forEach(pid => { one('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?', pid, a.userId) ?? fail(400, 'upload', 'Foto nicht gefunden.'); run('INSERT INTO case_photos (case_id, upload_id) VALUES (?,?)', cid, pid); });
      run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', cid, 'Meldung eingegangen', now());
      if (orderId) run('INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)', orderId, `Problem gemeldet (Fall ${cid})`, now());
    });
    return caseOut(one('SELECT * FROM cases WHERE id = ?', cid));
  });
  app.get('/api/cases', async req => all('SELECT * FROM cases WHERE user_id = ? ORDER BY created_at DESC', requireAuth(req).userId).map(caseOut));
  app.get('/api/cases/:cid', async req => { const a = requireAuth(req); return caseOut(one('SELECT * FROM cases WHERE id = ? AND user_id = ?', (req.params as any).cid, a.userId) ?? fail(404, 'not_found', 'Fall nicht gefunden.')); });
  app.post('/api/cases/:cid/answer', async req => {
    const a = requireAuth(req); const cid = (req.params as any).cid;
    const c = one('SELECT * FROM cases WHERE id = ? AND user_id = ?', cid, a.userId) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    if (c!.step !== 2) fail(409, 'state', 'Aktuell ist keine Rückfrage offen.');
    run('UPDATE cases SET step = 3, answer = ?, updated_at = ? WHERE id = ?', str(B(req), 'answer', { max: 2000 }), now(), cid);
    run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', cid, 'Antwort gesendet', now());
    return caseOut(one('SELECT * FROM cases WHERE id = ?', cid));
  });

  /* ================= Admin / Support ================= */
  app.get('/api/admin/drivers', async req => { requireAdmin(req); return all(`SELECT u.id, u.email, u.first_name, u.last_name, d.* FROM drivers d JOIN users u ON u.id = d.user_id ORDER BY u.created_at DESC`); });
  app.post('/api/admin/drivers/:uid/:action', async req => {
    requireAdmin(req); const { uid, action } = req.params as any; const b = B(req);
    O.driverRow(uid);
    if (action === 'verify') { run(`UPDATE drivers SET verification = 'verified', verified_at = ?, reject_reason = NULL, case_id = NULL WHERE user_id = ?`, now(), uid); notify(uid, { type: 'verified', title: 'Prüfung erfolgreich', body: 'Willkommen bei BringMove! Du kannst jetzt online gehen.', important: true }); }
    else if (action === 'reject') { const reason = str(b, 'reason', { max: 200 }); run(`UPDATE drivers SET verification = 'rejected', reject_reason = ?, online = 0 WHERE user_id = ?`, reason, uid); notify(uid, { type: 'rejected', title: 'Kurierprüfung nicht bestätigt', body: reason, important: true }); }
    else if (action === 'suspend') { run(`UPDATE drivers SET verification = 'suspended', case_id = ?, online = 0 WHERE user_id = ?`, str(b, 'caseId', { optional: true }) || null, uid); notify(uid, { type: 'suspended', title: 'Kurierkonto vorübergehend gesperrt', body: 'Wegen einer offenen Klärung kannst du aktuell keine Aufträge annehmen.', important: true }); }
    else if (action === 'selfie-ok') reviewSelfie(uid, true);
    else if (action === 'selfie-reject') reviewSelfie(uid, false, b.reason);
    else if (action === 'selfie-due') { run(`UPDATE drivers SET selfie_status = 'due', online = 0 WHERE user_id = ?`, uid); notify(uid, { type: 'selfie_due', title: 'Live-Selfie fällig', body: 'Bitte bestätige vor dem nächsten Online-Gehen kurz, dass du es bist.', important: true }); }
    else fail(400, 'action', 'Unbekannte Aktion.');
    return { ok: true };
  });
  app.post('/api/admin/users/:uid/identity', async req => { requireAdmin(req); run(`UPDATE users SET identity_status = ? WHERE id = ?`, B(req).approve === false ? 'rejected' : 'verified', (req.params as any).uid); return { ok: true }; });
  app.post('/api/admin/cases/:cid/:action', async req => {
    requireAdmin(req); const { cid, action } = req.params as any; const b = B(req);
    const c = one('SELECT * FROM cases WHERE id = ?', cid) ?? fail(404, 'not_found', 'Fall nicht gefunden.');
    const ev = (t: string) => run('INSERT INTO case_events (case_id, text, created_at) VALUES (?,?,?)', cid, t, now());
    if (action === 'review') { run('UPDATE cases SET step = 1, updated_at = ? WHERE id = ?', now(), cid); ev('Prüfung gestartet'); }
    else if (action === 'question') { const q = str(b, 'question', { max: 500 }); run('UPDATE cases SET step = 2, question = ?, updated_at = ? WHERE id = ?', q, now(), cid); ev('Rückfrage vom Support'); notify(c!.user_id, { type: 'case_question', title: `Rückfrage zu Fall ${cid}`, body: q, link: { screen: 'case', params: { id: cid } }, important: true }); }
    else if (action === 'close') { run('UPDATE cases SET step = 4, updated_at = ? WHERE id = ?', now(), cid); ev('Fall abgeschlossen'); notify(c!.user_id, { type: 'case_closed', title: `Fall ${cid} abgeschlossen`, body: str(b, 'message', { optional: true, max: 300 }) || 'Danke für deine Geduld.', link: { screen: 'case', params: { id: cid } }, important: true }); }
    else fail(400, 'action', 'Unbekannte Aktion.');
    return caseOut(one('SELECT * FROM cases WHERE id = ?', cid));
  });
  app.post('/api/admin/support/:uid/reply', async req => { requireAdmin(req); const uid = (req.params as any).uid; const body = str(B(req), 'body'); postMessage(`support:${uid}`, null, body); answerHandover(uid); notify(uid, { type: 'message', title: 'BringMove Support', body, link: { screen: 'chat', params: { thread: `support:${uid}` } } }); return { ok: true }; });
  /* ================= Website: Warteliste ================= */
  registerWaitlist(app);
  /* ================= E-Mail: Bestätigung, Passwort vergessen ================= */
  registerEmailRoutes(app);
  registerCompanyRoutes(app);
  registerTeamRoutes(app);
  registerTipRoutes(app);
  registerListingRoutes(app, O.driverPublic);
  registerMarketRoutes(app);
  registerAdRoutes(app);
  registerNearbyRoutes(app);
  registerServiceRoutes(app); registerAiRoutes(app);
  registerBusinessRoutes(app);
  registerShopRoutes(app); registerShopExtraRoutes(app);
  registerLocalRoutes(app);
  registerGroupRoutes(app);
  registerPeopleRoutes(app);
  registerRecipientRoutes(app);

  /* ================= Support-Konsole (staff.ts, Oberfläche unter /console/) ================= */
  registerStaffRoutes(app);
  registerReceiptRoutes(app);
  registerRefundRoutes(app); // Transport-Erstattungen und Rückforderungen
  registerPrivacyRoutes(app);
  registerSnippetRoutes(app);
  registerServiceAreaRoutes(app);
  loadSwitches(); registerSwitchRoutes(app);
  registerCockpit(app);
  registerActivity(app);
  registerJarvis(app);
  registerCampaigns(app);
  registerSellerPayoutRoutes(app);

  /* ================= Hintergrundaufgaben (jobs.ts) ================= */
  registerJob('orders.expire', 'Abgelaufene Anfragen schließen', 60_000, () => O.expireOrders());
  registerJob('nearby.cleanup', 'In deiner Nähe: alte Ausblendungen löschen', 24 * 3600_000, () => cleanupNearby());
  registerJob('services.tick', 'Helfer & Handwerker: Fristen und Löschen', 10 * 60_000, () => { servicesTick(); });
  registerJob('ai.cleanup', 'Datenschutz: Protokoll der KI-Hilfe nach 90 Tagen löschen', 24 * 3600_000, () => cleanupAi());
  registerJob('team.news', 'E-Mail an das Team: Neues zu prüfen', 10 * 60_000, () => { teamNews(); });
  registerJob('ads.tick', 'Anzeigen von Geschäften: Zahlungsfrist und Ende', 10 * 60_000, () => adsTick());
  registerJob('market.tick', 'Marktplatz-Fristen (Reservierung, Abschluss, Erinnerungen)', 5 * 60_000, () => marketTick(true));
  registerJob('market.promotions', 'Werbung: Erinnerung einen Tag vor Ablauf', 15 * 60_000, () => remindPromotions());
  registerJob('market.searches', 'Suchaufträge prüfen und benachrichtigen', 5 * 60_000, () => checkSavedSearches());
  registerJob('shops.plans', 'Laden-Abos: verlängern, wechseln, beenden, erinnern', 5 * 60_000, () => shopPlansTick());
  registerJob('shops.reservations', 'Laden-Reservierungen: abgelaufene schließen', 5 * 60_000, () => shopReservationsTick());
  registerJob('email.digest', 'Sammel-E-Mail für Nutzer ohne Push', 10 * 60_000, () => sendDigests());
  registerJob('waitlist.cleanup', 'Warteliste: Löschfristen (unbestätigt 30 Tage, nach Start 6 Monate)', 6 * 3600_000, () => cleanupWaitlist());
  registerJob('documents.cleanup', 'Datenschutz: Ausweis-Rückseite und Führerschein 30 Tage nach Freigabe löschen', 6 * 3600_000, () => cleanupDocuments());
  registerJob('documents.orphans', 'Datenschutz: nie eingereichte Ausweis-/Selfie-Fotos nach 24 Stunden löschen', 3600_000, () => cleanupOrphanDocuments());
  O.orderListeners.push((o, what) => { if (what === 'delivered' && o.driver_id) refreshProvider(o.driver_id); });
  registerJob('psttg.totals', 'Steuer: Jahressummen je Anbieter abgleichen', 24 * 3600_000, () => refreshAllProviders());
  registerJob('privatelimit.cleanup', 'Datenschutz: gemerkte Jahresgrenzen gelöschter Konten nach Jahresende löschen', 24 * 3600_000, () => cleanupPrivateLimit());
  registerJob('watch.cleanup', 'Datenschutz: Umgehungsversuche und Storno-Zählung nach 90 Tagen löschen', 24 * 3600_000, () => cleanupWatch());
  registerJob('groups.cleanup', 'Gruppen: Beiträge ohne neue Antwort nach 90 Tagen löschen', 24 * 3600_000, () => cleanupGroups());
  registerJob('people.cleanup', 'Community: private Unterhaltungen ohne neue Nachricht nach 180 Tagen löschen', 24 * 3600_000, () => cleanupPeople());
  registerJob('chats.purge', 'Datenschutz: Chats endgültig löschen, die alle Beteiligten gelöscht haben', 24 * 3600_000, () => purgeChats());
  registerJob('locations.cleanup', 'Datenschutz: Live-Standorte beenden und löschen, sobald der Auftrag nicht mehr unterwegs ist', 5 * 60_000, () => cleanupSharing());
  if (backupEnabled()) registerJob('db.backup', 'Datensicherung der Datenbank (täglich, 7 Tage aufheben)', 6 * 3600_000, () => backupDatabase());
  registerJob('ratelimit.cleanup', 'Alte Drosselungs-Einträge löschen', 3600_000, () => run('DELETE FROM rate_hits WHERE at < ?', now() - 86400_000));
  // Jede Anfrage stößt höchstens alle 30 s eine Prüfung an (Demo und kleine Server ohne eigenen Takt); Tests rufen runDueJobs selbst auf
  if (!process.env.NODE_TEST_CONTEXT) app.addHook('onResponse', async () => { pokeJobs(); });
  app.get('/api/staff/jobs', async req => { requireStaff(req, 'stats.read'); return jobStatus(); });
  app.post('/api/staff/jobs/run', async req => { const s = requireStaff(req, 'system.manage'); const ran = runDueJobs(true); audit(s, 'Hintergrundaufgaben manuell gestartet', null, ran.join(', ')); return jobStatus(); });
  // Audit: auch Änderungen über die älteren /api/admin-Endpunkte protokollieren
  app.addHook('onResponse', async (req, reply) => {
    if (req.method === 'GET' || !req.url.startsWith('/api/admin/') || reply.statusCode >= 400) return;
    try { const s = req.staff ?? (req.headers['x-admin-key'] || req.auth ? requireStaff(req) : null); audit(s, `Admin-Aktion ${req.method} ${req.url.split('?')[0]}`, null, null); } catch { /* nicht angemeldet (Entwicklungsmodus) */ }
  });
  if (config.consoleDir && existsSync(resolve(config.consoleDir, 'index.html'))) {
    await app.register(staticFiles, { root: resolve(config.consoleDir), prefix: '/console/', index: 'index.html', decorateReply: false, cacheControl: false,
      setHeaders: (res, path) => { for (const [k, v] of Object.entries(/jarvis\.html$/.test(path) ? JARVIS_HEADERS : CONSOLE_HEADERS)) res.header(k, v); } });
  }

  app.get('/api/admin/sms', async req => { requireAdmin(req); return all('SELECT * FROM sms_outbox ORDER BY id DESC LIMIT 50'); });

  /* ================= Web-App (optional) =================
   * WEBAPP_DIR=../app/dist: die App als Web-App unter /app/ (gleiche Domain wie die API, kein CORS).
   * Unbekannte Pfade unter /app/ liefern index.html (Expo Router übernimmt das Routing im Browser). */
  if (config.webAppDir && existsSync(resolve(config.webAppDir, 'index.html'))) {
    registerAppGate(app, WEBSITE_HEADERS); // Vorstart: nur mit Zugangscode
    const webRoot = resolve(config.webAppDir), own = hostsOn(), at = own ? '/' : '/app/'; // at = wo die App aus Sicht des Browsers liegt
    // Kennung aus dem Dateiinhalt: Ein neues Logo bekommt eine neue Adresse, damit Browser und Startbildschirm es übernehmen
    const icon = (name: string) => { const f = resolve(webRoot, name); return at + name + (existsSync(f) ? '?v=' + createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10) : ''); };
    const manifest = {
      id: at, name: 'BringMove', short_name: 'BringMove', description: 'Kuriere aus deiner Region holen ab und liefern.',
      start_url: at, scope: at, display: 'standalone', background_color: '#FFFFFF', theme_color: '#FFFFFF', lang: 'de',
      icons: [{ src: icon('icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: icon('icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: icon('icon-maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    };
    // viewport-fit=cover + 100dvh: Die Seite reicht bis unter die Gestenleiste, die Abstände kommen aus den Safe-Area-Werten (sonst farbiger Streifen
    // unter der App). theme-color weiß wie die Tab-Leiste; die Gäste-Startseite setzt sie dunkelblau (StartPage.tsx)
    const indexHtml = readFileSync(resolve(webRoot, 'index.html'), 'utf8')
      .replace(/(<meta name="viewport" content="[^"]*)"/, '$1, viewport-fit=cover"')
      .replace(`href="${at}favicon.ico"`, () => `href="${icon('favicon.ico')}"`)
      .replace('</head>',
      '<style>@supports (height:100dvh){html,body{height:100dvh}}</style>' +
      '<link rel="manifest" href="' + at + 'manifest.webmanifest"><meta name="theme-color" content="#FFFFFF"><meta name="apple-mobile-web-app-capable" content="yes">' +
      '<meta name="apple-mobile-web-app-title" content="BringMove"><link rel="apple-touch-icon" href="' + icon('apple-touch-icon.png') + '"></head>');
    webBundle = bundleIn(indexHtml);
    // Fotos stehen mit der Adresse der Website in den Antworten (uploadUrl)
    const csp = WEBAPP_HEADERS['content-security-policy'].replace(/(img-src|connect-src) 'self'/g, `$1 'self' ${config.publicUrl}`);
    // no-store: Browser dürfen die Startseite auch beim Zurückblättern nicht aus dem Speicher holen (sonst startet eine alte Version)
    const sendIndex = (reply: any) => { for (const [k, v] of Object.entries(WEBAPP_HEADERS)) reply.header(k, v); if (own) reply.header('content-security-policy', csp); return reply.header('cache-control', 'no-store').type('text/html; charset=utf-8').send(indexHtml); };
    app.get('/app', async (_req, reply) => reply.redirect('/app/'));
    // Groß-/Kleinschreibung: /App, /APP/… → /app/… (sonst 404)
    app.addHook('onRequest', async (req, reply) => {
      const m = /^\/app(?=\/|\?|$)/i.exec(req.url);
      if (m && m[0] !== '/app') return reply.redirect('/app' + req.url.slice(4), 301);
    });
    app.get('/app/', async (_req, reply) => sendIndex(reply));
    app.get('/app/manifest.webmanifest', async (_req, reply) => reply.header('cache-control', 'no-cache').type('application/manifest+json').send(manifest));
    await app.register(staticFiles, { root: webRoot, prefix: '/app/', decorateReply: false, wildcard: false, index: false,
      setHeaders: (res, path) => { res.header('cache-control', /\/_expo\/static\//.test(path) ? 'public, max-age=31536000, immutable' : /\.html$|\/sw\.js$/.test(path) ? 'no-store' : 'public, max-age=300'); } });
    webAppFallback = sendIndex;

    /* Bereich für Geschäfte unter /laden/ (Eigentümer 25.12.2026): Wer BringMove als App installiert hat, dem öffnet der Browser jeden Link unter /app/ in
     * der App. Geschäfte arbeiten am PC im Browser, deshalb dieselbe App unter einer eigenen Adresse und ohne Manifest. Sie zeigt nur den Bereich für
     * Geschäfte (app/src/lib/door.ts). Ohne den zweiten Bau (scripts/build-prod.sh) geht es wie bisher unter /app/ weiter. */
    const shopRoot = own ? webRoot : webRoot + '-laden', hasShop = existsSync(resolve(shopRoot, 'index.html'));
    const shopHtml = hasShop ? readFileSync(resolve(shopRoot, 'index.html'), 'utf8').replace(/(<meta name="viewport" content="[^"]*)"/, '$1, viewport-fit=cover"')
      .replace(/href="\/(laden\/)?favicon\.ico"/, () => `href="${icon('favicon.ico')}"`)
      .replace('</head>', '<style>@supports (height:100dvh){html,body{height:100dvh}}</style><meta name="theme-color" content="#FFFFFF"><meta name="bm-laden" content="1"></head>') : '';
    if (hasShop) shopBundle = bundleIn(shopHtml);
    const shopPage = async (req: any, reply: any) => {
      if (!config.local) return reply.header('cache-control', 'no-store').redirect((own ? config.publicUrl : '') + '/geschaeft-eintragen/');
      if (!hasShop) return reply.header('cache-control', 'no-store').redirect('/app' + req.url.slice('/laden'.length));
      for (const [k, v] of Object.entries(WEBAPP_HEADERS)) reply.header(k, v);
      if (own) reply.header('content-security-policy', csp);
      return reply.header('cache-control', 'no-store').type('text/html; charset=utf-8').send(shopHtml);
    };
    app.get('/laden', async (req, reply) => reply.redirect('/laden/' + req.url.slice('/laden'.length)));
    app.get('/laden/', shopPage);
    if (hasShop) await app.register(staticFiles, { root: shopRoot, prefix: '/laden/', decorateReply: false, wildcard: false, index: false,
      setHeaders: (res, path) => { res.header('cache-control', /\/_expo\/static\//.test(path) ? 'public, max-age=31536000, immutable' : /\.html$|\/sw\.js$/.test(path) ? 'no-store' : 'public, max-age=300'); } });
    shopFallback = shopPage;
  }

  /* ================= Website (optional) =================
   * Mit WEBSITE_DIR=../website/dist liefert die API auch die statische Website aus (eine Domain, kein CORS). */
  if (config.websiteDir) {
    const root = resolve(config.websiteDir);
    // Jede Seite nur unter einer Adresse (Suchmaschinen): /fahrer/index.html → /fahrer/
    app.addHook('onRequest', async (req, reply) => {
      const m = /^(\/(?!\/|app\/|console\/|api\/)(?:[\w-]+\/)*)index\.html(\?.*)?$/.exec(req.url);
      if (m && req.method === 'GET') return reply.redirect(m[1] + (m[2] ?? ''), 301);
    });
    await app.register(staticFiles, { root, prefix: '/', index: 'index.html', redirect: true, wildcard: true, cacheControl: false,
      setHeaders: (res, path) => {
        res.header('cache-control', /\/assets\//.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
        if (path.endsWith('.html')) for (const [k, v] of Object.entries(WEBSITE_HEADERS)) res.header(k, v);
      } });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.status(404).send({ error: 'not_found', message: 'Nicht gefunden.' });
      if (webAppFallback && req.method === 'GET' && req.url.startsWith('/app/')) return webAppFallback(reply);
      if (shopFallback && req.method === 'GET' && req.url.startsWith('/laden/')) return shopFallback(req, reply);
      for (const [k, v] of Object.entries(WEBSITE_HEADERS)) reply.header(k, v);
      return reply.status(404).type('text/html; charset=utf-8').sendFile('404.html', root);
    });
  } else if (webAppFallback) {
    const fb = webAppFallback, shop = shopFallback!;
    app.setNotFoundHandler((req, reply) => req.method === 'GET' && req.url.startsWith('/app/') ? fb(reply) : req.method === 'GET' && req.url.startsWith('/laden/') ? shop(req, reply) : reply.status(404).send({ error: 'not_found', message: 'Nicht gefunden.' }));
  }

  return app;
}

/** Web-App: React Native Web nutzt Inline-Styles; Karte lädt Kacheln von OpenStreetMap; Kamera und Standort erlaubt. */
export const WEBAPP_HEADERS: Record<string, string> = {
  // accounts.google.com/gsi: Knopf „Mit Google anmelden“ (google.ts); appleid.*: „Mit Apple anmelden“ (apple.ts)
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; script-src 'self' https://accounts.google.com/gsi/client https://appleid.cdn-apple.com; frame-src https://accounts.google.com/gsi/ https://appleid.apple.com; font-src 'self' data:; connect-src 'self' blob: data: https://accounts.google.com/gsi/ https://appleid.apple.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), geolocation=(self), microphone=(self), interest-cohort=()', // Mikrofon: Spracheingabe in der einfachen Ansicht
  'x-robots-tag': 'noindex', // die App ist ohne JavaScript leer; gefunden werden soll die Website
};

/** Sicherheits-Header für die Website-Seiten. Bei späterem Tracking müssen die Anbieter-Domains ergänzt werden. */
export const WEBSITE_HEADERS: Record<string, string> = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'x-frame-options': 'DENY',
};

/** Support-Konsole: kein Einbetten, keine fremden Skripte; Bilder auch von der Upload-Adresse */
export const CONSOLE_HEADERS: Record<string, string> = {
  ...WEBSITE_HEADERS,
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob: http: https:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
};

/** Jarvis-Seite der Konsole (jarvis.ts): Mikrofon erlaubt, Sprachverbindung zu ElevenLabs (WebSocket), Audio über blob:-Worklets */
export const JARVIS_HEADERS: Record<string, string> = {
  ...CONSOLE_HEADERS,
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' https://api.elevenlabs.io wss://api.elevenlabs.io https://*.elevenlabs.io wss://*.elevenlabs.io; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'permissions-policy': 'camera=(), microphone=(self), geolocation=(), interest-cohort=()',
};

export { addDays, slotAvailable };
