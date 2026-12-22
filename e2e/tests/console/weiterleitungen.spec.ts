/* Konsole „Weiterleitungen & Erstattungen“ (Mollie, Schritt 5–6).
 * Der Konsolen-Server läuft mit dem Testanbieter: zuerst die echte Seite („Mollie aus“, leer), dann dieselbe Seite mit vorgegebenen
 * Daten (Antworten der Konsole abgefangen) – Warnung ab Tag 60, Fehler, „Erneut versuchen“ und „Jetzt erstatten“. Die Logik dahinter
 * prüfen die Backend-Tests gegen die Mollie-Attrappe (backend/test/mollie-weiterleitung.test.ts). */
import { test, expect } from '@playwright/test';

const OWNER = { email: 'inhaber@e2e.test', password: 'E2e!Passwort123' };
const DAY = 86_400_000;

test('Inhaber: offene Weiterleitungen und Erstattungen sehen und erneut versuchen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/console/#/mollie');
  await page.getByLabel('E-Mail').fill(OWNER.email);
  await page.getByLabel('Passwort').fill(OWNER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();

  // Echt: Mollie ist aus, nichts offen – über das Menü erreichbar
  await page.getByRole('link', { name: 'Weiterleitungen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Weiterleitungen & Erstattungen', level: 1 })).toBeVisible();
  await expect(page.getByText('Mollie ist nicht eingeschaltet', { exact: false })).toBeVisible();
  await expect(page.getByText('Keine offenen Weiterleitungen.')).toBeVisible();
  await expect(page.getByText('Keine offenen Erstattungen.')).toBeVisible();

  // Vorgegebene Daten: eine Weiterleitung kurz vor Fristende (fehlgeschlagen), eine wartende Erstattung, ein gescheitertes Storno
  const t = Date.now();
  const queue = {
    active: true, warnDays: 60, deadlineDays: 90, counts: { routesFailed: 1, routesWarn: 1, refundsFailed: 1, refundsWaiting: 1 },
    routes: [{ id: 'rt_1', orderId: 'o_1', title: 'Kleiderschrank', courier: 'Kai Konto', userId: 'u_1', amount: 27, status: 'failed', statusLabel: 'Fehlgeschlagen', attempts: 3,
      lastError: '422 Die Summe der Weiterleitungen übersteigt den Zahlbetrag.', holdReason: null, nextTryAt: null, paidAt: t - 62 * DAY, deadlineAt: t + 28 * DAY, daysLeft: 28, warn: true, test: true, kind: 'courier' },
      { id: 'tip_1', kind: 'tip', orderId: 'o_4', title: 'Kommode', courier: 'Kai Konto', userId: 'u_1', amount: 5, status: 'pending', statusLabel: 'Wartet / wird versucht', attempts: 1,
        lastError: '404 Not Found', holdReason: null, nextTryAt: t + 60_000, paidAt: t, deadlineAt: t + 90 * DAY, daysLeft: 90, warn: false, test: true }],
    refunds: [
      { kind: 'nach_lieferung', kindLabel: 'Erstattung nach der Lieferung', id: 'rf_1', orderId: 'o_2', title: 'Sofa', amount: 32, state: 'waiting_decision', stateLabel: 'Wartet auf Entscheidung (Verantwortung Kurier)', reverse: 0, liability: 'driver', claimStatus: 'review', attempts: 0, lastError: null, nextTryAt: null, createdAt: t, canAdvance: true },
      { kind: 'storno', kindLabel: 'Storno vor der Abholung (volle Erstattung)', id: 'pay_3', orderId: 'o_3', title: 'Lampe', amount: 24.99, state: 'failed', stateLabel: 'Fehlgeschlagen – wird jede Minute erneut versucht', reverse: 0, liability: 'platform', claimStatus: null, attempts: null, lastError: 'Störung bei Mollie', nextTryAt: null, createdAt: t, canAdvance: false },
    ],
    recent: [],
  };
  const posts: { url: string; body: any }[] = [];
  await page.route('**/api/staff/mollie/queue', r => r.fulfill({ json: queue }));
  await page.route('**/api/staff/mollie/**/retry', r => { posts.push({ url: r.request().url(), body: r.request().postDataJSON() }); return r.fulfill({ json: { ok: true } }); });
  await page.route('**/api/staff/mollie/refunds/*/advance', r => {
    const body = r.request().postDataJSON(); posts.push({ url: r.request().url(), body });
    return body.note?.length >= 5 ? r.fulfill({ json: { ok: true } }) : r.fulfill({ status: 400, json: { error: 'validation', message: 'Bitte begründe, warum vorab erstattet wird (mind. 5 Zeichen).' } });
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Offene Weiterleitungen an Kuriere (2)' })).toBeVisible();
  await expect(page.getByText('1 Weiterleitung: Frist läuft bald ab.')).toBeVisible();
  await expect(page.getByText('Noch 28 Tage – bitte klären')).toBeVisible();
  await expect(page.getByText(/Letzter Fehler: 422/)).toBeVisible();
  await expect(page.getByText('3 Versuche')).toBeVisible();
  await expect(page.getByText('27,00 €')).toBeVisible();

  await page.getByRole('button', { name: 'Weiterleitung für Kleiderschrank erneut versuchen' }).click();
  await expect(page.getByText('Erneut versucht')).toBeVisible();
  await page.getByRole('button', { name: 'Erstattung für Lampe erneut versuchen' }).click();
  await expect(page.getByText('Trinkgeld (100 %, Gebühr trägt BringMove) · Testmodus')).toBeVisible();
  await page.getByRole('button', { name: 'Weiterleitung für Kommode erneut versuchen' }).click();
  await expect.poll(() => posts.length).toBe(3);
  expect(posts.map(p => new URL(p.url).pathname)).toEqual(['/api/staff/mollie/routes/rt_1/retry', '/api/staff/mollie/refunds/storno/pay_3/retry', '/api/staff/mollie/tips/tip_1/retry']);

  // Wartende Erstattung: erklärt, dass nur nach endgültiger Entscheidung beim Kurier zurückgeholt wird; vorab nur mit Begründung
  await expect(page.getByText('Zurückgeholt wird beim Kurier nur, wenn die Rückforderung endgültig bestätigt wird.', { exact: false })).toBeVisible();
  await page.getByText('Jetzt erstatten …').click();
  await expect(page.getByText('BringMove trägt den Betrag, beim Kurier wird nichts zurückgeholt.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Jetzt erstatten', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'mind. 5 Zeichen' })).toBeVisible();
  await page.getByLabel('Begründung').fill('Kunde soll nicht warten');
  await page.getByRole('button', { name: 'Jetzt erstatten', exact: true }).click();
  await expect(page.getByText('Erstattung vorab ausgeführt')).toBeVisible();
  expect(posts.at(-1)!.body).toEqual({ note: 'Kunde soll nicht warten' });
  expect(errors).toEqual([]);
});
