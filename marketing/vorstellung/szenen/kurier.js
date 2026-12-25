/* Kurier-Video der Seite /fahrer/. Bauplan für film.html, gebaut mit bauen.mjs. H = Hochformat. */
const ENDE = 43.6, SCHLUSS = ['Jetzt als Kurier eintragen', 'Start in Darmstadt, danach Stadt für Stadt'];
/* Szenen: [Beginn, Art, Inhalt, Kamera von → nach (Zoom, x %, y %, Drehung), Bildausschnitt quer | hoch, Extra] */
const S = [
  [0,     'clip', 'einladen', 0, 0,           '50|48', {ab:.2}],
  [1.35,  'clip', 'fahrrad', 0, 0,            '50|66', {ab:.3}],
  [2.15,  'clip', 'zufuss', 0, 0,             '50|57', {ab:2.3}],
  [5.0,   'app', '11-kurier-auftraege-lang.png',[.95,0,2,-6],[1.08,0,0,5],    'fahrzeuge-1400.webp', {scroll:[.5,2.5,-24]}],
  [7.95,  'folie', 'preis'],
  [10.4,  'folie', 'woche'],
  [11.7,  'folie', 'wahl'],
  [14.2,  'clip', 'einladen', 0, 0,           '50|48', {ab:2.2,k:[[.5,'Privat ohne Gewerbe',H ? 0 : -27,H ? -34 : -28]]}],
  [17.75, 'folie', 'grenze'],
  [21.1,  'clip', 'transporter', 0, 0,        '45|38', {ab:2.3,k:[[.4,'Mit Gewerbe',H ? -18 : 29,H ? -39 : -30]]}],
  [23.7,  'clip', 'fahrrad', 0, 0,            '50|66', {ab:1.6,k:[[.1,'<i class="gut">✓</i>Fahrrad',H ? -14 : -30,H ? -40 : -30],[.75,'<i class="gut">✓</i>Lastenrad',H ? 14 : -30,H ? -29 : -12]]}],
  [25.35, 'clip', 'zufuss', 0, 0,             '50|60', {ab:3.6,k:[[.3,'<i class="gut">✓</i>Zu Fuß',H ? 0 : 29,H ? 4 : -28]]}],
  [26.8,  'clip', 'stuhl', 0, 0,              '50|46', {ab:.3}],
  [27.6,  'foto', 'sachen-flur-1400.webp',    [1.05,0,0,0],[1.14,-1,0,0],     '50% 60%|22% 60%', {blitz:.38}],
  [28.4,  'foto', 'uebergabe-code-1400.webp', [1.04,0,0,0],[1.16,1,-2,0],     '40% 40%|42% 50%', {code:1}],
  [29.7,  'clip', 'stuhl', 0, 0,              '50|57', {ab:3.2}],
  [30.6,  'clip', 'bezahlen', 0, 0,           '50|52', {ab:1.35,schwenk:15}],
  [32.6,  'folie', 'null'],
  [34.65, 'clip', 'abend', 0, 0,              '50|55', {ab:1,k:[[.45,'Versicherung geklärt?',H ? 0 : -27,H ? -34 : -28]]}],
  [36.6,  'e'],
];
const WISCH = [5.0, 10.4, 14.2, 21.1, 26.8, 30.6, 36.6]; // hier zieht der blaue Balken durchs Bild
/* Untertitel: [Beginn, Ende, Text] in Zeit der Tonspur */
const T = [[0.05,3.9,'Du hast ein Auto, ein Fahrrad oder einfach etwas Zeit?'],[5.35,7.8,'Bei BringMove siehst du Aufträge in deiner Nähe'],[7.84,9.9,'und nennst deinen eigenen Preis.'],
  [10.55,11.6,'Keine Schichten.'],[11.68,13.9,'Was nicht passt, lehnst du ab.'],[14.4,17.7,'Privat ohne Gewerbe: gelegentlich mit dem Auto,'],[17.84,20.7,'bis 250 Euro im Kalenderjahr.'],
  [21.25,23.5,'Mit Gewerbe: so oft du willst,'],[23.52,26.4,'auch mit Fahrrad, Lastenrad oder zu Fuß.'],[26.93,30.3,'Abholen, Fotos machen, Code eingeben, fertig.'],
  [30.7,32.5,'Der Kunde bezahlt dich direkt.'],[32.55,34.4,'BringMove zieht nichts ab.'],[34.78,36.5,'Klär vorher deine Versicherung.']];
