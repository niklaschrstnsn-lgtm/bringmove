/* „Sie“ statt „du“ in der Ansicht „Einfach & groß“. Alle Texte der App und des Servers sind mit „du“ geschrieben und werden erst bei der Anzeige
 * umgestellt (components/ui.tsx: T, Field, Button …). So kann kein Text vergessen werden, auch keine Meldung vom Server.
 * Texte von anderen Menschen (Chat, Bewertung, Beschreibung) bleiben, wie sie sind: <T raw>.
 * Reine Regeln ohne Abhängigkeiten. e2e/tests/app/sie.spec.ts prüft jeden Text der Kundenansicht. */

const letters = '[A-Za-zÄÖÜäöüß]+';
/** Aufforderungen → Grundform. Sie zählen nur am Satzanfang, nach Komma, „bitte“, „und“, „oder“ … (sonst z. B. „ich bestätige“) */
const DO: Record<string, string> = {
  ändere: 'ändern', antworte: 'antworten', beantworte: 'beantworten', beschreibe: 'beschreiben', bestelle: 'bestellen', bestätige: 'bestätigen', besuche: 'besuchen', bezahle: 'bezahlen', bewerte: 'bewerten', bleib: 'bleiben', bring: 'bringen', buche: 'buchen',
  entdecke: 'entdecken', entferne: 'entfernen', erfahre: 'erfahren', erlaube: 'erlauben', ersetze: 'ersetzen', erstelle: 'erstellen', erzähl: 'erzählen', folge: 'folgen', fordere: 'fordern', fotografiere: 'fotografieren', frag: 'fragen', füge: 'fügen', fülle: 'füllen', geh: 'gehen', gib: 'geben', halte: 'halten', häng: 'hängen', hinterlege: 'hinterlegen', hol: 'holen', informiere: 'informieren',
  kaufe: 'kaufen', kläre: 'klären', komm: 'kommen', kopiere: 'kopieren', korrigiere: 'korrigieren', kündige: 'kündigen', lade: 'laden', lass: 'lassen', leg: 'legen', lege: 'legen', lies: 'lesen', lösche: 'löschen', mach: 'machen', melde: 'melden', nenne: 'nennen', nimm: 'nehmen', nutze: 'nutzen',
  öffne: 'öffnen', packe: 'packen', pausiere: 'pausieren', plane: 'planen', probier: 'probieren', prüfe: 'prüfen', rechne: 'rechnen', registriere: 'registrieren', richte: 'richten', ruf: 'rufen', sag: 'sagen', schalte: 'schalten', schau: 'schauen', scanne: 'scannen', schick: 'schicken', schicke: 'schicken', schlag: 'schlagen', schließ: 'schließen', schließe: 'schließen',
  schreib: 'schreiben', schreibe: 'schreiben', sei: 'seien', sende: 'senden', setz: 'setzen', setze: 'setzen', sieh: 'sehen', speichere: 'speichern', sprich: 'sprechen', starte: 'starten', stell: 'stellen', stelle: 'stellen', stimme: 'stimmen', storniere: 'stornieren', suche: 'suchen', such: 'suchen',
  teile: 'teilen', verkaufe: 'verkaufen', tippe: 'tippen', trag: 'tragen', transportiere: 'transportieren', übergib: 'übergeben', überprüfe: 'überprüfen', überweise: 'überweisen', vereinbare: 'vereinbaren', vergiss: 'vergessen', vergleiche: 'vergleichen', verkauf: 'verkaufen', verlängere: 'verlängern', veröffentliche: 'veröffentlichen', verpacke: 'verpacken', verschicke: 'verschicken', versuche: 'versuchen', versuch: 'versuchen', verwende: 'verwenden',
  wähle: 'wählen', wähl: 'wählen', warte: 'warten', wechsle: 'wechseln', wende: 'wenden', widerrufe: 'widerrufen', zahle: 'zahlen', zeig: 'zeigen', zeige: 'zeigen', zieh: 'ziehen',
};
/** Auch Hauptwörter: nur eine Aufforderung, wenn danach eines dieser Wörter kommt */
const NOUN_TOO = new Set(['suche', 'folge', 'buche', 'schlag', 'versuch', 'besuche', 'stimme', 'verkauf']);
const AFTER_NOUN = /^(dein|deine|deinen|deinem|deiner|dir|dich|zuerst|bitte|dem|den|das|die|einen|eine|ein|im|in|nach|jetzt|es|uns|geschäften|diesem|erst|direkt|oben|unten|selbst|gern|später|noch|hier|ihm|ihnen|was)$/i;
const START = new Set(['bitte', 'und', 'oder', 'dann', 'sonst', 'danach', 'zuerst', 'aber']);
/** Unregelmäßige Formen mit „du“; Vorsilben („abgibst“, „übernimmst“) gehören dazu */
const YOU: Record<string, string> = {
  hast: 'haben', bist: 'sind', wirst: 'werden', darfst: 'dürfen', kannst: 'können', musst: 'müssen', willst: 'wollen', möchtest: 'möchten', weißt: 'wissen', warst: 'waren', hattest: 'hatten', wärst: 'wären', hättest: 'hätten', tust: 'tun', sollst: 'sollen',
  solltest: 'sollten', wolltest: 'wollten', konntest: 'konnten', könntest: 'könnten', würdest: 'würden', müsstest: 'müssten', wolltes: 'wollten', schließt: 'schließen', nutzt: 'nutzen', setzt: 'setzen', liest: 'lesen', lässt: 'lassen', benutzt: 'benutzen', verlässt: 'verlassen', besitzt: 'besitzen',
};
const STEM: [RegExp, string][] = [[/gibst$/, 'geben'], [/nimmst$/, 'nehmen'], [/trägst$/, 'tragen'], [/fährst$/, 'fahren'], [/hältst$/, 'halten'], [/lädst$/, 'laden'], [/siehst$/, 'sehen'], [/triffst$/, 'treffen'], [/sprichst$/, 'sprechen'], [/schlägst$/, 'schlagen'], [/läufst$/, 'laufen'], [/brichst$/, 'brechen'], [/hilfst$/, 'helfen'], [/fällst$/, 'fallen'], [/wirfst$/, 'werfen'], [/wirbst$/, 'werben']];
/** Enden auf „st“, sind aber keine du-Form */
const NOT_YOU = new Set(['ist', 'best', 'erst', 'zuerst', 'selbst', 'meist', 'fest', 'sonst', 'zunächst', 'vorerst', 'möglichst', 'gelöst', 'passt', 'wächst', 'längst', 'höchst', 'test', 'ernst', 'fast', 'last', 'rest', 'post', 'gast', 'trost', 'just', 'umsonst', 'nächst', 'lest', 'müsst', 'einst', 'veranlasst', 'angepasst', 'erfasst', 'zuletzt', 'jüngst', 'mindest', 'demnächst', 'liest', 'manifest', 'waitlist', 'verpasst', 'fasst']);
/** Auch „er/es“-Formen: nur in einem Satzteil mit „du“ */
const SHARED = new Set(['schließt', 'nutzt', 'setzt', 'liest', 'lässt', 'benutzt', 'verlässt', 'besitzt']);

