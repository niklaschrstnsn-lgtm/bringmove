/* Gemeinsame Regeln für App und Backend: verbotene Gegenstände, Geburtsdatum und deutsche Kennzeichen.
 * Diese Datei gibt es zweimal mit genau demselben Inhalt: backend/src/regeln.ts und app/src/lib/regeln.ts.
 * backend/test/regeln.test.ts schlägt fehl, sobald die beiden voneinander abweichen. */

/* ---------- Verbotene Gegenstände ----------
 * Geprüft wird jedes Wort für sich, nicht mehr jeder Wortteil: „Waffeleisen“, „Hundebett“ und „Sortierregal“ sind erlaubt,
 * „Waffe“, „Schäferhund“ und „Benzinkanister“ bleiben gesperrt.
 * Drei Ergebnisse: gesperrt (block), unklar (ask: der Kunde bestätigt, sonst sieht das Team es sich an) oder erlaubt (null). */
export type ItemGroup = 'weapon' | 'fire' | 'danger' | 'animal' | 'drug' | 'medicine' | 'food' | 'cash';
export type ItemRule = { kind: 'block' | 'ask'; group: ItemGroup };

/** Haustiere, die eindeutig sind. Mehrdeutige Wörter („Pferd“, „Ente“) stehen in ASK_ANIMAL */
const PET = 'hunde?n?|hundes|katzen?|welpen?|hamstern?|kaninchen|meerschweinchen|kätzchen|wellensittiche?n?|papagei(?:en)?|kanarienv[oö]gel|huhn|hühnern?|frettchen|chinchillas?|haustiere?|kleintiere?|tiere?';
/** Nachbildungen und Geräte: „Stoffhund“, „Schaukelpferd“, „Möbelhund“ */
const TOY = '(?:stoff|plüsch|kuschel|spielzeug|holz|deko|porzellan|keramik|stein|glas|papier|gummi|bade|schaukel|steck|turn|spar|garten)';
const DOG_CAT = /(hund|hunde|hunden|hundes|katze|katzen)$/;
const DOG_CAT_OK = new RegExp(`^(?:${TOY}|möbel|transport|roll|lauf|glücks|wink|geld)(?:hund|hunde|hunden|katze|katzen)$`);
const ANIMAL = /^(haus|wild|nutz|klein|jung|zoo|heim|lebend|weide|zucht|herden|reit|säuge|mutter|schlacht|versuchs|kriech|wasser|huf|pelz|last|zirkus|farm|fund|raub|beutel|faul|murmel|gürtel|stink|trampel|ren)?(tier|tiere|tieren|tieres|tiers)$/;
/** „Welpe“, „Goldhamster“, „Zwergkaninchen“ */
const PETS = /(welpen?|hamstern?|kaninchen|meerschweinchen|wellensittiche?n?|papagei(en)?|kanarienv[oö]gel|frettchen|chinchillas?)$|^(haus|baby)?kätzchen$|^(lege|zwerg)?(huhn|hühnern?)$/;
const TOY_PET = new RegExp(`^${TOY}`);
/** Tierkinder, tote Tiere und das Fahren von Tieren: „Hundewelpe“, „Tierkadaver“, „Hund-Transport“ */
const YOUNG = /(hunde?|katzen?|tier)(welpe|welpen|baby|babys|junge|jungen|kadaver|transport|transporte|umzug|überführung|taxi)$/;
const ASK_ANIMAL = /^(pferde?|ponys?|fohlen|esel|ziegen?|schafe?|kuh|kühe|kalb|kälber|schweine?|ferkel|hahn|hähne|enten?|gans|gänse|hasen?|vogel|vögel|schlangen?|schildkröten?|echsen?|geckos?|zierfische?|igel|bienen|kater|mäuse|ratten?|spinnen?|vogelspinnen?|boas?|kobras?|leguane?|tauben?|küken|hennen?|dackel|pudel|labrador|labradore|mops|möpse|rottweiler|chihuahuas?|retriever|dobermann|terrier|dogge|doggen|husky|huskys)$/;

