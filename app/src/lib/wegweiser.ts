/* Wegweiser hinter „BringMove-Assistent“ in der einfachen Ansicht: feste Regeln auf dem Gerät, kein Sprachmodell, nichts wird verschickt.
 * Er führt nur zu Seiten, die es gibt, und löst nie selbst etwas aus. */
export type Way = { say: string; button?: string; to?: string };
const MOVE = /\b(ab)?(hol|bring|liefer|transport|schlepp|trag)|umzug|abhol|bringen|holen/;
export function wayFor(input: string): Way {
  const s = input.trim().toLowerCase(), move = MOVE.test(s), plan = (art: string) => `/customer/anfrage?art=${art}&text=${encodeURIComponent(input.trim().slice(0, 80))}`;
  if (/wo (ist|bleibt)|mein(e|en)? (auftr|lieferung|kurier|sendung)|wann kommt/.test(s)) return { say: 'Ihre Aufträge und den Stand der Lieferung sehen Sie hier.', button: 'Meine Aufträge öffnen', to: '/customer/orders' };
  if (/nachricht|geschrieben|antwort/.test(s)) return { say: 'Ihre Nachrichten finden Sie hier.', button: 'Nachrichten öffnen', to: '/customer/messages' };
  if (/passwort|konto|einstellung|schrift|ansicht/.test(s)) return { say: 'Das finden Sie bei Ihrem Konto.', button: 'Mein Konto öffnen', to: '/customer/profile' };
  if (/lebensmittel|einkauf|einkäuf|supermarkt|getränke/.test(s)) return { say: 'Einkäufe können wir noch nicht für Sie erledigen. Das kommt bald. Sie können aber Geschäfte in Ihrer Nähe ansehen.', button: 'Geschäfte ansehen', to: '/customer/discover?gruppe=lebensmittel' };
  if (!move && /garten|rasen|hecke|unkraut|putz|reinig|bügel|aufräum|haushalt/.test(s)) return { say: 'Hilfe im Garten und im Haushalt gibt es noch nicht. Das kommt bald.', button: 'Andere Hilfe ansehen', to: '/customer/alltag' };
  if (!move && /blume|strauß/.test(s)) return { say: 'Hier sehen Sie Blumenläden in Ihrer Nähe.', button: 'Blumenläden ansehen', to: '/customer/discover?gruppe=blumen' };
  if (!move && /laden|läden|geschäft|bäcker|metzger|apotheke|friseur|öffnungszeit/.test(s)) return { say: 'Hier sehen Sie Geschäfte in Ihrer Nähe.', button: 'Geschäfte ansehen', to: '/customer/discover?gruppe=alle' };
  if (/hilfe|frage|problem|beschwer|telefon|kontakt|kaputt/.test(s) && !move) return { say: 'Unsere Hilfe beantwortet häufige Fragen. Dort erreichen Sie auch unser Team.', button: 'Hilfe öffnen', to: '/help' };
  if (s.length < 3) return { say: 'Bitte schreiben Sie kurz, wobei wir helfen sollen.' };
  return { say: `Ein Kurier kann das für Sie übernehmen: „${input.trim().slice(0, 80)}“. Möchten Sie eine Anfrage beginnen?`, button: 'Ja, Anfrage beginnen', to: plan(/möbel|sofa|schrank|bett|tisch|regal|umzug|waschmaschine|kühlschrank|montage|aufbau/.test(s) ? 'transport' : 'wunsch') };
}
