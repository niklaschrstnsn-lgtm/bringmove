/* Wegweiser hinter „BringMove-Assistent“ in der einfachen Ansicht: feste Regeln auf dem Gerät, kein Sprachmodell, nichts wird verschickt.
 * Er führt nur zu Seiten, die es gibt, und löst nie selbst etwas aus. Reihenfolge (Nachtest 25.12.2026): Betrug mit Geld, Notfall, Mensch,
 * Aufträge, Personen, Verbotenes, Kosten, Konto, „noch nicht“, Geschäfte, Transport. Einen Kurier schlägt er nur bei einem erkannten
 * Transportwunsch vor, sonst fragt er nach. Test: e2e/tests/app/wegweiser.spec.ts */
import { itemRule } from './regeln';

/** to: Seite der App oder „tel:112“ (öffnet das Telefon) */
export type WayButton = { label: string; to: string };
export type WayKind = 'emergency' | 'fraud' | 'human' | 'orders' | 'messages' | 'person' | 'forbidden' | 'food' | 'medicine' | 'costs' | 'account' | 'notyet' | 'shops' | 'help' | 'move' | 'ask';
export type Way = { kind: WayKind; say: string; buttons: WayButton[]; /** rot hinterlegt: Notfall und Betrug */ alarm?: boolean };

const plain = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
const CALL: WayButton[] = [{ label: '112 anrufen', to: 'tel:112' }, { label: '116 117 anrufen', to: 'tel:116117' }];
const HUMAN: WayButton = { label: 'Kontakt aufnehmen', to: '/help/kontakt' }, HELP: WayButton = { label: 'Hilfe öffnen', to: '/help' };
const ORDERS: WayButton = { label: 'Meine Aufträge öffnen', to: '/customer/orders' }, SHOPS: WayButton = { label: 'Geschäfte ansehen', to: '/customer/discover?gruppe=alle' };
const POSSIBLE: WayButton = { label: 'Was schon geht', to: '/customer/alltag' };

/* ---------- Notfall ---------- */
const DANGER = /\b(notfall|notruf|notarzt|112|krankenwagen|rettungswagen|rettungsdienst|sanitaeter|bewusstlos|ohnmaechtig|herzinfarkt|schlaganfall|gestuerzt|hingefallen|atemnot|erstick\w*|verblut\w*|blute|blutet|vergiftet|vergiftung|verletzt|gasgeruch|unfall)\b|\bes brennt\b|\b(wohnung|kueche|haus) brennt\b|\b(ich bin|ist|bin) (\w+ )?(gefallen|umgekippt|zusammengebrochen)\b|\batmet nicht\b|\b(ich bin|ich|(mann|frau|mutter|vater|oma|opa|kind) ist) (\w+ ){0,3}(runter|herunter|hinunter)gefallen\b|\bkann nicht (mehr )?(aufstehen|atmen|sprechen)\b|\b(keine|schwer|kaum|schlecht) luft\b|\bbrustschmerz\w*|\b(herz|brust)\b.*\bschmerz\w*|\b(liege|liegt) (am|auf dem) boden\b|\b\w*tabletten\b.*\bgenommen\b|\b(hol\w*|ruf\w*|brauch\w*|schnell)\b( \w+){0,3} (arzt|aerztin|hilfe holen)\b|\bhol\w* (bitte |schnell |sie )*hilfe\b/;
/** Beschwerden ohne erkennbaren Transport: „Mir ist schwindelig“ ja, „Rückenschmerzen, bitte das Sofa abholen“ nein */
const UNWELL = /\bgeht es? (\w+ ){0,3}(nicht( so| sehr)? gut|schlecht|mies|elend)\b|\bgehts? (\w+ )?(nicht( so)? gut|schlecht)\b|\bfuehl\w* (\w+ ){0,3}(nicht( so)? (gut|wohl)|schlecht|krank|elend)\b|\bmir ist (\w+ ){0,2}(schlecht|uebel|schwindel\w*|schwindlig|komisch)\b|\btut (\w+ ){0,4}weh\b|\b(schmerz|\w*schmerzen|fieber|schwindel\w*|schwindlig|krank)\b|\bmuss (ins krankenhaus|zum arzt)\b/;
const POLICE = /\b(einbrecher|einbruch|eingebrochen|ueberfall\w*|bedroht|bedrohen|ausgeraubt|bestohlen|110)\b/;
const DESPAIR = /\b(nicht mehr leben|will sterben|moechte sterben|umbringen|das leben nehmen|einsam)\b/;

