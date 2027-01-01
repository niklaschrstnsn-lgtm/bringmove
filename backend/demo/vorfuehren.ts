/* Vorführ-App (Wunsch Eigentümer 01.01.2027): eine eigene Demo mit ausgedachten Personen und Inhalten zum Zeigen.
 * Nur im Bau „node demo/build.mjs --vorfuehren“. Die echte App und die normale Demo starten weiter leer.
 * Alles läuft über die echten Routen, nur im Browser: nichts wird gesendet, es gibt keine echten Menschen. */
import { addDays, berlinDate, SLOTS } from '../src/domain.ts';
import iSofa from '../../website/src/assets/img/kategorien/k-sofa.webp';
import iSessel from '../../website/src/assets/img/kategorien/k-sessel.webp';
import iTisch from '../../website/src/assets/img/kategorien/k-tisch.webp';
import iBett from '../../website/src/assets/img/kategorien/k-bett.webp';
import iRad from '../../website/src/assets/img/kategorien/k-fahrrad.webp';
import iWasch from '../../website/src/assets/img/kategorien/k-waschmaschine.webp';

export const SHOW_PASSWORD = 'Vorfuehren!2027';
export const SHOW_ACCOUNTS = { kunde: 'anna@beispiel.bringmove', kurier: 'jonas@beispiel.bringmove', laden: 'laden@beispiel.bringmove' };

type Handle = (method: string, url: string, headers?: Record<string, string>, body?: any) => Promise<{ status: number; body: any }>;