const WEAPON = /waffe(?!l)|^pistolen?$|^(schreckschuss|gas|luft|signal|start|dienst|armee)pistolen?$|(gewehre?|gewehren|flinten?|revolver|armbrust|armbrüste|schlagringe?|handgranaten?|granaten?)$|^(kampf|spring|butterfly|faust|fall)messern?$|schreckschuss/;
/* Nachtest 25.12.2026: einzelne Wörter, die vorher durchgingen. Immer das ganze Wort, damit „Biertisch“, „Zigarettenetui“ und „Colaglas“ erlaubt bleiben */
const WEAPON_2 = /^(kalaschnikow|kalaschnikov|kalashnikov|kalaschnikows|glocks?|colts?|berettas?|uzis?|taser|elektroschocker|pfeffersprays?|schlagst(ock|öcke)|totschläger|maschinenpistolen?|panzerf(aust|äuste))$/;
const FIRE_2 = /^(gewehr|pistolen|schuss|platz|leucht|signal|schrot|jagd)?patronen?$|^schwarzpulver$|^(molotow|molotov)|^(tnt|nitroglycerin|knallkörper|sprengkapseln?|polenböller)$/;
const DANGER_2 = /^(autogas|lpg|acetylen|lachgas|chlorgas|lack|terpentin|aceton|petroläther)$|(lack|nitro|farb|kunstharz)?verdünn(er|ung)$|^(leichen?|leichnam|leichenteile?)$/;
const DRUG_2 = /^(crystal|chrystal|meth|crystalmeth|methamphetamin|koks|weed|hasch|speed|lsd|mdma|xtc|extasy|extacy|crack|ketamin|opium|ghb|kiffe|zigaretten?|e?zigaretten|tabak|zigarren?|zigarillos?|snus)$/;
const MEDICINE_2 = /^(viagra|cialis|tilidin|oxycodon|morphium|morphin|valium|ritalin|xanax|antibabypillen?|kortison|cortison|hustensaft|impfstoffe?|ozempic)$/;
const FOOD_2 = /(hähnchen|hähnchens|hühnchen|lasagne|schnitzel|steaks?|bratwurst|bratwürste|kebab|kebap)$|^(pommes|mittagessen|abendessen|frühstück|mahlzeit|mahlzeiten|biere?|(flaschen|dosen|fass|weiß|alt)bier|schnaps|schnäpse|wein|weine|(rot|weiß|glüh)wein|sekt|champagner|wodka|vodka|whisky|whiskey|likör|gin|alkohol|spirituosen|süßigkeiten|tiefkühlkost|aufschnitt|nudelsalat|kartoffelsalat)$/;
/** „Bier Kühlschrank“, „Wein Regal“, „Zigaretten Automat“: Gerät oder Möbel dazu, also nachfragen statt sperren */
const THING = /(maschine|kocher|zapfanlage|automat|automaten|etui|gl(as|äser)|krug|krüge|kühler|kühlschrank|tisch|tische|bank|bänke|garnitur|ofen|topf|grill|spender|halter|ständer|fass|fässer|flaschen|kiste|kisten|kasten|kästen|lampe|messer|besteck|teller|schüssel|set|uhr|plakat|kartusche)$/;
/** Dasselbe Wort, andere Bedeutung: „Mitsubishi Colt Felgen“, „Patronen für Drucker“, „Python Buch“, „Speed Bike“ */
const OTHER: [RegExp, RegExp][] = [[/^colts?$/, /mitsubishi|felge|reifen/], [/^patronen?$/, /druck|tinte|toner|füller|filter|epson|canon|brother/], [/^python$/, /lego|playmobil|buch|bücher|kurs|programm|monty|dvd|film/],
  [/^speed$/, /bike|rad|skates?|board|queen|dvd|film|ball/], [/^crystal$/, /kronleuchter|lampe|glas|vase|kristall/], [/^lack$/, /./], [/^crack$/, /schraub/], [/^taser$/, /nerf/]];
