/* Kurier-Video der Seite /fahrer/. Bauplan für film.html, gebaut mit bauen.mjs. H = Hochformat. */
const ENDE = 48.4, SCHLUSS = ['Jetzt als Kurier eintragen', 'Start in Darmstadt, danach Stadt für Stadt'];
/* Szenen: [Beginn, Art, Inhalt, Bildmitte quer | hoch (bei auf und folie: Clip dahinter), Extra], siehe film.html */
const S = [
  [0,     'clip', 'einladen', '50|48', {ab:.2}],
  [1.35,  'clip', 'fahrrad', '50|66', {ab:.3}],
  [2.15,  'clip', 'zufuss', '50|57', {ab:2.3}],
  [5.0,   'auf', 'auftraege', 'zufuss', {ganz:1, zeit:[[0,.3],[2.95,3.2]], kam:[[0,.36,50,50,-14,4,1],[2.95,.385,50,50,8,2,0]], kamh:[[0,.55,50,50,-10,4,0],[2.95,.585,50,50,7,2,0]]}],
  [7.95,  'folie', 'preis', 'abend'],
  [10.4,  'folie', 'woche', 'fahrrad'],
  [11.7,  'folie', 'wahl', 'einladen'],
  [14.15, 'clip', 'einladen', '50|48', {ab:.9,k:[[.35,'Privat ohne Gewerbe',H ? 0 : -27,H ? -34 : -28]]}],
  [17.1,  'folie', 'grenze', 'abend', {hab:1.5}],
  [19.95, 'clip', 'einladen', '55|62', {ab:4.3,k:[[.15,'<i class="gut">✓</i>Auto',H ? 0 : -30,H ? -36 : -26]]}],
  [21.05, 'clip', 'fahrrad', '50|66', {ab:1.6,k:[[.1,'<i class="gut">✓</i>Fahrrad',H ? 0 : -30,H ? -40 : -26]]}],
  [21.9,  'clip', 'zufuss', '50|60', {ab:3.6,k:[[.1,'<i class="gut">✓</i>Zu Fuß',H ? 0 : 29,H ? 10 : -26]]}],
  [23.4,  'clip', 'transporter', '45|38', {ab:1.9,k:[[.3,'Mit Gewerbe',H ? -20 : 29,H ? -42 : -30]]}],
  [24.95, 'clip', 'strasse', '50|78', {ab:2.55}],
  [27.3,  'folie', 'karte', 'strasse', {ziel:'Ziel'}],
  [30.4,  'clip', 'stuhl', '50|46', {ab:.3}],
  [31.6,  'clip', 'fotografieren', '50|45', {ab:2.7,k:[[1.9,'<i class="gut">✓</i>Foto gemacht',H ? 0 : -29,H ? -36 : -26]]}],
  [34.6,  'clip', 'haustuer', '50|56', {ab:.5}],
  [35.5,  'auf', 'code', 'stuhl', {zeit:[[0,.55],[1.2,1.7],[1.9,2.4]], kam:[[0,1.35,50,72,3,6,0],[.9,1.35,50,68,0,5,0],[1.35,2,50,23,-8,4,0],[1.9,2.15,50,22,-12,3,0]], kamh:[[0,1.02,50,50,3,3,0],[.9,1.02,50,50,-2,3,0],[1.9,1.5,50,26,-8,3,0]]}],
  [37.4,  'clip', 'stuhl', '50|57', {ab:3.2}],
  [38.8,  'clip', 'bezahlen', '50|52', {ab:1.35,schwenk:15}],
  [40.75, 'folie', 'null', 'bezahlen', {hab:3.2}],
  [42.9,  'e'],
];
const WISCH = [5.0, 10.4, 14.15, 23.4, 27.3, 30.4, 38.8, 42.9]; // hier zieht der blaue Balken durchs Bild
/* Untertitel: [Beginn, Ende, Text] in Zeit der Tonspur */
const T = [[0.05,3.9,'Du hast ein Auto, ein Fahrrad oder einfach etwas Zeit?'],[5.35,7.8,'Bei BringMove siehst du Aufträge in deiner Nähe'],[7.84,9.9,'und nennst deinen eigenen Preis.'],
  [10.55,11.6,'Keine Schichten.'],[11.68,13.9,'Was nicht passt, lehnst du ab.'],[14.35,16.4,'Privat, ohne Gewerbe:'],[16.6,19.7,'gelegentlich bis 250 Euro im Kalenderjahr.'],[20.15,22.8,'Mit dem Auto, dem Fahrrad oder zu Fuß.'],
  [23.52,27.1,'Mit Gewerbe: so oft du willst, ohne diese Grenze.'],[30.5,31.55,'Abholen,'],[31.8,34.3,'Fotos machen,'],[34.7,37.1,'Code eingeben,'],[37.55,38.7,'fertig.'],
  [39.0,40.8,'Der Kunde bezahlt dich direkt.'],[40.85,42.7,'BringMove zieht nichts ab.']];
