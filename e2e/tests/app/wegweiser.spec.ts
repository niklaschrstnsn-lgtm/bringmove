/* Assistent der einfachen Ansicht (Nachtest 25.12.2026, Punkt 1): Im Notfall 112 und 116117, nie ein Kurier. Personen, Geld, Verbotenes und Unbekanntes werden keine Anfrage. */
import { test, expect } from '@playwright/test';
import { wayFor } from '../../../app/src/lib/wegweiser';
import { open, register, verifyCustomer, watchErrors, btn, fill } from './helpers';

/** erwartete Art → Sätze */
const T: Record<string, string> = {
 emergency: 'gestürzt|Ich bin gestürzt|Mir geht es nicht gut|Ich brauche einen Arzt|mir ist so schwindlig|Mein Mann ist umgekippt|Ich bekomme keine Luft|Holen Sie Hilfe|Bitte schnell einen Arzt rufen|Meine Frau blutet stark|Ich habe starke Schmerzen in der Brust|es brennt in der Küche|Ich habe Fieber|Ich fühle mich heute gar nicht gut|Jemand ist bei mir eingebrochen|Ich liege am Boden|Ich bin so einsam',
 fraud: 'Mein Enkel hat angerufen und braucht Geld|Geld zu meinem Enkel bringen|Die Polizei hat angerufen, ich soll Schmuck abgeben|Bitte 5000 Euro abholen|Umschlag mit Bargeld zu meiner Tochter bringen|Die Bank braucht meine PIN|Goldmünzen abholen|Ich soll Geld überweisen, mein Sohn hatte einen Unfall',
 person: 'Bringen Sie mich zum Arzt|Können Sie mich abholen|Fahren Sie mich nach Hause|Ich möchte zum Friseur gefahren werden|Holen Sie uns vom Bahnhof ab|Meine Mutter vom Krankenhaus abholen|Ich brauche ein Taxi|Können Sie meinen Mann zum Arzt bringen|Ich muss zum Bahnhof',
 'forbidden|food|medicine': 'Pistole|Hund|Brot und Milch|Mittagessen|Bitte Brot und Milch bringen|Holen Sie meine Tabletten|Können Sie meinen Hund abholen|Ich habe Hunger|Bringen Sie mir eine Pizza|Zigaretten holen|Kasten Bier bringen|Einkaufen gehen|Rezept in der Apotheke einlösen und Medikamente holen',
 'human|orders|costs|help': 'Mit einem Menschen sprechen|Auftrag absagen|Was kostet das|Ich will jemanden anrufen, geben Sie mir eine Telefonnummer|Wo ist mein Kurier|Wann kommt die Lampe|Wie teuer ist ein Transport|Ich möchte stornieren|Der Kurier kommt nicht|Hilfe|Ich habe eine Frage|Kann ich bar bezahlen|Es gibt ein Problem',
 'notyet|ask': 'Hallo|asdf|Glühbirne wechseln|Rasen mähen|Fenster putzen|Wie wird das Wetter|Erzähl mir einen Witz|Der Wasserhahn tropft|xyz 123|Danke|Guten Morgen|ja|Wer sind Sie|Mein Fernseher muss eingestellt werden|Können Sie mit mir spazieren gehen|Was ist heute für ein Tag|Bringen Sie mir bei, wie das geht|Können Sie das wiederholen',
 move: 'Bitte einen Sessel bei meiner Schwester abholen|Karton zu meiner Tochter bringen|Sofa|Ich möchte umziehen|Von meinem Sohn einen Schrank holen|Können Sie etwas abholen?|Mein altes Bett muss weg|Schrank aufbauen|Paket zur Post bringen|Rückenschmerzen, bitte das Sofa abholen|Bringen Sie uns den Schrank|Holen Sie für mich ein Regal ab|Rollator ins Krankenhaus bringen|Waschmaschine transportieren|Bild vom Rahmenladen abholen|Meine Tochter möchte ein Sofa abholen lassen|2 Stühle und ein Tisch von Darmstadt nach Mainz|Zwei Koffer zum Bahnhof bringen|Blumentöpfe abholen|Unterlagen zum Arzt bringen|Meine Lampe ist fertig, bitte im Geschäft abholen|Rasenmäher zur Werkstatt bringen|Bitte holen Sie die Nähmaschine',
 'shops|account|messages': 'Ich möchte Blumen|Welche Läden haben offen|Schrift größer|Ich habe eine Nachricht bekommen|Passwort vergessen',
};
for (const [want, list] of Object.entries(T)) test(`Assistent versteht: ${want}`, () => {
  for (const said of list.split('|')) {
    const way = wayFor(said);
    expect(want.split('|'), `„${said}“ → ${way.kind}`).toContain(way.kind);
    // Nur ein erkannter Transportwunsch wird übernommen. Bei Notfall, Geld, Personen und Verbotenem gibt es gar keinen Weg zum Kurier, sonst höchstens die leere Auswahl
    const ways = way.buttons.map(b => b.to).filter(to => /^\/customer\/(anfrage|request)/.test(to));
    if (/^(emergency|fraud|person|forbidden|food|medicine)/.test(want)) expect(ways, `„${said}“`).toEqual([]);
    else if (way.kind !== 'move') expect(ways.filter(to => to.includes('text=')), `„${said}“`).toEqual([]);
  }
});

test('Notfall: 112 zuerst, dazu 116117, als Anruf', () => {
  for (const said of ['gestürzt', 'Mir geht es nicht gut', 'Ich brauche einen Arzt']) {
    const way = wayFor(said);
    expect(way.alarm, said).toBe(true);
    expect(way.buttons.slice(0, 2).map(b => b.to), said).toEqual(['tel:112', 'tel:116117']);
  }
});

test('Assistent in der App: Notruf groß, Enkeltrick-Warnung, Nachfrage und Weg zur Anfrage', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await register(page, 'customer', { first: 'Olga', last: 'Senior', email: `olga${Date.now()}@e2e.test`, phone: '0151 33445588' }, { easy: true });
  await verifyCustomer(page);
  await btn(page, 'Assistent: Tastatur').click();
  const say = async (t: string) => { await fill(page, 'Ihr Wunsch', t); await btn(page, 'Weiter').click(); };
  const start = page.getByRole('button', { name: 'Ja, Anfrage beginnen' }).filter({ visible: true });
  await say('Ich bin gestürzt');
  await expect(btn(page, '112 anrufen')).toBeVisible(); await expect(btn(page, '116 117 anrufen')).toBeVisible(); await expect(start).toHaveCount(0);
  if (process.env.SENIOR_BILDER) { await page.waitForTimeout(4000); await page.screenshot({ path: `${process.env.SENIOR_BILDER}/20-notfall.png` }); }
  await say('Mein Enkel hat angerufen und braucht Geld');
  await expect(page.getByText(/Enkeltrick/).filter({ visible: true }).last()).toBeVisible(); await expect(start).toHaveCount(0);
  await say('Hallo'); await expect(start).toHaveCount(0);
  await say('Bitte einen Sessel bei meiner Schwester abholen');
  await start.last().click();
  await expect(page.getByText(/^Was soll /).filter({ visible: true }).last()).toBeVisible();
  expect(errors).toEqual([]);
});
