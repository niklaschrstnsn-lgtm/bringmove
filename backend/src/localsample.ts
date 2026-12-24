/* BringMove Local: Testseite „Blumenhaus Müller“ für Demo und Entwicklung (local.ts, POST /api/local/sample).
 * Alles ist frei erfunden. Die Telefonnummer stammt aus dem Bereich, den die Bundesnetzagentur für erfundene Nummern freihält, .example-Adressen gibt es nicht.
 * Bilder: backend/demo/beispiel (mit KI erzeugt, zeigen kein echtes Geschäft). */
import type { Doc } from './localpage.ts';
import { orderOf } from './localdesign.ts';

const F = (n: string) => `beispiel-${n}`;
export const sampleFiles = ['logo.png', 'eimer.jpg', 'brautstrauss.jpg', 'papier.jpg', 'sommer.jpg', 'rosen.jpg', 'tulpen.jpg', 'sonnenblumen.jpg', 'pfingstrosen.jpg'].map(F);
export function sampleDoc(ids: Record<string, string>, until: string): Doc {
  const p = (n: string) => ids[F(n)], week: [string, string][] = [['08:30', '18:30']];
  return {
    branch: 'flowers', palette: 'wald', font: 'klassisch', layout: 'bild', name: 'Blumenhaus Müller', headline: 'Blumen, die Freude machen.', action: { kind: 'call', label: '' }, closing: '', perks: [{ text: 'Täglich frisch', icon: 'leaf' }, { text: 'Von Hand gebunden', icon: 'flower-2' }, { text: 'Persönliche Beratung', icon: 'heart' }, { text: 'Vorbestellung möglich', icon: 'phone' }], tagline: 'Blumen, Sträuße und Pflanzen in der Darmstädter Innenstadt', logo: p('logo.png'), cover: p('eimer.jpg'), seo: '',
    contact: { street: 'Musterstraße 12', zip: '64283', city: 'Darmstadt', phone: '069 90009012', email: 'hallo@blumenhaus-mueller.example', website: '' },
    imprint: { company: 'Blumenhaus Müller', legalForm: 'Einzelunternehmen', representative: 'Erika Müller (Beispielperson)', registerCourt: '', registerNo: '', vatId: '' },
    hours: { mo: week, di: week, mi: week, do: week, fr: week, sa: [['08:30', '16:00']] },
    social: { instagram: 'https://www.instagram.com/blumenhaus.mueller.beispiel', facebook: 'https://www.facebook.com/blumenhaus.mueller.beispiel', tiktok: '', youtube: '', whatsapp: '' },
    about: { text: 'Morgens um sieben kommen die Blumen vom Großmarkt, um halb neun stehen sie in den Eimern vor der Tür. Was heute schön ist, landet heute im Strauß.\n\nWir binden von Hand, für den Küchentisch, den Geburtstag und die Hochzeit. Sag uns, für wen er ist und was er kosten darf, den Rest machen wir. Für Brautsträuße und Trauerfloristik nehmen wir uns einen eigenen Termin.', image: p('papier.jpg') },
    services: [{ name: 'Sträuße', text: 'Frisch gebunden, auch auf Vorbestellung per Telefon.', image: null }, { name: 'Hochzeitsfloristik', text: 'Brautstrauß, Anstecker, Tischschmuck. Bitte sechs Wochen vorher melden.', image: null }, { name: 'Trauerfloristik', text: 'Kränze und Gestecke, in Ruhe besprochen.', image: null }, { name: 'Topfpflanzen', text: 'Mit einem Zettel, wie viel Wasser und Licht sie brauchen.', image: null }],
    highlights: [{ name: 'Bunter Strauß', text: 'Gemischt, je nach Jahreszeit', price: 'ab 24,90 €', image: p('sommer.jpg') }, { name: 'Rosenstrauß', text: 'Rote Rosen mit Grün', price: 'ab 29,90 €', image: p('rosen.jpg') }, { name: 'Tulpenstrauß', text: 'Zwanzig Tulpen aus der Region', price: '19,90 €', image: p('tulpen.jpg') }, { name: 'Sonnenblumen', text: 'Fünf Stück im Bund', price: '14,90 €', image: p('sonnenblumen.jpg') }],
    offers: [{ title: 'Winterstrauß der Woche', text: 'Jeden Freitag ein neuer Strauß aus dem, was der Markt hergibt. Einmal anrufen, abends mitnehmen.', until, image: null }],
    gallery: [{ image: p('pfingstrosen.jpg'), alt: 'Pfingstrosen im Zinkeimer vor dem Laden' }, { image: p('brautstrauss.jpg'), alt: 'Brautstrauß mit Rosen und Eukalyptus' }, { image: p('papier.jpg'), alt: 'Strauß in Papier gewickelt' }],
    sections: orderOf('flowers').map(id => ({ id, on: true, title: '' })),
  };
}
