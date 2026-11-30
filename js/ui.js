/* BringMove – UI-Bausteine */
const IMG = k => `img/${k}.jpg`;

function avatar(letter, cls = '') { return `<button class="avatar ${cls}" data-a="tab" data-tab="profile" aria-label="Profil">${letter}</button>`; }
function bell(role) {
  const n = unreadNotifs(role);
  return `<button class="iconbtn bell" data-a="go" data-screen="s.notifs" aria-label="Benachrichtigungen">${ic('bell', 26)}${n ? '<span class="dot"></span>' : ''}</button>`;
}
function headMain(role) {
  if (role === 'customer') {
    const area = `<button class="area" data-a="modal-area"><span class="area-l">Servicegebiet ${ic('down', 12)}</span><span class="area-v">${icFill('pin', 17, 'blue')}Darmstadt</span></button>`;
    if (S.customer.auth !== 'user') return `<header class="hd">${area}<button class="pill-btn" data-a="go" data-screen="s.login">Anmelden</button></header>`;
    return `<header class="hd">${area}<div class="hd-r">${bell('customer')}${avatar('N')}</div></header>`;
  }
  const brand = `<div class="brand">${ic('wheel', 26, 'blue')}<span>Fahrerbereich</span></div>`;
  if (S.driver.auth !== 'user') return `<header class="hd">${brand}<button class="link-btn" data-a="go" data-screen="s.login" data-p-role="driver">Anmelden</button></header>`;
  return `<header class="hd">${brand}<div class="hd-r">${bell('driver')}${avatar('J')}</div></header>`;
}
function headSub(title, o = {}) {
  return `<header class="hd sub"><button class="iconbtn" data-a="${o.backA || 'back'}" aria-label="Zurück">${ic('back', 24)}</button>
    <div class="hd-t"><div class="hd-title">${title}</div>${o.sub ? `<div class="hd-subt">${o.sub}</div>` : ''}</div>
    <div class="hd-r">${o.right || ''}</div></header>`;
}

function tabbar(role) {
  const t = S.ui[role].tab;
  const unread = unreadChats(role);
  const item = (key, icon, label, opts = {}) => {
    const on = t === key;
    const dis = opts.disabled ? ' disabled' : '';
    const ico = on && ['home', 'user'].includes(icon) ? icFill(icon, 25) : ic(icon, 25);
    return `<button class="tab${on ? ' on' : ''}${dis}" data-a="tab" data-tab="${key}"${opts.disabled ? ' aria-disabled="true"' : ''}>
      <span class="tab-i">${ico}${opts.badge ? `<span class="badge">${opts.badge}</span>` : ''}</span><span class="tab-l">${label}</span></button>`;
  };
  if (role === 'customer') {
    return `<nav class="tabs">${item('home', 'home', 'Start')}${item('orders', 'box', 'Aufträge')}
      <button class="tab mid" data-a="new-request"><span class="mid-c">${ic('plus', 30)}</span><span class="tab-l">Transport<br>anfragen</span></button>
      ${item('messages', 'msg', 'Nachrichten', { badge: unread })}${item('profile', 'user', 'Profil')}</nav>`;
  }
  const blocked = S.driver.auth !== 'user' || ['rejected', 'suspended'].includes(S.driver.verif);
  const noRide = !driverRide();
  const midDis = blocked || S.driver.verif !== 'verified';
  return `<nav class="tabs">${item('home', 'home', 'Start')}${item('orders', 'box', 'Aufträge', { disabled: blocked })}
    <button class="tab mid${t === 'ride' ? ' on' : ''}${midDis ? ' disabled' : ''}${noRide && !midDis ? ' idle' : ''}" data-a="tab" data-tab="ride"><span class="mid-c wheel">${ic('wheel', 30)}</span><span class="tab-l">Meine<br>Fahrt</span></button>
    ${item('messages', 'msg', 'Nachrichten', { badge: unread })}${item('profile', 'user', 'Profil')}</nav>`;
}