export async function seedShow(handle: Handle) {
  const call = async (method: string, url: string, token?: string, body?: any) => {
    const r = await handle(method, '/api' + url, token ? { authorization: `Bearer ${token}` } : {}, body);
    if (r.status >= 400) console.warn('Vorführdaten:', method, url, r.body?.message ?? r.status); // ein Fehler lässt nur diesen Eintrag weg
    return r.body ?? {};
  };
  const photo = async (token: string, src: string, doc = false) => (await call('POST', '/uploads' + (doc ? '?purpose=document' : ''), token, { __file: src, mime: 'image/jpeg' })).id as string;
  let nr = 0;
  const account = async (email: string, firstName: string, lastName: string, role: 'customer' | 'driver' | 'shop') =>
    (await call('POST', '/auth/register', undefined, { role, email, password: SHOW_PASSWORD, firstName, lastName, phone: `0151 2345${String(1000 + nr++)}`, acceptTerms: true })).token as string;

  const anna = await account(SHOW_ACCOUNTS.kunde, 'Anna', 'Beispiel', 'customer');
  const ben = await account('ben@beispiel.bringmove', 'Ben', 'Muster', 'customer');
  const courier = async (email: string, first: string, last: string, plate: string, bio: string) => {
    const t = await account(email, first, last, 'driver');
    const ids = [await photo(t, iTisch, true), await photo(t, iTisch, true)], selfie = await photo(t, iTisch, true);
    await call('POST', '/driver/onboarding', t, { firstName: first, lastName: last, birthDate: '01.01.1990', idPhotoIds: ids, selfiePhotoId: selfie, modes: ['car'], licenseConfirmed: true,
      vehicleType: 'Transporter', vehicleArea: 'ca. 2,9 m × 1,7 m', vehiclePlate: plate, trade: 'later', dutiesConfirmed: true, insuranceConfirmed: true, independentConfirmed: true });
    await call('PUT', '/me/bio', t, { bio });
    await call('POST', '/driver/online', t, { online: true });
    return t;
  };
  const jonas = await courier(SHOW_ACCOUNTS.kurier, 'Jonas', 'Muster', 'DA-JM 100', 'Ich fahre abends und am Wochenende. Möbel trage ich gern mit.');
  const lea = await courier('lea@beispiel.bringmove', 'Lea', 'Beispiel', 'DA-LB 200', 'Mit meinem Kombi-Transporter in Darmstadt und Umgebung unterwegs.');
  const mehmet = await courier('mehmet@beispiel.bringmove', 'Mehmet', 'Muster', 'DA-MM 300', 'Seit Jahren Erfahrung mit Umzügen.');

  const today = berlinDate();
  const order = async (token: string, day: number, over: Record<string, any>) => (await call('POST', '/orders', token, {
    category: 'Möbel', size: 'L', date: addDays(today, day), slot: SLOTS[1] ?? SLOTS[0], pickupStreet: 'Heidelberger Straße 12', pickupZip: '64285', dropStreet: 'Rheinstraße 5', dropZip: '64283', itemOk: true, ...over })).id as string;
  const offer = (token: string, oid: string, price: number) => call('POST', `/orders/${oid}/offer`, token, { price });
  const accept = async (token: string, oid: string, first = 0) => {
    const list = await call('GET', `/orders/${oid}/offers`, token);
    if (Array.isArray(list) && list[first]) await call('POST', `/orders/${oid}/offers/${list[first].id}/accept`, token, { withdrawalConsent: true });
  };

  // Vergangen: eine Lieferung mit Bewertung, damit Verlauf, Beleg und Verdienst etwas zeigen
  const old = await order(anna, 1, { title: 'Kommode', size: 'M', slot: SLOTS[0] });
  await offer(jonas, old, 24); await accept(anna, old);
  const code = async (key: 'pickupCode' | 'deliveryCode') => (await call('GET', `/orders/${old}`, anna))[key] as string | undefined;
  await call('POST', `/orders/${old}/arrive-pickup`, jonas, { early: true });
  await call('POST', `/orders/${old}/confirm-pickup`, jonas, { code: await code('pickupCode'), photoIds: [await photo(jonas, iTisch), await photo(jonas, iTisch)], paid: true });
  await call('POST', `/orders/${old}/arrive-dropoff`, jonas, {});
  await call('POST', `/orders/${old}/reveal-code`, anna, {});
  await call('POST', `/orders/${old}/confirm-delivery`, jonas, { code: await code('deliveryCode'), photoIds: [await photo(jonas, iTisch), await photo(jonas, iTisch)], paid: true });
  await call('POST', `/orders/${old}/rating`, anna, { stars: 5, comment: 'Pünktlich und sehr freundlich.' });

  // Gebucht: morgen, Jonas fährt – Chat, Codes und Lieferfahrt lassen sich zeigen
  const booked = await order(anna, 1, { title: 'Waschmaschine', category: 'Elektrogeräte', photoIds: [await photo(anna, iWasch)] });
  await offer(jonas, booked, 35); await accept(anna, booked);
  await call('POST', `/threads/${encodeURIComponent(`order:${booked}`)}/messages`, jonas, { body: 'Hallo Anna, ich bin morgen pünktlich da. Gibt es einen Aufzug?' });
  await call('POST', `/threads/${encodeURIComponent(`order:${booked}`)}/messages`, anna, { body: 'Hallo Jonas, leider nicht. Es ist der 2. Stock.' });

  // Offen mit drei Angeboten: Anna wählt beim Vorführen selbst aus
  const open = await order(anna, 2, { title: '3er Sofa', photoIds: [await photo(anna, iSofa)], helpers: 1, pickupFloor: 2 });
  await offer(jonas, open, 39); await offer(lea, open, 45); await offer(mehmet, open, 49);

  // Aufträge für die Kurierseite
  await order(ben, 2, { title: 'Doppelbett', photoIds: [await photo(ben, iBett)], pickupStreet: 'Frankfurter Straße 40', pickupZip: '64293' });
  await order(ben, 3, { title: 'Esstisch', size: 'M', photoIds: [await photo(ben, iTisch)], dropStreet: 'Nieder-Ramstädter Straße 10', dropZip: '64283' });
  await order(ben, 4, { title: 'Fahrrad', category: 'Sonstiges', size: 'M', photoIds: [await photo(ben, iRad)] });

  // Marktplatz
  const item = async (token: string, src: string, title: string, price: number, description: string, category: string, priceType = 'negotiable') => call('POST', '/market/items', token, {
    title, description, category, condition: 'good', priceType, price, zip: '64283', size: 'L', pickup: true, bringmove: true, imageIds: [await photo(token, src)] });
  const cats = (await call('GET', '/market/meta')).categories as { id: string }[] | undefined;
  const furniture = cats?.find(c => /m(ö|oe)bel|wohn/i.test(c.id))?.id ?? cats?.[0]?.id ?? 'Möbel';
  await item(ben, iSessel, 'Gemütlicher Sessel', 40, 'Gut erhalten, aus Nichtraucherhaushalt.', furniture);
  await item(lea, iTisch, 'Holztisch für vier', 60, 'Massiv, kleine Gebrauchsspuren.', furniture, 'fixed');
  await item(mehmet, iBett, 'Bettgestell 140 x 200', 75, 'Wird zerlegt übergeben.', furniture);
  await item(ben, iRad, 'Stadtrad, 28 Zoll', 95, 'Frisch durchgesehen, Licht geht.', cats?.find(c => /rad|sport/i.test(c.id))?.id ?? furniture);
  await item(anna, iSofa, 'Schlafsofa in Grau', 120, 'Ausziehbar, zum Abholen oder Bringen lassen.', furniture);

  // Community
  const posts: [string, string, string, string][] = [
    ['help', ben, 'Umzug am Samstag: Wer kann zwei Stunden tragen helfen?', 'Kaffee und Pizza gibt es von mir.'],
    ['offer', lea, 'Fahre Freitag nach Frankfurt', 'Ich habe noch Platz für ein paar Kartons.'],
    ['gift', anna, 'Bücherregal zu verschenken', 'Steht in Bessungen, bitte selbst abholen oder bringen lassen.'],
  ];
  for (const [kind, t, title, body] of posts) {
    await call('POST', '/groups/darmstadt/join', t, { adult: true });
    await call('POST', '/groups/darmstadt/posts', t, { kind, title, text: body });
  }

  // Ein Geschäft mit Laden
  const shop = await account(SHOW_ACCOUNTS.laden, 'Mira', 'Muster', 'shop');
  await call('PUT', '/market/business', shop, { name: 'Möbelstube Beispiel', legalForm: 'Einzelunternehmen', representative: 'Mira Muster', street: 'Wilhelminenstraße 7', zip: '64283', city: 'Darmstadt', email: 'info@beispiel.example', phone: '06151 000000', smallBusiness: true, confirm: true,
    withdrawal: 'Beispieltext für die Vorführung: Verbraucher haben ein Widerrufsrecht von vierzehn Tagen ab Erhalt der Ware. Dies ist keine echte Belehrung.' });
  await call('PUT', '/shop/mine', shop, { name: 'Möbelstube Beispiel', category: 'home', about: 'Gebrauchte und aufgearbeitete Möbel (ausgedachtes Beispielgeschäft).', delivery: true,
    hours: Object.fromEntries(['mo', 'tu', 'we', 'th', 'fr'].map(d => [d, [['10:00', '18:00']]])) });
  for (const [name, price] of [['Vintage-Sessel', 79], ['Beistelltisch', 35], ['Aufgearbeitete Kommode', 149]] as const) await call('POST', '/shop/articles', shop, { name, price, description: 'Liefern lassen ist möglich.' });
}
