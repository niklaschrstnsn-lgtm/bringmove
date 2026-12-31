/* Vorbereitung für abholung-foto.spec.ts und abholung-kamera.spec.ts: Konten und Buchung laufen über die Demo-API im Browser.
 * ABHOL_BILDER=<Ordner> speichert Bilder. */
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PASSWORD, PHOTO } from './helpers.ts';

const photo = 'data:image/jpeg;base64,' + readFileSync(PHOTO).toString('base64');
export const shot = async (page: Page, name: string) => { if (process.env.ABHOL_BILDER) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.ABHOL_BILDER}/${name}.png` }); } };
export const seen = (page: Page, t: string | RegExp) => page.getByText(t).filter({ visible: true }).last();

/** Gebuchter Transport, der Kurier steht am Abholort */
export async function setup(page: Page, { arrived = true } = {}) {
  return page.evaluate(async ({ photo, PASSWORD, arrived }) => {
    const demo = (globalThis as any).BringMoveDemo; await demo.ready;
    const R = async (m: string, u: string, token?: string, body?: any) => {
      const r = await demo.request(m, '/api' + u, token ? { Authorization: 'Bearer ' + token } : {}, body);
      if (r.status >= 300) throw new Error(`${m} ${u} → ${r.status} ${JSON.stringify(r.body)}`);
      return r.body;
    };
    const tag = String(Date.now()).slice(-6);
    const account = async (role: string, first: string) => {
      const email = `${first.toLowerCase()}${tag}@e2e.test`;
      const { token } = await R('POST', '/auth/register', undefined, { role, firstName: first, lastName: 'Foto', email, password: PASSWORD, acceptTerms: true, phone: `0151 7${tag}${role === 'driver' ? 1 : 2}` });
      const { devCode } = await R('POST', '/me/phone/send-code', token, {}); await R('POST', '/me/phone/verify', token, { code: devCode });
      const { devToken } = await R('POST', '/me/email/send-verification', token, {}); await R('POST', '/auth/email/verify', undefined, { token: devToken });
      return { token, email };
    };
    const up = async (t: string) => (await R('POST', '/uploads', t, { __file: photo, mime: 'image/jpeg' })).id;
    const c = await account('customer', 'Mona'), d = await account('driver', 'Rafi');
    await R('POST', '/driver/onboarding', d.token, { trade: 'registered', tradePhotoId: await up(d.token), insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: 'Rafi', lastName: 'Foto', birthDate: '12.03.1994',
      vehicleType: 'Kombi', vehiclePlate: 'DA-RF 18', idPhotoIds: [await up(d.token), await up(d.token)], licensePhotoIds: [await up(d.token), await up(d.token)], selfiePhotoId: await up(d.token) });
    await R('POST', '/driver/online', d.token, { online: true });
    const meta = await R('GET', '/meta'), day = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const o = await R('POST', '/orders', c.token, { title: 'Regal Buche', category: 'Möbel', size: 'M', value: 50, pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', sellerName: 'Familie Berg', dropStreet: 'Rheinstraße 5', dropZip: '64283', date: day, slot: meta.slots?.[1] ?? '10:00–12:00', photoIds: [await up(c.token)] });
    await R('POST', `/orders/${o.id}/offer`, d.token, { price: 40 });
    const offer = (await R('GET', `/orders/${o.id}/offers`, c.token))[0];
    const conf = await R('POST', `/orders/${o.id}/offers/${offer.id}/accept`, c.token, { withdrawalConsent: true });
    if (arrived) await R('POST', `/orders/${o.id}/arrive-pickup`, d.token, { early: true });
    return { customer: c.email, driver: d.email, id: o.id as string, code: conf.pickupCode as string };
  }, { photo, PASSWORD, arrived });
}
export const go = (page: Page, path: string) => page.evaluate(p => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, path);
export const toPickup = async (page: Page, id: string) => { await expect(page.getByText('Abholung bestätigen').first()).toBeVisible(); await go(page, `/driver/pickup/${id}`); await expect(seen(page, 'Pflichtfotos (2)')).toBeVisible(); };
/** Seite neu laden, wie es das Handy nach der Kamera-App tut (die Demo startet immer auf der Startseite) */
export const reload = async (page: Page, id: string) => { await page.waitForTimeout(600); await page.goto('/'); await toPickup(page, id); };
