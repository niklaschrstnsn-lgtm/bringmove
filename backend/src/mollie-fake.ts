/* Mollie-Attrappe (Eigentümer 22.12.2026, Schritt 1): verhält sich für BringMove wie die Mollie-API, ohne Netz und ohne Geld.
 * Nur für Backend-Tests, Klicktests und Entwicklung – `useMollieTransport` lehnt sie im Live-Betrieb ab.
 *
 * Nachgebildet, was die nächsten Schritte brauchen:
 *   - Zahlung anlegen (Status „open“, Link zur Bezahlseite), abrufen, Status von außen setzen (paid/canceled/expired/failed)
 *   - Idempotency-Key: gleicher Schlüssel + gleicher Inhalt → dieselbe Antwort, anderer Inhalt → 422 (wie bei Mollie)
 *   - Weiterleitung (Delayed Routing): nur bei „paid“, nur an bekannte und geprüfte Konten, Summe nie über dem Zahlbetrag
 *   - Erstattung, auch mit reverseRouting (holt weitergeleitete Beträge zurück)
 *   - Störungen auf Bestellung: `failNext(status)` für Netzfehler (0), 429, 5xx, 404 usw.
 * Webhooks schickt die Attrappe nicht selbst; Tests rufen den Webhook-Endpunkt ab Schritt 5 ausdrücklich auf. */
import { MollieError, type MollieRequest, type MollieResponse, type MollieTransport } from './mollie.ts';

type FakePayment = { id: string; status: string; amountCents: number; description: string; metadata: Record<string, string>; redirectUrl: string; webhookUrl: string; refundedCents: number };
type FakeRoute = { id: string; paymentId: string; amountCents: number; organizationId: string; reversedCents: number };
type FakeRefund = { id: string; paymentId: string; amountCents: number; reverseRouting: boolean; reversedCents: number };

const euro = (c: number) => ({ currency: 'EUR', value: (c / 100).toFixed(2) });
const parse = (a: any) => { if (a?.currency !== 'EUR' || !/^\d+\.\d{2}$/.test(String(a?.value))) return null; const [e, c] = String(a.value).split('.'); return Number(e) * 100 + Number(c); };
const err = (status: number, title: string, detail: string): MollieResponse => ({ status, json: { status, title, detail } });

