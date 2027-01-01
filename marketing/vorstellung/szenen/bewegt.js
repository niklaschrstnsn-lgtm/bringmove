/* Werbespot „Bewegt“ (22 s). Bauplan für film.html, gebaut mit bauen.mjs --film=bewegt. H = Hochformat. */
const ENDE = 22.9, SCHLUSS = ['Menschen verbinden.<br>Dinge bewegen.', 'Start in Darmstadt, danach Stadt für Stadt'];
/* Szenen: [Beginn, Art, Inhalt, Bildmitte quer | hoch (bei auf und folie: Clip dahinter), Extra], siehe film.html */
const S = [
  [0,     'folie', 'schrank', 'schieben'],
  [1.72,  'folie', 'waschmaschine', 'transporter'],
  [3.55,  'clip', 'schieben', '50|51', {ab:0}],
  [5.98,  'l'],
  [7.1,   'auf', 'transport', 'transporter', {ganz:1, zeit:[[0,.35],[.85,1.2],[.9,1.45],[1.52,2.1]], kam:[[0,.37,50,50,-10,4,1],[1.55,.38,50,50,5,2,0]], kamh:[[0,.58,50,51,-7,4,0],[1.55,.6,50,51,5,2,0]]}],
  [8.64,  'auf', 'markt', 'stuhl', {ganz:1, zeit:[[0,.1],[1.1,1.5],[2.6,3.2]], kam:[[0,.37,50,50,10,4,0],[2.6,.38,50,50,-6,2,0]], kamh:[[0,.58,50,51,8,4,0],[2.6,.6,50,51,-5,2,0]]}],
  [11.27, 'auf', 'gruppe', 'strasse', {ganz:1, zeit:[[0,.1],[1.7,.4],[2.1,1.5],[2.6,1.7],[2.95,2.5],[3.35,2.7],[3.75,3.9]], kam:[[0,.37,50,50,-9,4,0],[4.1,.38,50,50,7,2,0]], kamh:[[0,.58,50,51,-7,4,0],[4.1,.6,50,51,5,2,0]]}],
  [15.42, 'clip', 'transporter', '45|38', {ab:1.9}],
  [16.3,  'clip', 'fahrrad', '50|66', {ab:1.4}],
  [17.15, 'clip', 'zufuss', '50|57', {ab:2.6}],
  [18.12, 'l'],
  [19.1,  'clip', 'stuhl', '50|55', {ab:2}],
  [20.3,  'e'],
];
const WISCH = [5.98, 8.64, 11.27, 15.42, 18.12, 20.3]; // hier zieht der blaue Balken durchs Bild
/* Untertitel: [Beginn, Ende, Text] in Zeit der Tonspur */
const T = [[0.05,1.6,'Der Schrank muss weg.'],[1.95,3.45,'Die Waschmaschine muss her.'],[3.78,5.9,'Und wer hilft beim Tragen?'],[7.28,8.5,'Transport anfragen.'],[8.8,11.15,'Im Marktplatz kaufen und verkaufen.'],
  [11.43,12.42,'In Gruppen aus Darmstadt'],[12.44,13.1,'und Umgebung'],[13.14,15.3,'tauschen, verschenken und fragen.'],[15.56,18,'Eine App für alles, was bewegt werden will.'],[19.2,20.2,'Menschen verbinden.']];