const like = (from: string, to: string) => from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to;
function verb(low: string): string | null {
  if (YOU[low]) return YOU[low];
  if (NOT_YOU.has(low) || !/[a-zäöüß]{2}st$/.test(low)) return null;
  for (const [re, inf] of STEM) if (re.test(low)) return low.replace(re, inf);
  const stem = low.slice(0, -2);
  if (/(el|[^i]er)$/.test(stem)) return stem + 'n'; // „wechselst“, „lieferst“
  return (/(d|t|[^aeiouäöülrh][mn])e$/.test(stem) ? stem.slice(0, -1) : stem) + 'en'; // „findest“, „öffnest“; „zahlst“
}
const DU = /(^|[^A-Za-zÄÖÜäöüß])(du|dir|dich|dein(e|en|em|er|es|s)?)(?![A-Za-zÄÖÜäöüß])/i;
const memo = new Map<string, string>();

export function sie(text: string): string {
  const known = memo.get(text);
  if (known !== undefined) return known;
  const out = change(text);
  if (memo.size > 3000) memo.clear();
  memo.set(text, out);
  return out;
}
function change(text: string): string {
  const parts = text.split(new RegExp(`(${letters})`)), has = DU.test(text); // gerade: Zwischenraum, ungerade: Wort
  const out = [...parts], prevKind: string[] = [];
  /** „du“ im selben Satzteil? */
  const duNear = (i: number) => {
    for (const dir of [-2, 2]) for (let k = i; k > 0 && k < parts.length; k += dir) {
      if (parts[k].toLowerCase() === 'du') return true;
      const gap = parts[dir < 0 ? k - 1 : k + 1] ?? '';
      if (/[.!?,;:–\n]/.test(gap)) break;
    }
    return false;
  };
  for (let i = 1; i < parts.length; i += 2) {
    const w = parts[i], low = w.toLowerCase(), before = parts[i - 1], prev = (parts[i - 2] ?? '').toLowerCase(), next = parts[i + 2] ?? '', gap = parts[i + 1] ?? '';
    if (low === 'du') { out[i] = 'Sie'; prevKind[i] = 'du'; continue; }
    if (/^dein(e|en|em|er|es|s)?$/.test(low)) { out[i] = 'Ihr' + (low === 'deins' ? 'es' : low.slice(4)); continue; }
    if (low === 'dich' || low === 'dir') { out[i] = /^\s+$/.test(before) && prevKind[i - 2] ? 'sich' : low === 'dich' ? 'Sie' : 'Ihnen'; continue; }
    const start = i === 1 && !/-\s*$/.test(before) || /[.!?:\n–„(·…,→]\s*$/.test(before) || (START.has(prev) && /^\s+$/.test(before));
    const said = new Set(parts.slice(Math.max(0, i - 60), i).join('').split(/[.!?\n]/).pop()!.toLowerCase().split(/[^a-zäöüß]+/));
    // Kurze Formen („schreib“, „gib“) sind immer Aufforderungen, auch mitten im Satz: „Bei Fragen schreib uns“
    const short = w === low && /[^e]$/.test(low) && !NOUN_TOO.has(low) || low === 'wähle' && next.toLowerCase() === 'sofort';
    if (DO[low] && (start || short) && !said.has('ich') && !/^[-/]/.test(gap) && !(NOUN_TOO.has(low) && !(AFTER_NOUN.test(next) && /^\s/.test(gap))) && !(gap === '' && i === parts.length - 2 && i === 1)) {
      out[i] = like(w, DO[low]) + ' Sie'; prevKind[i] = 'do'; continue;
    }
    const v = (has || YOU[low]) && (w === low || next.toLowerCase() === 'du' || prev === 'du' || i === 1 || /[.!?\n]\s*$/.test(before)) && (!SHARED.has(low) || duNear(i)) ? verb(low) : null;
    if (v) { out[i] = like(w, v); prevKind[i] = 'you'; }
  }
  return out.join('');
}
