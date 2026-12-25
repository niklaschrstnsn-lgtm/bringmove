/* Gemeinsame Hilfen für die Werbe-Aufnahmen (screens.spec.ts, film.spec.ts): Beispielkonten in der Browser-Demo, alles erfunden */
import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { PASSWORD } from '../tests/app/helpers';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url)), IMG = ROOT + 'website/src/assets/img/';
export const dataUrl = (file: string) => `data:image/${file.endsWith('.webp') ? 'webp' : 'jpeg'};base64,` + readFileSync(file.startsWith('/') ? file : IMG + file).toString('base64');

type R = { status: number; body: any };
export async function api(page: Page, method: string, url: string, token?: string, body?: any): Promise<any> {
  const r: R = await page.evaluate(async ([m, u, t, b]) => (globalThis as any).BringMoveDemo.request(m, u, t ? { Authorization: `Bearer ${t}` } : {}, b), [method, '/api' + url, token, body] as const);
  if (r.status >= 400) throw new Error(`${method} ${url}: ${JSON.stringify(r.body)}`);
  return r.body;
}
/** Foto hochladen; crop = Ausschnitt [x, y, Breite, Höhe] in Anteilen (für Profilbilder) */
export async function upload(page: Page, token: string, file: string, crop?: [number, number, number, number]) {
  let src = dataUrl(file);
  if (crop) src = await page.evaluate(async ([s, c]) => {
    const img = new Image(); img.src = s as string; await img.decode();
    const [x, y, w, h] = c as number[]; const cv = document.createElement('canvas'); cv.width = cv.height = 600;
    cv.getContext('2d')!.drawImage(img, x * img.width, y * img.height, w * img.width, h * img.height, 0, 0, 600, 600);
    return cv.toDataURL('image/jpeg', 0.9);
  }, [src, crop] as const);
  return (await api(page, 'POST', '/uploads', token, { __file: src, mime: 'image/jpeg' })).id as string;
}
let phoneNo = 0;
export async function account(page: Page, role: 'customer' | 'driver', first: string, last: string) {
  const email = `${first}.${last}.${Date.now()}@beispiel.de`.toLowerCase();
  const phone = `0151 ${(4200000 + ++phoneNo * 137).toString()}`;
  const { token } = await api(page, 'POST', '/auth/register', undefined, { role, email, password: PASSWORD, acceptTerms: true, firstName: first, lastName: last, phone });
  const { devCode } = await api(page, 'POST', '/me/phone/send-code', token, { phone });
  await api(page, 'POST', '/me/phone/verify', token, { code: devCode });
  return token as string;
}
export async function driver(page: Page, first: string, last: string, vehicleModel: string, plate: string) {
  const t = await account(page, 'driver', first, last);
  const up = () => upload(page, t, 'kategorien/k-handy.webp');
  await api(page, 'POST', '/driver/onboarding', t, { trade: 'later', insuranceConfirmed: true, dutiesConfirmed: true, independentConfirmed: true, firstName: first, lastName: last, birthDate: '14.05.1993', vehicleModel, vehiclePlate: plate,
    idPhotoIds: [await up(), await up()], licensePhotoIds: [await up(), await up()], selfiePhotoId: await up() });
  await api(page, 'POST', '/driver/online', t, { online: true });
  return t;
}
export async function as(page: Page, token: string, path: string) {
  await page.waitForTimeout(600); // Demo speichert verzögert in den Browser-Speicher
  await page.evaluate(t => localStorage.setItem('bringmove.token', t), token);
  await page.goto('/');
  await page.waitForTimeout(2500);
  if (path !== '/') await go(page, path);
}
/** Innerhalb der App navigieren (die Demo lädt ihre Skripte relativ, direkte Unterseiten-Aufrufe gehen nicht) */
export async function go(page: Page, path: string) {
  await page.evaluate(p => { history.pushState(null, '', p); window.dispatchEvent(new PopStateEvent('popstate', { state: null })); }, path);
  await page.waitForTimeout(800);
}