const FIRE = /feuerwerk|munition|sprengstoff|dynamit|pyrotechnik|(böller|böllern|boeller)$|^silvesterraketen?$/;
const DANGER = /benzin|gasflasche|gefahr|^(propan|butan|camping|flüssig|butangas|propangas)gas$|^(propan|butan)$|(propan|butan)gas$|gaskartuschen?$|^(kerosin|spiritus|brennspiritus|petroleum|heizöl|dieselkraftstoff|asbest)$|(salz|schwefel|batterie)säure$/;
const DRUG = /kokain|heroin$|marihuana|haschisch|cannabis|amphetamin|ecstasy|rauschgift|^drogen$|betäubungsmittel/;
const MEDICINE = /medikament|arzneimittel|antibiotik|^(tabletten?|pillen?|insulin|ibuprofen|paracetamol|aspirin|arznei|arzneien)$|(schmerz|schlaf|jod|abnehm|potenz)(tabletten?|pillen?)$/;
const PYTHON = /^(tiger|königs|baum)?pythons?$/;
const FOOD = /lebensmittel|(pizza|pizzas|pizzen|döner|sushi|hackfleisch)$|^(fleisch|wurst|würste|burger|hamburger)$/;
/** Wort endet auf ein Möbelstück, Schild oder Zubehör: „Waffenschrank“, „Medikamentenschrank“, „Feuerwerksbild“ */
const STUFF_OK = /(regale?|schrank|schränke|tresore?|waagen?|schild|schilder|bild|bilder|buch|bücher|poster|karton|kartons)$/;

/** Unklar: Küche oder Waffe? Spielzeug oder echt? Einkauf oder Zubehör? */
const ASK_WEAPON = /^(messern?|messersets?|messersatz|messersammlung)$|^(taschen|jagd|klapp|outdoor|survival|angel|wurf|fahrten|tauch|einhand|schlachter|fleischer)messern?$|^(schwert|schwerter|samuraischwert|säbel|dolche?|degen|macheten?|katanas?|bajonette?)$|^(softair|airsoft|paintball)/;
/** Werkzeug und Spielzeug mit „pistole“ ist erlaubt, alles andere wird nachgefragt */
const TOOL_GUN = /^(kleber?|heißkleber?|heißluft|spritz|lackier|sprüh|farb|farbsprüh|massage|wasser|schaum|silikon|kartuschen|zapf|reinigungs|hochdruck|ausblas|druckluft|tacker|etikettier|spielzeug|nerf|reifenfüll|föhn|löt)pistolen?$/;
/** „Spülmaschinentabletten“ sind keine Medikamente */
const CLEAN_TAB = /^(spülmaschinen|spül|geschirrspül|geschirr|reinigungs|entkalkungs|entkalker|chlor|pool|wasch|toiletten)(tabletten?|pillen?)$/;
const ASK_FOOD = /^(kaffee|tee|cola|limo|limonade|saft|säfte|wasserkasten|bierkasten|bierkästen|nudeln|reis|joghurt|butter|eier|schokolade|kekse|honig|marmelade|mehl|zucker|salat|suppe|einkauf|einkäufe|torten?|hochzeitstorte|kuchen|obst|gemüse|brot|brote|brötchen|milch|käse|eis|essen|speisen|fische?|getränke)$/;
/** Geräte mit Tank: „Benzinrasenmäher“ geht leer, der Kunde bestätigt das */
const POWERED = /^benzin.*(mäher|säge|sägen|motor|generator|aggregat|trimmer|sense|schere|bläser|fräse)$/;
const PRETEND = /^(spielzeug|attrappen?|deko|dekoration|nerf|modell|figur|figuren)$/;