/** hrefs: Demo leitet auf eigene Seiten statt auf mollie.com (demo-mollie:…) */
export function createMollieFake(hrefs: { checkout?: (id: string) => string; clientLink?: (id: string) => string; dashboard?: (orgId: string) => string } = {}) {
  let seq = 0;
  const next = (p: string) => `${p}_fake${(++seq).toString().padStart(6, '0')}`;
  const payments = new Map<string, FakePayment>();
  const routes: FakeRoute[] = [];
  const refunds: FakeRefund[] = [];
  const orgs = new Map<string, { completed: boolean }>();
  const idem = new Map<string, { body: string; res: MollieResponse }>();
  const faults: number[] = [];
  // Kurierkonten: Client Links → Autorisierung (code) → Tokens → Konto + Prüfstand
  type Onb = { status: 'needs-data' | 'in-review' | 'completed'; canReceivePayments: boolean; canReceiveSettlements: boolean };
  const clientLinks = new Map<string, { body: any; orgId: string }>();
  const codes = new Map<string, string>();          // code → orgId (einmal verwendbar)
  const tokens = new Map<string, string>();         // access_… / refresh_… → orgId
  const onboarding = new Map<string, Onb>();

  function connect(req: MollieRequest): MollieResponse | null {
    if (req.path === '/v2/client-links' && req.method === 'POST') {
      if (!req.token?.startsWith('access_')) return err(401, 'Unauthorized', 'Für Client Links ist ein erweiterter Zugriffstoken nötig.');
      const b: any = req.body ?? {};
      if (!b.owner?.email || !b.owner?.givenName || !b.owner?.familyName || !b.name || !b.address?.streetAndNumber || !b.address?.postalCode || !b.address?.city || !b.address?.country) return err(422, 'Unprocessable Entity', 'Pflichtangaben fehlen.');
      const id = next('cl'), orgId = next('org');
      clientLinks.set(id, { body: b, orgId });
      onboarding.set(orgId, { status: 'needs-data', canReceivePayments: false, canReceiveSettlements: false });
      return { status: 201, json: { resource: 'client-link', id, _links: { clientLink: { href: hrefs.clientLink ? hrefs.clientLink(id) : `https://my.mollie.com/dashboard/client-link/${id}` } } } };
    }
    if (req.path === '/oauth2/tokens' && req.method === 'POST') {
      if (!req.basic) return err(401, 'Unauthorized', 'OAuth-Client-Zugangsdaten fehlen.');
      const b: any = req.body ?? {};
      let orgId: string | undefined;
      if (b.grant_type === 'authorization_code') { orgId = codes.get(String(b.code)); codes.delete(String(b.code)); }
      else if (b.grant_type === 'refresh_token') orgId = tokens.get(String(b.refresh_token));
      if (!orgId) return err(400, 'Bad Request', 'invalid_grant');
      const access = next('access'), refresh = b.grant_type === 'refresh_token' ? String(b.refresh_token) : next('refresh');
      tokens.set(access, orgId); tokens.set(refresh, orgId);
      return { status: 200, json: { access_token: access, refresh_token: refresh, expires_in: 3600, token_type: 'bearer', scope: 'onboarding.read onboarding.write organizations.read' } };
    }
    if (req.path === '/v2/organizations/me' || req.path === '/v2/onboarding/me') {
      const orgId = tokens.get(String(req.token ?? ''));
      if (!orgId || !req.token?.startsWith('access_')) return err(401, 'Unauthorized', 'Unbekannter Zugriffstoken.');
      if (req.path === '/v2/organizations/me') return { status: 200, json: { resource: 'organization', id: orgId } };
      const o = onboarding.get(orgId)!;
      return { status: 200, json: { resource: 'onboarding', ...o, _links: o.status === 'needs-data' ? { dashboard: { href: hrefs.dashboard ? hrefs.dashboard(orgId) : 'https://my.mollie.com/dashboard/onboarding' } } : {} } };
    }
    return null;
  }
  const calls: MollieRequest[] = [];

  const paymentJson = (p: FakePayment) => ({
    resource: 'payment', id: p.id, mode: 'test', status: p.status, amount: euro(p.amountCents), amountRefunded: euro(p.refundedCents),
    description: p.description, metadata: p.metadata, redirectUrl: p.redirectUrl, webhookUrl: p.webhookUrl,
    _links: p.status === 'open' ? { checkout: { href: hrefs.checkout ? hrefs.checkout(p.id) : `https://www.mollie.com/checkout/test-mode?id=${p.id}` } } : {},
  });

  function handle(req: MollieRequest): MollieResponse {
    const c = connect(req);
    if (c) return c;
    const m = req.path.match(/^\/v2\/payments(?:\/([^/]+))?(?:\/(routes|refunds))?$/);
    if (!m) return err(404, 'Not Found', `Unbekannter Pfad ${req.path}`);
    const [, pid, sub] = m;
    if (!pid) {
      if (req.method !== 'POST') return err(405, 'Method Not Allowed', '');
      const b: any = req.body ?? {};
      const amount = parse(b.amount);
      if (amount == null || amount <= 0) return err(422, 'Unprocessable Entity', 'Der Betrag ist ungültig.');
      if (!/^https:\/\//.test(String(b.webhookUrl ?? '')) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(String(b.webhookUrl ?? '')) && !/^demo:\//.test(String(b.webhookUrl ?? ''))) return err(422, 'Unprocessable Entity', 'webhookUrl fehlt oder ist ungültig.');
      const p: FakePayment = { id: next('tr'), status: 'open', amountCents: amount, description: String(b.description ?? ''), metadata: b.metadata ?? {}, redirectUrl: String(b.redirectUrl ?? ''), webhookUrl: String(b.webhookUrl), refundedCents: 0 };
      payments.set(p.id, p);
      return { status: 201, json: paymentJson(p) };
    }
    const p = payments.get(pid);
    if (!p) return err(404, 'Not Found', 'Zahlung nicht gefunden.');
    if (!sub) return req.method === 'GET' ? { status: 200, json: paymentJson(p) } : err(405, 'Method Not Allowed', '');
    if (sub === 'routes') {
      if (req.method !== 'POST') return err(405, 'Method Not Allowed', '');
      const b: any = req.body ?? {};
      const amount = parse(b.amount); const org = String(b.destination?.organizationId ?? '');
      // Wie Mollie: noch nicht bezahlt oder Ziel nicht verbunden/geprüft → 404
      if (p.status !== 'paid') return err(404, 'Not Found', 'Die Zahlung kann (noch) nicht weitergeleitet werden.');
      if (!orgs.get(org)?.completed) return err(404, 'Not Found', 'Das Zielkonto ist nicht verbunden oder nicht geprüft.');
      if (amount == null || amount <= 0) return err(422, 'Unprocessable Entity', 'Der Betrag ist ungültig.');
      const routed = routes.filter(r => r.paymentId === p.id).reduce((s, r) => s + r.amountCents - r.reversedCents, 0);
      if (routed + amount > p.amountCents) return err(422, 'Unprocessable Entity', 'Die Summe der Weiterleitungen übersteigt den Zahlbetrag.');
      const r: FakeRoute = { id: next('rt'), paymentId: p.id, amountCents: amount, organizationId: org, reversedCents: 0 };
      routes.push(r);
      return { status: 201, json: { resource: 'route', id: r.id, paymentId: p.id, amount: euro(amount), destination: { type: 'organization', organizationId: org } } };
    }
    // Erstattungen
    if (req.method !== 'POST') return err(405, 'Method Not Allowed', '');
    const b: any = req.body ?? {};
    const amount = parse(b.amount);
    if (p.status !== 'paid') return err(422, 'Unprocessable Entity', 'Nur bezahlte Zahlungen können erstattet werden.');
    if (amount == null || amount <= 0 || p.refundedCents + amount > p.amountCents) return err(422, 'Unprocessable Entity', 'Der Erstattungsbetrag ist zu hoch.');
    const reverse = b.reverseRouting === true;
    if (reverse && b.routingReversals) return err(422, 'Unprocessable Entity', 'reverseRouting und routingReversals schließen sich aus.');
    if (reverse && amount !== p.amountCents - p.refundedCents) return err(422, 'Unprocessable Entity', 'reverseRouting nur bei voller Erstattung.');
    // Teil-Rückholung: Betrag je Konto, höchstens was dorthin noch weitergeleitet ist
    for (const rr of (Array.isArray(b.routingReversals) ? b.routingReversals : []) as any[]) {
      const want = parse(rr.amount), org = String(rr.source?.organizationId ?? '');
      const open = routes.filter(x => x.paymentId === p.id && x.organizationId === org);
      const left = open.reduce((s2, x) => s2 + x.amountCents - x.reversedCents, 0);
      if (want == null || want <= 0 || want > left) return err(422, 'Unprocessable Entity', 'Die Rückholung übersteigt den weitergeleiteten Betrag.');
    }
    for (const rr of (Array.isArray(b.routingReversals) ? b.routingReversals : []) as any[]) {
      let want = parse(rr.amount)!;
      for (const x of routes.filter(y => y.paymentId === p.id && y.organizationId === String(rr.source.organizationId))) { const t = Math.min(want, x.amountCents - x.reversedCents); x.reversedCents += t; want -= t; }
    }
    if (reverse) for (const r of routes.filter(x => x.paymentId === p.id)) r.reversedCents = r.amountCents; // volle Rückholung
    p.refundedCents += amount;
    const partial = (Array.isArray(b.routingReversals) ? b.routingReversals : []).reduce((s2: number, rr: any) => s2 + (parse(rr.amount) ?? 0), 0);
    const full = reverse ? routes.filter(x => x.paymentId === p.id).reduce((s2, x) => s2 + x.amountCents, 0) : 0;
    const rf: FakeRefund = { id: next('re'), paymentId: p.id, amountCents: amount, reverseRouting: reverse, reversedCents: reverse ? full : partial };
    refunds.push(rf);
    return { status: 201, json: { resource: 'refund', id: rf.id, paymentId: p.id, status: 'pending', amount: euro(amount) } };
  }

  const transport: MollieTransport = async req => {
    calls.push(req);
    const f = faults.shift();
    if (f === 0) throw new MollieError(0, 'network', 'Netzwerkfehler (Attrappe)', true);
    if (f !== undefined) return err(f, 'Störung (Attrappe)', 'Absichtlich ausgelöst.');
    if (req.idempotencyKey && req.method === 'POST') {
      const body = JSON.stringify(req.body ?? {});
      const seen = idem.get(req.idempotencyKey);
      if (seen) return seen.body === body ? seen.res : err(422, 'Unprocessable Entity', 'Idempotency-Key wurde mit anderem Inhalt benutzt.');
      const res = handle(req);
      if (res.status < 500) idem.set(req.idempotencyKey, { body, res });
      return res;
    }
    return handle(req);
  };

  return {
    transport,
    calls,
    payments, routes, refunds,
    /** Kunde hat auf der Bezahlseite bezahlt / abgebrochen / Zahlung abgelaufen oder gescheitert */
    setStatus(id: string, status: 'paid' | 'canceled' | 'expired' | 'failed') { const p = payments.get(id); if (!p) throw new Error(`Unbekannte Zahlung ${id}`); p.status = status; },
    /** Verbundenes Mollie-Konto eines Kuriers (completed = Prüfung durch Mollie abgeschlossen) */
    addOrganization(id: string, completed = true) { orgs.set(id, { completed }); },
    clientLinks,
    /** Kurier hat sein Konto über den Client Link eingerichtet und BringMove erlaubt → Code für den Rücksprung */
    authorize(clientLinkId: string) { const l = clientLinks.get(clientLinkId); if (!l) throw new Error(`Unbekannter Client Link ${clientLinkId}`); const code = next('auth'); codes.set(code, l.orgId); return { code, orgId: l.orgId }; },
    /** Prüfstand bei Mollie ändern (completed + Auszahlung möglich = Weiterleitungen erlaubt) */
    setOnboarding(orgId: string, status: 'needs-data' | 'in-review' | 'completed', canReceive = status === 'completed') {
      onboarding.set(orgId, { status, canReceivePayments: canReceive, canReceiveSettlements: canReceive });
      orgs.set(orgId, { completed: status === 'completed' && canReceive });
    },
    /** Nächste Antwort(en) stören: 0 = Netzfehler, sonst HTTP-Status */
    failNext(...statuses: number[]) { faults.push(...statuses); },
  };
}
export type MollieFake = ReturnType<typeof createMollieFake>;
