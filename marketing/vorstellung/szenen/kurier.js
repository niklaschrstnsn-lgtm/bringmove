/* Kurier-Video der Seite /fahrer/. Bauplan für film.html, gebaut mit bauen.mjs. H = Hochformat. */
const ENDE = 48.4, SCHLUSS = ['Jetzt als Kurier eintragen', 'Start in Darmstadt, danach Stadt für Stadt'];
/* Szenen: [Beginn, Art, Inhalt, Bildmitte quer | hoch (bei auf und folie: Clip dahinter), Extra], siehe film.html */
const S = [
  [0,     'clip', 'einladen', '50|48', {ab:.2}],
  [1.35,  'clip', 'fahrrad', '50|66', {ab:.3}],
  [2.15,  'clip', 'zufuss', '50|57', {ab:2.3}],
  [5.0,   'auf', 'auftraege', 'zufuss', {zeit:[[0,.3],[2.95,3.2]], kam:[[0,1.15,50,24,-16,8,2],[1.6,1.3,50,40,-9,5,1],[2.95,1.45,50,38,6,2,0]], kamh:[[0,1,50,36,-12,6,1],[1.6,1.06,50,42,-5,3,0],[2.95,1.12,50,40,5,2,0]]}],
  [7.95,  'auf', 'preis', 'abend', {zeit:[[0,.25],[2.45,2.6]], kam:[[0,1.6,50,47,12,4,-1],[.75,1.45,50,58,6,2,0],[1.4,1.45,50,58,3,2,0],[2.45,1.25,50,40,-6,2,0]], kamh:[[0,1.1,50,45,9,3,0],[1.4,1.05,50,52,3,2,0],[2.45,1.1,50,45,-5,2,0]]}],
  [10.4,  'folie', 'woche', 'fahrrad'],
  [11.7,  'folie', 'wahl', 'einladen'],
  [14.15, 'clip', 'einladen', '50|48', {ab:.9,k:[[.35,'Privat ohne Gewerbe',H ? 0 : -27,H ? -34 : -28]]}],
  [17.1,  'folie', 'grenze', 'abend', {hab:1.5}],
  [19.95, 'clip', 'einladen', '55|62', {ab:4.3,k:[[.15,'<i class="gut">✓</i>Auto',H ? 0 : -30,H ? -36 : -26]]}],
  [21.05, 'clip', 'fahrrad', '50|66', {ab:1.6,k:[[.1,'<i class="gut">✓</i>Fahrrad',H ? 0 : -30,H ? -40 : -26]]}],
  [21.9,  'clip', 'zufuss', '50|60', {ab:3.6,k:[[.1,'<i class="gut">✓</i>Zu Fuß',H ? 0 : 29,H ? 10 : -26]]}],
  [23.4,  'clip', 'transporter', '45|38', {ab:1.9,k:[[.3,'Mit Gewerbe',H ? -20 : 29,H ? -42 : -30]]}],
  [24.95, 'clip', 'strasse', '50|78', {ab:2.55}],
  [26.0,  'clip', 'navigation', '50|22', {ab:1}],
  [27.3,  'auf', 'navi', 'fahrrad', {tempo:1.25, kam:[[0,1.9,50,28,-10,26,3],[1.6,1.7,50,30,4,20,0],[3.1,1.45,50,40,8,10,-1]], kamh:[[0,1.7,50,28,-8,18,2],[1.6,1.3,50,34,3,12,0],[3.1,1.12,50,42,6,6,0]]}],
  [30.4,  'clip', 'stuhl', '50|46', {ab:.3}],
  [31.6,  'clip', 'fotografieren', '50|45', {ab:4}],
  [32.7,  'auf', 'foto', 'einladen', {zeit:[[0,1.2],[1.9,2.75]], kam:[[0,1.2,50,48,-5,3,1],[.4,1.25,50,52,2,2,0],[1,1.3,48,48,4,2,0],[1.7,1.75,30,40,10,3,0]], kamh:[[0,1,50,56,-4,2,0],[.8,1,50,58,2,2,0],[1.2,1.1,48,48,4,2,0],[1.8,1.35,36,42,8,3,0]]}],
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