/** Zubehör in zwei Wörtern: „Hunde Bett“, „Hamster Käfig“, „Pizza Ofen“ */
const GEAR = '(?:kratz|transport|schlaf|reise)?(?:bett|betten|korb|körbe|körbchen|box|boxen|käfig|käfige|stall|gehege|laufrad|hütte|haus|baum|bäume|möbel|napf|näpfe|leine|decke|kissen|klappe|toilette|klo|treppe|rampe|anhänger|gitter|zubehör|spielzeug)';
const GEAR_WORDS = new RegExp(`(^| )(?:${PET}) (?=${GEAR}( |$))`, 'g');
const PIZZA_GEAR = /(^| )pizza (?=(ofen|öfen|stein|blech|karton|kartons|schieber|schneider)( |$))/g;
/** „Transportbox für Katzen“, „Bett für meinen Hund“, „Bild mit Hund“ */
const FOR_ANIMAL = new RegExp(`(^| )für (?:(?:den|die|das|einen|eine|ein|meinen|meine|unseren|unsere|große|großen|kleine|kleinen|zwei) )*(?:\\p{L}*hunde?n?|\\p{L}*katzen?|${PET})(?= |$)`, 'gu');
const PICTURE = new RegExp(`(^| )(bild|bilder|gemälde|poster|figur|figuren|statue|skulptur|stofftier|plüschtier|kuscheltier) (?:(?:mit|von|einer|eines|einem) )?(?:${PET})(?= |$)`, 'g');

/** Bargeld ist nur gesperrt, wenn es selbst der Gegenstand ist („Umschlag mit Bargeld“).
 * „Nur Bargeld“, „Ich zahle mit Bargeld“, „Spielgeld“ oder „Banknoten Sammlung“ bleiben erlaubt, denn bezahlt wird oft bar. */
const CASH = /^(bargeld|geld|geldscheine?n?|geldb\u00fcndel|m\u00fcnzgeld|banknoten)$/;
const CASH_FILL = /^(ein|eine|einen|einem|einer|der|die|das|den|dem|mit|in|im|und|voll|voller|von|aus|f\u00fcr|nach|zu|zur|zum|mein|meine|meinen|etwas|viel|euro|umschlag|briefumschlag|tasche|koffer|box|kiste|karton|beutel|sack|b\u00fcndel|ich|m\u00f6chte|will|soll|bitte|transport|transportieren|bringen|liefern|abholen|holen|schicken|lassen)$/;
const isCash = (words: string[]) => words.some(w => CASH.test(w)) && words.every(w => CASH.test(w) || CASH_FILL.test(w));

export const itemWords = (name: string) => name.normalize('NFC').toLowerCase()
  .replace(/(\p{L})[-‐‑–](?=\p{L})/gu, '$1') // „Hunde-Bett“ ist ein Wort
  .replace(/[^\p{L}]+/gu, ' ').trim();