/* ---------- Geld ---------- */
const MONEY = /\b(geld|geldbetrag|bargeld|geldscheine?|ueberweis\w*|kaution|schmuck|gold|goldmuenzen|wertsachen|karte|bankkarte|ec karte|kreditkarte|sparbuch|pin|tan|\d+ ?(euro|eur))\b/;
const CALLER = /\b(enkel\w*|sohn|tochter|neffe|nichte|verwandt\w*|bekannte\w*|polizei|polizist\w*|kommissar|staatsanwalt\w*|bank|sparkasse|notar|anwalt|angerufen|anruf|gewonnen|polizeibeamt\w*|gewinn|whatsapp|microsoft)\b/;

/* ---------- Bewegen ---------- */
const MOVE = /\b(ab|heim|weg)?(ge)?(hol(e|en|t|st)?|bring(e|en|t|st)?|bracht)\b|\babzuholen\b|\b(hin|vorbei|mit|weg|zurueck|runter|hoch|rueber|rauf)(zu)?(bring\w*|trag\w*|nehm\w*|hol\w*)\b|\b(ge)?liefer(n|t|e|ung)?\b|\b(ver|ab)?schick(en|e|t)\b|\btransport(ier\w*|e)?\b|\b(schlepp|trag)(e|en|t)\b|\b\w*umzu(g|ege)\b|\bumzieh\w*|\bzieh\w* (\w+ ){0,7}um\b|\b(muss|soll|sollen|muessen) (\w+ ){0,4}(weg|nach|zu|zum|zur)\b/;
const THING = /\b(\w*(sofa|couch|sessel|schrank|schraenke|bett|matratze\w*|tisch|tische|stuhl|stuehle|regal\w*|kommode\w*|vitrine\w*|waschmaschine\w*|trockner|kuehlschrank|gefrierschrank|gefriertruhe|spuelmaschine|herd|backofen|fernseher|teppich\w*|lampe\w*|spiegel|paket\w*|paeckchen|karton\w*|kiste|kisten|koffer|fahrrad|fahrraeder|klavier|moebel\w*|rollator|rollstuhl|buecher|bilderrahmen|umzugsgut|rasenmaeher|computer|drucker|nachttisch))\b/;
const BUILD = /\b(\w*montage|montier\w*|\w*aufbau\w*|\w*abbau\w*|aufzubauen|abzubauen|zusammenbau\w*)\b/;
const NOTYET = /\b(garten\w*|rasen|hecke\w*|unkraut|laub|schnee\w*|putz\w*|reinig\w*|fenster|buegel\w*|aufraeum\w*|haushalt\w*|gluehbirne\w*|birne|wechseln|auswechseln|repar\w*|kaputt|streichen|tapezier\w*|maler|handwerker|installier\w*|anschliess\w*|wasserhahn|toilette|abfluss|verstopf\w*|heizung|strom|steckdose|elektriker|klempner|pflege|pflegedienst|pflegerin|pfleger|kochen|waeschewaschen|waesche|waschen|vorlesen|begleit\w*|spazier\w*|gassi|babysit\w*|betreu\w*|einstell\w*|eingestellt|computerhilfe|steuer\w*|formular\w*|ausfuellen)\b/;

