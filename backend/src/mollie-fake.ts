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
type FakeRefund = { id: string; paymentId: string; amountCents: number; reverseRouting: boolean };

const euro = (c: number) => ({ currency: 'EUR', value: (c / 100).toFixed(2) });
const parse = (a: any) => { if (a?.currency !== 'EUR' || !/^\d+\.\d{2}$/.test(String(a?.value))) return null; const [e, c] = String(a.value).split('.'); return Number(e) * 100 + Number(c); };
const err = (status: number, title: string, detail: string): MollieResponse => ({ status, json: { status, title, detail } });

export function createMollieFake() {
  let seq = 0;
  const next = (p: string) => `${p}_fake${(++seq).toString().padStart(6, '0')}`;
  const payments = new Map<string, FakePayment>();
  const routes: FakeRoute[] = [];
  const refunds: FakeRefund[] = [];
  const orgs = new Map<string, { completed: boolean }>();
  const idem = new Map<string, { body: string; res: MollieResponse }>();
  const faults: number[] = [];
  const calls: MollieRequest[] = [];

  const paymentJson = (p: FakePayment) => ({
    resource: 'payment', id: p.id, mode: 'test', status: p.status, amount: euro(p.amountCents), amountRefunded: euro(p.refundedCents),
    description: p.description, metadata: p.metadata, redirectUrl: p.redirectUrl, webhookUrl: p.webhookUrl,
    _links: p.status === 'open' ? { checkout: { href: `https://www.mollie.com/checkout/test-mode?id=${p.id}` } } : {},
  });

  function handle(req: MollieRequest): MollieResponse {
    const m = req.path.match(/^\/payments(?:\/([^/]+))?(?:\/(routes|refunds))?$/);
    if (!m) return err(404, 'Not Found', `Unbekannter Pfad ${req.path}`);
    const [, pid, sub] = m;
    if (!pid) {
      if (req.method !== 'POST') return err(405, 'Method Not Allowed', '');
      const b: any = req.body ?? {};
      const amount = parse(b.amount);
      if (amount == null || amount <= 0) return err(422, 'Unprocessable Entity', 'Der Betrag ist ungültig.');
      if (!/^https:\/\//.test(String(b.webhookUrl ?? '')) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(String(b.webhookUrl ?? ''))) return err(422, 'Unprocessable Entity', 'webhookUrl fehlt oder ist ungültig.');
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
      if (routed + amount > p.amountCents - p.refundedCents) return err(422, 'Unprocessable Entity', 'Die Summe der Weiterleitungen übersteigt den Zahlbetrag.');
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
    if (reverse) for (const r of routes.filter(x => x.paymentId === p.id)) r.reversedCents = r.amountCents; // volle Rückholung
    p.refundedCents += amount;
    const rf: FakeRefund = { id: next('re'), paymentId: p.id, amountCents: amount, reverseRouting: reverse };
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
    /** Nächste Antwort(en) stören: 0 = Netzfehler, sonst HTTP-Status */
    failNext(...statuses: number[]) { faults.push(...statuses); },
  };
}
export type MollieFake = ReturnType<typeof createMollieFake>;