function wordRule(w: string): ItemRule | null {
  const block = (group: ItemGroup): ItemRule => ({ kind: 'block', group }), ask = (group: ItemGroup): ItemRule => ({ kind: 'ask', group });
  if (POWERED.test(w)) return ask('danger');
  if (/benzin|gasflasche|munition|feuerwerk/.test(w) && !/(bild|bilder|buch|bücher|poster)$/.test(w)) return block(/benzin|gasflasche/.test(w) ? 'danger' : 'fire'); // auch als Wortteil
  if (STUFF_OK.test(w) || TOOL_GUN.test(w) || CLEAN_TAB.test(w)) return null;
  if (WEAPON.test(w)) return block('weapon');
  if (FIRE.test(w)) return block('fire');
  if (DANGER.test(w)) return block('danger');
  if (DRUG.test(w)) return block('drug');
  if (MEDICINE.test(w)) return block('medicine');
  if (FOOD.test(w)) return block('food');
  if ((DOG_CAT.test(w) && !DOG_CAT_OK.test(w)) || ANIMAL.test(w) || YOUNG.test(w) || (PETS.test(w) && !TOY_PET.test(w))) return block('animal');
  if (WEAPON_2.test(w)) return block('weapon');
  if (FIRE_2.test(w)) return block('fire');
  if (DANGER_2.test(w)) return block('danger');
  if (DRUG_2.test(w)) return block('drug');
  if (MEDICINE_2.test(w)) return block('medicine');
  if (FOOD_2.test(w)) return block('food');
  if (PYTHON.test(w)) return block('animal');
  if (w === 'gras' || w === 'joints') return ask('drug');
  if (ASK_WEAPON.test(w) || /pistolen?$/.test(w)) return ask('weapon');
  if (/(tabletten?|pillen?)$/.test(w)) return ask('medicine');
  if (ASK_ANIMAL.test(w)) return ask('animal');
  if (ASK_FOOD.test(w)) return ask('food');
  return null;
}
function rate(words: string[]): ItemRule | null {
  const pretend = words.some(w => PRETEND.test(w)); // „Pistole (Spielzeug)“: nachfragen statt sperren
  let found: ItemRule | null = null;
  for (const [i, w] of words.entries()) {
    const r = OTHER.some(([word, near]) => word.test(w) && words.some((x, k) => k !== i && near.test(x))) ? null : wordRule(w);
    const softer = pretend && (r?.group === 'weapon' || r?.group === 'animal') || (r?.group === 'food' || r?.group === 'drug') && words.slice(i + 1).some(x => THING.test(x));
    if (r?.kind === 'block' && !softer) return r;
    if (r) found ??= { kind: 'ask', group: r.group };
  }
  return found;
}
/** Verkleidete Schreibweisen: „P1stole“, „P i s t o l e“, „Pi-stole“, „Schwarz Pulver“. Nur für Gesperrtes, nie für Rückfragen */
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '€': 'e' };
function disguised(name: string): string[] {
  const s = name.normalize('NFC').toLowerCase(), out: string[] = [];
  if (/(^|[^\p{L}\p{N}])ak[\s-]?(47|74)(?![\p{L}\p{N}])/u.test(s)) out.push('kalaschnikow');
  for (const token of s.split(/\s+/)) if (/\p{L}/u.test(token) && /[013457@$!€]./.test(token)) {
    for (const one of ['i', 'l']) out.push(itemWords([...token].map(c => c === '1' ? one : LEET[c] ?? c).join('')));
  }
  for (const run of s.match(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}@$!][\s._*|/–-]+){2,}[\p{L}\p{N}@$!](?![\p{L}\p{N}])/gu) ?? []) out.push([...run].filter(c => /[\p{L}\p{N}@$!]/u.test(c)).map(c => LEET[c] ?? c).join(''));
  return out;
}
/** Getrennt geschrieben („Schwarz Pulver“, „Pi stole“): zwei Nachbarwörter zusammen. Nicht für Tiere und Essen: „Kratzbaum für Katzen“ */
const pairs = (words: string[]) => words.flatMap((w, i) => i && w.length > 1 && words[i - 1].length > 1 ? [words[i - 1] + w] : []);
/** Gegenstand prüfen: gesperrt geht vor unklar, unklar vor erlaubt (null) */
export function itemRule(name: string): ItemRule | null {
  const clean = (n: string) => itemWords(n).replace(PICTURE, '$1$2').replace(FOR_ANIMAL, '$1').replace(GEAR_WORDS, '$1').replace(PIZZA_GEAR, '$1').split(' ');
  const words = clean(name), found = rate(words);
  if (found?.kind === 'block') return found;
  if (isCash(itemWords(name).split(' '))) return { kind: 'block', group: 'cash' };
  const pretend = words.filter(x => PRETEND.test(x));
  for (const w of disguised(name)) { const r = rate([w, ...pretend]); if (r?.kind === 'block') return r; }
  for (const w of pairs(words)) { const r = rate([w, ...pretend]); if (r?.kind === 'block' && r.group !== 'animal' && r.group !== 'food') return r; }
  return found;
}
export const forbiddenItem = (name: string) => itemRule(name)?.kind === 'block';
export const FORBIDDEN_TEXT = 'Dieser Gegenstand darf nicht transportiert werden.';
/** Bestätigung, wenn die Bezeichnung unklar ist */
export const ASK_ITEM: Record<ItemGroup, string> = {
  weapon: 'Ich bestätige: Das ist keine Waffe. Klingen sind sicher verpackt.', animal: 'Ich bestätige: Das ist kein lebendes Tier.', food: 'Ich bestätige: Das ist kein Lebensmittel.',
  medicine: 'Ich bestätige: Das ist kein Medikament.', drug: 'Ich bestätige: Das sind keine Drogen.', fire: 'Ich bestätige: Das ist kein Feuerwerk.', cash: 'Ich bestätige: Es ist kein Bargeld dabei.', danger: 'Ich bestätige: Es sind kein Benzin, kein Gas und kein anderer Gefahrstoff dabei. Tanks sind leer.',
};