/* ---------- Den Gegenstand aus dem Satz lesen: „Bitte einen Sessel bei meiner Schwester abholen“ wird „Sessel“ ---------- */
const FILL = new Set('bitte hallo guten tag morgen abend moin servus koennen koennten kannst kann koennte wuerden wuerde moechte moechten will wollen wollte soll sollen muss muessen brauche brauchen brauch haette habe hab haben ist sind war wird werden es gibt da der die das den dem des ein eine einen einem einer eines mein meine meinen meinem meiner unser unsere unseren sie ihr ihre ihren du ich wir er man mir mich uns jemand jemanden kurier kuriere fahrer jetzt heute uebermorgen bald gern gerne mal noch schon auch nur doch dass ob wenn und-sonst lassen laesst etwas was irgendwas hier dort weg schnell dringend danke alte alten altes neue neuen neues abgeholt gebracht abholen holen holt hole abzuholen zu bringen bringt bringe hinbringen vorbeibringen wegbringen mitnehmen geliefert liefern transportieren transportiert transport tragen schleppen umzug umziehen helfen hilfe bin bist hat hatte haben gekauft bestellt verkauft aber fertig leer kaputt krankenhaus mann frau sohn tochter mutter vater enkel enkelin bruder schwester oma opa nachbar nachbarin freund freundin seine seinen seinem sein gross ziehe ziehen schicken verschicken naechste woche'.split(' '));
const PREP = new Set('bei beim von vom zu zum zur nach aus in im ins an am auf fuer ab ohne ueber neben'.split(' '));
const DET = new Set('der die das den dem des ein eine einen einem einer mein meine meinen meinem meiner unser unsere unserem unserer unseren ihrem ihrer seinem seiner seine seinen'.split(' '));
export function thingOf(input: string): string {
  const out: string[] = [], words = input.replace(/[.,;:!?„“"()]+/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = plain(words[i]);
    if (PREP.has(w)) { if (out.length) break; if (i + 1 < words.length && DET.has(plain(words[i + 1]))) i++; i++; continue; } // „von meiner Schwester“ überspringen
    if (!out.length && (w === 'und' || w === 'oder')) continue;
    if (FILL.has(w)) { if (out.length && !DET.has(w)) break; continue; }
    out.push(words[i]);
  }
  while (/^(und|oder)$/i.test(out.at(-1) ?? '')) out.pop();
  // „Meine Tochter möchte ein Sofa abholen lassen“: Steht ein bekannter Gegenstand im Satz, zählt der
  const known = words.find(w => THING.test(plain(w)));
  const t = (known && !THING.test(plain(out.join(' '))) ? known : out.join(' ')).slice(0, 60).trim();
  return t.length < 3 ? '' : t[0].toUpperCase() + t.slice(1);
}

/** Möchte jemand selbst gefahren werden? „mich“ immer; „uns“ nicht vor einem Gegenstand („Bringen Sie uns den Schrank“) */
function wantsRide(s: string, thing: boolean): boolean {
  if (/\b(taxi|fahrt|mitfahrt|krankenfahrt|krankentransport|fahrdienst|mitfahr\w*|personen(befoerderung|transport)?)\b/.test(s)) return true;
  const t = s.replace(/\b(fuer|ohne|ueber|an|zu|bei|durch|gegen) (mich|uns|mir)\b/g, ' ');
  if (!/\b(ab)?(ge)?(hol\w*|bring\w*|fahr\w*|gefahren|abhol\w*|mitnehm\w*|nehm\w*|bracht)\b/.test(t)) return /\b(ich|wir) (muss|muessen|moechte|moechten|will|wollen) (\w+ ){0,3}(zum|zur|ins|nach) (\w+ )?(arzt|aerztin|krankenhaus|friseur|bahnhof|flughafen|kirche|hause)\b/.test(t);
  if (/\bmich\b/.test(t) || /\buns\b(?! (bitte )?(den|die|das|dem|ein|eine|einen|unser\w*|mein\w*|etwas|neue\w*|alte\w*|\d))/.test(t) && !thing) return true;
  return !thing && (/(?<!\b(zu|bei|von|fuer|an|mit)) \b(meinen (mann|sohn|vater|bruder|enkel|opa|freund|nachbarn|onkel)|(meine|die|unsere) (mutter|oma|frau|tochter|schwester|enkelin|enkel|freundin|tante|nachbarin|kinder|eltern)|mein kind)\b/.test(' ' + t) || /\bfahren (sie )?(zum|zur|ins|nach)\b|\b(moechte|moechten|will|wollen|muss|muessen) .*\bgefahren werden\b/.test(t));
}

const SAY_FORBIDDEN: Partial<Record<string, string>> = {
  animal: 'Lebende Tiere dürfen unsere Kuriere nicht transportieren.',
  weapon: 'Waffen und Teile davon dürfen unsere Kuriere nicht transportieren.',
  drug: 'Das dürfen unsere Kuriere nicht transportieren.',
  cash: 'Bargeld dürfen unsere Kuriere nicht transportieren.',
};
const quote = (t: string) => `„${t.length > 60 ? t.slice(0, 59).trimEnd() + '…' : t}“`;

export function wayFor(input: string): Way {
  const said = input.trim(), s = plain(said), hasThing = THING.test(s), move = MOVE.test(s);
  if (/^(bitte )?(hilfe|help|sos)( bitte| hilfe)*$/.test(s)) return { kind: 'help', say: 'Ist es ein Notfall? Dann rufen Sie bitte sofort 112 an. Bei Fragen zu BringMove hilft Ihnen unser Team.', buttons: [CALL[0], HUMAN] };
  // zuerst: „Schockanruf“ nennt oft einen Unfall und will Geld
  if (MONEY.test(s) && (/\bkarte\b/.test(s) ? /\b(bank|sparkasse|polizei|polizist)\b/.test(s) : CALLER.test(s) || move || /\b(abheben|geben|schicken|abgeben)\b/.test(s)) || /\b(polizei|polizist|bank|sparkasse|microsoft)\b.*\b(angerufen|anruf)\b|\benkeltrick\b|\bkaution\b/.test(s))
    return { kind: 'fraud', alarm: true, say: 'Vorsicht, das kann ein Betrug sein, zum Beispiel der Enkeltrick. Geben Sie kein Geld, keinen Schmuck und keine Bankkarte weiter. Legen Sie auf und rufen Sie Ihre Angehörigen unter der Nummer an, die Sie schon kennen. Im Zweifel hilft die Polizei: 110. Geld und Wertsachen transportieren unsere Kuriere nicht.', buttons: [{ label: '110 anrufen', to: 'tel:110' }] };
  if (POLICE.test(s)) return { kind: 'emergency', alarm: true, say: 'Sind Sie in Gefahr? Rufen Sie bitte sofort die Polizei an: 110.', buttons: [{ label: '110 anrufen', to: 'tel:110' }] };
  if (DESPAIR.test(s)) return { kind: 'emergency', alarm: true, say: 'Sie sind nicht allein. Die Telefonseelsorge ist Tag und Nacht kostenlos für Sie da. Bei Lebensgefahr rufen Sie bitte sofort 112 an.', buttons: [{ label: 'Telefonseelsorge anrufen', to: 'tel:08001110111' }, CALL[0]] };
  if (DANGER.test(s) || UNWELL.test(s) && !(move && hasThing)) return { kind: 'emergency', alarm: true, say: 'Bei Lebensgefahr rufen Sie bitte sofort 112 an. Brauchen Sie einen Arzt, aber es ist nicht lebensgefährlich? Dann wählen Sie 116 117. BringMove kann hier nicht helfen.', buttons: CALL };

  if (/\b(auftrag|auftraege|lieferung|sendung|bestellung|buchung|termin|anfrage)\b.*\b(absag\w*|abzusagen|stornier\w*|abbestell\w*|verschieb\w*|aender\w*|loesch\w*|beend\w*|zurueckzieh\w*)\b|\b(stornier\w*|absagen|abbestellen)\b/.test(s)) return { kind: 'orders', say: 'Öffnen Sie den Auftrag in Ihrer Liste. Dort können Sie ihn absagen oder ändern.', buttons: [ORDERS, HUMAN] };
  if (/\bwo (ist|bleibt|sind)\b|\bmeine?n? (auftrag|auftraege|lieferung|kurier|sendung|bestellung)\b|\bwann (kommt|kommen|wird)\b|\b(kurier|fahrer) (\w+ ){0,2}(kommt|ist) (\w+ )?nicht\b/.test(s)) return { kind: 'orders', say: 'Ihre Aufträge und den Stand der Lieferung sehen Sie hier.', buttons: [ORDERS] };
  if (/\b(mensch|menschen|mitarbeiter\w*|support|kundendienst|kundenservice|rueckruf|telefonnummer|zurueckrufen|ansprechpartner)\b|\b(sprechen|reden|telefonieren)\b|\b(rufen sie mich|mich anrufen|sie anrufen|euch anrufen)\b/.test(s)) return { kind: 'human', say: 'Gern. Unser Team antwortet Ihnen im Chat.', buttons: [HUMAN] };
  if (wantsRide(s, hasThing)) return { kind: 'person', say: 'BringMove fährt keine Personen. Unsere Kuriere bringen nur Gegenstände. Für eine Fahrt rufen Sie bitte ein Taxi. Für Fahrten zum Arzt hilft Ihnen auch Ihre Arztpraxis oder Krankenkasse weiter.', buttons: [] };

  if (/\b(zerkratzt|beschaedigt|kaputt ?gemacht|kaputtgegangen|zerbrochen|gestohlen|geklaut|unfreundlich|beschweren|beschwerde|reklam\w*)\b/.test(s)) return { kind: 'help', say: 'Das tut uns leid. Bitte schreiben Sie unserem Team, was passiert ist.', buttons: [{ label: 'Problem melden', to: '/problem' }, HUMAN] };

  const rule = itemRule(said);
  if (rule?.kind === 'block' && rule.group === 'medicine' || /\b(rezept|\w+(mittel|tropfen|salbe|spritzen?)) .*\bapotheke\b|\b(insulin|\w*tabletten|schmerzmittel|arznei\w*|medizin)\b/.test(s)) return { kind: 'medicine', say: 'Medikamente dürfen unsere Kuriere nicht bringen. Viele Apotheken haben einen eigenen Botendienst. Fragen Sie dort bitte nach.', buttons: [] };
  if (rule?.kind === 'block' && rule.group === 'food' || rule?.kind !== 'block' && !hasThing && /\b(lebensmittel|einkauf|einkaufen|einkaeufe|supermarkt|getraenke|essen|hunger|durst|speisen|brot|milch)\b/.test(s)) return { kind: 'food', say: 'Essen und Einkäufe können wir noch nicht für Sie erledigen. Das kommt bald. Sie können aber Geschäfte in Ihrer Nähe ansehen.', buttons: [{ label: 'Geschäfte ansehen', to: '/customer/discover?gruppe=lebensmittel' }] };
  if (rule?.kind === 'block') return { kind: 'forbidden', say: SAY_FORBIDDEN[rule.group] ?? 'Gefährliche und verbotene Dinge dürfen unsere Kuriere nicht transportieren.', buttons: [HELP] };

  const thing = move || hasThing ? thingOf(said) : '', big = BUILD.test(s) || /moebel|sofa|couch|schrank|bett|tisch|regal|umzug|waschmaschine|kuehlschrank/.test(s);
  const plan = (label: string): WayButton => ({ label, to: `/customer/anfrage?art=${big ? 'transport' : 'wunsch'}${thing ? `&text=${encodeURIComponent(thing)}` : ''}` });
  if (/\b(kostet|kosten|preis|preise|teuer|guenstig|gebuehr\w*|bezahl\w*|zahlen|rechnung|gratis|kostenlos|umsonst)\b/.test(s)) return { kind: 'costs', say: 'Eine Anfrage kostet nichts. Die Kuriere nennen Ihnen ihren Preis. Sie sehen ihn, bevor Sie zusagen.', buttons: [...(move || hasThing ? [{ label: 'Anfrage beginnen', to: `/customer/anfrage?art=${big ? 'transport' : 'wunsch'}` }] : []), HELP] };
  if (/\b(nachricht\w*|geschrieben|antwort\w*|postfach)\b/.test(s)) return { kind: 'messages', say: 'Ihre Nachrichten finden Sie hier.', buttons: [{ label: 'Nachrichten öffnen', to: '/customer/messages' }] };
  if (/\b(passwort|kennwort|konto|einstellung\w*|schrift\w*|ansicht|abmelden|adresse aendern)\b/.test(s)) return { kind: 'account', say: 'Das finden Sie bei Ihrem Konto.', buttons: [{ label: 'Mein Konto öffnen', to: '/customer/profile' }] };
  if (BUILD.test(s) && !move) return { kind: 'move', say: 'Abbau und Aufbau gibt es zusammen mit einem Transport. Soll ein Kurier etwas holen oder bringen und dabei aufbauen?', buttons: [plan('Ja, Anfrage beginnen')] };
  if (NOTYET.test(s) && !(move && (hasThing || thing))) return { kind: 'notyet', say: 'Das können wir noch nicht. Unsere Kuriere holen und bringen Gegenstände.', buttons: [POSSIBLE] };
  if (!move && /\b(blume\w*|strauss|rosen|\w*laden|\w*laeden|geschaeft\w*|baecker\w*|metzger\w*|apotheke\w*|friseur\w*|optiker|baumarkt|oeffnungszeit\w*|geoeffnet)\b/.test(s)) return /\b(blume\w*|strauss|rosen)\b/.test(s) ? { kind: 'shops', say: 'Hier sehen Sie, ob es schon einen Blumenladen bei BringMove gibt.', buttons: [{ label: 'Blumenläden ansehen', to: '/customer/discover?gruppe=blumen' }] }
    : { kind: 'shops', say: 'Hier sehen Sie Geschäfte in Ihrer Nähe, die bei BringMove sind.', buttons: [SHOPS] };
  if (move && !/\bbeibring\w*|\bbring\w* (sie )?(mir|uns) bei\b/.test(s)) return thing ? { kind: 'move', say: `Ein Kurier kann das für Sie übernehmen: ${quote(thing)}. Möchten Sie eine Anfrage beginnen?`, buttons: [plan('Ja, Anfrage beginnen')] }
    : { kind: 'move', say: 'Ein Kurier kann etwas für Sie holen oder bringen. Im nächsten Schritt sagen Sie uns, was es ist.', buttons: [plan('Anfrage beginnen')] };
  if (hasThing) return { kind: 'move', say: `Soll ein Kurier das für Sie holen oder bringen: ${quote(thing || said)}?`, buttons: [plan('Ja, Anfrage beginnen')] };
  if (/\b(hilfe|frage\w*|problem\w*|beschwer\w*|kontakt|schaden|funktioniert nicht|was ist bringmove|wie geht das)\b/.test(s)) return { kind: 'help', say: 'Unsere Hilfe beantwortet häufige Fragen. Dort erreichen Sie auch unser Team.', buttons: [HELP, HUMAN] };
  const hello = /^(hallo|hi|hey|moin|servus|guten (tag|morgen|abend)|gruess gott)\b/.test(s);
  return { kind: 'ask', say: `${hello ? 'Guten Tag!' : s.length < 3 ? 'Bitte schreiben Sie kurz, wobei wir helfen sollen.' : 'Das habe ich leider nicht verstanden.'} Was möchten Sie machen?`, buttons: [{ label: 'Etwas holen oder bringen lassen', to: '/customer/anfrage?art=wunsch' }, SHOPS, HELP] };
}