/* --- Bausteine --- */
function btn(label, a, o = {}) {
  const data = Object.entries(o.data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<button class="btn ${o.kind || 'primary'} ${o.cls || ''}" data-a="${a}"${data}${o.disabled ? ' disabled' : ''}${o.req ? ` data-req="${o.req}"` : ''}>${label}${o.arrow ? ic('arrow', 22) : ''}</button>`;
}
function info(text, o = {}) {
  return `<div class="info ${o.tone || ''} ${o.cls || ''}">${o.icon === false ? '' : icFill(o.icon || 'info', o.size || 22, o.tone === 'grey' ? 'muted' : 'blue')}<div>${text}</div>${o.close ? `<button class="iconbtn sm" data-a="${o.close}" aria-label="Schließen">${ic('x', 22)}</button>` : ''}</div>`;
}
function thumb(img, cls = '') { return `<img class="thumb ${cls}" src="${IMG(img)}" alt="">`; }
function chip(text, tone = 'green', dot = false) { return `<span class="chip ${tone}">${tone === 'green' && !dot ? icFill('ok', 15) : ''}${dot ? '<i class="cdot"></i>' : ''}${text}</span>`; }
function stars(n, size = 16) {
  let s = '';
  for (let i = 1; i <= 5; i++) {
    const cls = n >= i ? 'on' : n >= i - 0.5 ? 'half' : 'off';
    s += `<span class="st ${cls}">${icFill('star', size)}</span>`;
  }
  return `<span class="stars">${s}</span>`;
}
function rating(r) { return String(r.toFixed(1)).replace('.', ','); }
function task(o) {
  return `<section class="task">
    ${o.kicker === '' ? `<div class="task-k">${ic(o.icon || 'task', 34, 'orange')}<h3 class="task-t m0">${o.title}</h3></div>` : `<div class="task-k">${ic(o.icon || 'task', 26, 'orange')}<span>${o.kicker || 'Deine nächste Aufgabe'}</span></div>
    <h3 class="task-t">${o.title}</h3>`}${o.text ? `<p class="task-p">${o.text}</p>` : ''}${o.extra || ''}
    ${o.btn || ''}${o.link || ''}</section>`;
}
function numSteps(labels, done = -1, sm = false) {
  return `<div class="nsteps ${sm ? 'sm' : ''}">${labels.map((l, i) => `<div class="nstep${i <= done ? ' done' : ''}"><span class="nnum">${i + 1}</span><span class="nlab">${l}</span></div>`).join('')}</div>`;
}
function statusSteps(labels, cur) {
  // cur = Index des aktuellen Schritts; davor = erledigt
  return `<div class="ssteps">${labels.map((l, i) => {
    const st = i < cur ? 'done' : i === cur ? 'cur' : 'todo';
    return `<div class="sstep ${st}"><span class="snum">${st === 'done' ? ic('check', 16) : i + 1}</span><span class="slab">${l}</span></div>`;
  }).join('')}</div>`;
}
function routeLine(o, full = true) {
  return `<div class="route">${ic('route', 18)}<span>${esc(full ? o.pickup.district : short(o.pickup.district))} →<br>${esc(full ? o.drop.district : short(o.drop.district))}</span></div>`;
}
function row(icon, label, value, o = {}) {
  return `<${o.a ? 'button' : 'div'} class="row"${o.a ? ` data-a="${o.a}"${Object.entries(o.data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}` : ''}>
    ${icon ? `<span class="row-i">${ic(icon, 22)}</span>` : ''}<span class="row-l">${label}</span>${value != null ? `<span class="row-v">${value}</span>` : ''}${o.a ? ic('right', 20, 'row-c') : ''}</${o.a ? 'button' : 'div'}>`;
}
function empty(icon, title, text, extra = '') {
  return `<div class="empty">${icon}<h3>${title}</h3><p>${text}</p>${extra}</div>`;
}
function toggle(on, a, data = {}, locked = false) {
  const d = Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<button class="toggle${on ? ' on' : ''}${locked ? ' locked' : ''}" data-a="${locked ? 'noop' : a}"${d} role="switch" aria-checked="${on}"><i></i></button>`;
}

/* --- Karte (stilisierte Stadtkarte) --- */
const ROUTE = [[0.18, 0.78], [0.28, 0.66], [0.36, 0.62], [0.46, 0.54], [0.52, 0.44], [0.6, 0.38], [0.7, 0.26], [0.8, 0.2]];
function pointAt(t) {
  const segs = []; let total = 0;
  for (let i = 1; i < ROUTE.length; i++) { const l = Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]); segs.push(l); total += l; }
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i]) { const k = d / segs[i]; return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k]; }
    d -= segs[i];
  }
  return ROUTE.at(-1);
}
function mapSVG(o = {}) {
  const W = 400, H = 240;
  let seed = o.seed || 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let streets = '';
  for (let i = 0; i < 9; i++) { const y = 10 + i * 28 + r() * 10; streets += `<path d="M-10 ${y} L${W + 10} ${y + (r() - 0.5) * 70}" />`; }
  for (let i = 0; i < 11; i++) { const x = 10 + i * 40 + r() * 14; streets += `<path d="M${x} -10 L${x + (r() - 0.5) * 80} ${H + 10}" />`; }
  let minor = '';
  for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, a = r() * Math.PI; minor += `<path d="M${x} ${y} l${Math.cos(a) * 40} ${Math.sin(a) * 40}" />`; }
  const parks = `<path d="M0 150 C40 140 70 170 60 240 L0 240Z"/><path d="M300 0 L370 0 C360 40 330 60 300 50Z"/><path d="M150 180 C190 170 220 190 210 230 C180 240 150 230 150 180Z"/><path d="M40 20 L90 10 L100 50 L50 60Z"/>`;
  const pts = ROUTE.map(([x, y]) => `${x * W},${y * H}`).join(' ');
  const t = o.progress ?? 0.65;
  const done = []; for (let k = 0; k <= 40; k++) { const p = pointAt(k / 40 * t); done.push(`${p[0] * W},${p[1] * H}`); }
  const car = pointAt(t);
  const radius = o.radius ? `<circle cx="${W * 0.5}" cy="${H * 0.5}" r="78" fill="#2f6bff" fill-opacity=".16" stroke="#2f6bff" stroke-opacity=".25"/><g transform="translate(${W * 0.5 - 14} ${H * 0.5 - 34})"><path d="M14 40s14-12.5 14-24A14 14 0 0 0 0 16c0 11.5 14 24 14 24z" fill="#1351e8"/><circle cx="14" cy="15" r="5" fill="#fff"/></g>` : '';
  return `<svg class="map" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-label="Karte">
    <rect width="${W}" height="${H}" fill="#eceee9"/><g fill="#d3e7cc">${parks}</g>
    <g stroke="#fff" stroke-width="2.2" fill="none" opacity=".9">${minor}</g>
    <g stroke="#fff" stroke-width="5" fill="none">${streets}</g>
    ${o.route !== false && !o.radius ? `<polyline points="${pts}" fill="none" stroke="#1351e8" stroke-opacity=".28" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="${done.join(' ')}" fill="none" stroke="#1351e8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(${ROUTE[0][0] * W - 17} ${ROUTE[0][1] * H - 40})"><path d="M17 44s17-15 17-28A17 17 0 0 0 0 16c0 13 17 28 17 28z" fill="#1351e8"/><path d="M9 18 17 11l8 7v8h-5v-5h-6v5H9z" fill="#fff"/></g>
    <g transform="translate(${ROUTE.at(-1)[0] * W - 7} ${ROUTE.at(-1)[1] * H - 7})"><circle cx="7" cy="7" r="7" fill="#fff" stroke="#0b1f5b" stroke-width="3"/></g>
    ${o.car !== false ? `<g class="mapcar" transform="translate(${car[0] * W - 18} ${car[1] * H - 18})"><circle cx="18" cy="18" r="18" fill="#0b1f5b" stroke="#fff" stroke-width="3"/><g transform="translate(7 7) scale(.92)" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICONS.car}</g></g>` : ''}` : ''}
    ${radius}</svg>`;
}

/* --- Code-Eingabe (6 Felder) --- */
function codeInput(key, err) {
  const v = (S.form[key] || '').padEnd(6, ' ').slice(0, 6);
  return `<div class="code${err ? ' err' : ''}">${[...v].map((ch, i) => `<input inputmode="numeric" maxlength="1" class="code-box" data-code="${key}" data-i="${i}" value="${ch.trim()}" aria-label="Ziffer ${i + 1}">`).join('')}</div>`;
}
function codeShow(code) { return `<div class="codeshow">${[...code].map(c => `<span>${c}</span>`).join('')}</div>`; }