/* ---------- Geburtsdatum ---------- */
export const MIN_AGE = 18, MAX_AGE = 100;
/** Echtes Kalenderdatum im Format TT.MM.JJJJ als JJJJ-MM-TT, sonst null (31.02.1990 gibt es nicht) */
export function realDate(input: string): string | null {
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const [, dd, mm, yy] = m, iso = `${yy}-${mm}-${dd}`, d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
/** Problem mit dem Geburtsdatum eines Kuriers oder null. today: heutiges Datum als JJJJ-MM-TT */
export function birthDateProblem(input: string, today: string): { code: 'validation' | 'too_young'; text: string } | null {
  const iso = realDate(input);
  if (!iso) return { code: 'validation', text: /^\d\d\.\d\d\.\d{4}$/.test(input.trim()) ? 'Dieses Datum gibt es nicht. Bitte prüfe dein Geburtsdatum.' : 'Bitte gib dein Geburtsdatum so ein: TT.MM.JJJJ, z. B. 05.03.1990.' };
  if (iso > today) return { code: 'validation', text: 'Das Geburtsdatum liegt in der Zukunft. Bitte prüfe es.' };
  const age = Number(today.slice(0, 4)) - Number(iso.slice(0, 4)) - (today.slice(5) < iso.slice(5) ? 1 : 0);
  if (age < MIN_AGE) return { code: 'too_young', text: `Du musst mindestens ${MIN_AGE} Jahre alt sein.` };
  if (age > MAX_AGE) return { code: 'validation', text: 'Bitte prüfe das Jahr in deinem Geburtsdatum.' };
  return null;
}

/* ---------- Kennzeichen ---------- */
/** Ort (1–3 Buchstaben), Trennung, 1–2 Buchstaben, 1–4 Ziffern, wahlweise E oder H und Saison (Monate, z. B. 04-10) */
const PLATE = /^([A-ZÄÖÜ]{1,3})(?:\s*-\s*|\s+)([A-Z]{1,2})\s*-?\s*([1-9]\d{0,3})\s*([EH])?(?:\s*\(?(\d{1,2})\s*[-–/]\s*(\d{1,2})\)?)?$/;
export const PLATE_TEXT = 'Bitte prüfe das Kennzeichen. Schreib es wie im Fahrzeugschein mit Bindestrich, z. B. DA-AB 123. Mit E, H oder Saison: DA-AB 123E, DA-AB 123H oder DA-AB 123 04-10.';

/** Einheitliche Schreibweise („da ab123e“ → „DA-AB 123E“) oder null, wenn es kein deutsches Kennzeichen sein kann */
export function plateFormat(input: string): string | null {
  const m = PLATE.exec(input.normalize('NFC').trim().toUpperCase());
  if (!m) return null;
  const [, place, letters, digits, kind = '', from, to] = m;
  if (place.length + letters.length + digits.length > 8) return null; // höchstens 8 Zeichen
  let season = '';
  if (from && to) {
    const a = Number(from), b = Number(to);
    if (a < 1 || a > 12 || b < 1 || b > 12 || a === b) return null;
    season = ` ${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
  }
  return `${place}-${letters} ${digits}${kind}${season}`;
}
