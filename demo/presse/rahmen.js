/* Läuft in der App-Ansicht vor der App: gemeinsame Beispieldaten, eigener Speicher je Ansicht und Beispielfotos statt Kamera. */
(function () {
  var oben = window.parent, m = { 'bringmove.token': oben.PresseToken, 'bringmove.preview.market': '1', 'bringmove.intro': '1', 'bringmove.sound': '0' };
  var speicher = { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; } };
  Object.defineProperty(window, 'localStorage', { value: speicher, configurable: true });
  window.BringMoveDemo = oben.BringMoveDemo;
  try { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); } catch (e) {}
  // Fotofelder: statt Kamera oder Galerie wird ein gezeichnetes Beispielfoto eingesetzt
  var klick = HTMLInputElement.prototype.click;
  function beispiel(el) {
    var c = document.createElement('canvas'); c.width = 900; c.height = 675; var x = c.getContext('2d');
    x.fillStyle = '#DCE8FB'; x.fillRect(0, 0, 900, 675); x.fillStyle = '#C98F55'; x.fillRect(270, 210, 360, 270); x.fillStyle = '#E7B983'; x.fillRect(425, 210, 50, 270);
    x.fillStyle = '#0B2A6B'; x.font = '600 40px sans-serif'; x.textAlign = 'center'; x.fillText('Beispielfoto', 450, 570);
    c.toBlob(function (b) { var d = new DataTransfer(); d.items.add(new File([b], 'beispiel.jpg', { type: 'image/jpeg' })); el.files = d.files; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, 'image/jpeg', .85);
  }
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') return beispiel(this); return klick.call(this); };
  var send = HTMLInputElement.prototype.dispatchEvent;
  HTMLInputElement.prototype.dispatchEvent = function (e) { if (this.type === 'file' && e.type === 'click') { beispiel(this); return true; } return send.call(this, e); };
})();
