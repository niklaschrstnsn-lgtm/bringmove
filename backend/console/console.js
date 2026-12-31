/* BringMove Support-Konsole – ohne Build-Schritt, alle Daten werden über textContent eingesetzt (kein innerHTML mit Nutzerdaten). */
'use strict';
(() => {
  // Anmeldung gilt für den Tab (sessionStorage); „angemeldet bleiben“ legt sie auf diesem Gerät ab (localStorage, z. B. Cockpit auf dem Handy)
  const store = {
    get: k => { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch { return null; } },
    set: (k, v, keep) => { try { sessionStorage.removeItem(k); localStorage.removeItem(k); if (v != null) (keep ? localStorage : sessionStorage).setItem(k, v); } catch { /* privat */ } },
  };
  let token = store.get('bm-staff');
  let me = null;
  const $app = document.getElementById('app');

  /* ---------- Hilfen ---------- */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v; // CSSOM statt Attribut – erlaubt unter der strengen CSP
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
    return n;
  }
  const fmt = ts => ts ? new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–';
  const euro = c => c == null ? '–' : (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const can = p => !!me && me.permissions.includes(p);
  /** Ältere Einträge und Kategorien sind mit „Fahrer“ gespeichert, angezeigt wird „Kurier“ */
  const wort = s => String(s ?? '').replace(/Fahrer/g, 'Kurier');
  const ROLE = { customer: 'Kunde', driver: 'Kurier', admin: 'Mitarbeiter' }, roleName = u => (u.shopAccount ? 'Geschäft' : ROLE[u.role]);
  const IDENT = { none: 'nicht geprüft', pending: 'in Prüfung', verified: 'geprüft', rejected: 'abgelehnt', suspended: 'gesperrt', incomplete: 'Anmeldung offen' }, wordIdent = v => IDENT[v] ?? v;
  const OFFER = { pending: 'offen', open: 'offen', active: 'offen', accepted: 'angenommen', rejected: 'abgelehnt', declined: 'abgelehnt', withdrawn: 'zurückgezogen', expired: 'abgelaufen', cancelled: 'storniert' };
  const PRIO = { low: ['Niedrig', ''], normal: ['Normal', 'blue'], high: ['Hoch', 'orange'], urgent: ['Dringend', 'red'] };
  const STEP_COLOR = ['blue', 'orange', 'orange', 'green', ''];
  const pill = (text, color) => el('span', { class: `pill ${color || ''}` }, text);
  const empty = text => el('div', { class: 'empty' }, text);
  function toast(t) { const n = document.getElementById('toast'); n.textContent = t; n.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => n.classList.remove('show'), 2600); }

  async function api(method, path, body) {
    const res = await fetch('/api' + path, { method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const isJson = (res.headers.get('content-type') || '').includes('json');
    const data = isJson ? await res.json() : await res.text();
    if (res.status === 401 && path !== '/staff/login' && path !== '/staff/passkey/login') { logout(true); throw new Error('Bitte melde dich erneut an.'); }
    if (!res.ok) { const e = new Error((data && data.message) || 'Fehler ' + res.status); e.code = data && data.error; throw e; }
    return data;
  }
  /** Führt eine Aktion aus, zeigt Erfolg oder Fehler und lädt die Ansicht neu */
  /** Auswahlfeld „Textbaustein einfügen“: setzt den Text (mit Vornamen) an der Cursorposition ein */
  async function snippetPicker(target, firstName, prefer) {
    let data; try { data = await api('GET', '/staff/snippets'); } catch { return null; }
    if (!data.items.length) return null;
    // Passende Kategorie (automatische Einordnung des Falls, triage.ts) zuerst
    const cats = prefer && data.categories.includes(prefer) ? [prefer, ...data.categories.filter(c => c !== prefer)] : data.categories;
    const groups = cats.map(c => [c === prefer ? `Passend: ${wort(c)}` : wort(c), data.items.filter(x => x.category === c)]).filter(([, l]) => l.length);
    const sel = el('select', { 'aria-label': 'Textbaustein einfügen', style: 'max-width:260px', onchange: e => {
      const sn = data.items.find(x => x.id === e.target.value); e.target.value = '';
      if (!sn) return;
      const text = sn.body.replace(/\{vorname\}/g, firstName || '').replace(/Hallo ,/g, 'Hallo,');
      const max = Number(target.getAttribute('maxlength')) || 1000;
      const a = target.selectionStart ?? target.value.length, b = target.selectionEnd ?? target.value.length;
      target.value = (target.value.slice(0, a) + text + target.value.slice(b)).slice(0, max);
      target.focus();
    } }, el('option', { value: '' }, 'Textbaustein einfügen …'), groups.map(([c, l]) => el('optgroup', { label: c }, l.map(x => el('option', { value: x.id }, x.title)))));
    return sel;
  }
  /** Betrieb: Hintergrundaufgaben (jobs.ts) und Servicegebiete (serviceareas.ts) – unter Statistik */
  async function systemCards() {
    const [jobs, areas, ai] = await Promise.all([api('GET', '/staff/jobs'), api('GET', '/staff/service-areas'), api('GET', '/staff/ai')]);
    const euro = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €', AI_RESULT = { ok: 'gelungen', running: 'läuft oder abgebrochen', private: 'nicht gesendet (Persönliches im Text)', empty: 'leer', timeout: 'zu langsam', provider: 'Anbieter nicht erreichbar', answer: 'Antwort unbrauchbar' };
    const sys = can('system.manage');
    return [el('h3', {}, 'Betrieb'),
      el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h2', { style: 'margin:0' }, 'Hintergrundaufgaben'),
        sys ? el('button', { class: 'secondary', onclick: () => act(() => api('POST', '/staff/jobs/run', {}), 'Alle Aufgaben ausgeführt') }, 'Jetzt ausführen') : null),
        el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Aufgabe', 'Takt', 'Zuletzt', 'Status'].map(h => el('th', {}, h)))),
          el('tbody', {}, jobs.map(j => el('tr', {}, el('td', {}, j.label, el('div', { class: 'muted small mono' }, j.name)), el('td', { class: 'small' }, `alle ${j.everyMinutes} Min.`),
            el('td', { class: 'small' }, fmt(j.lastRunAt), j.lastMs != null ? el('div', { class: 'muted small' }, `${j.lastMs} ms · ${j.runs}× gelaufen`) : null),
            el('td', {}, j.lastError ? [pill('Fehler', 'red'), el('div', { class: 'small' }, j.lastError)] : j.overdue ? pill('überfällig', 'orange') : pill('ok', 'green')))))))),
      el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h2', { style: 'margin:0' }, 'KI-Hilfe'), !ai.key || ai.mode === 'off' ? pill('aus') : ai.mode === 'on' ? pill('für alle Kunden an', 'green') : pill('nur Testkonten', 'orange')),
        el('p', {}, `Kosten diesen Monat: ${euro(ai.spent)} von höchstens ${euro(ai.limit)}. Kunden mit eingeschalteter KI-Hilfe: ${ai.consents}`),
        ai.results.length ? el('p', { class: 'small' }, 'Aufrufe: ' + ai.results.map(r => `${r.count}× ${AI_RESULT[r.result] ?? r.result}`).join(', ')) : null,
        el('p', { class: 'muted small' }, 'Ist die Grenze erreicht, pausiert die KI-Hilfe bis zum nächsten Monat. Die App läuft normal weiter. Texte der Kunden werden nicht gespeichert.')),
      el('div', { class: 'card' }, el('h2', {}, 'Servicegebiete'),
        areas.map(a => el('div', { class: 'row between', style: 'padding:6px 0' },
          el('div', {}, el('strong', {}, a.name), ' ', a.active ? pill('aktiv', 'green') : pill('pausiert', 'orange'), el('div', { class: 'muted small' }, a.districts.map(d => d.name).join(', '))),
          sys ? el('button', { class: a.active ? 'danger' : 'secondary', onclick: () => {
            if (a.active && !confirm(`„${a.name}“ pausieren? Dort sind dann keine neuen Aufträge und Inserate möglich. Laufendes bleibt unberührt.`)) return;
            act(() => api('POST', `/staff/service-areas/${a.id}/active`, { active: !a.active }), a.active ? 'Gebiet pausiert' : 'Gebiet aktiviert');
          } }, a.active ? 'Pausieren' : 'Aktivieren') : null)),
        el('p', { class: 'muted small' }, 'Pausieren und Aktivieren nur durch den Inhaber, steht im Audit-Protokoll. Neue Städte freischalten und Nachfrage ansehen: ', el('a', { href: '#/areas' }, 'Gebiete & Nachfrage'), '.'))];
  }
  async function act(fn, ok) { try { await fn(); if (ok) toast(ok); render(); } catch (e) { toast(e.message); } }

  function logout(expired) { if (!expired && token) api('POST', '/staff/logout').catch(() => {}); token = null; me = null; store.set('bm-staff', null); loginMsg = expired ? 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.' : ''; if (location.hash && location.hash !== '#') location.hash = ''; else renderLogin(); }

  /* ---------- Anmeldung ---------- */
  /* Fingerabdruck / Gesichtserkennung (Passkeys): Bytes <-> base64url für navigator.credentials */
  const hasPasskeys = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  const b64uToBuf = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const bufToB64u = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const passkeyError = x => x && x.name === 'NotAllowedError' ? 'Abgebrochen oder Zeit abgelaufen. Bitte noch einmal versuchen.' : x && x.name === 'InvalidStateError' ? 'Dieses Gerät ist schon eingerichtet.' : (x && x.message) || 'Das hat nicht geklappt.';
  async function passkeyLogin() {
    const o = await api('POST', '/staff/passkey/options', {});
    const pk = o.publicKey;
    const cred = await navigator.credentials.get({ publicKey: { ...pk, challenge: b64uToBuf(pk.challenge), allowCredentials: [] } });
    const r = cred.response;
    return api('POST', '/staff/passkey/login', { challengeId: o.challengeId, credential: { id: cred.id, type: cred.type,
      response: { clientDataJSON: bufToB64u(r.clientDataJSON), authenticatorData: bufToB64u(r.authenticatorData), signature: bufToB64u(r.signature), userHandle: r.userHandle ? bufToB64u(r.userHandle) : null } } });
  }
  /** Karte „Anmeldung mit Fingerabdruck“ auf „Mein Zugang“ */
  async function passkeyCard(st) {
    const list = await api('GET', '/staff/me/passkeys');
    const err = el('p', { class: 'error', role: 'alert' });
    const card = el('div', { class: 'card', style: 'max-width:520px' });
    const pwIn = el('input', { id: 'pkp', type: 'password', autocomplete: 'current-password' });
    const codeIn = el('input', { id: 'pkc', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, placeholder: '123456' });
    const nameIn = el('input', { id: 'pkn', maxlength: 60, value: /Android/i.test(navigator.userAgent) ? 'Android-Handy' : /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone' : 'Dieser Computer' });
    card.append(el('h2', {}, 'Anmeldung mit Fingerabdruck ', list.length ? pill('eingerichtet', 'green') : pill('aus', 'orange')),
      el('p', { class: 'small' }, 'Melde dich mit Fingerabdruck, Gesicht oder Displaysperre deines Handys an – ohne Passwort. Der Fingerabdruck bleibt auf deinem Gerät, BringMove bekommt ihn nie zu sehen.'));
    if (list.length) card.append(el('div', {}, list.map(p => el('div', { class: 'row between', style: 'padding:6px 0;border-top:1px solid var(--line, #e5e7eb)' },
      el('div', {}, el('strong', {}, p.name), el('div', { class: 'muted small' }, 'Eingerichtet ' + fmt(p.createdAt) + (p.lastUsedAt ? ' · zuletzt ' + fmt(p.lastUsedAt) : ''))),
      el('button', { class: 'secondary', 'aria-label': `${p.name} entfernen`, onclick: () => { if (confirm(`„${p.name}“ entfernen? Danach geht die Anmeldung mit diesem Gerät nur noch mit Passwort.`)) act(() => api('DELETE', '/staff/me/passkeys/' + encodeURIComponent(p.id)), 'Gerät entfernt'); } }, 'Entfernen')))));
    if (!hasPasskeys()) { card.append(el('p', { class: 'muted small' }, 'Dieser Browser kann keine Fingerabdruck-Anmeldung. Öffne die Konsole in Chrome auf deinem Handy.')); return card; }
    card.append(el('details', { open: !list.length }, el('summary', { class: 'small' }, list.length ? 'Weiteres Gerät hinzufügen' : 'Gerät hinzufügen'),
      el('label', { for: 'pkn' }, 'Name des Geräts'), nameIn,
      el('label', { for: 'pkp' }, 'Dein Passwort'), pwIn,
      st.twoFactor ? [el('label', { for: 'pkc' }, 'Authenticator-Code'), codeIn] : null, err,
      el('button', { onclick: async () => {
        err.textContent = '';
        try {
          const o = await api('POST', '/staff/me/passkeys/options', { password: pwIn.value, code: st.twoFactor ? codeIn.value.trim() : undefined });
          const pk = o.publicKey;
          const cred = await navigator.credentials.create({ publicKey: { ...pk, challenge: b64uToBuf(pk.challenge), user: { ...pk.user, id: b64uToBuf(pk.user.id) },
            excludeCredentials: pk.excludeCredentials.map(c => ({ ...c, id: b64uToBuf(c.id) })) } });
          await api('POST', '/staff/me/passkeys', { challengeId: o.challengeId, name: nameIn.value, credential: { id: cred.id, type: cred.type,
            response: { clientDataJSON: bufToB64u(cred.response.clientDataJSON), attestationObject: bufToB64u(cred.response.attestationObject) } } });
          toast('Fingerabdruck-Anmeldung eingerichtet'); render();
        } catch (x) { err.textContent = passkeyError(x); }
      } }, 'Fingerabdruck hinzufügen'),
      el('p', { class: 'muted small' }, 'Dein Handy fragt gleich nach Fingerabdruck oder Displaysperre. Handy verloren? Hier das Gerät entfernen – oder ein Inhaber setzt deinen Zugang unter „Team“ zurück.')));
    return card;
  }
  /** Karte „Zwei-Faktor-Anmeldung“ auf „Mein Zugang“ */
  async function twoFactorCard() {
    const st = await api('GET', '/staff/me');
    const err = el('p', { class: 'error', role: 'alert' });
    const card = el('div', { class: 'card', style: 'max-width:520px' });
    const pwIn = el('input', { id: 'tfp', type: 'password', autocomplete: 'current-password' });
    const codeIn = el('input', { id: 'tfc', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, placeholder: '123456' });
    const fail = x => { err.textContent = x.message; };
    if (st.twoFactor) {
      card.append(el('h2', {}, 'Zwei-Faktor-Anmeldung ', pill('eingeschaltet', 'green')),
        el('p', { class: 'muted small' }, 'Bei jeder Anmeldung fragt die Konsole zusätzlich nach dem Code aus deiner Authenticator-App.'),
        el('details', {}, el('summary', { class: 'small' }, 'Ausschalten'),
          el('label', { for: 'tfp' }, 'Passwort'), pwIn, el('label', { for: 'tfc' }, 'Aktueller Code'), codeIn, err,
          el('button', { class: 'danger', onclick: async () => { err.textContent = ''; try { await api('POST', '/staff/me/2fa/disable', { password: pwIn.value, code: codeIn.value }); toast('Zwei-Faktor-Anmeldung ausgeschaltet'); render(); } catch (x) { fail(x); } } }, 'Ausschalten')));
      return card;
    }
    const step2 = el('div');
    card.append(el('h2', {}, 'Zwei-Faktor-Anmeldung ', pill('aus', 'orange')),
      el('p', { class: 'small' }, 'Schützt die Konsole, auch wenn jemand dein Passwort kennt. Du brauchst eine Authenticator-App auf dem Handy (z. B. Google Authenticator, Microsoft Authenticator oder 1Password). Empfohlen für alle Zugänge, besonders für Inhaber.'),
      el('label', { for: 'tfp' }, 'Passwort zur Bestätigung'), pwIn, err,
      el('button', { onclick: async () => {
        err.textContent = '';
        try {
          const r = await api('POST', '/staff/me/2fa/setup', { password: pwIn.value });
          step2.replaceChildren(
            el('p', { class: 'small', style: 'margin-top:14px' }, '1. Öffne die App und füge ein Konto hinzu – am Handy reicht ein Tipp auf den Link, sonst den Schlüssel von Hand eingeben:'),
            el('p', {}, el('a', { href: r.url }, 'In Authenticator-App öffnen')),
            el('p', { class: 'mono', style: 'font-size:16px;letter-spacing:1px;word-break:break-all' }, r.secret.replace(/(.{4})/g, '$1 ').trim()),
            el('label', { for: 'tfc' }, '2. Code aus der App eingeben'), codeIn,
            el('button', { onclick: async () => { err.textContent = ''; try { await api('POST', '/staff/me/2fa/enable', { code: codeIn.value }); toast('Zwei-Faktor-Anmeldung eingeschaltet'); render(); } catch (x) { fail(x); } } }, 'Einschalten'),
            el('p', { class: 'muted small' }, 'Danach sind deine anderen Geräte abgemeldet. Handy verloren? Ein Inhaber kann die Zwei-Faktor-Anmeldung unter „Team“ zurücksetzen.'));
          step2.append(err); codeIn.focus();
        } catch (x) { fail(x); }
      } }, 'Einrichten'), step2);
    return card;
  }
  // Hinweis für die nächste Login-Ansicht (übersteht den Seitenwechsel beim Abmelden)
  let loginMsg = '';
  function renderLogin(msg = loginMsg) {
    loginMsg = '';
    const err = el('div', { class: 'error', role: 'alert' }, msg || '');
    const email = el('input', { type: 'email', id: 'email', autocomplete: 'username', required: true });
    const pw = el('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
    const keep = el('input', { type: 'checkbox', id: 'keep' });
    // Zwei-Faktor: Codefeld erscheint, sobald der Server nach dem Code fragt
    const code = el('input', { id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, placeholder: '123456' });
    const codeBox = el('div', { hidden: true }, el('label', { for: 'code' }, 'Code aus deiner Authenticator-App'), code);
    const form = el('form', { class: 'card login', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      try { const r = await api('POST', '/staff/login', { email: email.value, password: pw.value, code: codeBox.hidden ? undefined : code.value.trim() }); token = r.token; me = r.staff; store.set('bm-staff', token, keep.checked); if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/'; render(); }
      catch (x) { if (x.code === 'code_required') { codeBox.hidden = false; code.focus(); } else if (x.code === 'invalid_code') code.select(); err.textContent = x.message; }
    } },
      el('img', { class: 'logo', src: 'logo-white.png', width: 171, height: 36, alt: 'BringMove' }), el('p', { class: 'muted' }, 'Support-Konsole – nur für Mitarbeitende.'),
      el('label', { for: 'email' }, 'E-Mail'), email, el('label', { for: 'pw' }, 'Passwort'), pw, codeBox,
      el('label', { for: 'keep', class: 'row small', style: 'gap:8px;margin-top:12px;font-weight:500' }, keep, 'Auf diesem Gerät angemeldet bleiben (nur eigenes Handy)'),
      el('div', { class: 'row', style: 'margin-top:16px;gap:12px;flex-wrap:wrap;align-items:center' }, el('button', { type: 'submit' }, 'Anmelden'),
        el('a', { href: '#/passwort-vergessen', class: 'small' }, 'Passwort vergessen?')),
      hasPasskeys() ? el('div', { style: 'margin-top:10px' }, el('button', { type: 'button', class: 'secondary', onclick: async () => {
        err.textContent = '';
        try { const r = await passkeyLogin(); token = r.token; me = r.staff; store.set('bm-staff', token, keep.checked); if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/'; render(); }
        catch (x) { err.textContent = passkeyError(x); }
      } }, 'Fingerabdruck statt Passwort')) : null, err);
    $app.replaceChildren(form); email.focus();
  }

  /* ---------- Passwort vergessen: Link per E-Mail (ohne Anmeldung erreichbar) ---------- */
  const PW_RULE = 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.';
  const loginLink = () => el('p', { class: 'small', style: 'margin-top:14px' }, el('a', { href: '#', onclick: e => { e.preventDefault(); toLogin(''); } }, '← Zurück zur Anmeldung'));
  function toLogin(msg) { loginMsg = msg; history.replaceState(null, '', location.pathname + location.search); render(); }
  function renderForgot() {
    document.title = 'Passwort vergessen – BringMove Support';
    const err = el('div', { class: 'error', role: 'alert' });
    const email = el('input', { type: 'email', id: 'fe', autocomplete: 'username', required: true });
    const btn = el('button', { type: 'submit' }, 'Link schicken');
    const form = el('form', { class: 'card login', onsubmit: async e => {
      e.preventDefault(); err.textContent = ''; btn.disabled = true;
      try {
        await api('POST', '/staff/password/forgot', { email: email.value.trim() });
        form.replaceChildren(el('img', { class: 'logo', src: 'logo-white.png', width: 171, height: 36, alt: 'BringMove' }),
          el('h1', { style: 'font-size:1.3rem;margin:12px 0 8px' }, 'Schau in dein Postfach'),
          el('p', { role: 'status' }, 'Wenn es zu dieser Adresse einen Konsolen-Zugang gibt, haben wir dir einen Link geschickt. Er ist 30 Minuten gültig und funktioniert nur einmal.'),
          el('p', { class: 'muted small' }, 'Keine Mail da? Schau auch im Spam-Ordner nach. Deine Zwei-Faktor-Anmeldung bleibt eingeschaltet.'), loginLink());
      } catch (x) { err.textContent = x.message; btn.disabled = false; }
    } },
      el('img', { class: 'logo', src: 'logo-white.png', width: 171, height: 36, alt: 'BringMove' }),
      el('h1', { style: 'font-size:1.3rem;margin:12px 0 8px' }, 'Passwort vergessen?'),
      el('p', { class: 'muted' }, 'Gib die E-Mail-Adresse deines Konsolen-Zugangs ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.'),
      el('label', { for: 'fe' }, 'E-Mail'), email, err, el('div', { style: 'margin-top:16px' }, btn), loginLink());
    $app.replaceChildren(form); email.focus();
  }
  function renderReset(resetToken) {
    document.title = 'Neues Passwort – BringMove Support';
    const err = el('div', { class: 'error', role: 'alert' });
    const pw = el('input', { type: 'password', id: 'rn', autocomplete: 'new-password', required: true });
    const rep = el('input', { type: 'password', id: 'rr', autocomplete: 'new-password', required: true });
    const btn = el('button', { type: 'submit' }, 'Passwort speichern');
    const head = [el('img', { class: 'logo', src: 'logo-white.png', width: 171, height: 36, alt: 'BringMove' }), el('h1', { style: 'font-size:1.3rem;margin:12px 0 8px' }, 'Neues Passwort festlegen')];
    if (!resetToken) { $app.replaceChildren(el('div', { class: 'card login' }, head, el('p', { class: 'error' }, 'Der Link ist unvollständig. Fordere bitte einen neuen an.'), el('a', { href: '#/passwort-vergessen' }, 'Neuen Link anfordern'), loginLink())); return; }
    const form = el('form', { class: 'card login', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      if (pw.value !== rep.value) { err.textContent = 'Die beiden Passwörter stimmen nicht überein.'; rep.select(); return; }
      btn.disabled = true;
      try {
        const r = await api('POST', '/staff/password/reset', { token: resetToken, password: pw.value });
        // alte Anmeldung dieses Geräts ist ungültig (alle Sitzungen wurden beendet)
        token = null; me = null; store.set('bm-staff', null);
        toLogin(r.twoFactor ? 'Passwort geändert. Melde dich mit dem neuen Passwort und dem Code aus deiner Authenticator-App an.' : 'Passwort geändert. Melde dich jetzt mit dem neuen Passwort an.');
      } catch (x) {
        btn.disabled = false;
        if (x.code === 'token_used' || x.code === 'token_expired' || x.code === 'invalid_token') form.replaceChildren(...head, el('p', { class: 'error', role: 'alert' }, x.message), el('a', { href: '#/passwort-vergessen' }, 'Neuen Link anfordern'), loginLink());
        else err.textContent = x.message;
      }
    } },
      ...head, el('p', { class: 'muted' }, 'Danach sind alle Geräte abgemeldet. Die Zwei-Faktor-Anmeldung bleibt eingeschaltet.'),
      el('label', { for: 'rn' }, 'Neues Passwort'), pw, el('p', { class: 'muted small', style: 'margin:4px 0 0' }, PW_RULE),
      el('label', { for: 'rr' }, 'Neues Passwort wiederholen'), rep, err, el('div', { style: 'margin-top:16px' }, btn), loginLink());
    $app.replaceChildren(form); pw.focus();
  }

  /* ---------- Rahmen mit Navigation ---------- */
  /* Zehn Bereiche mit ihren Seiten: [Adresse, Name, Recht]. Am Computer stehen links die Bereiche und oben auf der Seite ihre Unterseiten,
   * auf dem Handy die vier wichtigsten Bereiche unten und alles zusammen unter „Mehr“. */
  const AREAS = [
    ['Cockpit', 'home', [['#/cockpit', 'Cockpit', 'stats.read', 'gauge'], ['#/zahlen', 'Alle Zahlen', 'stats.read', 'bars'], ['jarvis.html', 'Jarvis', 'stats.read', 'mic'], ['#/', 'Übersicht', null, 'home']]],
    ['Aufträge', 'box', [['#/orders', 'Aufträge', 'orders.read', 'box'], ['#/market/orders', 'Gemeldete Aufträge', 'market.read', 'flag']]],
    ['Nachrichten', 'chat', [['#/chats', 'Support-Chat', 'chats.read', 'chat'], ['#/tickets', 'Tickets', 'tickets.read', 'ticket'], ['#/snippets', 'Textbausteine', 'chats.read', 'text']]],
    ['Personen', 'person', [['#/verify', 'Prüfungen', 'drivers.read', 'check'], ['#/users', 'Nutzer', 'users.read', 'person'], ['#/couriers', 'Kuriere', 'users.read', 'truck'], ['#/market/users', 'Gemeldete Nutzer', 'market.read', 'flag'], ['#/reviews', 'Bewertungen', 'tickets.read', 'star'], ['#/waitlist', 'Warteliste', 'contact.read', 'list']]],
    ['Marktplatz', 'bag', [['#/market', 'Marktplatz', 'market.read', 'bag']]],
    ['Helfer', 'person', [['#/market/helfer', 'Helfer & Handwerker', 'orders.read', 'person']]],
    ['Geschäfte', 'shop', [['#/market/shops', 'Läden', 'market.read', 'shop'], ['#/market/sites', 'Webseiten', 'market.read', 'globe'], ['#/market/ads', 'Anzeigen', 'market.read', 'horn'], ['#/market/business', 'Händler', 'market.read', 'check']]],
    ['Community', 'people', [['#/market/groups', 'Community', 'market.read', 'people']]],
    ['Geld', 'card', [['#/payments', 'Zahlungen', 'payouts.manage', 'card'], ['#/payouts', 'Auszahlungen', 'payouts.manage', 'out'], ['#/claims', 'Rückforderungen', 'payouts.manage', 'back']]],
    ['Statistik', 'bars', [['#/stats', 'Statistik', 'stats.read', 'bars'], ['#/campaigns', 'Werbung', 'stats.read', 'horn']]],
    ['Einstellungen', 'gear', [['#/switches', 'Schalter', 'system.manage', 'toggle'], ['#/areas', 'Gebiete & Nachfrage', 'orders.read', 'pin'], ['#/team', 'Team', 'tickets.read', 'people'], ['#/audit', 'Audit-Protokoll', 'audit.read', 'log'], ['#/konto', 'Mein Zugang', null, 'person']]],
  ];
  /** Die kurze Übersicht ist der Start für alle ohne Statistik-Recht, „Mein Zugang“ gibt es nicht beim Admin-Schlüssel */
  const pagesOf = ([, , pages]) => pages.filter(([h, , p]) => h === '#/' ? !can('stats.read') : h === '#/konto' ? !!me.id : !p || can(p));
  const areasFor = () => AREAS.map(a => [a[0], a[1], pagesOf(a)]).filter(a => a[2].length);
  /** Adresse der gerade offenen Seite, so wie sie in AREAS steht */
  function here() {
    const [a = '', b = ''] = location.hash.slice(2).split('/'), full = `#/${a}/${b}`;
    if (a === 'market') return AREAS.some(x => x[2].some(y => y[0] === full)) ? full : '#/market';
    return a ? '#/' + a : can('stats.read') ? '#/cockpit' : '#/';
  }
  const TAB_AREAS = ['Cockpit', 'Aufträge', 'Community', 'Nachrichten', 'Personen'];
  /** Leiste unten auf dem Handy: vier Bereiche, dazu „Mehr“ */
  const tabsFor = () => { const l = areasFor(); return TAB_AREAS.map(n => l.find(a => a[0] === n)).filter(Boolean).slice(0, 4); };
  /* Strichsymbole, 24 × 24 */
  const ICONS = {
    gauge: 'M4 17a8 8 0 1 1 16 0M12 17l4-6M4 17h2M18 17h2', mic: 'M12 4a3 3 0 0 0-3 3v4a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3', home: 'M4 11l8-7 8 7M6 10v9h12v-9',
    ticket: 'M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14 7v10', chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', text: 'M5 6h14M5 10h14M5 14h9M5 18h6',
    check: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.5-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5M17.5 14.500c2 .6 3.500 2.200 3.500 4.500', truck: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.700 1.700 0 1 0 0-3.400A1.700 1.700 0 0 0 7 19zM17 19a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400z',
    box: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10', bag: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1', card: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3 10h18M7 15h3', out: 'M12 15V4M8 8l4-4 4 4M5 14v5h14v-5', back: 'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 9h-2',
    star: 'M12 4l2.500 5.200 5.500.7-4 3.900 1 5.600-5-2.700-5 2.700 1-5.600-4-3.900 5.500-.7z', list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01', bars: 'M6 20v-7M12 20V5M18 20v-10', horn: 'M4 10v4h3l9 4V6l-9 4zM19 10v4M8 14l1 5h2', pin: 'M12 21c4-4.500 6-7.700 6-11a6 6 0 0 0-12 0c0 3.300 2 6.500 6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    toggle: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    flag: 'M6 21V4M6 5h11l-2 4 2 4H6', shop: 'M4 9l1.500-5h13L20 9M4 9a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0A2.700 2.700 0 0 0 20 9M5.500 12v8h13v-8M10 20v-5h4v5', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M18.400 5.600l-1.800 1.800M7.400 16.600l-1.800 1.800', bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4', search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20', cal: 'M5 6h14v14H5zM5 10h14M9 3.500V7M15 3.500V7', right: 'M9 5l7 7-7 7',
    log: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c0-3.500 3-6 7-6s7 2.500 7 6', more: 'M4 7h16M4 12h16M4 17h16', left: 'M15 5l-7 7 7 7', reload: 'M20 12a8 8 0 1 1-2.500-5.800M20 4v4.500h-4.500',
  };
  const icon = name => { const ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', 'ic'); p.setAttribute('d', ICONS[name]); g.append(p); return g; };
  /* Gefüllte Zeichen fürs Cockpit: [Fläche, Deckkraft] */
  const SOLID = {
    box: [['M12 2.500l8.500 4.200L12 11 3.500 6.700z', 1], ['M3 8.300l8.200 4.100v9.100L3 17.400z', .8], ['M21 8.300l-8.200 4.100v9.100l8.200-4.100z', .55]],
    people: [['M9 11.500a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400zM2 20c0-3.900 3-6.500 7-6.500s7 2.600 7 6.500z', 1], ['M17 12a3 3 0 1 0-.8-5.900c.6 1.600.4 3.700-.7 5.200.4.400.9.700 1.500.7zM17.600 20H22c0-3.400-2-5.900-5.200-6-.5 0-.9.1-1.300.2 1.400 1.300 2.100 3.300 2.100 5.800z', .6]],
    star: [['M12 2.800l2.800 5.900 6.400.800-4.700 4.500 1.200 6.400L12 17.300l-5.700 3.100 1.200-6.400-4.700-4.500 6.400-.8z', 1]],
    truck: [['M1.500 6.500h12.300v10H1.500z', 1], ['M15 9.500h4l3.500 3.700v3.300H15z', .7], ['M6 20.200a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600zM18 20.200a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z', .9]],
    bag: [['M3.500 9L5 3.500h14L20.500 9z', 1], ['M4.500 10.500h15V21h-6v-6h-3v6h-6z', .7]],
    bolt: [['M13.800 2L4.800 13.700h5.400L9 22l9.700-12.300h-5.700z', 1]], pin: [['M12 22c4.800-5 7.300-8.700 7.300-12.300a7.300 7.300 0 0 0-14.600 0C4.700 13.300 7.200 17 12 22zM12 12.500a2.800 2.800 0 1 1 0-5.600 2.800 2.800 0 0 1 0 5.600z', 1]],
    chat: [['M4.500 4h15A1.500 1.500 0 0 1 21 5.500v10a1.500 1.500 0 0 1-1.500 1.500H12l-5 4.500V17H4.500A1.500 1.500 0 0 1 3 15.500v-10A1.500 1.500 0 0 1 4.500 4z', 1]],
    shield: [['M12 2l8 3.300v6c0 5.200-3.300 8.700-8 10.700-4.700-2-8-5.500-8-10.700v-6zM11 15.500l5.500-5.500-1.500-1.500-4 4-2-2L7.500 12z', 1]], bars: [['M4 13h4v8H4z', .6], ['M10 8h4v13h-4z', .8], ['M16 3h4v18h-4z', 1]],
    toggle: [['M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6zm8 2.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', 1]], list: [['M4 4h16v4H4z', 1], ['M4 10h16v4H4z', .75], ['M4 16h16v4H4z', .5]], mic: [['M12 2.500a3.500 3.500 0 0 0-3.500 3.500v5a3.500 3.500 0 0 0 7 0V6A3.500 3.500 0 0 0 12 2.500z', 1], ['M5 10.500h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.900V21h-2v-3.600a7 7 0 0 1-6-6.900z', .65]],
    clock: [['M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM11 6.500h2v5l3.500 2-1 1.700-4.500-2.700z', 1]], euro: [['M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19zM15.800 9l-1.300 1.200a3.200 3.200 0 0 0-4.900.6H13v1.200H9.200v1H13v1.200H9.600a3.200 3.200 0 0 0 4.900.6l1.300 1.200a5 5 0 0 1-8.100-1.800H6.500V13h.8v-1h-.8v-1.200h1.200A5 5 0 0 1 15.800 9z', 1]],
  };
  const solid = (name, color) => { const ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'svg'); g.setAttribute('viewBox', '0 0 24 24'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', 'so ' + (color || '')); for (const [d, o] of SOLID[name]) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('opacity', o); p.setAttribute('fill-rule', 'evenodd'); g.append(p); } return g; };
  const phone = window.matchMedia('(max-width: 820px)');
  let menuOpen = false;
  function setMenu(open) {
    menuOpen = open;
    document.querySelector('nav.side')?.classList.toggle('open', open);
    document.documentElement.classList.toggle('menu-open', open);
    document.querySelector('.tab-more')?.setAttribute('aria-expanded', String(open));
  }
  const badge = n => el('span', { class: 'badge-n' }, n);
  const sumOf = (pages, counts) => pages.reduce((n, [h]) => n + ((counts || {})[h] || 0), 0);
  /** Zahl an „Mehr“: alles, was wartet und nicht schon an einem der vier Knöpfe steht */
  const moreCount = counts => { const own = tabsFor().map(a => a[0]); return areasFor().filter(a => !own.includes(a[0])).reduce((n, a) => n + sumOf(a[2], counts), 0); };
  const allCount = counts => areasFor().reduce((n, a) => n + sumOf(a[2], counts), 0);
  const initials = () => me.name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();

  /* Suche über alles: Seiten sofort, Personen, Tickets und Aufträge nach kurzer Pause – jeweils nur mit Recht */
  const WORDS = { '#/switches': 'ein aus einschalten ausschalten bereiche community marktplatz werbung webseiten nähe helfer', '#/market/helfer': 'handwerker möbelaufbau tragehilfe gartenhilfe montage', '#/areas': 'stadt plz ort gebiet pausieren freischalten', '#/konto': 'passwort fingerabdruck zwei-faktor abmelden profil', '#/stats': 'umsatz hintergrundaufgaben storno', '#/verify': 'ausweis selfie identität gewerbe', '#/market': 'inserate gemeldet streitfälle käufe', '#/market/shops': 'abo geschäft', '#/market/groups': 'gruppen beiträge', '#/claims': 'erstattung', '#/audit': 'protokoll verlauf', '#/campaigns': 'kampagne flyer', '#/zahlen': 'übersicht kennzahlen' };
  function searchBox() {
    const out = el('div', { class: 'panel search-out', hidden: true, 'aria-label': 'Suchergebnisse', role: 'region' });
    let run = 0, timer;
    const row = (href, title, hint, ic) => el('a', { class: 'hit-row', href, onclick: () => { out.hidden = true; input.value = ''; setMenu(false); } }, icon(ic), el('span', { class: 'lbl' }, title, hint ? el('span', { class: 'muted small' }, hint) : null));
    const group = (title, rows) => rows.length ? [el('div', { class: 'hit-t' }, title), rows] : [];
    const search = async () => {
      const q = input.value.trim().toLowerCase(), my = ++run; clearTimeout(timer);
      if (!q) { out.hidden = true; return; }
      const pages = areasFor().flatMap(a => a[2].map(p => [...p, a[0]])).filter(([h, l, , , area]) => `${l} ${area} ${WORDS[h] || ''}`.toLowerCase().includes(q)).slice(0, 6).map(([h, l, , ic, area]) => row(h, l, area === l ? '' : area, ic));
      const show = (more, done) => { out.replaceChildren(...[group('Seiten', pages), more, !done ? el('p', { class: 'muted small' }, 'Suche läuft …') : !pages.length && !more.length ? el('p', { class: 'muted small' }, 'Nichts gefunden.') : null].flat(Infinity).filter(Boolean)); out.hidden = false; };
      if (q.length < 2) return show([], true);
      show([], false);
      timer = setTimeout(async () => {
        const e = encodeURIComponent(q), none = () => [];
        const [u, t, o] = await Promise.all([can('users.read') ? api('GET', '/staff/users?q=' + e).catch(none) : [], can('tickets.read') ? api('GET', '/staff/tickets?status=all&q=' + e).catch(none) : [], can('orders.read') ? api('GET', '/staff/orders?status=all').catch(none) : []]);
        if (my !== run) return;
        show([group('Personen', u.slice(0, 5).map(x => row('#/users/' + x.id, x.name, `${roleName(x)} · ${x.email}`, 'person'))),
          group('Aufträge', o.filter(x => `${x.title} ${x.id} ${x.customer.name} ${x.driver ? x.driver.name : ''}`.toLowerCase().includes(q)).slice(0, 5).map(x => row('#/orders/' + x.id, x.title, `${x.statusLabel} · ${x.customer.name}`, 'box'))),
          group('Tickets', t.slice(0, 5).map(x => row('#/tickets/' + x.id, x.type, `${x.id} · ${x.user.name}`, 'ticket')))].flat(Infinity), true);
      }, 250);
    };
    const input = el('input', { type: 'search', placeholder: 'Suche in BringMove …', 'aria-label': 'Suche in der Konsole', autocomplete: 'off', oninput: search, onfocus: search, onkeydown: e => {
      if (e.key === 'Escape') { out.hidden = true; e.stopPropagation(); }
      if (e.key === 'Enter') { const a = out.querySelector('a'); if (a && !out.hidden) a.click(); }
    } });
    return el('div', { class: 'search' }, icon('search'), input, out);
  }
  /* Glocke: alles, was gerade wartet, aus den Menü-Zahlen */
  const WAITS = { '#/chats': 'Chats warten auf Antwort', '#/tickets': 'Offene Tickets', '#/verify': 'Prüfungen warten', '#/market': 'Inserate, Meldungen und Streitfälle', '#/market/orders': 'Gemeldete Aufträge', '#/market/users': 'Gemeldete Nutzer', '#/market/business': 'Händler in Prüfung', '#/market/groups': 'Community: Meldungen und Anfragen', '#/payouts': 'Auszahlungen beantragt' };
  function bellBox(counts) {
    const n = allCount(counts), out = el('div', { class: 'panel bell-out', hidden: true, role: 'region', 'aria-label': 'Offene Punkte' });
    const btn = el('button', { class: 'bell', 'aria-label': 'Offene Punkte', 'aria-expanded': 'false', onclick: () => {
      const open = areasFor().flatMap(a => a[2]).filter(([h]) => (lastCounts || {})[h] > 0);
      out.replaceChildren(el('div', { class: 'hit-t' }, 'Wartet auf dich'), ...(open.length ? open.map(([h, l, , ic]) => el('a', { class: 'hit-row', href: h, onclick: () => { out.hidden = true; } }, icon(ic), el('span', { class: 'lbl' }, WAITS[h] || l), badge(lastCounts[h]))) : [el('p', { class: 'muted small' }, 'Gerade ist nichts offen.')]));
      out.hidden = !out.hidden; btn.setAttribute('aria-expanded', String(!out.hidden));
    } }, icon('bell'), n ? badge(n) : null);
    return el('div', { class: 'bell-box' }, btn, out);
  }
  document.addEventListener('click', e => { document.querySelectorAll('.panel').forEach(p => { if (!p.parentNode.contains(e.target)) { p.hidden = true; p.parentNode.querySelector('.bell')?.setAttribute('aria-expanded', 'false'); } }); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.bell-out').forEach(p => { p.hidden = true; }); });
  phone.addEventListener('change', () => { if (me) render(); });

  function shell(content, counts) {
    const route = location.hash.slice(2).split('/'), cur = here(), areas = areasFor(), area = areas.find(a => a[2].some(p => p[0] === cur)), start = cur === '#/cockpit' || cur === '#/';
    const on = yes => ({ class: yes ? 'active' : null, 'aria-current': yes ? 'page' : null, onclick: () => setMenu(false) });
    const num = n => n ? badge(n) : null;
    const side = el('nav', { class: 'side' + (menuOpen ? ' open' : ''), 'aria-label': 'Hauptnavigation' },
      el('div', { class: 'brand' }, el('img', { src: 'logo-white.png', width: 152, height: 32, alt: 'BringMove' }), el('small', {}, 'Support-Konsole')),
      phone.matches ? searchBox() : null,
      el('div', { class: 'areas' }, areas.map(a => el('a', { href: a[2][0][0], 'data-area': a[0], ...on(a === area) }, icon(a[1]), el('span', { class: 'lbl' }, a[0]), num(sumOf(a[2], counts))))),
      areas.map(a => el('div', { class: 'grp' }, el('div', { class: 'grp-t' }, a[0]), el('div', { class: 'grp-l' }, a[2].map(p => el('a', { href: p[0], ...on(p[0] === cur) }, icon(p[3]), el('span', { class: 'lbl' }, p[1]), num((counts || {})[p[0]])))))),
      el('div', { class: 'who' }, el('div', { class: 'who-n' }, me.name), el('div', { class: 'small' }, me.roleLabel), el('button', { onclick: () => { setMenu(false); logout(); } }, 'Abmelden')));
    const avatar = el(me.id ? 'a' : 'span', { class: 'avatar', ...(me.id ? { href: '#/konto', 'aria-label': 'Mein Zugang' } : {}) }, initials());
    const head = el('header', { class: 'head' + (start ? ' start' : '') }, el('img', { class: 'head-logo', src: 'logo-white.png', width: 152, height: 32, alt: 'BringMove' }), phone.matches ? null : searchBox(), bellBox(counts), avatar);
    const list = [content].flat(Infinity).filter(x => x != null && x !== false);
    // Detailseiten beginnen mit „← Alle …“: auf dem Handy sitzt dieser Weg oben links in der Kopfzeile
    const first = list[0] instanceof HTMLAnchorElement && list[0].textContent.startsWith('←') ? list[0] : null;
    if (first) first.classList.add('back-link');
    const back = first ? [first.getAttribute('href'), first.textContent.replace(/^← (Alle )?/, '')] : route[0] === 'chats' && route[1] ? ['#/chats', 'Chats'] : null;
    const title = list.find(x => x instanceof HTMLElement && x.matches('h1')) || list.map(x => x instanceof HTMLElement ? x.querySelector('h1') : null).find(Boolean);
    const top = el('div', { class: 'top-bar' }, back ? el('a', { class: 'top-back', href: back[0], 'aria-label': 'Zurück: ' + back[1] }, icon('left'), back[1]) : el('span'),
      el('div', { class: 'top-title', 'aria-hidden': 'true' }, title ? [...title.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : ''),
      el('button', { class: 'top-reload', 'aria-label': 'Neu laden', onclick: () => render() }, icon('reload')));
    const sub = area && area[2].length > 1 ? el('nav', { class: 'sub' + (back ? ' deep' : ''), 'aria-label': 'Unterbereiche' }, area[2].map(p => el('a', { href: p[0], ...on(p[0] === cur) }, p[1], num((counts || {})[p[0]])))) : null;
    const own = tabsFor(), more = moreCount(counts);
    const bar = el('nav', { class: 'tab-bar', 'aria-label': 'Schnellleiste' }, own.map(a => el('a', { href: a[2][0][0], 'data-area': a[0], ...on(a[0] === (area || [])[0]) }, icon(a[1]), el('span', { class: 'lbl' }, a[0]), num(sumOf(a[2], counts)))),
      el('button', { class: 'tab-more' + (own.some(a => a[0] === (area || [])[0]) ? '' : ' active'), 'aria-label': 'Mehr, Menü öffnen', 'aria-expanded': String(menuOpen), onclick: () => setMenu(!menuOpen) }, icon('more'), el('span', { class: 'lbl' }, 'Mehr'), more ? badge(more) : null));
    const scrolled = document.querySelector('nav.side')?.scrollTop ?? 0; // das Cockpit lädt sich selbst neu, auch bei offenem „Mehr“
    $app.replaceChildren(el('div', { class: 'shell' + (start ? ' is-start' : '') }, side, el('main', {}, head, start && phone.matches ? null : top, sub, list), bar));
    side.scrollTop = scrolled;
    document.documentElement.classList.toggle('menu-open', menuOpen);
    labelTables($app); showOn($app); onScroll();
    const chosen = $app.querySelector('.sub .active'); if (chosen) chosen.parentNode.scrollLeft = chosen.offsetLeft - (chosen.parentNode.clientWidth - chosen.offsetWidth) / 2;
  }
  /** Tabellen werden auf dem Handy zu Listen: jede Zelle kennt dafür ihre Spaltenüberschrift */
  function labelTables(root) {
    root.querySelectorAll('table:not([data-ready])').forEach(t => {
      const heads = [...t.querySelectorAll('thead th')].map(h => h.textContent.trim());
      t.dataset.ready = heads.length > 2 ? 'list' : 'plain';
      if (heads.length <= 2) return;
      // display:block nimmt der Tabelle ihre Bedeutung für Screenreader, deshalb ausdrücklich gesetzt
      t.setAttribute('role', 'table'); t.querySelectorAll('thead,tbody').forEach(x => x.setAttribute('role', 'rowgroup')); t.querySelectorAll('tr').forEach(x => x.setAttribute('role', 'row')); t.querySelectorAll('th').forEach(x => x.setAttribute('role', 'columnheader'));
      t.querySelectorAll('tbody tr').forEach(r => [...r.children].forEach((c, i) => { c.setAttribute('role', 'cell'); if (heads[i]) { c.dataset.label = heads[i]; if (heads[i].length > 16) c.classList.add('long'); } if (!c.textContent.trim() && !c.children.length) c.classList.add('none'); }));
    });
  }
  /** Gewählten Reiter in einer langen Reihe ins Bild holen */
  const showOn = root => { if (phone.matches) root.querySelectorAll('.tabs').forEach(t => { const on = t.querySelector('.on'); if (on && t.scrollWidth > t.clientWidth) t.scrollLeft = on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2; }); };
  /** Kleiner Titel in der Kopfzeile, sobald die große Überschrift weggescrollt ist */
  function onScroll() {
    if (!phone.matches) return;
    const h = document.querySelector('main h1'), bar = document.querySelector('.top-bar');
    if (h && bar) bar.classList.toggle('scrolled', h.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { setMenu(false); document.querySelector('.tab-more')?.focus(); } });
  let lastCounts = null;
  /** Zahlen an den Menüpunkten aus der Übersicht */
  const countsFrom = o => ({ '#/tickets': o.tickets.open, '#/chats': o.chats.unanswered, '#/verify': o.drivers.pending + o.identity.pending + o.selfies.pending + (o.trade ? o.trade.pending : 0), ...(o.payouts ? { '#/payouts': o.payouts.requested } : {}),
    ...(o.market ? { '#/market': o.market.review + o.market.reports + (o.market.disputes || 0), '#/market/users': o.market.userReports || 0, '#/market/orders': o.market.orderReports || 0, '#/market/groups': o.market.groups || 0, '#/market/business': o.market.businesses || 0 } : {}) });
  /** Menü-Zahlen im Hintergrund aktualisieren (bei jedem Seitenwechsel und jede Minute) – ohne die Seite neu zu zeichnen */
  async function refreshCounts() {
    if (!token || !me || !can('tickets.read')) return;
    try { lastCounts = countsFrom(await api('GET', '/staff/overview')); } catch { return; }
    const areas = areasFor();
    document.querySelectorAll('nav.side a[href], .tab-bar a[href], .sub a[href], .tab-more, .bell').forEach(a => {
      const n = a.classList.contains('tab-more') ? moreCount(lastCounts) : a.classList.contains('bell') ? allCount(lastCounts) : a.dataset.area ? sumOf((areas.find(x => x[0] === a.dataset.area) || [, , []])[2], lastCounts) : lastCounts[a.getAttribute('href')];
      let b = a.querySelector('.badge-n');
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = el('span', { class: 'badge-n' }); a.append(b); }
      b.textContent = n;
    });
  }
  setInterval(refreshCounts, 60_000);

  /* ---------- Ansichten ---------- */
  /** Ein- und Ausschalter; die Beschriftung sagt, was beim Tippen passiert */
  const toggle = (on, label, onclick) => el('button', { class: 'switch' + (on ? ' on' : ''), 'aria-label': label, title: label, onclick }, el('i'));
  const flip = s => { if (!confirm(`„${s.label}“ ${s.on ? 'ausschalten' : 'einschalten'}?\n\n${s.on ? s.offText : s.onText}`)) return; act(() => api('POST', `/staff/switches/${s.key}`, { on: !s.on }), `${s.label}: ${s.on ? 'ausgeschaltet' : 'eingeschaltet'}`); };
  const views = {
    // Start: Cockpit, ohne Statistik-Recht die kurze Übersicht
    ''() { return can('stats.read') ? views.cockpit() : views.zahlen(); },
    async zahlen() {
      const o = await api('GET', '/staff/overview');
      lastCounts = countsFrom(o);
      const tile = (n, l, href, warn) => el('a', { class: 'tile' + (warn && n ? ' warn' : ''), href }, el('div', { class: 'n' }, n), el('div', { class: 'l' }, l));
      return [el('h1', {}, can('stats.read') ? 'Alle Zahlen' : `Hallo ${me.name.split(' ')[0]}`),
        el('h3', {}, 'Support'),
        el('div', { class: 'grid' }, tile(o.tickets.open, 'Offene Tickets', '#/tickets'), tile(o.tickets.new, 'Neu, noch nicht angesehen', '#/tickets', true), tile(o.tickets.answered, 'Kunde hat geantwortet', '#/tickets', true),
          tile(o.tickets.urgent, 'Hoch / dringend', '#/tickets', true), tile(o.tickets.unassigned, 'Ohne Bearbeiter', '#/tickets'), tile(o.tickets.mine, 'Mir zugewiesen', '#/tickets'), tile(o.chats.unanswered, 'Chats warten auf Antwort', '#/chats', true)),
        el('h3', {}, 'Betrieb'),
        el('div', { class: 'grid' }, tile(o.drivers.pending, 'Kuriere warten auf Prüfung', '#/verify', true), tile(o.selfies.pending, 'Selfies in Prüfung', '#/verify', true), tile(o.identity.pending, 'Identitäten zu prüfen', '#/verify', true), tile(o.companies.pending, 'Unternehmen warten auf Prüfung', '#/verify', true), tile(o.drivers.suspended, 'Gesperrte Kuriere', '#/verify'),
          tile(o.drivers.online, 'Kuriere online', '#/couriers/online'), tile(o.orders.open, 'Offene Anfragen', '#/orders'), tile(o.orders.active, 'Laufende Fahrten', '#/orders'), tile(o.orders.deliveredToday, 'Zugestellt (24 h)', '#/orders'),
          o.payouts ? tile(o.payouts.requested, 'Auszahlungen beantragt', '#/payouts', true) : null),
        o.market ? el('h3', {}, 'Marktplatz') : null,
        o.market ? el('div', { class: 'grid' }, tile(o.market.review, 'Inserate in Prüfung', '#/market/review', true), tile(o.market.reports, 'Offene Meldungen', '#/market/reported', true), tile(o.market.disputes || 0, 'Streitfälle', '#/market/disputes', true), tile(o.market.userReports || 0, 'Gemeldete Nutzer', '#/market/users', true), tile(o.market.businesses || 0, 'Händler in Prüfung', '#/market/business', true), tile(o.market.groups || 0, 'Gruppen: Meldungen und Anfragen', '#/market/groups', true), tile(o.market.active, 'Aktive Inserate', '#/market/active')) : null,
        el('p', { class: 'muted small' }, `${o.users.customers} Kunden · ${o.users.drivers} Kuriere registriert`)];
    },

    /** Cockpit (Inhaber/Administration) am Computer und auf dem Handy: Kennzahlen, was wartet, Verlauf, Aufträge, Community, Schalter, Gebiete. Lädt alle 30 s neu */
    async cockpit() {
      const days = views.cockpit.days || 30, sys = can('system.manage'), none = () => null;
      const [c, a, orders, switches] = await Promise.all([api('GET', '/staff/cockpit'), api('GET', '/staff/activity?days=' + days), can('orders.read') ? api('GET', '/staff/orders?status=all').catch(none) : null, sys ? api('GET', '/staff/switches').catch(none) : null, can('tickets.read') ? api('GET', '/staff/overview').then(o => { lastCounts = countsFrom(o); }).catch(none) : null]);
      clearTimeout(views.cockpit.timer);
      const again = () => { views.cockpit.timer = setTimeout(() => {
        if (here() !== '#/cockpit' || document.hidden) return;
        // nicht neu zeichnen, während jemand sucht oder die offenen Punkte liest
        if (document.querySelector('.panel:not([hidden])') || document.activeElement?.closest('.search')) again(); else render();
      }, 30_000); };
      again();
      const ago = ts => { const m = Math.round((c.at - ts) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : fmt(ts); };
      const de = v => v == null ? '–' : String(v).replace('.', ',');
      const card = (cls, ic, color, title, more, ...kids) => el('section', { class: 'card glass ' + cls }, el('div', { class: 'card-h' }, solid(ic, color), el('h2', {}, title), more ? (Array.isArray(more) ? el('a', { href: more[0], class: 'all' }, more[1], icon('right')) : more) : null), kids);
      const delta = v => v ? el('span', { class: 'delta' + (v < 0 ? ' down' : ''), title: 'Veränderung in 7 Tagen' }, `${v > 0 ? '↗ +' : '↘ −'}${de(Math.abs(v))}`) : null;
      const key = (ic, color, v, label, d, href) => el('a', { class: 'glass key', href }, solid(ic, color), el('span', { class: 'n' }, v), el('span', { class: 'l' }, label), delta(d));
      const quick = (ic, color, title, text, href, n) => el('a', { class: 'glass-in quick-t', href }, solid(ic, color), el('strong', {}, title), el('span', { class: 'small muted' }, text), n ? badge(n) : null);
      const kpi = (label, todayV, weekV) => el('div', { class: 'kpi' }, el('div', { class: 'l' }, label), el('div', { class: 'n' }, todayV), el('div', { class: 'w' }, `7 Tage: ${weekV}`));
      const T = c.today, W = c.week, L = c.live, counts = lastCounts || {}, G = a.community;
      const RANK = { confirmed: 0, at_pickup: 0, in_transit: 0, at_dropoff: 0, open: 1 }, COLOR = { open: 'blue', delivered: 'green', confirmed: 'orange', at_pickup: 'orange', in_transit: 'orange', at_dropoff: 'orange' };
      const recent = (orders || []).slice().sort((x, y) => (RANK[x.status] ?? 2) - (RANK[y.status] ?? 2) || y.createdAt - x.createdAt).slice(0, 4);
      const feed = e => el('a', { class: 'feed', href: e.href }, el('span', { class: 'ico', 'aria-hidden': 'true' }, e.icon), el('span', { class: 'txt' }, e.text), el('span', { class: 'muted small' }, ago(e.at)));
      const range = el('select', { 'aria-label': 'Zeitraum', class: 'range', onchange: e => { views.cockpit.days = Number(e.target.value); render(); } }, [7, 30, 90].map(d => el('option', { value: d, selected: d === days }, `Letzte ${d} Tage`)));
      return [
        el('div', { class: 'hello' },
          el('div', {}, el('h1', { 'data-title': 'Cockpit' }, `Hallo ${me.name.split(' ')[0]} 👋`), el('p', {}, 'Schön, dass du wieder da bist!')),
          el('div', { class: 'glass clock' }, icon('cal'), el('div', {}, el('div', { class: 'clock-d' }, clockDay()), el('div', { class: 'clock-t' }, clockTime())))),
        el('div', { class: 'keys' },
          key('box', 'blue', a.activeOrders.n, 'Aktive Aufträge', 0, '#/orders'), key('people', 'blue', a.people.n, 'Mitglieder', a.people.week, '#/users'),
          key('star', 'gold', de(a.rating.avg), a.rating.n === 1 ? '1 Bewertung' : `${a.rating.n} Bewertungen`, a.rating.avg != null && a.rating.before != null ? Math.round((a.rating.avg - a.rating.before) * 10) / 10 : 0, '#/reviews'), key('truck', 'blue', a.delivered.n, 'Transporte zugestellt', a.delivered.week, '#/orders')),
        el('div', { class: 'board' },
          card('s-todo', 'bolt', 'gold', 'Wartet auf dich', null,
            c.todo.length ? c.todo.map(x => el('a', { class: 'todo', href: x.href }, el('span', {}, x.label), x.hint ? el('span', { class: 'muted small' }, 'empfohlen') : badge(x.n))) : el('p', { class: 'muted' }, 'Alles erledigt. 🎉')),
          card('s-chart', 'bars', 'blue', 'Aktivität', range, lineChart(a.series, [['orders', 'Neue Aufträge', 'c1'], ['community', 'Beiträge in der Community', 'c2']])),
          card('s-quick', 'bolt', 'gold', 'Schnellaktionen', null, el('div', { class: 'quick-g' }, [
            can('drivers.read') ? quick('shield', 'blue', 'Prüfungen', 'Personen freigeben', '#/verify', counts['#/verify']) : null, can('chats.read') ? quick('chat', 'blue', 'Chats', 'Kunden helfen', '#/chats', counts['#/chats']) : null,
            can('market.read') ? quick('bag', 'blue', 'Marktplatz', 'Inserate prüfen', '#/market/review', counts['#/market']) : null, quick('mic', 'gold', 'Jarvis', 'Fragen und steuern', 'jarvis.html')])),
          orders ? card('s-orders', 'box', 'blue', 'Aktuelle Aufträge', ['#/orders', 'Alle anzeigen'], recent.length ? recent.map(o => el('a', { class: 'line', href: '#/orders/' + o.id }, el('span', { class: 'glass-in thumb' }, solid('box', 'blue')),
            el('span', { class: 'txt' }, el('strong', {}, o.title), el('span', { class: 'small muted' }, `${o.from} → ${o.to}`)), pill(o.statusLabel, COLOR[o.status]), el('span', { class: 'price' }, o.priceCents == null ? '' : euro(o.priceCents)), icon('right'))) : el('p', { class: 'muted' }, 'Noch keine Aufträge.')) : null,
          card('s-live', 'clock', 'blue', 'Gerade jetzt', null, el('div', { class: 'four' }, [[L.driversOnline, 'Kuriere online', '#/couriers/online'], [L.openRequests, 'Offene Anfragen', '#/orders'], [L.activeRides, 'Unterwegs', '#/orders'], [L.ridesToday, 'Fahrten heute', '#/orders']].map(([n, l, h]) => el('a', { class: 'glass-in num', href: h }, el('span', { class: 'n' }, n), el('span', { class: 'l' }, l))))),
          card('s-map', 'pin', 'blue', 'Servicegebiete', ['#/areas', 'Neue Stadt'],
            el('div', { class: 'map' }, el('span', { class: 'map-pin' }, 'Darmstadt'), el('span', { class: 'map-src' }, '© OpenStreetMap-Mitwirkende')),
            c.areas.map(x => el('div', { class: 'set' }, el('div', {}, el('strong', {}, x.name), el('div', { class: 'muted small' }, `${x.active ? 'aktiv' : 'pausiert'} · ${x.zipCount} PLZ`)),
              sys ? toggle(x.active, `${x.name} ${x.active ? 'pausieren' : 'freischalten'}`, () => {
                if (!confirm(x.active ? `„${x.name}“ pausieren? Keine neuen Aufträge und Inserate mehr, Laufendes bleibt.` : `„${x.name}“ freischalten?`)) return;
                act(() => api('POST', `/staff/service-areas/${x.id}/active`, { active: !x.active }), x.active ? 'Gebiet pausiert' : 'Gebiet freigeschaltet');
              }) : null))),
          switches ? card('s-switch', 'toggle', 'blue', 'Ein und aus', ['#/switches', 'Erklärung'], switches.map(x => el('div', { class: 'set' }, el('div', {}, el('strong', {}, x.label), el('div', { class: 'muted small' }, x.locked ? 'auf dem Server fest aus' : x.on ? 'eingeschaltet' : 'ausgeschaltet')),
            x.locked ? null : toggle(x.on, `${x.label} ${x.on ? 'ausschalten' : 'einschalten'}`, () => flip(x))))) : null,
          card('s-com', 'people', 'blue', 'Community', can('market.read') ? ['#/market/groups', 'Alle anzeigen'] : null,
            el('div', { class: 'three' }, [[G.members, 'in Gruppen'], [G.groups, 'Gruppen'], [G.postsWeek, 'Beiträge, 7 Tage']].map(([n, l]) => el('div', { class: 'glass-in num' }, el('span', { class: 'n' }, n), el('span', { class: 'l' }, l)))),
            G.on ? null : el('p', { class: 'small muted' }, 'Die Community ist gerade ausgeschaltet.'),
            G.latest ? el('div', { class: 'glass-in latest' }, solid('chat', 'blue'), el('div', {}, el('strong', {}, 'Neuester Beitrag'), el('div', { class: 'small' }, G.latest.text), el('div', { class: 'small muted' }, `${G.latest.group} · ${ago(G.latest.at)}`))) : el('p', { class: 'small muted' }, 'Noch keine Beiträge.')),
          card('s-today', 'euro', 'gold', 'Heute', can('payouts.manage') ? ['#/stats', 'Statistik'] : null,
            el('div', { class: 'kpis' }, kpi('Einnahmen BringMove', euro(T.earningsCents), euro(W.earningsCents)), kpi('Vermittelter Umsatz', euro(T.gmvCents), euro(W.gmvCents)),
              kpi('Anfragen', T.requests, W.requests), kpi('Zugestellt', T.delivered, W.delivered), kpi('Neue Kunden', T.newCustomers, W.newCustomers), kpi('Neue Kuriere', T.newDrivers, W.newDrivers),
              kpi('Kaufanfragen Marktplatz', T.purchases, W.purchases), kpi('Neue Inserate', T.newItems, W.newItems)),
            el('details', {}, el('summary', { class: 'small' }, 'Woraus bestehen die Einnahmen?'), el('p', { class: 'muted small' }, `Einnahmen = Provision + Servicegebühren zugestellter Aufträge, Marktplatz-Gebühren und Werbung${c.direct ? '. Zurzeit zahlen Kunden direkt an Kuriere, Einnahmen kommen nur aus Laden-Abos' : ' (noch Testzahlungen), dazu bezahlte Laden-Abos'}. Gesamt: ${c.totals.customers} Kunden · ${c.totals.drivers} geprüfte Kuriere · ${c.totals.waitlist} auf der Warteliste.`))),
          card('s-feed', 'list', 'blue', 'Was gerade passiert', null,
            c.feed.length ? [c.feed.slice(0, 6).map(feed), c.feed.length > 6 ? el('details', {}, el('summary', { class: 'small' }, 'Mehr anzeigen'), c.feed.slice(6).map(feed)) : null] : el('p', { class: 'muted' }, 'Noch nichts passiert.'))),
        el('p', { class: 'muted small foot' }, `Stand ${clockTime(c.at)}, aktualisiert sich alle 30 Sekunden. Pfeile zeigen, was in den letzten 7 Tagen dazugekommen ist.`)];
    },

    /** Bereiche ein- und ausschalten, nur Inhaber (switches.ts) */
    async switches() {
      if (!can('system.manage')) return [el('h1', {}, 'Schalter'), el('div', { class: 'card' }, 'Bereiche schaltet nur der Inhaber ein und aus.')];
      const items = await api('GET', '/staff/switches');
      return [el('h1', {}, 'Schalter'), el('p', { class: 'muted' }, 'Hier schaltest du ganze Bereiche ein oder aus. Es wirkt sofort und löscht nichts.'),
        items.map(s => el('div', { class: 'card' },
          el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0 0 4px' }, s.label), s.on ? pill('eingeschaltet', 'green') : pill('ausgeschaltet', 'orange')),
            s.locked ? null : toggle(s.on, `${s.label} ${s.on ? 'ausschalten' : 'einschalten'}`, () => flip(s))),
          el('p', {}, s.text),
          el('p', { class: 'muted small' }, s.locked ? 'Auf dem Server fest ausgeschaltet, hier nicht änderbar.' : s.changedAt ? `Zuletzt geändert: ${fmt(s.changedAt)}, ${s.changedBy}` : `Noch nie hier geändert. Es gilt der Wert vom Server: ${s.server ? 'ein' : 'aus'}.`))),
        el('p', { class: 'muted small' }, 'Wer die App gerade offen hat, sieht die Änderung nach dem Neuladen, spätestens nach einer Stunde.')];
    },

    /** Servicegebiete in ganz Deutschland: neue Orte freischalten, Nachfrage außerhalb sehen (serviceareas.ts) */
    async areas() {
      const [areas, dem] = await Promise.all([api('GET', '/staff/service-areas'), api('GET', '/staff/demand')]);
      const sys = can('system.manage');
      const f = views.areas.f || (views.areas.f = { mode: 'town' });
      const preview = el('div', { class: 'small', 'aria-live': 'polite' });
      const nameIn = el('input', { id: 'area-name', placeholder: 'z. B. Frankfurt am Main', maxlength: 80, value: f.name || '' });
      const townIn = el('input', { id: 'area-town', type: 'search', list: 'area-towns', autocomplete: 'off', placeholder: 'Ort eingeben, z. B. Frankfurt', value: f.town || '' });
      const towns = el('datalist', { id: 'area-towns' });
      const zipIn = el('input', { id: 'area-zip', inputmode: 'numeric', maxlength: 5, placeholder: 'PLZ', value: f.zip || '' });
      const radIn = el('select', { id: 'area-radius' }, [5, 10, 15, 20, 30, 40, 50].map(r => el('option', { value: r, selected: Number(f.radius || 10) === r ? true : null }, `${r} km`)));
      let found = [];
      townIn.addEventListener('input', async () => {
        const q = townIn.value.trim(); if (q.length < 2) return;
        try { found = await api('GET', '/staff/places?q=' + encodeURIComponent(q)); } catch { return; }
        towns.replaceChildren(...found.map(t => el('option', { value: `${t.name} (${t.stateName})` })));
      });
      const body = () => {
        if (f.mode === 'zip') return { zip: zipIn.value.trim(), radiusKm: Number(radIn.value), name: nameIn.value.trim() || undefined };
        const v = townIn.value.trim(), m = v.match(/^(.*) \((.*)\)$/);
        const t = m ? found.find(x => x.name === m[1] && x.stateName === m[2]) : null;
        return { town: m ? m[1] : v, state: t ? t.state : undefined, name: nameIn.value.trim() || undefined };
      };
      const remember = () => Object.assign(f, { name: nameIn.value, town: townIn.value, zip: zipIn.value, radius: radIn.value });
      const doPreview = async () => {
        remember();
        try {
          const p = await api('POST', '/staff/service-areas/preview', body());
          preview.replaceChildren(el('strong', {}, `${p.name}: ${p.zipCount} PLZ`), p.alreadyActive ? ` (davon ${p.alreadyActive} schon aktiv)` : '', el('div', { class: 'muted' }, p.sample.map(x => `${x.zip} ${x.name}`).join(', ') + (p.zipCount > p.sample.length ? ' …' : '')));
        } catch (e) { preview.replaceChildren(el('span', { class: 'error' }, e.message)); }
      };
      const modeBtn = (m, label) => el('button', { class: f.mode === m ? 'on' : null, 'aria-pressed': String(f.mode === m), onclick: () => { remember(); f.mode = m; render(); } }, label);
      const n = x => x || el('span', { class: 'muted' }, '0');
      const demandTable = (rows, emptyText) => rows.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Ort', 'Warteliste Kunden', 'Warteliste Kuriere/Firmen', 'Warteliste Markt', 'Kuriere mit Standort', 'PLZ-Abfragen (90 Tage)', ''].map(h => el('th', {}, h)))),
        el('tbody', {}, rows.slice(0, 40).map(r => el('tr', {}, el('td', {}, el('strong', {}, r.town), el('div', { class: 'muted small' }, `${r.state} · ${r.zips.slice(0, 4).join(', ')}${r.zips.length > 4 ? ' …' : ''}`), r.paused ? pill('pausiert', 'orange') : null),
          el('td', {}, n(r.waitCustomers)), el('td', {}, n(r.waitDrivers + r.waitCompanies)), el('td', {}, n((r.waitMarket || 0) + (r.waitShops || 0))), el('td', {}, n(r.drivers)), el('td', {}, n(r.lookups)),
          el('td', {}, !r.serviced && sys ? el('button', { class: 'secondary', onclick: () => { remember(); Object.assign(f, { mode: 'town', town: r.town, name: r.town }); render(); setTimeout(() => document.getElementById('area-town')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); } }, 'Als Gebiet vormerken') : null)))))) : empty(emptyText);
      return [el('h1', {}, 'Gebiete & Nachfrage'),
        el('p', { class: 'muted' }, 'BringMove kennt alle deutschen PLZ. Aufträge und Inserate sind nur in aktiven Gebieten möglich – neue Städte schaltest du hier frei.'),
        el('div', { class: 'card' }, el('h2', {}, 'Wo warten Leute auf BringMove?'),
          el('p', { class: 'muted small' }, 'Warteliste der Website, Kuriere mit Standort außerhalb und PLZ, die in der App eingegeben wurden. Kuriere zählen doppelt – ohne Kuriere kein Start.'),
          demandTable(dem.outside, 'Noch keine Nachfrage außerhalb der Gebiete.')),
        el('div', { class: 'card' }, el('h2', {}, 'Servicegebiete'),
          areas.map(a => el('div', { class: 'row between', style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
            el('div', {}, el('strong', {}, a.name), ' ', a.active ? pill('aktiv', 'green') : pill('pausiert', 'orange'), el('div', { class: 'muted small' }, `${a.zipCount} PLZ · ${a.districts.slice(0, 6).map(d => d.name).filter((x, i, l) => l.indexOf(x) === i).join(', ')}${a.zipCount > 6 ? ' …' : ''}`)),
            sys ? el('div', { class: 'row' }, el('button', { class: a.active ? 'danger' : null, 'aria-label': `${a.name} ${a.active ? 'pausieren' : 'freischalten'}`, onclick: () => {
              if (a.active && !confirm(`„${a.name}“ pausieren? Dort sind dann keine neuen Aufträge und Inserate möglich. Laufendes bleibt unberührt.`)) return;
              if (!a.active && !confirm(`„${a.name}“ freischalten? Ab sofort können Kunden dort buchen und inserieren.`)) return;
              act(() => api('POST', `/staff/service-areas/${a.id}/active`, { active: !a.active }), a.active ? 'Gebiet pausiert' : 'Gebiet freigeschaltet');
            } }, a.active ? 'Pausieren' : 'Freischalten'),
              !a.active ? el('button', { class: 'secondary', 'aria-label': `${a.name} löschen`, onclick: () => { if (confirm(`„${a.name}“ löschen?`)) act(() => api('DELETE', `/staff/service-areas/${a.id}`), 'Gebiet gelöscht'); } }, 'Löschen') : null) : null))),
        sys ? el('div', { class: 'card' }, el('h2', {}, 'Neues Gebiet anlegen'),
          el('div', { class: 'tabs' }, modeBtn('town', 'Ganzer Ort'), modeBtn('zip', 'Umkreis um PLZ')),
          f.mode === 'town' ? [el('label', { for: 'area-town' }, 'Ort'), townIn, towns]
            : el('div', { class: 'row' }, el('div', {}, el('label', { for: 'area-zip' }, 'PLZ (Mittelpunkt)'), zipIn), el('div', {}, el('label', { for: 'area-radius' }, 'Umkreis'), radIn)),
          el('label', { for: 'area-name' }, 'Name (optional)'), nameIn,
          el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'secondary', onclick: doPreview }, 'Vorschau'),
            el('button', { onclick: () => { remember(); act(async () => { await api('POST', '/staff/service-areas', body()); views.areas.f = { mode: f.mode }; }, 'Gebiet angelegt – noch pausiert'); } }, 'Anlegen')),
          preview,
          el('p', { class: 'muted small' }, 'Neue Gebiete starten pausiert. Erst mit „Freischalten“ können Kunden dort buchen. Vorher Kuriere vor Ort gewinnen (Tabelle oben).'))
          : el('p', { class: 'muted small' }, 'Gebiete anlegen und freischalten kann nur der Inhaber.'),
        dem.inside.length ? el('div', { class: 'card' }, el('h2', {}, 'In aktiven Gebieten'), demandTable(dem.inside, '')) : null,
        el('p', { class: 'muted small' }, 'PLZ-Daten: GeoNames (CC BY 4.0), PLZ-Liste © OpenStreetMap-Mitwirkende (ODbL).')];
    },

    async tickets(cid) {
      if (cid) return ticketDetail(cid);
      const f = Object.assign({ status: 'open', assignee: '' }, views.tickets.f);
      const qs = new URLSearchParams({ status: f.status, ...(f.assignee ? { assignee: f.assignee } : {}), ...(f.q ? { q: f.q } : {}) });
      const list = await api('GET', '/staff/tickets?' + qs);
      const tab = (key, val, label) => el('button', { class: f[key] === val ? 'on' : null, 'aria-pressed': String(f[key] === val), onclick: () => { views.tickets.f = { ...f, [key]: val }; render(); } }, label);
      const search = el('input', { type: 'search', placeholder: 'Fallnummer oder Stichwort …', value: f.q || '', 'aria-label': 'Tickets durchsuchen', onchange: e => { views.tickets.f = { ...f, q: e.target.value }; render(); } });
      return [el('h1', {}, 'Tickets'),
        el('div', { class: 'tabs-pair' }, el('div', { class: 'tabs' }, tab('status', 'open', 'Offen'), tab('status', 'closed', 'Abgeschlossen'), tab('status', 'all', 'Alle')),
          el('div', { class: 'tabs' }, tab('assignee', '', 'Alle Bearbeiter'), me.id ? tab('assignee', 'me', 'Mir zugewiesen') : null, tab('assignee', 'none', 'Ohne Bearbeiter'))),
        el('div', { style: 'margin-bottom:12px;max-width:360px' }, search),
        list.length ? el('div', { class: 'table-wrap' }, el('table', { class: 't-tickets' }, el('thead', {}, el('tr', {}, ['Fall', 'Anliegen', 'Von', 'Status', 'Priorität', 'Bearbeiter', 'Aktualisiert'].map(h => el('th', { class: ['Bearbeiter', 'Aktualisiert'].includes(h) ? 'hide-sm' : null }, h)))),
          el('tbody', {}, list.map(t => el('tr', { class: 'click', tabindex: 0, onclick: () => { location.hash = '#/tickets/' + t.id; }, onkeydown: e => { if (e.key === 'Enter') location.hash = '#/tickets/' + t.id; } },
            el('td', { class: 'mono' }, t.id), el('td', {}, el('strong', {}, t.type), t.category ? el('span', { class: 'muted small' }, ` · ${wort(t.category)}`) : null, el('div', { class: 'muted small' }, t.preview)), el('td', {}, t.user.name, el('div', { class: 'muted small' }, ROLE[t.user.role] || '')),
            el('td', {}, pill(t.status, STEP_COLOR[t.step])), el('td', {}, pill(...PRIO[t.priority])), el('td', { class: 'hide-sm' }, t.assignee ? t.assignee.name : el('span', { class: 'muted' }, '–')), el('td', { class: 'hide-sm small' }, fmt(t.updatedAt)))))))
          : empty('Keine Tickets in dieser Ansicht. 🎉')];
    },

    async chats(uid) {
      // Übergabe vom Support-Assistenten (supportbot.ts): Thema + Dringlichkeit, verschwindet mit der ersten Antwort
      const hoPill = h => pill(`${h.priority === 'urgent' ? 'Dringend' : h.priority === 'high' ? 'Wichtig' : 'Vom Assistenten'}: ${h.topicLabel}`, h.priority === 'urgent' ? 'red' : h.priority === 'high' ? 'orange' : 'blue');
      const list = await api('GET', '/staff/chats');
      const side = el('div', { class: 'card chat-list' + (uid ? ' only-wide' : '') }, el('h2', {}, 'Unterhaltungen'), list.length ? list.map(c => el('a', { href: '#/chats/' + c.userId, style: 'display:block;padding:8px 0;border-bottom:1px solid var(--line);color:inherit' },
        el('div', { class: 'row between' }, el('strong', {}, c.name), c.waiting ? pill('wartet', c.unread ? 'red' : 'orange') : c.byBot ? pill('vom Assistenten beantwortet') : pill('beantwortet', 'green')),
        c.handover ? el('div', { style: 'margin:3px 0' }, hoPill(c.handover)) : null, c.businessShop ? el('div', { style: 'margin:3px 0' }, pill('Laden mit Business', 'blue')) : null,
        el('div', { class: 'muted small' }, `${ROLE[c.role] || ''} · ${fmt(c.last.at)}`), el('div', { class: 'small' }, (c.last.fromUser ? '' : 'Du: ') + c.last.body))) : empty('Noch keine Nachrichten.'));
      if (!uid) return [el('h1', {}, 'Support-Chat'), el('div', { class: 'cols' }, side, el('div', { class: 'card muted only-wide' }, 'Wähle links eine Unterhaltung.'))];
      const t = await api('GET', '/staff/chats/' + encodeURIComponent(uid));
      const box = el('div', { class: 'chat' }, t.messages.map(m => el('div', { class: 'msg ' + (m.fromUser ? 'user' : 'support') }, m.body, el('span', { class: 't' }, (m.bot ? 'Assistent · ' : '') + fmt(m.at)))));
      const input = el('textarea', { placeholder: 'Antwort an ' + t.user.name, 'aria-label': 'Antwort', maxlength: 1000 });
      const picker = can('chats.write') ? await snippetPicker(input, t.user.name.split(' ')[0]) : null;
      const view = [el('h1', {}, 'Support-Chat'), el('div', { class: 'cols' },
        el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h2', {}, t.user.name), can('users.read') ? el('a', { href: '#/users/' + uid }, 'Profil öffnen') : null),
          t.handover ? el('p', { class: 'small' }, hoPill(t.handover), ' Vom Support-Assistenten übergeben · ', fmt(t.handover.at), t.handover.orderId ? [' · ', el('a', { href: '#/orders/' + t.handover.orderId }, 'Auftrag ' + t.handover.orderId)] : null) : null, box,
          can('chats.write') ? el('form', { style: 'margin-top:12px', onsubmit: e => { e.preventDefault(); if (input.value.trim()) act(() => api('POST', '/staff/chats/' + encodeURIComponent(uid), { body: input.value.trim() }), 'Nachricht gesendet'); } },
            picker ? el('div', { style: 'margin-bottom:8px' }, picker) : null,
            input, el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { type: 'submit' }, 'Senden'), el('span', { class: 'muted small' }, 'Der Nutzer bekommt eine Benachrichtigung.'))) : null),
        side)];
      setTimeout(() => { box.scrollTop = box.scrollHeight; });
      return view;
    },

    async verify() {
      const v = await api('GET', '/staff/verifications');
      const V = { pending: ['wartet', 'orange'], suspended: ['gesperrt', 'red'], rejected: ['abgelehnt', ''] };
      const driverAct = (d, action, body, ok) => act(() => api('POST', `/staff/drivers/${d.id}/${action}`, body), ok);
      // Offenes zuerst: Sonst steht die eine offene Prüfung unter lauter leeren Kästen
      const parts = [
        [v.selfies.length, v.selfies.length, n => el('div', { class: 'card' }, el('h2', {}, 'Selfie in Prüfung', n),
          el('p', { class: 'muted small' }, 'Neues Live-Selfie mit dem Ausweisfoto vergleichen. Erst nach der Bestätigung kann der Kurier wieder online gehen.'),
          v.selfies.length ? v.selfies.map(x => el('div', { class: 'selfie-item' },
            el('div', { class: 'row between' }, el('div', {}, el('a', { href: '#/users/' + x.id }, x.company || x.name), x.company ? el('span', { class: 'small muted' }, ' · ' + x.name) : null,
              el('div', { class: 'muted small' }, `eingereicht ${fmt(x.submittedAt)}${x.lastOkAt ? ` · zuletzt bestätigt ${fmt(x.lastOkAt)}` : ''}`)),
              can('drivers.verify') ? el('div', { class: 'row' }, el('button', { onclick: () => driverAct(x, 'selfie-ok', {}, 'Selfie bestätigt') }, 'Bestätigen'),
                el('button', { class: 'danger', onclick: () => { const r = prompt('Warum passt das Selfie nicht? (sieht der Kurier)'); if (r) driverAct(x, 'selfie-reject', { reason: r }, 'Selfie abgelehnt'); } }, 'Ablehnen')) : el('span', { class: 'muted small' }, 'nur Administration')),
            can('documents.read') ? selfieCompare(x.id) : null)) : empty('Keine Selfies in Prüfung.'))],
        [v.private.requests.length, v.private.limits.length, n => el('div', { class: 'card', id: 'private' }, el('h2', {}, 'Private Kuriere', n),
          el('p', { class: 'muted small' }, 'Ohne Gewerbe gehen höchstens 250 € im Kalenderjahr. Danach sperrt die App neue Aufträge von selbst. Die Zahl der Fahrten ist nur ein Hinweis, sie sperrt nicht.'),
          v.private.requests.map(x => el('div', { class: 'row between', style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
            el('div', {}, el('a', { href: '#/users/' + x.id }, x.name), ' ', pill('Gewerbenachweis prüfen', 'orange'), el('div', { class: 'muted small' }, `hochgeladen ${fmt(x.at)} · Nachweis im Profil ansehen`)),
            can('drivers.verify') ? el('div', { class: 'row' }, el('button', { onclick: () => driverAct(x, 'trade-ok', {}, 'Gewerbe bestätigt') }, 'Bestätigen'),
              el('button', { class: 'danger', onclick: () => { const r = prompt('Was passt am Nachweis nicht? (sieht der Kurier)'); if (r) driverAct(x, 'trade-reject', { reason: r }, 'Nachweis abgelehnt'); } }, 'Ablehnen')) : el('span', { class: 'muted small' }, 'nur Administration'))),
          v.private.limits.map(x => el('div', { class: 'row between', style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
            el('div', {}, el('a', { href: '#/users/' + x.id }, x.name), el('div', { class: 'muted small' }, privateLine(x))), pill(...privatePill(x)))),
          !v.private.requests.length && !v.private.limits.length ? empty('Niemand nahe an der Grenze, keine Nachweise zu prüfen.') : null)],
        [v.drivers.filter(d => d.verification === 'pending').length, v.drivers.length, n => el('div', { class: 'card' }, el('h2', {}, 'Kurierprüfung', n), v.drivers.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Kurier', 'Fahrzeug', 'Identität', 'Status', ''].map(h => el('th', {}, h)))),
          el('tbody', {}, v.drivers.map(d => el('tr', {}, el('td', {}, el('a', { href: '#/users/' + d.id }, d.company || d.name), d.company ? el('div', {}, pill('Unternehmen', 'blue'), ' ', el('span', { class: 'small' }, d.name)) : null, el('div', { class: 'muted small' }, `seit ${fmt(d.since)}`), duplicateNotes(d.duplicates),
              d.trade ? el('div', {}, d.trade.proofUploaded ? pill('Gewerbe: Nachweis da', 'green') : d.trade.status === 'none' ? pill('Privat ohne Gewerbe (Eigenverantwortung bestätigt)', 'grey') : pill('Gewerbe: Nachweis fehlt', 'orange'), ' ', d.trade.insuranceConfirmed ? el('span', { class: 'muted small' }, 'Versicherung bestätigt') : null) : null),
            el('td', {}, d.vehicle.type || d.modes || '–', el('div', { class: 'muted small' }, [d.modes && d.modes !== 'Auto' ? d.modes : '', d.vehicle.plate, d.vehicle.area].filter(Boolean).join(' · '))), el('td', {}, wordIdent(d.identity)), el('td', {}, pill(...(V[d.verification] || [d.verification]))),
            el('td', {}, can('drivers.verify') ? el('div', { class: 'row' }, el('button', { onclick: () => driverAct(d, 'verify', {}, 'Kurier freigegeben') }, 'Freigeben'),
              d.verification === 'pending' ? el('button', { class: 'danger', onclick: () => { const r = prompt('Grund der Ablehnung (sieht der Kurier):'); if (r) driverAct(d, 'reject', { reason: r }, 'Abgelehnt'); } }, 'Ablehnen') : null) : el('span', { class: 'muted small' }, 'nur Administration'))))))) : empty('Keine Kuriere in Prüfung.'),
          el('p', { class: 'muted small' }, 'Vor der Freigabe die Prüfunterlagen im Profil ansehen (Name klicken): Ausweis, Selfie, Gewerbeanmeldung (auch bei privaten Kurieren), bei Unternehmen Firmendaten. Ohne Gewerbenachweis ist keine Freigabe möglich.'))],
        [v.identities.length, v.identities.length, n => el('div', { class: 'card' }, el('h2', {}, 'Identitätsprüfung', n), v.identities.length ? v.identities.map(u => el('div', { class: 'row between', style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
          el('div', {}, el('a', { href: '#/users/' + u.id }, u.name), el('span', { class: 'muted small' }, ` · ${ROLE[u.role]} · ${u.email}`)),
          can('identity.verify') ? el('div', { class: 'row' }, el('button', { onclick: () => act(() => api('POST', `/staff/users/${u.id}/identity`, { approve: true }), 'Identität bestätigt') }, 'Bestätigen'),
            el('button', { class: 'danger', onclick: () => act(() => api('POST', `/staff/users/${u.id}/identity`, { approve: false }), 'Abgelehnt') }, 'Ablehnen')) : null)) : empty('Keine offenen Identitätsprüfungen.'))],
      ];
      const rank = ([open, any]) => (open ? 0 : any ? 1 : 2);
      return [el('h1', {}, 'Prüfungen'), ...parts.sort((a, b) => rank(a) - rank(b)).map(([open, , card]) => card(open ? el('span', { class: 'badge-n' }, open) : null))];
    },

    async users(uid) {
      if (uid) return userDetail(uid);
      const f = views.users.f || { q: '', role: '' };
      const list = await api('GET', '/staff/users?' + new URLSearchParams(f));
      const search = el('input', { type: 'search', placeholder: 'Name, E-Mail oder Konto-ID …', value: f.q, 'aria-label': 'Nutzer suchen', onchange: e => { views.users.f = { ...f, q: e.target.value }; render(); } });
      const tab = (val, label) => el('button', { class: f.role === val ? 'on' : null, onclick: () => { views.users.f = { ...f, role: val }; render(); } }, label);
      return [el('h1', {}, 'Nutzer'), el('div', { class: 'tabs' }, tab('', 'Alle'), tab('customer', 'Kunden'), tab('driver', 'Kuriere'), tab('shop', 'Geschäfte')), el('div', { style: 'margin-bottom:12px;max-width:360px' }, search),
        list.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Name', 'E-Mail', 'Rolle', 'Identität', 'Registriert'].map(h => el('th', {}, h)))),
          el('tbody', {}, list.map(u => el('tr', { class: 'click', tabindex: 0, onclick: () => { location.hash = '#/users/' + u.id; } },
            el('td', {}, u.name, u.deleted ? pill('gelöscht', 'red') : null, u.blocked ? pill('gesperrt', 'red') : null), el('td', {}, u.email), el('td', {}, roleName(u), u.driverVerification ? el('div', { class: 'muted small' }, 'Prüfung: ' + wordIdent(u.driverVerification)) : null),
            el('td', {}, wordIdent(u.identity)), el('td', { class: 'small' }, fmt(u.createdAt))))))) : empty('Keine Treffer.')];
    },

    async couriers(arg) {
      // „Kuriere online“ im Cockpit öffnet die Liste gleich gefiltert
      if (arg === 'online') { views.couriers.f = { ...(views.couriers.f || {}), online: true }; history.replaceState(null, '', '#/couriers'); }
      const f = views.couriers.f || { q: '', online: false };
      const list = await api('GET', '/staff/couriers?' + new URLSearchParams({ q: f.q || '', online: f.online ? '1' : '' }));
      const search = el('input', { type: 'search', placeholder: 'Name, E-Mail oder Konto-ID …', value: f.q || '', 'aria-label': 'Kuriere suchen', onchange: e => { views.couriers.f = { ...f, q: e.target.value }; render(); } });
      const tab = (val, label) => el('button', { class: !!f.online === val ? 'on' : null, 'aria-pressed': String(!!f.online === val), onclick: () => { views.couriers.f = { ...f, online: val }; render(); } }, label);
      const since = ts => { if (!ts) return '–'; const m = Math.round((Date.now() - ts) / 60000); return m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : fmt(ts); };
      const KIND = { individual: 'Einzelkurier', company: 'Unternehmen', employee: 'Teamkurier' };
      const CHECK = { incomplete: ['Anmeldung offen', ''], verified: ['geprüft', 'green'], pending: ['in Prüfung', 'orange'], rejected: ['abgelehnt', 'red'], suspended: ['gesperrt', 'red'] };
      const online = list.filter(c => c.online).length;
      return [el('h1', {}, 'Kuriere'),
        el('p', { class: 'muted small' }, `${online} von ${list.length} ${f.online ? 'gefundenen ' : ''}Kurieren online. Online heißt: Der Kurier hat „Für Aufträge verfügbar“ eingeschaltet. Ein Standort wird hier nie angezeigt.`),
        el('div', { class: 'tabs' }, tab(false, 'Alle'), tab(true, 'Nur online')), el('div', { style: 'margin-bottom:12px;max-width:360px' }, search),
        list.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Kurier', 'Status', 'Unterwegs mit', 'Gebiet', 'Lieferungen', 'Zuletzt aktiv'].map(h => el('th', {}, h)))),
          el('tbody', {}, list.map(c => el('tr', { class: 'click', tabindex: 0, onclick: () => { location.hash = '#/users/' + c.id; }, onkeydown: e => { if (e.key === 'Enter') location.hash = '#/users/' + c.id; } },
            el('td', {}, el('strong', {}, c.name), c.blocked ? pill('gesperrt', 'red') : null, el('div', { class: 'muted small' }, [KIND[c.accountType] || c.accountType, c.company].filter(Boolean).join(' · '))),
            el('td', {}, c.online ? pill('online', 'green') : pill('offline', ''), ' ', pill(...(CHECK[c.verification] || [c.verification, ''])), c.ridesNow ? el('div', { class: 'small' }, c.ridesNow === 1 ? '1 laufende Fahrt' : `${c.ridesNow} laufende Fahrten`) : null),
            el('td', {}, c.modes.join(', ')),
            el('td', { class: 'small' }, c.area || '–'),
            el('td', {}, String(c.delivered), c.rating ? el('div', { class: 'muted small' }, `★ ${String(c.rating).replace('.', ',')} (${c.ratingCount})`) : null),
            el('td', { class: 'small' }, since(c.lastSeen))))))) : empty(f.online ? 'Gerade ist kein Kurier online.' : 'Keine Kuriere gefunden.')];
    },

    async orders(oid) {
      if (oid) return orderDetail(oid);
      const st = views.orders.st || 'active';
      const list = await api('GET', '/staff/orders?status=' + st);
      const tab = (val, label) => el('button', { class: st === val ? 'on' : null, onclick: () => { views.orders.st = val; render(); } }, label);
      return [el('h1', {}, 'Aufträge'), el('div', { class: 'tabs' }, tab('active', 'Laufend'), tab('open', 'Offen'), tab('delivered', 'Zugestellt'), tab('cancelled', 'Storniert'), tab('all', 'Alle')),
        list.length ? orderTable(list) : empty('Keine Aufträge in dieser Ansicht.')];
    },

    /** Reiter steht in der Adresse (#/market/business), damit Kacheln direkt dorthin führen; ohne Angabe der zuletzt offene */
    async market(arg) {
      if (MARKET_TABS.includes(arg)) views.market.st = arg; else if (!MARKET_OWN.includes(views.market.st)) views.market.st = 'review';
      const st = views.market.st || 'review';
      if (st === 'disputes' || st === 'purchases') return marketPurchases(st);
      if (st === 'users') return marketUserReports();
      if (st === 'orders') return marketOrderReports();
      if (st === 'business') return marketBusinesses();
      if (st === 'shops') return marketShops();
      if (st === 'sites') return marketSites();
      if (st === 'ads') return marketAds();
      if (st === 'groups') return marketGroups();
      if (st === 'helfer') return services();
      if (st === 'promotions') return marketPromotions();
      const list = await api('GET', '/staff/market/items?status=' + st);
      const S = { review: ['in Prüfung', 'orange'], active: ['aktiv', 'green'], reserved: ['reserviert', 'blue'], sold: ['verkauft', ''], removed: ['entfernt', 'red'], expired: ['abgelaufen', ''], paused: ['pausiert', ''] };
      const mod = can('market.moderate');
      return [el('h1', {}, 'Marktplatz'),
        marketTabs(st),
        el('p', { class: 'muted small' }, 'Inserate mit Kontaktdaten oder Links und Inserate mit mehreren Meldungen landen hier. Beim Entfernen bekommt der Verkäufer deinen Grund mitgeteilt – formuliere ihn sachlich.'),
        list.length ? list.map(i => el('div', { class: 'card market-item' },
          el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, i.title), el('div', { class: 'muted small' }, `${i.categoryName} · ${i.district} · ${i.priceType === 'free' ? 'zu verschenken' : euro(Math.round(i.price * 100))}${i.priceType === 'negotiable' ? ' VB' : ''} · eingestellt ${fmt(i.createdAt)} · ${i.views} Aufrufe`)),
            pill(...(S[i.status] || [i.status]))),
          itemPhotos(i.images),
          i.description ? el('p', { style: 'white-space:pre-wrap' }, i.description) : null,
          el('div', { class: 'small' }, 'Verkäufer: ', can('users.read') ? el('a', { href: '#/users/' + i.seller.id }, i.seller.name) : i.seller.name, ` · ${i.seller.email || ''} · ${i.seller.sales} Verkäufe`),
          i.reviewReason ? el('p', { class: 'small' }, pill('Prüfgrund', 'orange'), ' ', i.reviewReason) : null,
          i.removedReason ? el('p', { class: 'small' }, pill('Entfernt', 'red'), ' ', i.removedReason) : null,
          i.reports.length ? el('div', { class: 'small' }, el('strong', {}, `${i.reports.length} offene Meldung${i.reports.length === 1 ? '' : 'en'}`),
            el('ul', {}, i.reports.map(r => el('li', {}, `${r.reason}${r.details ? ' – „' + r.details + '“' : ''} (${r.by}, ${fmt(r.at)})`)))) : null,
          mod && i.status !== 'removed' ? el('div', { class: 'row', style: 'margin-top:10px' },
            ['review', 'active'].includes(i.status) ? el('button', { onclick: () => act(() => api('POST', `/staff/market/items/${i.id}/approve`), i.status === 'review' ? 'Inserat freigegeben' : 'Meldungen geschlossen') }, i.status === 'review' ? 'Freigeben' : 'Kein Verstoß') : null,
            el('button', { class: 'danger', onclick: () => { const r = prompt('Warum wird das Inserat entfernt? (sieht der Verkäufer, mind. 5 Zeichen)'); if (r && r.trim().length >= 5) act(() => api('POST', `/staff/market/items/${i.id}/remove`, { reason: r.trim() }), 'Inserat entfernt'); else if (r) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.'); } }, 'Entfernen')) : null))
          : empty(st === 'review' ? 'Keine Inserate in Prüfung. 🎉' : st === 'reported' ? 'Keine offenen Meldungen.' : 'Keine Inserate in dieser Ansicht.')];
    },

    async payments() {
      const st = views.payments.st || '';
      const list = await api('GET', '/staff/payments' + (st ? '?status=' + st : ''));
      const C = { direct: 'blue', authorized: 'blue', captured: 'green', released: '', refunded: 'orange' };
      const tab = (v, l) => el('button', { class: st === v ? 'on' : null, onclick: () => { views.payments.st = v; render(); } }, l);
      return [el('h1', {}, 'Kundenzahlungen'),
        list.some(p => p.test) ? el('p', { class: 'note' }, 'Testmodus: Diese Zahlungen sind nicht echt – es wird kein Geld eingezogen oder erstattet.') : null,
        el('div', { class: 'tabs' }, tab('', 'Alle'), tab('direct', 'Direkt bezahlt'), tab('authorized', 'Wartet auf Übergabe'), tab('captured', 'Freigegeben'), tab('refunded', 'Erstattet'), tab('released', 'Storniert')),
        list.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Auftrag', 'Kunde', 'Betrag', 'Status', 'Datum', ''].map(h => el('th', {}, h)))),
          el('tbody', {}, list.map(p => el('tr', {}, el('td', {}, el('a', { href: '#/orders/' + p.orderId }, p.title)), el('td', {}, p.customer), el('td', {}, euro(Math.round(p.amount * 100))),
            el('td', {}, pill(p.label, C[p.status]), p.test ? el('div', { class: 'muted small' }, 'Testzahlung') : null), el('td', { class: 'small' }, fmt(p.at)),
            // Erstatten (voll/teilweise, mit Verantwortung) im Auftrag – dort stehen auch Auszahlungsstand und bisherige Erstattungen
            el('td', {}, p.status === 'captured' ? el('button', { class: 'danger', onclick: () => { location.hash = '#/orders/' + p.orderId; } }, 'Erstatten …') : null)))))) : empty('Noch keine Zahlungen.')];
    },

    /** Rückforderungen gegen Kuriere/Unternehmen: nie automatisch – Prüfung mit Belegen, Widerspruch, Erlass */
    async claims() {
      const st = views.claims.st || 'open';
      const list = await api('GET', '/staff/claims');
      const OPEN = ['review', 'disputed', 'confirmed'];
      const shown = list.filter(c => st === 'open' ? OPEN.includes(c.status) : st === 'done' ? !OPEN.includes(c.status) : true);
      const tab = (v, l) => el('button', { class: st === v ? 'on' : null, onclick: () => { views.claims.st = v; render(); } }, l);
      const card = c => {
        const err = el('p', { class: 'error', role: 'alert' });
        const go = async (path, body, ok) => { try { await api('POST', `/staff/claims/${c.id}/${path}`, body); toast(ok); render(); } catch (e) { err.textContent = e.message; } };
        const ev = el('textarea', { id: 'ev-' + c.id, rows: 2, maxlength: 1000 }), dn = el('input', { id: 'dn-' + c.id, maxlength: 500 }), amt = el('input', { id: 'amt-' + c.id, inputmode: 'decimal', placeholder: `leer = ${String(c.amount.toFixed(2)).replace('.', ',')} €` });
        const wn = el('input', { id: 'wn-' + c.id, maxlength: 500 }), tn = el('input', { id: 'tn-' + c.id, maxlength: 300 });
        return el('div', { class: 'card claim' },
          el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, el('a', { href: '#/orders/' + c.orderId }, c.title)), el('div', { class: 'muted small' }, `${c.driver} · angelegt ${fmt(c.createdAt)}`)), pill(c.statusLabel, CLAIM_COLOR[c.status])),
          el('dl', { class: 'kv' }, el('dt', {}, 'Betrag'), el('dd', {}, euro(Math.round(c.amount * 100))),
            el('dt', {}, 'Davon aus nicht ausgezahltem Verdienst dieser Fahrt'), el('dd', {}, euro(Math.round(c.withheld * 100))),
            el('dt', {}, 'Bereits ausgezahlter Anteil'), el('dd', {}, euro(Math.round(c.paidPart * 100))),
            c.status === 'confirmed' ? [el('dt', {}, 'Offen'), el('dd', {}, euro(Math.round(c.open * 100)), c.offsetConsentAt ? ' · Kurier hat der Verrechnung zugestimmt' : ' · keine Verrechnung ohne Zustimmung')] : null,
            el('dt', {}, 'Begründung'), el('dd', {}, c.reason),
            c.statementDueAt ? [el('dt', {}, 'Frist für die Stellungnahme'), el('dd', {}, fmt(c.statementDueAt), c.statementOpen ? ' · läuft noch' : ' · abgelaufen')] : null,
            c.statements.length ? [el('dt', {}, 'Stellungnahmen des Kuriers'), el('dd', {}, c.statements.map(s => el('div', { class: 'statement', style: 'margin-bottom:6px' },
              el('div', {}, s.text), el('div', { class: 'muted small' }, `${fmt(s.at)}${s.afterDecision ? ' · Widerspruch nach Entscheidung' : ''}`),
              s.photos.length ? el('div', { class: 'row', style: 'gap:6px;margin-top:4px' }, s.photos.map(u => el('a', { href: u, target: '_blank', rel: 'noopener' }, el('img', { src: u, alt: 'Beleg des Kuriers', style: 'width:64px;height:64px;object-fit:cover;border-radius:6px' })))) : null)))] : null,
            c.evidence ? [el('dt', {}, 'Belege'), el('dd', {}, c.evidence)] : null, c.decisionNote ? [el('dt', {}, 'Entscheidung'), el('dd', {}, c.decisionNote)] : null),
          c.history.length ? el('details', {}, el('summary', { class: 'small' }, `Verlauf (${c.history.length})`),
            el('ul', { class: 'small' }, c.history.map(h => el('li', {}, `${fmt(h.at)} · ${CLAIM_EVENT[h.kind] || h.kind}${h.actor ? ' (' + wort(h.actor) + ')' : ''} – ${h.text}`)))) : null,
          ['review', 'disputed'].includes(c.status) && !c.canDecide ? el('p', { class: 'muted small' }, `Entscheidung erst nach der Stellungnahme des Kuriers oder nach Ablauf der Frist (${fmt(c.statementDueAt)}). Erlassen ist jederzeit möglich.`) : null,
          ['review', 'disputed'].includes(c.status) && c.canDecide ? el('details', {}, el('summary', {}, c.decidedAt ? 'Erneut prüfen und entscheiden' : 'Nach Prüfung entscheiden'),
            el('label', { for: 'ev-' + c.id }, 'Belege (Fotos, Fall, Nachrichten – was belegt die Verantwortung?)'), ev, el('label', { for: 'dn-' + c.id }, 'Begründung der Entscheidung (sieht der Kurier)'), dn,
            el('label', { for: 'amt-' + c.id }, 'Betrag in € (optional geringer)'), amt,
            el('button', { onclick: () => go('confirm', { evidence: ev.value.trim(), note: dn.value.trim(), ...(amt.value.trim() ? { amountCents: Math.round(Number(amt.value.replace(',', '.')) * 100) } : {}) }, 'Rückforderung bestätigt') }, 'Bestätigen')) : null,
          c.status === 'confirmed' ? el('details', {}, el('summary', {}, 'Überweisung des Kuriers erhalten'), el('label', { for: 'tn-' + c.id }, 'Notiz (z. B. Eingang am …)'), tn,
            el('button', { onclick: () => go('transfer', { note: tn.value.trim() }, 'Als überwiesen markiert') }, 'Speichern')) : null,
          OPEN.includes(c.status) && !c.offset ? el('details', {}, el('summary', {}, 'Erlassen'), el('label', { for: 'wn-' + c.id }, 'Begründung (sieht der Kurier)'), wn,
            el('button', { class: 'secondary', onclick: () => go('waive', { note: wn.value.trim() }, 'Rückforderung erlassen') }, 'Erlassen')) : null,
          err);
      };
      return [el('h1', {}, 'Rückforderungen'),
        el('p', { class: 'muted small' }, 'Entstehen nur, wenn bei einer Transport-Erstattung der Kurier verantwortlich gemacht wird. Eine Rückforderung ist keine endgültige Schuld: Der Kurier wird informiert und kann bis zur Frist Stellung nehmen und Belege einreichen. Entschieden wird erst danach, mit Belegen und Begründung; gegen die Entscheidung kann er widersprechen, dann wird erneut geprüft. Nach Fristablauf passiert nichts automatisch. Verrechnet wird nur mit seiner ausdrücklichen Zustimmung. Ungeklärte Erstattungen und Altfälle findest du im jeweiligen Auftrag unter „Zahlung & Erstattungen“.'),
        el('div', { class: 'tabs' }, tab('open', 'Offen'), tab('done', 'Erledigt'), tab('all', 'Alle')),
        shown.length ? shown.map(card) : empty(st === 'open' ? 'Keine offenen Rückforderungen.' : 'Keine Rückforderungen.')];
    },

    /* Jahressummen je Kurier/Unternehmen (backend/src/psttg.ts) – nur auf Klick, jeder Abruf steht im Audit-Protokoll */
    async payouts() {
      const yearsCard = () => {
        const box = el('div', {}), now = new Date().getFullYear();
        const year = el('select', { id: 'py-year' }, [now, now - 1, now - 2].map(y => el('option', { value: y }, y)));
        return el('div', { class: 'card', id: 'provider-years' }, el('h2', {}, 'Jahressummen je Anbieter (PStTG)'),
          el('p', { class: 'muted small' }, 'Abgeschlossene Aufträge und Lieferpreise je Kalenderjahr, nach Erstattungen und vor Provision. Die Schwelle 30 Aufträge / 2.000 € ist nur ein Hinweis: Ob sie für Transporte gilt oder schon ab dem ersten Auftrag gemeldet werden muss, klärt die Steuerberatung. Gemeldet wird nichts automatisch.'),
          el('div', { class: 'row' }, el('label', { for: 'py-year' }, 'Jahr'), year, el('button', { class: 'secondary', onclick: async () => {
            try {
              const r = await api('GET', '/staff/provider-years?year=' + year.value);
              box.replaceChildren(r.providers.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Anbieter', 'Aufträge', 'Umsatz', 'Provision', 'Trinkgeld', 'Letzte 12 Monate', ''].map(h => el('th', {}, h)))),
                el('tbody', {}, r.providers.map(p => el('tr', {}, el('td', {}, el('a', { href: '#/users/' + p.id }, p.name)), el('td', {}, p.transactions), el('td', {}, euro(Math.round(p.revenue * 100))), el('td', {}, euro(Math.round(p.fee * 100))), el('td', {}, euro(Math.round(p.tips * 100))), el('td', { class: 'small' }, `${p.rolling.transactions} · ${euro(Math.round(p.rolling.revenue * 100))}`),
                  el('td', {}, p.threshold ? pill('über 30 / 2.000 €', 'orange') : null)))))) : empty('Keine abgeschlossenen Aufträge in diesem Jahr.'));
            } catch (e) { toast(e.message); }
          } }, 'Anzeigen')), box);
      };
      const [list, sx] = await Promise.all([api('GET', '/admin/payouts'), api('GET', '/admin/sepa-exports')]);
      const S = { requested: ['beantragt', 'orange'], processing: ['in Überweisung', 'blue'], paid: ['ausgezahlt', 'green'], failed: ['fehlgeschlagen', 'red'] };
      const B = { echt: 'green', test: 'orange', offen: 'orange', ohne: 'orange', unklar: 'red' };
      const st = views.payouts.state || (views.payouts.state = {});
      // Statuswechsel immer mit dem angezeigten Stand (Server lehnt ab, wenn er sich inzwischen geändert hat)
      const set = (p, status, body) => act(() => api('POST', `/admin/payouts/${p.id}/${status}`, { ...(body || {}), expected: p.status }), 'Status geändert');
      const download = async (x) => {
        const res = await fetch(`/api/admin/sepa-exports/${x.id}.xml`, { headers: { authorization: 'Bearer ' + token } });
        if (!res.ok) throw new Error((await res.json()).message);
        const url = URL.createObjectURL(await res.blob()); const a = el('a', { href: url, download: `bringmove-${x.msgId}.xml` }); a.click(); URL.revokeObjectURL(url);
      };
      // Schritt 1: erstellen (eine Transaktion), Schritt 2: gespeicherte Datei abrufen
      async function sepa() {
        st.err = null;
        try { const x = await api('POST', '/admin/sepa-exports'); await download(x); toast('SEPA-Datei erstellt'); }
        catch (e) { st.err = { message: e.message, code: e.code }; toast(e.message); }
        render();
      }
      async function refetch(x) {
        const warn = [];
        if (x.deviations.length) warn.push('Der aktuelle Datenbankstand weicht von dieser Datei ab. Vor dem Hochladen bei der Bank klären.');
        if (x.fetchCount > 0) warn.push('Diese Datei wurde bereits abgerufen. Nur erneut bei der Bank hochladen, wenn die erste Datei dort nicht eingereicht wurde.');
        if (warn.length && !confirm(warn.join('\n\n') + '\n\nDatei trotzdem abrufen?')) return;
        try { await download(x); toast('Datei abgerufen'); } catch (e) { toast(e.message); }
        render();
      }
      const blocked = list.filter(p => p.status === 'requested' && p.blocked);
      const conflicts = list.filter(p => p.exportConflict);
      const failBlocked = p => {
        const r = prompt(`Auszahlung über ${euro(Math.round(p.amount * 100))} an ${p.holder} als fehlgeschlagen markieren?\nGrund (sieht der Kurier):`, 'Testzahlung – keine Auszahlung');
        if (r) set(p, 'failed', { reason: r });
      };
      const basisCell = p => el('td', {}, pill(p.basisLabel || p.basis, B[p.basis]),
        p.blockReasons && p.blockReasons.length ? el('div', { class: 'muted small' }, p.blockReasons.map(r => r.label + (r.orderId ? ` (Fahrt ${r.orderId})` : '')).join('; ')) : null);
      const actions = p => p.exportConflict ? el('div', {}, pill('Exportkonflikt', 'red'), el('div', { class: 'muted small' }, `steht bereits in ${p.exportConflict} – kein Statuswechsel, Verfahren in docs/SECURITY.md`))
        : p.status === 'processing' ? el('div', { class: 'row' }, el('button', { onclick: () => set(p, 'paid') }, 'Ausgezahlt'), el('button', { class: 'danger', onclick: () => { const r = prompt('Grund (z. B. Rückläufer):'); if (r) set(p, 'failed', { reason: r }); } }, 'Fehlgeschlagen'))
        : p.status === 'requested' && p.blocked ? el('button', { class: 'danger', onclick: () => failBlocked(p) }, 'Fehlgeschlagen') : null;
      // Schlüsselstatus (nur Kennungen, nie Werte)
      const k = sx.key;
      const keyCard = el('div', { class: 'card' }, el('h2', {}, 'SEPA-Exportschlüssel'),
        k.status === 'ok' ? el('div', {}, pill('gültig', 'green'), ' ', el('span', { class: 'mono' }, k.keyId), k.dev ? el('div', { class: 'muted small' }, 'Entwicklungsschlüssel (SEPA_EXPORT_KEY nicht gesetzt) – nur Entwicklung und Tests.') : null)
          : el('div', { class: 'note' }, pill(k.status === 'missing' ? 'nicht gesetzt' : 'ungültig', 'red'), ' ', k.reason, ' Neue SEPA-Exporte sind gesperrt. Verfahren: docs/SECURITY.md.'),
        k.previous.length ? el('div', { class: 'small', style: 'margin-top:8px' }, 'Frühere Schlüssel (nur zum Entschlüsseln):',
          k.previous.map(x => el('div', {}, el('span', { class: 'mono' }, x.keyId), ' – ', x.openExports ? `${x.openExports} offene${x.openExports === 1 ? 'r' : ''} Export${x.openExports === 1 ? '' : 'e'} – noch nicht entfernen` : 'kein offener Export – darf entfernt werden'))) : null,
        k.invalidPrevious.length ? el('div', { class: 'note' }, 'SEPA_EXPORT_KEY_PREVIOUS: ', k.invalidPrevious.map(x => `Eintrag ${x.position}: ${x.reason}`).join('; '), ' – wird nicht verwendet.') : null);
      const SX = { offen: 'blue', abgeschlossen: 'green', 'gestört': 'red' };
      const exportsTable = sx.exports.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Erstellt', 'Nachricht', 'Anzahl', 'Summe', 'Schlüssel', 'Status', 'Abrufe', ''].map(h => el('th', {}, h)))),
        el('tbody', {}, sx.exports.map(x => el('tr', {}, el('td', { class: 'small' }, fmt(x.createdAt), el('div', { class: 'muted small' }, x.createdBy)), el('td', { class: 'mono' }, x.msgId),
          el('td', {}, x.count), el('td', {}, euro(Math.round(x.total * 100))),
          el('td', {}, el('span', { class: 'mono' }, x.keyId), el('div', { class: 'small' }, x.readable ? pill('lesbar', 'green') : pill('nicht lesbar', 'red'))),
          el('td', {}, pill(x.state, SX[x.state]), x.deviations.length ? [' ', pill('Abweichung', 'orange'), el('div', { class: 'small' }, x.deviations.map(d => `${d.payoutId ? d.payoutId + ': ' : ''}${wort(d.field)} – beim Export ${d.atExport}, jetzt ${d.current}`).map(t => el('div', {}, t)))] : null,
            x.state === 'gestört' ? el('div', { class: 'muted small' }, x.fetchCount ? 'Abgerufen: mit dem Kontoauszug klären, dann „ausgezahlt“ oder „fehlgeschlagen“.' : 'Nie abgerufen – kann nicht eingereicht sein: Auszahlungen mit Grund auf „fehlgeschlagen“ setzen.') : null),
          el('td', {}, x.fetchCount ? `${x.fetchCount}×` : pill('Datei noch nicht abgerufen', 'orange'), x.lastFetchedAt ? el('div', { class: 'muted small' }, fmt(x.lastFetchedAt)) : null),
          el('td', {}, x.readable ? el('button', { class: 'secondary', onclick: () => refetch(x) }, 'Datei erneut abrufen') : null)))))) : empty('Noch keine SEPA-Exporte.');
      return [el('div', { class: 'row between' }, el('h1', {}, 'Auszahlungen'), el('button', { onclick: sepa }, 'SEPA-Datei für beantragte erstellen')),
        el('p', { class: 'muted small' }, 'Ablauf: SEPA-Datei erstellen → im Online-Banking hochladen → nach Gutschrift „Ausgezahlt“ setzen. Der Kurier bekommt jeweils eine Nachricht. In die Datei kommen nur Auszahlungen aus echten Kundenzahlungen; ist eine Auszahlung blockiert, wird keine Datei erstellt und kein Status geändert.'),
        blocked.length ? el('div', { class: 'note' }, `${blocked.length} beantragte Auszahlung${blocked.length === 1 ? ' ist' : 'en sind'} blockiert (Testzahlung, keine echte Kundenzahlung oder unklare Daten). Solange sie beantragt sind, wird keine SEPA-Datei erstellt. Prüfen und über „Fehlgeschlagen“ abschließen.`) : null,
        conflicts.length ? el('div', { class: 'note' }, `Exportkonflikt: ${conflicts.length} Auszahlung${conflicts.length === 1 ? ' steht' : 'en stehen'} bereits in einem früheren SEPA-Export, ${conflicts.length === 1 ? 'ist' : 'sind'} aber wieder „beantragt“. Alle neuen Exporte sind gesperrt, bis der Status nach dem Verfahren in docs/SECURITY.md zurückgestellt ist.`) : null,
        st.err ? el('div', { class: 'note' }, el('strong', {}, 'Export abgebrochen: '), st.err.message) : null,
        list.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Kurier', 'Betrag', 'Konto', 'Grundlage', 'Status', 'Beantragt', ''].map(h => el('th', {}, h)))),
          el('tbody', {}, list.slice().reverse().map(p => el('tr', {}, el('td', {}, p.holder, el('div', { class: 'muted small' }, p.email)), el('td', {}, euro(Math.round(p.amount * 100))), el('td', { class: 'mono' }, p.iban),
            basisCell(p),
            el('td', {}, pill(...(S[p.status] || [p.status])), p.failReason ? el('div', { class: 'muted small' }, p.failReason) : null), el('td', { class: 'small' }, fmt(p.createdAt)),
            el('td', {}, actions(p))))))) : empty('Noch keine Auszahlungen.'),
        el('h3', {}, 'SEPA-Exporte'), keyCard, exportsTable, yearsCard()];
    },

    async stats() {
      const days = views.stats.days || 30;
      const st = await api('GET', '/staff/stats?days=' + days);
      const t = st.totals;
      const tab = (d, l) => el('button', { class: days === d ? 'on' : null, 'aria-pressed': String(days === d), onclick: () => { views.stats.days = d; render(); } }, l);
      const tile = (n, l) => el('div', { class: 'tile' }, el('div', { class: 'n' }, n), el('div', { class: 'l' }, l));
      const pct = v => v == null ? '–' : `${String(v).replace('.', ',')} %`;
      // Storno-Gründe: wie oft welcher Grund im gewählten Zeitraum (freiwillig beim Kunden)
      const reasonCard = c => {
        const rows = [...c.customer.map(r => ['Kunde', r.label, r.count]), ...(c.customerNone ? [['Kunde', 'Ohne Angabe', c.customerNone]] : []), ...c.driver.map(r => ['Kurier', r.label, r.count])];
        return el('div', { class: 'card' }, el('h2', {}, 'Gründe beim Stornieren'), rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ['Wer', 'Grund', 'Anzahl'].map(h => el('th', {}, h)))),
          el('tbody', {}, rows.map(r => el('tr', {}, r.map(v => el('td', {}, String(v))))))) : el('p', { class: 'muted small' }, 'In diesem Zeitraum wurde nichts storniert.'));
      };
      return [el('h1', {}, 'Statistik'), el('div', { class: 'tabs' }, tab(7, '7 Tage'), tab(30, '30 Tage'), tab(90, '90 Tage')),
        el('h3', {}, 'Umsatz'),
        el('div', { class: 'grid' }, tile(euro(Math.round(t.revenue * 100)), 'Vermittelter Umsatz (zugestellt)'), tile(euro(Math.round(t.fee * 100)), 'Provision BringMove'),
          tile(t.avgPrice == null ? '–' : euro(Math.round(t.avgPrice * 100)), 'Ø Auftragspreis')),
        el('h3', {}, 'Aufträge'),
        el('div', { class: 'grid' }, tile(t.created, 'Anfragen erstellt'), tile(t.delivered, 'Zugestellt'), tile(t.cancelled, 'Storniert'), tile(pct(t.cancelRate), 'Stornoquote'),
          tile(t.expired, 'Abgelaufen ohne Kurier'), tile(t.offersPerOrder == null ? '–' : String(t.offersPerOrder).replace('.', ','), 'Ø Angebote je Anfrage')),
        barChart('Zugestellte Aufträge pro Tag', st.series, 'delivered', v => `${v} zugestellt`),
        reasonCard(st.cancelReasons),
        el('h3', {}, 'Nutzer & Qualität'),
        el('div', { class: 'grid' }, tile(t.newCustomers, 'Neue Kunden'), tile(t.newDrivers, 'Neue Kuriere'), tile(t.activeDrivers, 'Kuriere mit Fahrten'),
          tile(t.avgRating == null ? '–' : `${String(t.avgRating).replace('.', ',')} ★`, `Ø Kundenbewertung (${t.ratings})`), tile(t.tickets, 'Support-Fälle')),
        el('p', { class: 'muted small' }, 'Umsatz = Lieferpreise zugestellter Aufträge. Davon behält BringMove die Provision, dazu kommt je Auftrag die Servicegebühr.'),
        ...(await systemCards())];
    },

    async reviews() {
      const f = views.reviews.f || 'comments';
      const list = await api('GET', '/staff/reviews?filter=' + (f === 'comments' ? '' : f));
      const tab = (v, l) => el('button', { class: f === v ? 'on' : null, onclick: () => { views.reviews.f = v; render(); } }, l);
      const mod = can('reviews.moderate');
      return [el('h1', {}, 'Bewertungen'), el('div', { class: 'tabs' }, tab('comments', 'Mit Text'), tab('low', '1–2 Sterne'), tab('hidden', 'Ausgeblendet')),
        el('p', { class: 'muted small' }, 'Ausblenden entfernt nur den Text (z. B. Beleidigung, persönliche Daten, Werbung). Die Sterne zählen weiter – Bewertungen werden nicht gelöscht oder geschönt.'),
        list.length ? list.map(r => el('div', { class: 'card' }, el('div', { class: 'row between' },
          el('div', {}, el('strong', {}, '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars)), ' ', el('span', { class: 'small' }, `${r.author.name} (${r.fromRole === 'customer' ? 'Kunde' : 'Kurier'}) über `),
            can('users.read') ? el('a', { href: '#/users/' + r.about.id, class: 'small' }, r.about.name) : el('span', { class: 'small' }, r.about.name)),
          el('span', { class: 'muted small' }, `${r.orderTitle} · ${fmt(r.at)}`)),
          r.comment ? el('p', { style: 'white-space:pre-wrap' + (r.hidden ? ';opacity:.55;text-decoration:line-through' : '') }, r.comment) : el('p', { class: 'muted small' }, 'Ohne Text'),
          r.hidden ? pill('ausgeblendet', 'orange') : null,
          mod && r.comment ? el('div', { style: 'margin-top:8px' }, r.hidden
            ? el('button', { class: 'secondary', onclick: () => act(() => api('POST', `/staff/reviews/${r.orderId}/${r.fromRole}/show`, {}), 'Text wieder sichtbar') }, 'Wieder einblenden')
            : el('button', { class: 'danger', onclick: () => { const why = prompt('Grund (steht im Audit-Protokoll):'); if (why) act(() => api('POST', `/staff/reviews/${r.orderId}/${r.fromRole}/hide`, { reason: why }), 'Text ausgeblendet'); } }, 'Text ausblenden')) : null))
          : empty('Keine Bewertungen in dieser Ansicht.')];
    },
    async waitlist() {
      const role = views.waitlist.role || '';
      const data = await api('GET', '/admin/waitlist' + (role ? '?role=' + role : ''));
      const R = { driver: 'Kurier', customer: 'Kunde', company: 'Unternehmen', market: 'Marktplatz', shop: 'Geschäft' };
      const tab = (v, l) => el('button', { class: role === v ? 'on' : null, onclick: () => { views.waitlist.role = v; render(); } }, l);
      async function csv() {
        try {
          const res = await fetch('/api/admin/waitlist?format=csv' + (role ? '&role=' + role : ''), { headers: { authorization: 'Bearer ' + token } });
          if (!res.ok) throw new Error('Export fehlgeschlagen');
          const url = URL.createObjectURL(await res.blob()); el('a', { href: url, download: 'bringmove-warteliste.csv' }).click(); URL.revokeObjectURL(url);
        } catch (e) { toast(e.message); }
      }
      async function notifyAll() {
        if (!role) { toast('Bitte zuerst eine Gruppe wählen (Kunden, Kuriere, Unternehmen oder Marktplatz).'); return; }
        try {
          const dry = await api('POST', '/admin/waitlist/notify', { role, dryRun: true });
          const rest = dry.outside ? ` ${dry.outside} weitere warten außerhalb der freigeschalteten Gebiete und bekommen noch nichts.` : '';
          if (!dry.wouldSend) { toast('Keine bestätigten, noch nicht benachrichtigten Einträge in freigeschalteten Gebieten.' + rest); return; }
          if (!confirm(`Start-Mail jetzt an ${dry.wouldSend} bestätigte ${R[role]}-Einträge in freigeschalteten Gebieten senden?${rest} Das lässt sich nicht rückgängig machen.`)) return;
          const r = await api('POST', '/admin/waitlist/notify', { role });
          toast(`${r.sent} gesendet${r.failed ? `, ${r.failed} fehlgeschlagen` : ''}`); render();
        } catch (e) { toast(e.message); }
      }
      const items = data.items;
      return [el('div', { class: 'row between' }, el('h1', {}, 'Warteliste'), el('div', { class: 'row' }, el('button', { class: 'secondary', onclick: csv }, 'CSV exportieren'), el('button', { onclick: notifyAll }, 'Start-Mail senden …'))),
        data.byRole ? el('div', { class: 'grid mini', style: 'margin-bottom:12px' }, ['customer', 'driver', 'company', 'shop', 'market'].map(r => {
          const b = data.byRole[r] || { total: 0, confirmed: 0 };
          return el('div', { class: 'tile' }, el('div', { class: 'n' }, b.total), el('div', { class: 'l' }, `${{ customer: 'Kunden', driver: 'Kuriere', company: 'Unternehmen', shop: 'Geschäfte', market: 'Marktplatz' }[r]} · ${b.confirmed} bestätigt`));
        })) : null,
        el('div', { class: 'tabs' }, tab('', 'Alle'), tab('customer', 'Kunden'), tab('driver', 'Kuriere'), tab('company', 'Unternehmen'), tab('shop', 'Geschäfte'), tab('market', 'Marktplatz')),
        el('div', { class: 'grid' }, el('div', { class: 'tile' }, el('div', { class: 'n' }, items.length), el('div', { class: 'l' }, 'Einträge')),
          el('div', { class: 'tile' }, el('div', { class: 'n' }, items.filter(i => i.confirmed_at).length), el('div', { class: 'l' }, 'E-Mail bestätigt')),
          el('div', { class: 'tile' }, el('div', { class: 'n' }, items.filter(i => i.in_area).length), el('div', { class: 'l' }, 'im Servicegebiet')),
          el('div', { class: 'tile' }, el('div', { class: 'n' }, items.filter(i => i.notified_at).length), el('div', { class: 'l' }, 'Start-Mail erhalten'))),
        items.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['E-Mail', 'Gruppe', 'Name / Firma', 'PLZ', 'Quelle', 'Eingetragen', 'Status', ''].map(h => el('th', {}, h)))),
          el('tbody', {}, items.map(i => el('tr', {}, el('td', {}, i.email), el('td', {}, R[i.role] || i.role), el('td', {}, i.company_name || i.first_name || '–'), el('td', {}, i.zip || '–', i.zip && !i.in_area ? el('div', { class: 'muted small' }, 'außerhalb') : null),
            el('td', { class: 'small' }, i.utm_source || '–'), el('td', { class: 'small' }, fmt(i.created_at)),
            el('td', {}, i.notified_at ? pill('benachrichtigt', 'green') : i.confirmed_at ? pill('bestätigt', 'blue') : pill('unbestätigt', 'orange')),
            el('td', {}, el('button', { class: 'ghost', 'aria-label': 'Eintrag löschen', onclick: () => { if (confirm(`Eintrag ${i.email} endgültig löschen (z. B. Löschanfrage nach DSGVO)?`)) act(() => api('DELETE', '/admin/waitlist', { id: i.id }), 'Eintrag gelöscht'); } }, 'Löschen'))))))) : empty('Noch keine Einträge.')];
    },

    async campaigns() {
      const days = views.campaigns.days ?? 7;
      const c = await api('GET', '/staff/campaigns?days=' + days);
      const tab = (d, l) => el('button', { class: days === d ? 'on' : null, 'aria-pressed': String(days === d), onclick: () => { views.campaigns.days = d; render(); } }, l);
      const tile = (n, l) => el('div', { class: 'tile' }, el('div', { class: 'n' }, n), el('div', { class: 'l' }, l));
      const SRC = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', whatsapp: 'WhatsApp', youtube: 'YouTube', google: 'Google', flyer: 'Flyer', direkt: 'Direkt / ohne Kampagnen-Link' };
      const name = s => SRC[s] || s;
      const day = d => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`;
      const t = c.total;
      const verdict = v => v ? pill(v.text, v.tone) : null;

      // Werbeausgabe eintragen
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
      const sp = { source: el('input', { id: 'ad-source', list: 'ad-sources', maxlength: 40, placeholder: 'instagram', 'aria-label': 'Plattform' }),
        campaign: el('input', { id: 'ad-campaign', maxlength: 60, placeholder: 'start', 'aria-label': 'Kampagne (optional)' }),
        day: el('input', { id: 'ad-day', type: 'date', value: today, max: today, 'aria-label': 'Tag' }),
        euros: el('input', { id: 'ad-euros', inputmode: 'decimal', placeholder: '5,00', 'aria-label': 'Betrag in Euro' }) };
      const spendForm = el('form', { class: 'card', onsubmit: e => { e.preventDefault();
          act(() => api('POST', '/staff/campaigns/spend', { source: sp.source.value, campaign: sp.campaign.value, day: sp.day.value, euros: sp.euros.value }), 'Ausgabe eingetragen'); } },
        el('h3', { style: 'margin-top:0' }, 'Werbeausgabe eintragen'),
        el('p', { class: 'muted small' }, 'Trag ein, was die Plattform abgebucht hat – am einfachsten einmal pro Tag oder einmal für die ganze Testwoche. Daraus rechnen wir die Kosten pro Eintrag.'),
        el('datalist', { id: 'ad-sources' }, ['instagram', 'tiktok', 'facebook', 'flyer'].map(v => el('option', { value: v }))),
        el('div', { class: 'grid' }, el('div', {}, el('label', { for: 'ad-source' }, 'Plattform'), sp.source), el('div', {}, el('label', { for: 'ad-campaign' }, 'Kampagne (optional)'), sp.campaign),
          el('div', {}, el('label', { for: 'ad-day' }, 'Tag'), sp.day), el('div', {}, el('label', { for: 'ad-euros' }, 'Betrag (€)'), sp.euros)),
        el('div', { style: 'margin-top:12px' }, el('button', { type: 'submit' }, 'Eintragen')));

      // Link-Baukasten
      const lk = { page: el('select', { id: 'lk-page', 'aria-label': 'Zielseite' }, el('option', { value: '/' }, 'Startseite (Kunden)'), el('option', { value: '/fahrer/' }, 'Kurier-Seite')),
        source: el('select', { id: 'lk-source', 'aria-label': 'Plattform' }, ['instagram', 'tiktok', 'facebook', 'whatsapp', 'flyer'].map(v => el('option', { value: v }, name(v)))),
        medium: el('select', { id: 'lk-medium', 'aria-label': 'Art' }, el('option', { value: 'paid' }, 'Bezahlte Werbung'), el('option', { value: 'post' }, 'Normaler Beitrag'), el('option', { value: 'bio' }, 'Link in der Bio'), el('option', { value: 'print' }, 'Flyer / Aushang (QR-Code)')),
        campaign: el('input', { id: 'lk-campaign', maxlength: 40, value: 'start', 'aria-label': 'Kampagne' }) };
      const linkOut = el('input', { id: 'lk-url', readonly: true, 'aria-label': 'Fertiger Link', style: 'width:100%' });
      const build = () => {
        const u = new URL('https://bringmove.de' + lk.page.value);
        u.searchParams.set('utm_source', lk.source.value); u.searchParams.set('utm_medium', lk.medium.value);
        const camp = lk.campaign.value.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
        if (camp) u.searchParams.set('utm_campaign', camp);
        linkOut.value = u.toString();
      };
      Object.values(lk).forEach(x => x.addEventListener(x.tagName === 'INPUT' ? 'input' : 'change', build)); build();
      const copy = async () => { try { await navigator.clipboard.writeText(linkOut.value); toast('Link kopiert'); } catch { linkOut.select(); toast('Bitte markierten Link kopieren'); } };
      const linkCard = el('div', { class: 'card' }, el('h3', { style: 'margin-top:0' }, 'Werbe-Link erstellen'),
        el('p', { class: 'muted small' }, 'Nimm für jede Anzeige und jeden Bio-Link einen eigenen Link – nur dann siehst du oben, woher die Einträge kommen.'),
        el('div', { class: 'grid' }, el('div', {}, el('label', { for: 'lk-page' }, 'Zielseite'), lk.page), el('div', {}, el('label', { for: 'lk-source' }, 'Plattform'), lk.source),
          el('div', {}, el('label', { for: 'lk-medium' }, 'Art'), lk.medium), el('div', {}, el('label', { for: 'lk-campaign' }, 'Kampagne'), lk.campaign)),
        el('div', { class: 'row', style: 'margin-top:12px;gap:8px' }, linkOut, el('button', { type: 'button', onclick: copy }, 'Kopieren')));

      const srcCard = s => el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('strong', {}, name(s.source)), verdict(s.verdict)),
        el('div', { class: 'grid mini', style: 'margin-top:8px' }, tile(s.signups, 'Einträge'), tile(s.confirmed, 'bestätigt'), tile(`${s.customers} / ${s.drivers} / ${s.companies} / ${s.market}`, 'Kunden / Kuriere / Firmen / Markt'),
          tile(euro(s.spendCents || null), 'ausgegeben'), tile(euro(s.costPerSignupCents), 'pro Eintrag'), tile(euro(s.costPerConfirmedCents), 'pro bestätigtem')),
        s.direct ? el('p', { class: 'muted small' }, 'Leute, die ohne Kampagnen-Link kamen (z. B. Bio-Link ohne Zusatz, Weitererzählen, Google).') : null);
      const series = c.daily.map(d => ({ date: d.day, n: d.total }));
      return [el('h1', {}, 'Werbung'),
        el('div', { class: 'tabs' }, tab(7, '7 Tage'), tab(14, '14 Tage'), tab(30, '30 Tage'), tab(0, 'Alles')),
        el('p', { class: 'muted small' }, `Wartelisten-Einträge nach Herkunft (${day(c.from)} – ${day(c.to)}). Gut: bis ${euro(c.thresholds.goodCents)} pro Eintrag · über ${euro(c.thresholds.badCents)} anderes Video oder anderen Text testen. Klicks und Reichweite zeigt dir Instagram/TikTok selbst – wir zählen nur Einträge, ohne Tracking.`),
        el('div', { class: 'grid mini' }, tile(t.signups, 'Einträge'), tile(t.confirmed, 'E-Mail bestätigt'), tile(t.inArea, 'im Servicegebiet'), tile(euro(t.spendCents || null), 'ausgegeben'), tile(euro(t.costPerSignupCents), 'pro Eintrag'), tile(euro(t.costPerConfirmedCents), 'pro bestätigtem')),
        series.length ? barChart('Einträge pro Tag', series, 'n', v => `${v} ${v === 1 ? 'Eintrag' : 'Einträge'}`) : null,
        el('h3', {}, 'Nach Plattform'),
        c.sources.length ? c.sources.map(srcCard) : empty('In diesem Zeitraum noch keine Einträge.'),
        c.campaigns.some(x => x.campaign) ? [el('h3', {}, 'Nach Kampagne'),
          el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Plattform', 'Kampagne', 'Einträge', 'bestätigt', 'ausgegeben', 'pro Eintrag', ''].map(h => el('th', {}, h)))),
            el('tbody', {}, c.campaigns.map(x => el('tr', {}, el('td', {}, name(x.source)), el('td', {}, x.campaign || '–'), el('td', {}, x.signups), el('td', {}, x.confirmed),
              el('td', {}, euro(x.spendCents || null)), el('td', {}, euro(x.costPerSignupCents)), el('td', {}, verdict(x.verdict)))))))] : null,
        spendForm,
        c.spend.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Tag', 'Plattform', 'Kampagne', 'Betrag', ''].map(h => el('th', {}, h)))),
          el('tbody', {}, c.spend.map(x => el('tr', {}, el('td', {}, day(x.day)), el('td', {}, name(x.source)), el('td', {}, x.campaign || '–'), el('td', {}, euro(x.cents)),
            el('td', {}, el('button', { class: 'ghost', 'aria-label': `Ausgabe vom ${day(x.day)} löschen`, onclick: () => { if (confirm('Diese Ausgabe löschen?')) act(() => api('DELETE', '/staff/campaigns/spend/' + x.id), 'Ausgabe gelöscht'); } }, 'Löschen'))))))) : null,
        linkCard];
    },

    async snippets() {
      const data = await api('GET', '/staff/snippets');
      const manage = can('snippets.manage');
      const form = (sn) => {
        const f = { title: el('input', { value: sn ? sn.title : '', maxlength: 60, required: true, 'aria-label': 'Titel' }),
          category: el('select', { 'aria-label': 'Kategorie' }, data.categories.map(c => el('option', { value: c, selected: sn ? sn.category === c : c === 'Allgemein' }, wort(c)))),
          body: el('textarea', { maxlength: 1000, required: true, 'aria-label': 'Text', rows: 4 }) };
        f.body.value = sn ? sn.body : 'Hallo {vorname},\n';
        const payload = () => ({ title: f.title.value, category: f.category.value, body: f.body.value });
        return el('form', { class: 'card', style: 'margin-top:12px', onsubmit: e => { e.preventDefault(); act(() => sn ? api('PATCH', '/staff/snippets/' + sn.id, payload()) : api('POST', '/staff/snippets', payload()), sn ? 'Textbaustein gespeichert' : 'Textbaustein angelegt'); } },
          el('h2', {}, sn ? 'Textbaustein bearbeiten' : 'Neuer Textbaustein'),
          el('label', {}, 'Titel'), f.title, el('label', {}, 'Kategorie'), f.category, el('label', {}, 'Text ({vorname} wird beim Einfügen ersetzt)'), f.body,
          el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { type: 'submit' }, sn ? 'Speichern' : 'Anlegen'),
            sn ? el('button', { type: 'button', class: 'secondary', onclick: () => render() }, 'Abbrechen') : null));
      };
      const host = el('div', {});
      const cards = data.items.length ? data.items.map(sn => el('div', { class: 'card', style: 'margin-bottom:10px' },
        el('div', { class: 'row between' }, el('div', {}, el('b', {}, sn.title), ' ', pill(wort(sn.category), 'blue')),
          manage ? el('div', { class: 'row' }, el('button', { class: 'secondary', onclick: () => host.replaceChildren(form(sn)) }, 'Bearbeiten'),
            el('button', { class: 'danger', onclick: () => { if (confirm(`Textbaustein „${sn.title}“ löschen?`)) act(() => api('DELETE', '/staff/snippets/' + sn.id), 'Textbaustein gelöscht'); } }, 'Löschen')) : null),
        el('p', { style: 'white-space:pre-wrap;margin:8px 0 0' }, sn.body))) : [empty('Noch keine Textbausteine.')];
      if (manage) host.replaceChildren(form(null));
      return [el('h1', {}, 'Textbausteine'), el('p', { class: 'muted' }, 'Vorlagen für Antworten im Support-Chat und für Rückfragen in Tickets. Einfügen über „Textbaustein einfügen …“ über dem Eingabefeld.' + (manage ? '' : ' Ändern dürfen nur Administration und Inhaber.')), cards, host];
    },
    async team() {
      const list = await api('GET', '/staff/team');
      const ROLES = [['owner', 'Inhaber'], ['admin', 'Administration'], ['support', 'Support'], ['viewer', 'Nur lesen']];
      const manage = can('staff.manage');
      const out = [el('h1', {}, 'Team'), el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Name', 'E-Mail', 'Rolle', '2FA', 'Offene Tickets', ''].map(h => el('th', {}, h)))),
        el('tbody', {}, list.map(s => el('tr', {}, el('td', {}, s.name, s.id === me.id ? el('span', { class: 'muted small' }, ' (du)') : null), el('td', {}, s.email),
          el('td', {}, manage && s.id !== me.id && s.active ? el('select', { 'aria-label': 'Rolle von ' + s.name, onchange: e => act(() => api('PATCH', '/staff/team/' + s.id, { role: e.target.value }), 'Rolle geändert') },
            ROLES.map(([v, l]) => el('option', { value: v, selected: v === s.role }, l))) : pill(s.roleLabel, s.active ? 'blue' : 'red')),
          el('td', {}, s.twoFactor ? pill('an', 'green') : pill('aus', ''), s.passkeys ? el('span', { class: 'muted small', style: 'margin-left:6px' }, `Fingerabdruck: ${s.passkeys}`) : null, manage && (s.twoFactor || s.passkeys) && s.id !== me.id ? el('button', { class: 'secondary', style: 'margin-left:6px', onclick: () => { if (confirm(`Zwei-Faktor-Anmeldung und Fingerabdruck-Geräte von ${s.name} zurücksetzen (z. B. Handy verloren)? Laufende Sitzungen enden.`)) act(() => api('POST', `/staff/team/${s.id}/2fa-reset`), '2FA zurückgesetzt'); } }, 'Zurücksetzen') : null),
          el('td', {}, s.openTickets),
          el('td', {}, manage && s.id !== me.id ? (s.active ? el('button', { class: 'danger', onclick: () => { if (confirm(`Zugang von ${s.name} entziehen? Laufende Sitzungen enden sofort.`)) act(() => api('PATCH', '/staff/team/' + s.id, { active: false }), 'Zugang entzogen'); } }, 'Zugang entziehen')
            : el('button', { class: 'secondary', onclick: () => act(() => api('PATCH', '/staff/team/' + s.id, { active: true }), 'Zugang wieder aktiv') }, 'Reaktivieren')) : null))))))];
      if (manage) {
        const f = { firstName: el('input', { id: 'tf', required: true }), lastName: el('input', { id: 'tl', required: true }), email: el('input', { id: 'te', type: 'email', required: true }),
          password: el('input', { id: 'tp', type: 'password', autocomplete: 'new-password', required: true }), role: el('select', { id: 'tr' }, ROLES.map(([v, l]) => el('option', { value: v, selected: v === 'support' }, l))) };
        out.push(el('form', { class: 'card', style: 'margin-top:16px;max-width:520px', onsubmit: e => { e.preventDefault(); act(() => api('POST', '/staff/team', Object.fromEntries(Object.entries(f).map(([k, n]) => [k, n.value]))), 'Mitarbeiter angelegt'); } },
          el('h2', {}, 'Mitarbeiter hinzufügen'),
          el('label', { for: 'tf' }, 'Vorname'), f.firstName, el('label', { for: 'tl' }, 'Nachname'), f.lastName, el('label', { for: 'te' }, 'E-Mail'), f.email,
          el('label', { for: 'tp' }, 'Startpasswort (mind. 8 Zeichen, Groß-/Kleinbuchstabe, Zahl, Sonderzeichen)'), f.password, el('label', { for: 'tr' }, 'Rolle'), f.role,
          el('p', { class: 'muted small' }, 'Nur lesen: sieht Tickets, Chats, Nutzer. Support: bearbeitet Tickets und Chats. Administration: zusätzlich Prüfungen, Auszahlungen, Kontaktdaten, Audit. Inhaber: zusätzlich Team.'),
          el('button', { type: 'submit' }, 'Anlegen')));
      }
      return out;
    },

    async konto() {
      const f = { current: el('input', { id: 'pc', type: 'password', autocomplete: 'current-password', required: true }),
        password: el('input', { id: 'pn', type: 'password', autocomplete: 'new-password', required: true }),
        repeat: el('input', { id: 'pr', type: 'password', autocomplete: 'new-password', required: true }) };
      const err = el('p', { class: 'error', role: 'alert' });
      const st = await api('GET', '/staff/me');
      const notice = el('div', { class: 'card', style: 'max-width:520px' }, el('h2', {}, 'Anmelde-Hinweise ', pill('an', 'green')),
        el('p', { class: 'small' }, 'Nach jeder Anmeldung in der Konsole bekommst du eine Hinweis-Mail an ', el('b', {}, st.email || 'deine E-Mail-Adresse'), ' – mit Uhrzeit, Anmeldeart und Gerät. Warst du es nicht, ändere sofort dein Passwort.'),
        el('p', { class: 'muted small' }, 'Passwort vergessen? Auf der Anmeldeseite unter „Passwort vergessen?“ bekommst du einen Link per E-Mail.'));
      return [el('h1', {}, 'Mein Zugang'), await passkeyCard(st), await twoFactorCard(), notice, el('h2', { style: 'margin-top:24px' }, 'Passwort ändern'),
        el('form', { class: 'card', style: 'max-width:520px', onsubmit: async e => {
          e.preventDefault(); err.textContent = '';
          if (f.password.value !== f.repeat.value) { err.textContent = 'Die beiden neuen Passwörter stimmen nicht überein.'; return; }
          try { await api('POST', '/staff/me/password', { current: f.current.value, password: f.password.value }); toast('Passwort geändert – andere Geräte sind abgemeldet'); location.hash = '#/'; }
          catch (x) { err.textContent = x.message; }
        } },
          el('label', { for: 'pc' }, 'Aktuelles Passwort'), f.current,
          el('label', { for: 'pn' }, 'Neues Passwort (mind. 10 Zeichen, eine Zahl, ein Sonderzeichen)'), f.password,
          el('label', { for: 'pr' }, 'Neues Passwort wiederholen'), f.repeat,
          el('p', { class: 'muted small' }, 'Danach bist du auf allen anderen Geräten abgemeldet.'), err,
          el('button', { type: 'submit' }, 'Passwort speichern'))];
    },

    async audit() {
      const list = await api('GET', '/staff/audit');
      return [el('h1', {}, 'Audit-Protokoll'), el('p', { class: 'muted small' }, 'Wer hat wann was geändert oder angesehen – die letzten 300 Einträge.'),
        list.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Zeit', 'Mitarbeiter', 'Aktion', 'Ziel', 'Details'].map(h => el('th', {}, h)))),
          el('tbody', {}, list.map(a => el('tr', {}, el('td', { class: 'small' }, fmt(a.at)), el('td', {}, a.actor), el('td', {}, wort(a.action)), el('td', { class: 'mono' }, a.target || ''), el('td', { class: 'small' }, a.detail || '')))))) : empty('Noch keine Einträge.')];
    },
  };

  async function ticketDetail(cid) {
    const t = await api('GET', '/staff/tickets/' + encodeURIComponent(cid));
    const team = await api('GET', '/staff/team');
    const write = can('tickets.write'), closed = t.step === 4;
    const q = el('textarea', { id: 'q', placeholder: 'Rückfrage an ' + t.user.name.split(' ')[0] + ' (sieht der Nutzer in der App)', maxlength: 500 });
    const qPicker = write ? await snippetPicker(q, t.user.name.split(' ')[0], t.category) : null;
    const note = el('textarea', { id: 'note', placeholder: 'Nur intern sichtbar', maxlength: 2000 });
    const closeMsg = el('input', { id: 'cm', placeholder: 'Abschlussnachricht (optional)', maxlength: 300 });
    const post = (action, body, ok) => act(() => api('POST', `/staff/tickets/${t.id}/${action}`, body), ok);
    return [el('a', { href: '#/tickets', class: 'small' }, '← Alle Tickets'),
      el('div', { class: 'row between', style: 'margin:8px 0 16px' }, el('h1', { style: 'margin:0' }, `${t.id} · ${t.type}`), el('div', { class: 'row' }, pill(t.status, STEP_COLOR[t.step]), pill(...PRIO[t.priority]), t.category ? pill(wort(t.category)) : null)),
      el('div', { class: 'cols' },
        el('div', {},
          el('div', { class: 'card' }, el('h2', {}, 'Beschreibung'), el('p', { style: 'white-space:pre-wrap' }, t.description), t.photos.length ? el('div', { class: 'photos' }, t.photos.map(src => el('a', { href: src, target: '_blank', rel: 'noopener' }, el('img', { src, alt: 'Foto zum Fall' })))) : null,
            t.question ? [el('h3', {}, 'Rückfrage'), el('p', {}, t.question)] : null, t.answer ? [el('h3', {}, 'Antwort des Nutzers'), el('p', { style: 'white-space:pre-wrap' }, t.answer)] : null),
          write ? el('div', { class: 'card' }, el('h2', {}, 'Bearbeiten'),
            closed ? el('button', { class: 'secondary', onclick: () => post('reopen', {}, 'Fall wieder geöffnet') }, 'Fall wieder öffnen') : [
              t.step === 0 ? el('button', { onclick: () => post('review', {}, 'Prüfung gestartet') }, 'Prüfung starten') : null,
              el('label', { for: 'q' }, 'Rückfrage stellen'), qPicker ? el('div', { style: 'margin-bottom:8px' }, qPicker) : null, q, el('div', { style: 'margin-top:8px' }, el('button', { class: 'secondary', onclick: () => q.value.trim().length >= 5 ? post('question', { question: q.value.trim() }, 'Rückfrage gesendet') : toast('Bitte eine Rückfrage eingeben.') }, 'Rückfrage senden')),
              el('label', { for: 'cm' }, 'Fall abschließen'), closeMsg, el('div', { style: 'margin-top:8px' }, el('button', { onclick: () => post('close', { message: closeMsg.value.trim() || undefined }, 'Fall abgeschlossen') }, 'Abschließen'))]) : null,
          el('div', { class: 'card' }, el('h2', {}, 'Interne Notizen'), t.notes.length ? t.notes.map(n => el('div', { class: 'note' }, el('strong', {}, n.author), ` · ${fmt(n.at)}`, el('div', { style: 'white-space:pre-wrap;margin-top:4px' }, n.body))) : el('p', { class: 'muted small' }, 'Noch keine Notizen.'),
            can('notes.write') ? [note, el('div', { style: 'margin-top:8px' }, el('button', { class: 'secondary', onclick: () => note.value.trim() ? act(() => api('POST', `/staff/tickets/${t.id}/notes`, { body: note.value.trim() }), 'Notiz gespeichert') : null }, 'Notiz speichern'))] : null)),
        el('div', {},
          el('div', { class: 'card' }, el('h2', {}, 'Zuständigkeit'),
            el('label', { for: 'as' }, 'Bearbeiter'), el('select', { id: 'as', disabled: !write, onchange: e => act(() => api('PATCH', '/staff/tickets/' + t.id, { assigneeId: e.target.value || null }), 'Zugewiesen') },
              el('option', { value: '' }, '– niemand –'), team.filter(s => s.active).map(s => el('option', { value: s.id, selected: t.assignee && t.assignee.id === s.id }, s.name))),
            el('label', { for: 'pr' }, 'Priorität'), el('select', { id: 'pr', disabled: !write, onchange: e => act(() => api('PATCH', '/staff/tickets/' + t.id, { priority: e.target.value }), 'Priorität geändert') },
              Object.entries(PRIO).map(([v, [l]]) => el('option', { value: v, selected: v === t.priority }, l)))),
          el('div', { class: 'card' }, el('h2', {}, ROLE[t.user.role] || 'Nutzer'), el('dl', { class: 'kv' }, el('dt', {}, 'Name'), el('dd', {}, can('users.read') ? el('a', { href: '#/users/' + t.user.id }, t.user.name) : t.user.name),
            el('dt', {}, 'E-Mail'), el('dd', {}, t.user.email), el('dt', {}, 'Telefon'), el('dd', {}, t.user.phone || '–'), el('dt', {}, 'Kunde seit'), el('dd', {}, fmt(t.user.since))),
            can('chats.read') ? el('p', {}, el('a', { href: '#/chats/' + t.user.id }, 'Support-Chat öffnen')) : null,
            t.otherTickets.length ? [el('h3', {}, 'Weitere Fälle'), t.otherTickets.map(o => el('div', { class: 'small' }, el('a', { href: '#/tickets/' + o.id }, o.id), ` · ${o.type} · ${o.status}`))] : null),
          t.order ? el('div', { class: 'card' }, el('h2', {}, 'Auftrag'), el('dl', { class: 'kv' }, el('dt', {}, 'Titel'), el('dd', {}, el('a', { href: '#/orders/' + t.order.id }, t.order.title)), el('dt', {}, 'Status'), el('dd', {}, t.order.statusLabel),
            el('dt', {}, 'Termin'), el('dd', {}, `${t.order.date}, ${t.order.slot}`), el('dt', {}, 'Strecke'), el('dd', {}, `${t.order.from} → ${t.order.to}`), el('dt', {}, 'Preis'), el('dd', {}, euro(t.order.priceCents)),
            el('dt', {}, 'Kunde'), el('dd', {}, t.order.customer.name), el('dt', {}, 'Kurier'), el('dd', {}, t.order.driver ? t.order.driver.name : '–'))) : null,
          el('div', { class: 'card' }, el('h2', {}, 'Verlauf'), el('ul', { class: 'timeline' }, t.history.map(h => el('li', {}, h.text, el('div', { class: 'muted small' }, fmt(h.at)))))))) ];
  }

  const CHECK = { missing: 'fehlt', checking: 'in Prüfung', ok: 'geprüft', rejected: 'abgelehnt', due: 'neues Selfie nötig' };
  async function userDetail(uid) {
    const u = await api('GET', '/staff/users/' + encodeURIComponent(uid));
    const d = u.driver;
    return [el('a', { href: '#/users', class: 'small' }, '← Alle Nutzer'), el('h1', { style: 'margin-top:8px' }, u.company ? u.company.name : u.name, ' ', pill(u.company ? 'Unternehmen' : roleName(u), 'blue'), u.deleted ? pill('gelöscht', 'red') : null),
      el('div', { class: 'cols' },
        el('div', {}, can('documents.read') ? documentsCard(u.id) : null, el('div', { class: 'card' }, el('h2', {}, 'Aufträge'), u.orders.length ? orderTable(u.orders) : empty('Keine Aufträge.')),
          el('div', { class: 'card' }, el('h2', {}, 'Support-Fälle'), u.tickets.length ? u.tickets.map(t => el('div', { class: 'small', style: 'padding:4px 0' }, el('a', { href: '#/tickets/' + t.id }, t.id), ` · ${t.type} · ${t.status} · ${fmt(t.at)}`)) : el('p', { class: 'muted small' }, 'Keine.'))),
        el('div', {}, el('div', { class: 'card' }, el('h2', {}, 'Konto'), el('dl', { class: 'kv' },
          el('dt', {}, 'E-Mail'), el('dd', {}, u.email, ' ', u.emailVerified ? pill('bestätigt', 'green') : pill('offen', 'orange')),
          el('dt', {}, 'Telefon'), el('dd', {}, u.phone || '–', ' ', u.phoneVerified ? pill('bestätigt', 'green') : pill('offen', 'orange')),
          el('dt', {}, 'Identität'), el('dd', {}, wordIdent(u.identity), u.identityRequest ? [' ', pill('Ausweis angefordert', 'orange'), el('div', { class: 'muted small' }, `${fmt(u.identityRequest.at)}: ${u.identityRequest.reason}`)] : null), u.birthDate ? [el('dt', {}, 'Geburtsdatum'), el('dd', {}, u.birthDate)] : null,
          el('dt', {}, 'Registriert'), el('dd', {}, fmt(u.createdAt)), el('dt', {}, 'Konto-ID'), el('dd', { class: 'mono' }, u.id)),
          can('chats.read') && !u.deleted ? el('p', {}, el('a', { href: '#/chats/' + u.id }, 'Support-Chat öffnen')) : null,
          u.blocked ? el('div', { class: 'note' }, el('strong', {}, 'Gesperrt'), ` seit ${fmt(u.blocked.at)}: ${u.blocked.reason}`) : null,
          can('identity.verify') && !u.deleted && !u.identityRequest ? el('p', {}, el('button', { class: 'secondary', onclick: () => { const why = prompt('Warum brauchst du den Ausweis? Das sieht die Person. Bis zur Bestätigung gehen keine neuen Buchungen (mind. 5 Zeichen):'); if (why) act(() => api('POST', `/staff/users/${u.id}/identity-request`, { reason: why }), 'Ausweis angefordert'); } }, 'Ausweis anfordern')) : null,
          can('users.block') && !u.deleted ? el('div', { class: 'row', style: 'margin-top:8px' }, u.blocked
            ? el('button', { class: 'secondary', onclick: () => { if (confirm('Konto wieder entsperren?')) act(() => api('POST', `/staff/users/${u.id}/block`, { blocked: false }), 'Konto entsperrt'); } }, 'Entsperren')
            : el('button', { class: 'danger', onclick: () => { const why = prompt('Grund der Sperre (intern, steht im Audit-Protokoll):'); if (why) act(() => api('POST', `/staff/users/${u.id}/block`, { reason: why }), 'Konto gesperrt'); } }, 'Konto sperren')) : null),
          u.company ? companyCard(u.company) : null,
          d ? el('div', { class: 'card' }, el('h2', {}, u.company ? 'Prüfung & Fahrzeug' : 'Kurier'), el('dl', { class: 'kv' }, el('dt', {}, 'Prüfung'), el('dd', {}, wordIdent(d.verification), d.rejectReason ? ` (${d.rejectReason})` : ''), el('dt', {}, 'Ausweis'), el('dd', {}, CHECK[d.checks.id]), el('dt', {}, 'Selfie'), el('dd', {}, CHECK[d.checks.selfie]), d.checks.vehicle ? [el('dt', {}, 'Fahrzeug'), el('dd', {}, CHECK[d.checks.vehicle])] : null,
            el('dt', {}, 'Online'), el('dd', {}, d.online ? 'ja' : 'nein'), el('dt', {}, 'Unterwegs mit'), el('dd', {}, d.modes || 'Auto'), el('dt', {}, 'Fahrzeug'), el('dd', {}, [d.vehicle.type, d.vehicle.plate, d.vehicle.area].filter(Boolean).join(' · ') || '–'),
            el('dt', {}, 'Bewertung'), el('dd', {}, d.rating && d.rating.n ? `${d.rating.avg} ★ (${d.rating.n})` : '–')),
            d.privateLimit ? el('p', { class: 'small' }, 'Privat ohne Gewerbe: ' + privateLine(d.privateLimit), d.privateLimit.reached || d.privateLimit.near ? [' ', pill(...privatePill(d.privateLimit))] : null) : null,
            duplicateNotes(d.duplicates),
            can('drivers.verify') ? el('div', { class: 'row', style: 'margin-top:12px' },
              d.verification !== 'verified' ? el('button', { onclick: () => act(() => api('POST', `/staff/drivers/${u.id}/verify`), 'Freigegeben') }, 'Freigeben') : null,
              d.verification === 'verified' ? el('button', { class: 'danger', onclick: () => { if (confirm('Kurier vorübergehend sperren? Er geht sofort offline.')) act(() => api('POST', `/staff/drivers/${u.id}/suspend`, {}), 'Gesperrt'); } }, 'Sperren') : null,
              el('button', { class: 'secondary', onclick: () => act(() => api('POST', `/staff/drivers/${u.id}/selfie-due`), 'Selfie angefordert') }, 'Live-Selfie anfordern')) : null) : null,
          u.confirmations && u.confirmations.length ? el('div', { class: 'card', id: 'confirmations' }, el('h2', {}, 'Bestätigungen'),
            u.confirmations.map(c => el('details', { style: 'padding:4px 0' }, el('summary', { class: 'small' }, `${c.label} · ${fmt(c.at)}`),
              el('p', { class: 'small' }, c.text || 'Wortlaut nicht gespeichert (vor Einführung des Protokolls).'),
              el('p', { class: 'muted small' }, `Textfassung ${c.version} · Status ${c.status === 'commercial' ? 'gewerblich' : c.status === 'private_cost_sharing' ? 'privat' : '–'}`)))) : null,
          u.years && u.years.length ? el('div', { class: 'card' }, el('h2', {}, 'Je Kalenderjahr'), u.years.map(y => el('div', { class: 'small', style: 'padding:4px 0' },
            `${y.year}: ${y.transactions} Aufträge · Umsatz ${euro(Math.round(y.revenue * 100))} · Provision ${euro(Math.round(y.fee * 100))}`, y.threshold ? [' ', pill('über 30 / 2.000 €', 'orange')] : null)),
            u.hints && u.hints.length ? [el('h3', {}, 'Hinweise zu Gewerbe und Steuern'), u.hints.map(h => el('div', { class: 'small', style: 'padding:4px 0' }, `${h.title} · angezeigt ${fmt(h.at)} · ${h.confirmedAt ? 'gelesen ' + fmt(h.confirmedAt) : 'noch nicht gelesen'}`)),
              el('p', { class: 'muted small' }, 'Nur Information. Ein ungelesener Hinweis ist kein Grund für eine Sperre.')] : null) : null))];
  }

  /* Private Kuriere: Stand im Kalenderjahr (privatelimit.ts) und Hinweise auf doppelte Konten (watch.ts) */
  const privateLine = p => `${euro(Math.round(p.amount * 100))} von 250 € · ${p.rides} ${p.rides === 1 ? 'Fahrt' : 'Fahrten'} in diesem Jahr`;
  const privatePill = p => p.reached ? ['Grenze erreicht', 'red'] : p.near ? ['nahe an der Grenze', 'orange'] : ['viele Fahrten', 'blue'];
  const duplicateNotes = list => (list || []).map(x => el('div', { class: 'small' }, pill('Bitte prüfen', 'orange'), ' ', x.text, x.userId ? [' · ', el('a', { href: '#/users/' + x.userId }, 'anderes Konto')] : null));

  function companyCard(c) {
    const yes = v => v ? 'ja' : 'nein';
    return el('div', { class: 'card' }, el('h2', {}, 'Unternehmen'), el('dl', { class: 'kv' },
      el('dt', {}, 'Firma'), el('dd', {}, c.name || '–'), el('dt', {}, 'Rechtsform'), el('dd', {}, c.legalForm || '–'),
      el('dt', {}, 'Anschrift'), el('dd', {}, [c.street, [c.zip, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '–'),
      el('dt', {}, 'USt-IdNr.'), el('dd', {}, c.vatId || '–'), el('dt', {}, 'Steuernummer'), el('dd', {}, c.taxNo || '–'),
      el('dt', {}, 'Register'), el('dd', {}, [c.registerNo, c.registerCourt].filter(Boolean).join(' · ') || '–'),
      el('dt', {}, 'Flotte'), el('dd', {}, c.fleetSize != null ? String(c.fleetSize) : '–'), el('dt', {}, 'Über 3,5 t'), el('dd', {}, yes(c.heavyVehicles)),
      c.heavyVehicles ? [el('dt', {}, 'GüKG-Erlaubnis / EU-Lizenz'), el('dd', {}, c.licenseNo || el('span', { class: 'pill red' }, 'fehlt'))] : null,
      el('dt', {}, 'Versicherung bestätigt'), el('dd', {}, c.insuranceConfirmed ? pill('ja', 'green') : pill('nein', 'red')),
      el('dt', {}, 'Gewerbenachweis'), el('dd', {}, c.tradeLicenseUploaded ? pill('hochgeladen', 'green') : pill('fehlt', 'red')),
      el('dt', {}, 'Angaben vollständig'), el('dd', {}, c.submitted ? pill('eingereicht', 'green') : pill('noch nicht eingereicht', 'orange')),
      el('dt', {}, 'Ansprechpartner'), el('dd', {}, `${c.contact.name} · ${c.contact.email} · ${c.contact.phone || '–'}`)),
      el('p', { class: 'muted small' }, 'Angaben mit dem Nachweis abgleichen (Name, Anschrift, Registernummer). Prüfen, ob die Versicherung Transportschäden abdeckt.'));
  }

  /** Prüfunterlagen: werden mit Anmeldung geladen (nicht öffentlich) und nur als Bild im Speicher angezeigt */
  function documentsCard(uid) {
    const body = el('div', {}, el('p', { class: 'muted small' }, 'Wird geladen …'));
    const card = el('div', { class: 'card' }, el('h2', {}, 'Prüfunterlagen'), body,
      el('p', { class: 'muted small' }, 'Nur für Administration sichtbar. Jeder Abruf steht im Audit-Protokoll. Bitte keine Kopien speichern.'));
    api('GET', `/staff/users/${encodeURIComponent(uid)}/documents`).then(async docs => {
      if (!docs.length) { body.replaceChildren(el('p', { class: 'muted small' }, 'Keine Unterlagen hochgeladen.')); return; }
      const items = await Promise.all(docs.map(async d => {
        let media;
        try {
          const res = await fetch(d.file, { headers: { authorization: 'Bearer ' + token } });
          if (!res.ok) throw new Error();
          const url = URL.createObjectURL(await res.blob());
          media = d.mime && d.mime.startsWith('image/') ? el('img', { src: url, alt: d.label }) : el('a', { href: url, target: '_blank', rel: 'noopener' }, 'Datei öffnen');
        } catch { media = el('span', { class: 'error small' }, 'Datei nicht verfügbar'); }
        return el('figure', { style: 'margin:0' }, media, el('figcaption', { class: 'small muted' }, `${d.label} · ${fmt(d.uploadedAt)}`));
      }));
      body.replaceChildren(el('div', { class: 'photos docs' }, items));
    }).catch(e => body.replaceChildren(el('p', { class: 'error small' }, e.message)));
    return card;
  }

  const clockDay = () => new Date().toLocaleDateString('de-DE', phone.matches ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const clockTime = ts => new Date(ts || Date.now()).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  setInterval(() => { const t = document.querySelector('.clock-t'); if (t) { t.textContent = clockTime(); document.querySelector('.clock-d').textContent = clockDay(); } }, 5000);

  /** Liniendiagramm mit gemeinsamer Achse: defs = [Schlüssel, Name, Farbklasse]. Fadenkreuz mit Maus, Finger oder Pfeiltasten, Tabelle als Alternative */
  function lineChart(series, defs) {
    const W = phone.matches ? 360 : innerWidth <= 1240 ? 440 : 680, H = phone.matches ? 190 : 210, pad = { l: 30, r: 10, t: 10, b: 24 }, n = series.length;
    const peak = Math.max(1, ...series.flatMap(d => defs.map(([k]) => d[k]))), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000].find(x => peak / x <= 4) || Math.ceil(peak / 4), top = Math.ceil(peak / step) * step;
    const ns = 'http://www.w3.org/2000/svg', svg = (tag, attrs, ...kids) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
    const x = i => pad.l + (W - pad.l - pad.r) * (n < 2 ? 0 : i / (n - 1)), y = v => pad.t + (H - pad.t - pad.b) * (1 - v / top), day = d => `${Number(d.date.slice(8, 10))}.${Number(d.date.slice(5, 7))}.`;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart lines', role: 'img', tabindex: 0, 'aria-label': `${defs.map(d => d[1]).join(' und ')}, letzte ${n} Tage` });
    for (let v = 0; v <= top; v += step) root.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: 'grid-line' }), svg('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'axis' }, String(v)));
    const marks = Math.min(n - 1, 4);
    for (let m = 0; m <= marks; m++) { const i = Math.round(m * (n - 1) / marks); root.append(svg('text', { x: x(i), y: H - 5, 'text-anchor': m === marks ? 'end' : m ? 'middle' : 'start', class: 'axis' }, day(series[i]))); }
    defs.slice().reverse().forEach(([k, , c]) => root.append(svg('polyline', { points: series.map((d, i) => `${x(i)},${y(d[k])}`).join(' '), class: 'ln ' + c })));
    const cross = svg('line', { y1: pad.t, y2: H - pad.b, class: 'cross' }), dots = defs.map(([, , c]) => svg('circle', { r: 4, class: 'dot ' + c })), tip = el('div', { class: 'chart-tip', role: 'status' });
    const hover = svg('g', { class: 'hover' }, cross, ...dots); root.append(hover);
    let at = n - 1;
    const show = i => { at = Math.max(0, Math.min(n - 1, i)); const d = series[at]; cross.setAttribute('x1', x(at)); cross.setAttribute('x2', x(at)); defs.forEach(([k], j) => { dots[j].setAttribute('cx', x(at)); dots[j].setAttribute('cy', y(d[k])); });
      tip.replaceChildren(el('strong', {}, day(d)), ...defs.map(([k, l, c]) => el('div', {}, el('i', { class: 'key-dot ' + c }), `${l}: ${d[k]}`))); tip.style.left = `${Math.min(78, Math.max(22, x(at) / W * 100))}%`; hover.classList.add('show'); tip.classList.add('show'); };
    const hide = () => { hover.classList.remove('show'); tip.classList.remove('show'); };
    root.addEventListener('pointermove', e => { const r = root.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) / r.width * W - pad.l) / (W - pad.l - pad.r) * (n - 1))); });
    root.addEventListener('pointerleave', hide); root.addEventListener('blur', hide); root.addEventListener('focus', () => { if (root.matches(':focus-visible')) show(at); });
    root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1)); } });
    return el('div', {}, el('div', { class: 'legend' }, defs.map(([k, l, c]) => el('span', {}, el('i', { class: 'key-dot ' + c }), l, el('b', {}, series.reduce((q, d) => q + d[k], 0))))), el('div', { class: 'chart-wrap' }, root, tip),
      el('details', {}, el('summary', { class: 'small' }, 'Als Tabelle anzeigen'), el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Tag', ...defs.map(d => d[1])].map(h => el('th', {}, h)))), el('tbody', {}, series.slice().reverse().map(d => el('tr', {}, el('td', {}, day(d)), defs.map(([k]) => el('td', {}, d[k])))))))));
  }

  /** Einfaches Säulendiagramm (eine Reihe): Titel benennt die Reihe, Hover-Tooltip je Säule, Tabelle als Alternative */
  function barChart(title, series, key, label) {
    const W = 720, H = 180, pad = { l: 28, r: 8, t: 10, b: 22 };
    const max = Math.max(1, ...series.map(x => x[key]));
    const step = (W - pad.l - pad.r) / series.length, bw = Math.max(2, Math.min(18, step - 2));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs, ...kids) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); kids.forEach(k => n.append(k)); return n; };
    const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${title}, letzte ${series.length} Tage`, class: 'chart' });
    const tip = el('div', { class: 'chart-tip', role: 'status' });
    [0, Math.ceil(max / 2), max].forEach(v => { root.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: 'grid-line' }), svg('text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'axis' }, String(v))); });
    series.forEach((d, i) => {
      const x = pad.l + i * step + (step - bw) / 2, v = d[key], h = Math.max(0, H - pad.b - y(v));
      const day = `${d.date.slice(8, 10)}.${d.date.slice(5, 7)}.`;
      const hit = svg('rect', { x: pad.l + i * step, y: pad.t, width: step, height: H - pad.t - pad.b, class: 'hit', tabindex: 0, 'aria-label': `${day}: ${label(v)}` });
      const show = () => { tip.textContent = `${day} · ${label(v)}`; tip.style.left = `${((pad.l + i * step + step / 2) / W) * 100}%`; tip.classList.add('show'); };
      hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show);
      hit.addEventListener('mouseleave', () => tip.classList.remove('show')); hit.addEventListener('blur', () => tip.classList.remove('show'));
      root.append(hit);
      if (v > 0) { const r = Math.min(4, bw / 2, h); root.append(svg('path', { class: 'bar', d: `M${x},${H - pad.b} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + bw - r} Q${x + bw},${y(v)} ${x + bw},${y(v) + r} V${H - pad.b} Z` })); }
      if (i % Math.ceil(series.length / 8) === 0) root.append(svg('text', { x: pad.l + i * step + step / 2, y: H - 6, 'text-anchor': 'middle', class: 'axis' }, day));
    });
    root.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: H - pad.b, y2: H - pad.b, class: 'base-line' }));
    return el('div', { class: 'card' }, el('h2', {}, title), el('div', { class: 'chart-wrap' }, root, tip),
      el('details', {}, el('summary', { class: 'small' }, 'Als Tabelle anzeigen'), el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Tag'), el('th', {}, 'Wert'))),
        el('tbody', {}, series.slice().reverse().map(d => el('tr', {}, el('td', {}, d.date.split('-').reverse().join('.')), el('td', {}, d[key]))))))));
  }

  /** Neues Selfie neben Ausweis-Vorderseite (und dem vorherigen Selfie), mit Anmeldung geladen */
  const MARKET_TABS = ['review', 'reported', 'active', 'removed', 'all', 'disputes', 'purchases', 'users', 'orders', 'business', 'shops', 'sites', 'ads', 'groups', 'helfer', 'promotions'];
  /** Reiter im Bereich Marktplatz. Läden, Webseiten, Anzeigen, Händler, Community und Meldungen zu Personen und Aufträgen stehen in eigenen Bereichen (AREAS), behalten aber ihre Adressen */
  const MARKET_OWN = ['review', 'reported', 'active', 'removed', 'all', 'disputes', 'purchases', 'promotions'];
  function marketTabs(st) {
    if (!MARKET_OWN.includes(st)) return null;
    const tab = (val, label) => el('button', { class: st === val ? 'on' : null, 'aria-pressed': String(st === val), onclick: () => { if (location.hash === '#/market/' + val) render(); else location.hash = '#/market/' + val; } }, label);
    return el('div', { class: 'tabs' }, tab('review', 'In Prüfung'), tab('reported', 'Gemeldet'), tab('active', 'Aktiv'), tab('removed', 'Entfernt'), tab('all', 'Alle'),
      el('span', { style: 'width:12px' }), tab('disputes', 'Streitfälle'), tab('purchases', 'Laufende Käufe'), tab('promotions', 'Werbung'));
  }
  const PST = { requested: ['angefragt', 'blue'], accepted: ['reserviert', 'orange'], paid: ['bezahlt', 'blue'], disputed: ['Problem gemeldet', 'red'], completed: ['abgeschlossen', 'green'], declined: ['abgelehnt', ''], cancelled: ['storniert', ''] };
  async function marketPurchases(st) {
    const list = await api('GET', '/staff/market/purchases?status=' + (st === 'disputes' ? 'disputed' : 'open'));
    const mod = can('market.moderate');
    const resolve = (p, outcome) => {
      let refund;
      if (outcome === 'partial') {
        refund = prompt(`Wie viel bekommt der Käufer zurück? (in €, weniger als ${euro(Math.round(p.price * 100))}; den Rest erhält der Verkäufer)`);
        if (!refund) return;
      }
      const note = prompt(outcome === 'complete' ? 'Begründung für den Abschluss (sehen Käufer und Verkäufer, mind. 5 Zeichen):' : outcome === 'partial' ? 'Begründung für die Teilerstattung (sehen Käufer und Verkäufer, mind. 5 Zeichen):' : 'Begründung für die Stornierung (sehen Käufer und Verkäufer, mind. 5 Zeichen):');
      if (note && note.trim().length >= 5) act(() => api('POST', `/staff/market/purchases/${p.id}/resolve`, { outcome, note: note.trim(), refund }), outcome === 'complete' ? 'Kauf abgeschlossen' : outcome === 'partial' ? 'Teilerstattung veranlasst' : 'Kauf storniert');
      else if (note) toast('Bitte eine Begründung mit mindestens 5 Zeichen angeben.');
    };
    const who = u => can('users.read') ? el('a', { href: '#/users/' + u.id }, u.name) : u.name;
    return [el('h1', {}, 'Marktplatz'), marketTabs(st),
      el('p', { class: 'muted small' }, 'Streitfälle: Käufer oder Verkäufer haben ein Problem gemeldet. Vor der Entscheidung den Chat ansehen (Nutzerprofil) und beide anhören. Bei privater Zahlung erstattet BringMove nichts; bei Zahlung über BringMove wird das Geld bis zur Entscheidung zurückgehalten.'),
      list.length ? list.map(p => el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, p.item ? p.item.title : '–'),
          el('div', { class: 'muted small' }, `${euro(Math.round(p.price * 100))} · ${p.handover === 'bringmove' ? 'Lieferung mit BringMove' : 'Abholung'} · Zahlung ${p.paymentMode === 'private' ? 'privat' : 'über BringMove'} · angefragt ${fmt(p.createdAt)}`)),
          pill(...(PST[p.status] || [p.status]))),
        el('div', { class: 'small' }, 'Käufer: ', who(p.buyer), ' · Verkäufer: ', who(p.seller)),
        el('div', { class: 'small muted' }, `Bestätigt – Verkäufer: ${p.sellerConfirmedAt ? fmt(p.sellerConfirmedAt) : 'nein'} · Käufer: ${p.buyerConfirmedAt ? fmt(p.buyerConfirmedAt) : 'nein'}${p.reservedUntil && p.status === 'accepted' ? ' · reserviert bis ' + fmt(p.reservedUntil) : ''}`),
        p.dispute ? el('p', {}, pill(`Problem (${p.dispute.by}, ${fmt(p.dispute.at)})`, 'red'), ' ', p.dispute.reason) : null,
        p.payment ? el('div', { class: 'small' }, p.payment.test ? pill('Testzahlung', 'orange') : null, ' ',
          p.payment.status ? `${p.payment.status === 'refunded' ? 'erstattet' : 'bezahlt'} ${fmt(p.payment.paidAt)} · ${p.payment.lines.map(l => `${l.label} ${euro(Math.round(l.amount * 100))}`).join(' + ')}${p.payment.payout ? ' · Auszahlung: ' + p.payment.payout.label : ''}` : 'noch nicht bezahlt',
          p.status === 'disputed' && p.payment.status === 'captured' ? el('div', { class: 'muted' }, '„Abschließen“ gibt die Auszahlung an den Verkäufer frei, „Teilerstattung“ gibt dem Käufer einen Teil zurück (Rest an den Verkäufer), „Stornieren“ erstattet dem Käufer alles.') : null) : null,
        el('details', {}, el('summary', { class: 'small' }, 'Verlauf'), el('ul', { class: 'small' }, p.history.map(h => el('li', {}, `${fmt(h.at)} – ${h.text}`)))),
        mod && p.status === 'disputed' ? el('div', { class: 'row', style: 'margin-top:10px' },
          el('button', { onclick: () => resolve(p, 'complete') }, 'Als verkauft abschließen'),
          p.payment && p.payment.status === 'captured' ? el('button', { onclick: () => resolve(p, 'partial') }, 'Teilerstattung') : null,
          el('button', { class: 'danger', onclick: () => resolve(p, 'cancel') }, 'Stornieren (Artikel wieder frei)')) : null))
        : empty(st === 'disputes' ? 'Keine Streitfälle. 🎉' : 'Keine laufenden Käufe.')];
  }
  async function marketPromotions() {
    const r = await api('GET', '/staff/market/promotions');
    return [el('h1', {}, 'Marktplatz'), marketTabs('promotions'),
      el('p', { class: 'muted small' }, 'Gekaufte Werbung für Inserate (Hochschieben 1,99 €, Hervorheben 2,99 €, Top-Anzeige 4,99 €). Entfernt das Team ein Inserat, werden nicht genutzte Werbetage automatisch anteilig erstattet. Umsatz abzüglich Erstattungen. Solange die Zahlung im Testmodus läuft, fließt kein echtes Geld.'),
      el('div', { class: 'grid' }, el('div', { class: 'card' }, el('div', { class: 'muted small' }, 'Letzte 30 Tage'), el('h2', { style: 'margin:4px 0 0' }, euro(Math.round(r.sum30 * 100))), el('div', { class: 'muted small' }, `${r.count30} Käufe`))),
      r.items.length ? el('table', {}, el('tr', {}, ['Gekauft', 'Inserat', 'Nutzer', 'Paket', 'Betrag', 'Läuft bis'].map(h => el('th', {}, h))),
        r.items.map(x => el('tr', {}, el('td', {}, fmt(x.at)), el('td', {}, x.title), el('td', {}, x.user), el('td', {}, x.label), el('td', {}, euro(Math.round(x.amount * 100)), x.test ? ' ' : null, x.test ? pill('Testzahlung', 'orange') : null, x.refunded ? el('div', { class: 'muted small' }, `${euro(Math.round(x.refunded * 100))} erstattet`) : null), el('td', {}, x.until ? fmt(x.until) : '–'))))
        : el('p', { class: 'muted' }, 'Noch keine Werbung gekauft.')];
  }
  /* Dringlichkeit einer Meldung (Ampel, backend/src/moderation.ts) */
  const TRIAGE = { red: ['Rot – zuerst prüfen', 'red'], yellow: ['Gelb – prüfen', 'orange'], green: ['Grün – normal', 'green'] };
  const triagePick = r => can('market.moderate') ? el('select', { 'aria-label': 'Dringlichkeit', style: 'width:auto;margin:0 8px 0 0', onchange: e => act(() => api('POST', `/staff/reports/${r.id}/triage`, { triage: e.target.value }), 'Einstufung gespeichert') },
    Object.entries(TRIAGE).map(([k, v]) => el('option', { value: k, selected: k === r.triage ? 'selected' : null }, v[0]))) : pill(...TRIAGE[r.triage]);
  async function marketUserReports() {
    const list = await api('GET', '/staff/market/user-reports');
    const mod = can('market.moderate');
    return [el('h1', {}, 'Gemeldete Nutzer'),
      el('p', { class: 'muted small' }, 'Gemeldete Konten. Sperren geht im Nutzerprofil (ab Administration). Danach hier „Maßnahme ergriffen“ – die Melder werden informiert.'),
      list.length ? list.map(x => el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, can('users.read') ? el('a', { href: '#/users/' + x.user.id }, x.user.name) : x.user.name),
          el('div', { class: 'muted small' }, [x.user.email, ROLE[x.user.role]].filter(Boolean).join(' · '))), el('div', {}, pill(...TRIAGE[x.triage]), ' ', x.user.blocked ? pill('gesperrt', 'red') : pill(`${x.count} Meldung${x.count === 1 ? '' : 'en'}`, 'orange'))),
        el('ul', { class: 'small' }, x.reports.map(r => el('li', {}, triagePick(r), `${r.reason} (${r.by}, ${fmt(r.at)})`,
          // Meldungen aus dem Chat enthalten die letzten Nachrichten des Gemeldeten als Beleg (mehrzeilig)
          r.details ? el('div', { class: 'muted', style: 'white-space:pre-wrap;margin:4px 0 8px' }, r.details) : null))),
        mod ? el('div', { class: 'row' },
          el('button', { onclick: () => act(() => api('POST', `/staff/market/user-reports/${x.user.id}/close`, { status: 'dismissed' }), 'Meldungen geschlossen') }, 'Kein Verstoß'),
          el('button', { class: 'danger', onclick: () => { const n = prompt('Welche Maßnahme? (intern, z. B. „Konto gesperrt“)'); if (n !== null) act(() => api('POST', `/staff/market/user-reports/${x.user.id}/close`, { status: 'actioned', note: n }), 'Meldungen geschlossen'); } }, 'Maßnahme ergriffen')) : null))
        : empty('Keine gemeldeten Nutzer.')];
  }
  async function marketOrderReports() {
    const list = await api('GET', '/staff/market/order-reports');
    const mod = can('market.moderate');
    const close = (x, body, done) => act(() => api('POST', `/staff/market/order-reports/${encodeURIComponent(x.order.id)}/close`, body), done);
    return [el('h1', {}, 'Gemeldete Aufträge'),
      el('p', { class: 'muted small' }, 'Gemeldete Transportaufträge. „Auftrag sperren“ beendet ihn vor der Abholung, informiert beide Seiten mit deinem Grund und erstattet die Servicegebühr. Konten sperren geht im Nutzerprofil (ab Administration).'),
      list.length ? list.map(x => el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, can('orders.read') ? el('a', { href: '#/orders/' + x.order.id }, x.order.title) : x.order.title),
          x.order.customer ? el('div', { class: 'muted small' }, 'Auftraggeber: ', can('users.read') ? el('a', { href: '#/users/' + x.order.customer.id }, x.order.customer.name) : x.order.customer.name) : null), el('div', {}, pill(...TRIAGE[x.triage]), ' ', pill(`${x.count} Meldung${x.count === 1 ? '' : 'en'}`, 'orange'))),
        x.order.notes ? el('p', { class: 'small' }, 'Hinweise im Auftrag: ' + x.order.notes) : null,
        el('ul', { class: 'small' }, x.reports.map(r => el('li', {}, triagePick(r), `${r.reason} (${r.by}, ${fmt(r.at)})`, r.details ? el('div', { class: 'muted', style: 'white-space:pre-wrap;margin:4px 0 8px' }, r.details) : null))),
        mod ? el('div', { class: 'row' },
          el('button', { onclick: () => close(x, { status: 'dismissed' }, 'Meldungen geschlossen') }, 'Kein Verstoß'),
          el('button', { onclick: () => { const n = prompt('Welche Maßnahme? (intern, z. B. „Konto gesperrt“)'); if (n !== null) close(x, { status: 'actioned', note: n }, 'Meldungen geschlossen'); } }, 'Maßnahme ergriffen'),
          x.order.canBlock ? el('button', { class: 'danger', onclick: () => { const n = prompt('Auftrag sperren? Grund (sehen beide Seiten, mind. 5 Zeichen):'); if (n !== null) close(x, { block: true, note: n }, 'Auftrag gesperrt'); } }, 'Auftrag sperren') : null) : null))
        : empty('Keine gemeldeten Aufträge.')];
  }
  /* Laden-Profile (backend/src/shops.ts): ansehen, ausblenden, Bewertungen ausblenden */
  /* Kostenlose Webseiten von Geschäften (backend/src/local.ts): neue und geänderte Angaben prüfen, ausblenden */
  async function marketSites() {
    const list = await api('GET', '/staff/local'), waiting = list.filter(x => x.waiting), rest = list.filter(x => !x.waiting);
    const ask = (x, text, go) => { const reason = prompt(text); if (reason && reason.trim().length >= 5) act(() => go(reason.trim()), 'Gespeichert'); else if (reason) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.'); };
    const rows = d => [['Name', d.name], ['Adresse', [d.contact.street, d.contact.zip, d.contact.city].filter(Boolean).join(' ')], ['Telefon', d.contact.phone], ['E-Mail', d.contact.email], ['Firma', [d.imprint.company, d.imprint.legalForm].filter(Boolean).join(', ')], ['Vertreten durch', d.imprint.representative], ['Register', [d.imprint.registerCourt, d.imprint.registerNo].filter(Boolean).join(' ')], ['USt-IdNr.', d.imprint.vatId]];
    const card = x => { const before = x.before && rows(x.before);
      return el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, x.name), el('div', { class: 'muted small' }, x.branch + (x.test ? ' · Testseite' : ''))),
          pill(...(x.hiddenReason ? ['ausgeblendet', 'red'] : x.waiting ? [x.before ? 'Änderung prüfen' : 'neu, prüfen', 'orange'] : x.online ? ['online', 'green'] : ['pausiert', '']))),
        el('table', {}, rows(x).map(([k, v], i) => v || (before && before[i][1]) ? el('tr', {}, el('td', { class: 'muted small' }, k), el('td', {}, v || '–', before && before[i][1] !== v ? el('div', { class: 'small muted' }, 'bisher: ' + (before[i][1] || '–')) : null)) : null)),
        x.about ? el('p', { class: 'small' }, x.about) : null, x.hiddenReason ? el('p', { class: 'small error' }, 'Ausgeblendet: ' + x.hiddenReason) : null,
        el('div', { class: 'row' }, el('a', { href: x.waiting ? x.previewUrl : x.url, target: '_blank', rel: 'noopener' }, 'Seite ansehen'),
          x.waiting && can('market.business') ? [el('button', { onclick: () => { if (confirm(`„${x.name}“ freigeben? Die Seite ist danach öffentlich.`)) act(() => api('POST', `/staff/local/${x.id}/review`, { ok: true }), 'Webseite ist online'); } }, 'Freigeben'),
            el('button', { class: 'secondary', onclick: () => ask(x, 'Was soll das Geschäft ändern? (mind. 5 Zeichen, wird angezeigt)', reason => api('POST', `/staff/local/${x.id}/review`, { ok: false, reason })) }, 'Ablehnen')] : null,
          can('market.moderate') ? (x.hiddenReason ? el('button', { class: 'secondary', onclick: () => act(() => api('POST', `/staff/local/${x.id}/visibility`, { hidden: false }), 'Wieder sichtbar') }, 'Wieder einblenden')
            : el('button', { class: 'danger', onclick: () => ask(x, 'Grund (sieht das Geschäft, mind. 5 Zeichen):', reason => api('POST', `/staff/local/${x.id}/visibility`, { hidden: true, reason })) }, 'Ausblenden')) : null)); };
    return [el('h1', {}, 'Webseiten'),
      el('p', { class: 'muted small' }, 'Kostenlose Webseiten von Geschäften. Prüfe vor der Freigabe, ob es das Geschäft gibt und Name, Adresse und Impressum zusammenpassen. Texte und Bilder können Geschäfte danach ohne neue Prüfung ändern.'),
      waiting.length ? [el('h2', {}, `Wartet auf Prüfung (${waiting.length})`), waiting.map(card)] : null, rest.length ? [el('h2', {}, 'Veröffentlicht'), rest.map(card)] : null, list.length ? null : empty('Noch keine Webseiten eingereicht.')];
  }
  /* Bezahlte Anzeigen von Geschäften (backend/src/bizads.ts): prüfen, Geldeingang bestätigen, beenden */
  async function marketAds() {
    const d = await api('GET', '/staff/biz-ads'), ok = can('market.business');
    const STATE = { review: ['prüfen', 'orange'], accepted: ['Zahlung offen', 'orange'], running: ['läuft', 'green'], ended: ['beendet', ''], rejected: ['abgelehnt', ''], cancelled: ['geschlossen', ''] };
    const why = (text, go) => { const r = prompt(text); if (r && r.trim().length >= 5) act(() => go(r.trim()), 'Gespeichert'); else if (r) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.'); };
    const send = (x, action, body) => api('POST', `/staff/biz-ads/${x.id}/${action}`, body || {}), sum = x => euro(Math.round(x.amount * 100));
    const card = x => el('div', { class: 'card' },
      el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, x.title), el('div', { class: 'muted small' }, `${x.shop} · ${x.placeName}, ${x.sizeName.toLowerCase()} · ${sum(x)} · bestellt ${fmt(x.at)}`)), pill(...STATE[x.status])),
      el('div', { class: 'row', style: 'align-items:flex-start;margin-top:10px' }, x.image ? el('img', { src: x.image, alt: 'Bild der Anzeige', style: 'width:110px;height:80px;object-fit:cover;border-radius:8px' }) : null, el('p', { style: 'margin:0;flex:1;min-width:180px' }, x.text)),
      x.status === 'accepted' ? el('p', { class: 'small' }, `Verwendungszweck ${x.code}, zahlbar bis ${fmt(x.dueAt)}`) : null,
      x.startsAt ? el('p', { class: 'small muted' }, `Laufzeit ${fmt(x.startsAt)} bis ${fmt(x.endsAt)} · gesehen: ${x.seen} · angetippt: ${x.taps}${x.invoice ? ` · Rechnung ${x.invoice}` : ''}`) : null,
      x.reason ? el('p', { class: 'small muted' }, 'Grund: ' + x.reason) : null,
      el('div', { class: 'row', style: 'margin-top:12px' }, x.url ? el('a', { href: x.url, target: '_blank', rel: 'noopener' }, 'Seite des Geschäfts') : null,
        ok && x.status === 'review' ? [el('button', { onclick: () => act(() => send(x, 'accept'), 'Freigegeben, das Geschäft bekommt jetzt die Bankverbindung') }, 'Anzeige freigeben'),
          el('button', { class: 'secondary', onclick: () => why('Was soll das Geschäft ändern? (mind. 5 Zeichen, wird angezeigt)', reason => send(x, 'reject', { reason })) }, 'Ablehnen')] : null,
        ok && x.status === 'accepted' ? el('button', { onclick: () => { if (confirm(`Sind ${sum(x)} mit dem Verwendungszweck ${x.code} auf dem Konto? Danach läuft die Anzeige 7 Tage, und die Rechnung wird erstellt.`)) act(() => send(x, 'paid'), 'Anzeige läuft, Rechnung ist erstellt'); } }, 'Geld ist da') : null,
        ok && ['accepted', 'running'].includes(x.status) ? el('button', { class: 'danger', onclick: () => why('Grund (sieht das Geschäft, mind. 5 Zeichen). Schon bezahltes Geld überweist du selbst zurück.', reason => send(x, 'stop', { reason })) }, 'Beenden') : null));
    const now = d.ads.filter(x => ['review', 'accepted', 'running'].includes(x.status)), old = d.ads.filter(x => !now.includes(x));
    return [el('h1', {}, 'Anzeigen'),
      el('p', { class: 'muted small' }, `Preise für 7 Tage: ${d.places.map(p => `${p.name} ${p.sizes.map(s => `${s.name.toLowerCase()} ${s.price == null ? 'offen' : euro(Math.round(s.price * 100))}`).join(', ')}`).join(' · ')}. ${d.live ? 'Geschäfte können bestellen.' : 'Noch ausgeschaltet, der Inhaber schaltet Werbung unter „Schalter“ ein.'}`),
      d.ready ? null : el('div', { class: 'card' }, 'Bestellen geht erst, wenn Bankverbindung und Rechnungsangaben auf Render eingetragen sind (INVOICE_NAME, INVOICE_ADDRESS, INVOICE_IBAN, INVOICE_TAX_ID, INVOICE_VAT).'),
      now.map(card), old.length ? [el('h2', {}, 'Frühere Anzeigen'), old.map(card)] : null, d.ads.length ? null : empty('Noch keine Anzeigen bestellt.')];
  }
  /* Gruppen für Orte und Hochschulen (backend/src/groups.ts): Meldungen, Anfragen, Admins ernennen, Gruppen anlegen */
  async function marketGroups() {
    const d = await api('GET', '/staff/groups'), mod = can('market.moderate'), boss = can('market.business'), open = marketGroups.open;
    const people = open && d.groups.some(g => g.id === open) ? await api('GET', `/staff/groups/${open}/members`) : [];
    const ask = (text, old, min) => { const v = prompt(text, old || ''); if (v === null) return null; if (v.trim().length >= min) return v.trim(); toast(`Bitte mindestens ${min} Zeichen angeben.`); return null; };
    const close = (x, body, done) => act(() => api('POST', `/staff/group-reports/${x.type}/${x.id}/close`, body), done);
    const person = (g, p, action, label, cls) => el('button', { class: cls || 'secondary', onclick: () => { if (action !== 'remove' || confirm(`${p.name} aus „${g.name}“ entfernen?`)) act(() => api('POST', `/staff/groups/${g.id}/members/${p.id}`, { action }), 'Gespeichert'); } }, label);
    const create = () => { const name = ask('Name der Gruppe (z. B. Griesheim):', '', 3); if (!name) return; const kind = confirm('Ist das eine Hochschule? OK = Hochschule, Abbrechen = Ort') ? 'campus' : 'place';
      const about = ask('Kurze Beschreibung (mind. 10 Zeichen):', kind === 'place' ? `Für alle aus ${name}: zusammen transportieren, beim Umzug helfen, Fahrten teilen.` : 'Für Studierende und Beschäftigte. Keine offizielle Gruppe der Hochschule.', 10); if (about) act(() => api('POST', '/staff/groups', { name, about, kind }), 'Gruppe angelegt'); };
    const who = p => can('users.read') ? el('a', { href: '#/users/' + p.id }, p.name) : p.name;
    return [el('h1', {}, 'Community'),
      el('p', { class: 'muted small' }, d.live ? 'Gruppen sind in der App sichtbar.' : 'Gruppen sind in der App noch ausgeschaltet (der Inhaber schaltet sie unter „Schalter“ ein). Du kannst sie hier schon vorbereiten.'),
      d.reports.length ? el('h2', {}, `Gemeldet (${d.reports.length})`) : null,
      d.reports.map(x => el('div', { class: 'card' }, el('div', { class: 'row between' }, el('div', {}, el('strong', {}, `${x.type === 'grouppost' ? 'Beitrag' : 'Antwort'}${x.group ? ` in „${x.group}“` : ''}`), x.author ? el('div', { class: 'muted small' }, 'Von: ', who(x.author)) : null), el('div', {}, pill(...TRIAGE[x.triage]), ' ', pill(`${x.count} Meldung${x.count === 1 ? '' : 'en'}`, 'orange'))),
        x.title ? el('strong', {}, x.title) : null, x.text ? el('p', { style: 'white-space:pre-wrap' }, x.text) : el('p', { class: 'muted small' }, 'Der Inhalt ist schon gelöscht. Der Text steht in der Meldung.'),
        x.photos.length ? el('div', { class: 'row' }, x.photos.map((u, i) => el('a', { href: u, target: '_blank', rel: 'noopener' }, el('img', { src: u, alt: `Foto ${i + 1}`, style: 'width:110px;height:110px;object-fit:cover;border-radius:8px' })))) : null,
        el('ul', { class: 'small' }, x.reports.map(r => el('li', {}, triagePick(r), `${r.reason} (${r.by}, ${fmt(r.at)})`, r.details ? el('div', { class: 'muted', style: 'white-space:pre-wrap;margin:4px 0 8px' }, r.details) : null))),
        mod ? el('div', { class: 'row' }, el('button', { onclick: () => close(x, { status: 'dismissed' }, 'Meldungen geschlossen') }, 'Kein Verstoß'),
          x.text ? el('button', { class: 'danger', onclick: () => { const reason = ask('Grund (sieht die Person, mind. 5 Zeichen):', '', 5); if (reason) close(x, { remove: true, reason }, 'Gelöscht'); } }, 'Löschen') : el('button', { onclick: () => close(x, { status: 'actioned' }, 'Meldungen geschlossen') }, 'Maßnahme ergriffen')) : null)),
      el('div', { class: 'row between' }, el('h2', {}, `Gruppen (${d.groups.length})`), boss ? el('button', { onclick: create }, 'Gruppe anlegen') : null),
      d.groups.map(g => el('div', { class: 'card group-card' }, el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, g.name), el('div', { class: 'muted small' }, `${g.kind === 'campus' ? 'Hochschule' : 'Ort'} · ${g.members} Mitglieder · ${g.posts} Beiträge · Beitritt ${g.join === 'open' ? 'offen' : 'auf Anfrage'}`)),
        el('div', {}, g.hidden ? pill('ausgeblendet', 'red') : null, ' ', g.waiting ? pill(`${g.waiting} Anfrage${g.waiting === 1 ? '' : 'n'}`, 'orange') : null)),
        el('p', { class: 'small' }, g.about), el('div', { class: 'small muted' }, 'Admins: ', g.admins.length ? g.admins.map((p, i) => [i ? ', ' : '', who(p)]) : 'noch keiner, Anfragen beantwortet das Team'),
        el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'secondary', onclick: () => { marketGroups.open = open === g.id ? null : g.id; render(); } }, open === g.id ? 'Mitglieder schließen' : 'Mitglieder'),
          boss ? [el('button', { class: 'secondary', onclick: () => act(() => api('POST', `/staff/groups/${g.id}`, { join: g.join === 'open' ? 'request' : 'open' }), 'Gespeichert') }, g.join === 'open' ? 'Beitritt nur auf Anfrage' : 'Beitritt öffnen'),
            el('button', { class: 'secondary', onclick: () => { const about = ask('Beschreibung (mind. 10 Zeichen):', g.about, 10); if (about) act(() => api('POST', `/staff/groups/${g.id}`, { about }), 'Gespeichert'); } }, 'Text ändern'),
            el('button', { class: 'secondary', onclick: () => act(() => api('POST', `/staff/groups/${g.id}`, { hidden: !g.hidden }), 'Gespeichert') }, g.hidden ? 'Wieder einblenden' : 'Ausblenden')] : null,
          mod && g.ownCover ? [el('a', { href: g.ownCover, target: '_blank', rel: 'noopener' }, 'Titelbild ansehen'), el('button', { class: 'secondary', onclick: () => { if (confirm(`Eigenes Titelbild von „${g.name}“ entfernen?`)) act(() => api('POST', `/staff/groups/${g.id}`, { dropCover: true }), 'Titelbild entfernt'); } }, 'Titelbild entfernen')] : null),
        open === g.id ? (people.length ? el('table', {}, people.map(p => el('tr', {}, el('td', {}, who(p), ' ', p.waiting ? pill('Anfrage', 'orange') : p.admin ? pill('Admin', 'blue') : null), el('td', { class: 'small muted' }, fmt(p.since)), el('td', {}, el('div', { class: 'row' },
          p.waiting ? (mod ? [person(g, p, 'accept', 'Annehmen', ' '), person(g, p, 'decline', 'Ablehnen')] : null) : [boss ? person(g, p, p.admin ? 'member' : 'admin', p.admin ? 'Admin zurückstufen' : 'Zum Admin machen') : null, mod ? person(g, p, 'remove', 'Entfernen', 'danger') : null]))))) : el('p', { class: 'muted small' }, 'Noch keine Mitglieder.')) : null))];
  }
  /* Helfer & Handwerker (backend/src/services.ts): Anfragen und eingetragene Helfer, unzulässige Anfragen beenden */
  async function services() {
    const d = await api('GET', '/staff/services'), mod = can('market.moderate');
    const STATE = { open: ['offen', 'orange'], booked: ['gebucht', 'blue'], done: ['erledigt', 'green'], cancelled: ['abgesagt', ''], expired: ['abgelaufen', ''] }, BY = { customer: 'Kunde', helper: 'Helfer', team: 'Team' };
    const remove = j => { const reason = prompt(`„${j.title}“ beenden? Grund (sehen Kunde und Helfer, mind. 5 Zeichen):`); if (reason && reason.trim().length >= 5) act(() => api('POST', `/staff/services/jobs/${j.id}/remove`, { reason: reason.trim() }), 'Anfrage entfernt'); else if (reason !== null) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.'); };
    const person = p => el('a', { href: `#/users/${p.id}` }, p.name);
    return [d.live ? null : el('div', { class: 'card' }, d.directPay ? 'Der Bereich ist ausgeschaltet. Der Inhaber schaltet ihn unter Einstellungen → Schalter ein.' : 'Der Bereich ist zu, solange Kunden über BringMove bezahlen. Für Helfer gibt es diese Zahlung noch nicht.'),
      el('p', { class: 'muted' }, `${d.counts.helpers} Helfer aktiv · ${d.counts.open} offen · ${d.counts.booked} gebucht · ${d.counts.done} erledigt`),
      el('h2', {}, 'Anfragen'), !d.jobs.length ? empty('Noch keine Anfragen.') : null,
      d.jobs.map(j => el('div', { class: 'card', 'data-job': j.id }, el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, j.title), el('div', { class: 'muted small' }, `${j.kindLabel} · ${j.when} · ${j.zip} ${j.place}`)), pill(...STATE[j.status])),
        j.details ? el('p', { class: 'small' }, j.details) : null, j.photos.length ? el('div', { class: 'row' }, j.photos.map((p, i) => el('a', { href: p, target: '_blank', rel: 'noopener' }, `Foto ${i + 1}`))) : null,
        el('div', { class: 'small muted' }, 'Kunde: ', person(j.customer), j.helper ? [' · Helfer: ', person(j.helper), j.price != null ? ` · ${euro(j.price)}` : ''] : ` · ${j.offers} ${j.offers === 1 ? 'Angebot' : 'Angebote'}`),
        j.reason ? el('div', { class: 'small muted' }, `Beendet von ${BY[j.cancelledBy] || '–'}: ${j.reason}`) : null,
        mod && ['open', 'booked'].includes(j.status) ? el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'danger', onclick: () => remove(j) }, 'Anfrage entfernen')) : null)),
      el('h2', {}, 'Helfer'), !d.helpers.length ? empty('Noch hat sich niemand als Helfer eingetragen.') : null,
      d.helpers.map(h => el('div', { class: 'card' }, el('div', { class: 'row between' }, el('b', {}, person(h)), h.active ? pill('aktiv', 'green') : pill('pausiert', '')), el('div', { class: 'small muted' }, `${h.skills.join(', ') || 'keine Arbeit ausgewählt'} · ${h.done} erledigt${h.rating != null ? ` · ${String(h.rating).replace('.', ',')} Sterne (${h.ratingCount})` : ''}`), h.about ? el('p', { class: 'small' }, h.about) : null))];
  }
  async function marketShops() {
    const list = await api('GET', '/staff/shops').catch(e => { if (e.code === 'not_found') return null; throw e; });
    if (!list) return [empty('Läden sind im Live-Betrieb noch ausgeschaltet.')];
    const mod = can('market.moderate'), rev = can('reviews.moderate');
    const show = x => x.hiddenReason ? ['ausgeblendet', 'red'] : x.visible ? ['sichtbar', 'green'] : x.published ? ['wartet auf Händlerprofil', 'orange'] : ['vom Laden ausgeschaltet', ''];
    const hide = x => {
      const reason = prompt('Grund (sieht der Laden, mind. 5 Zeichen):');
      if (reason && reason.trim().length >= 5) act(() => api('POST', `/staff/shops/${x.id}/visibility`, { hidden: true, reason: reason.trim() }), 'Laden ausgeblendet');
      else if (reason) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.');
    };
    const planPill = x => x.plan.plan === 'free' ? pill('Kostenlos', '') : pill(`${x.plan.name}${x.plan.interval === 'grant' ? ' (Test)' : ''} bis ${fmt(x.plan.endsAt)}${x.plan.cancelled ? ', gekündigt' : ''}`, 'blue');
    const grant = (x, plan, name) => {
      const d = prompt(`${name} kostenlos testen lassen. Wie viele Tage?`, '90');
      if (d) act(() => api('POST', `/staff/shops/${x.id}/plan`, { plan, days: Number(d) }), 'Testzeitraum freigeschaltet');
    };
    // Abo-Bestellungen per Überweisung: erst das Konto prüfen, dann bestätigen (planorders.ts)
    const orders = can('market.business') ? await api('GET', '/staff/shop-orders') : [];
    const orderCard = o => el('div', { class: 'card' },
      el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, `${euro(Math.round(o.amount * 100))} von ${o.shop}`),
        el('div', { class: 'muted small' }, `${o.label} · Verwendungszweck ${o.code} · bestellt ${fmt(o.at)} · Frist ${fmt(o.dueAt)}`)), pill('Zahlung offen', 'orange')),
      el('div', { class: 'row' },
        el('button', { onclick: () => { if (confirm(`Sind ${euro(Math.round(o.amount * 100))} mit dem Verwendungszweck ${o.code} auf dem Konto? Danach läuft das Abo und die Rechnung wird erstellt.`)) act(() => api('POST', `/staff/shop-orders/${o.id}/paid`, { confirm: true }), 'Zahlung bestätigt, Abo ist freigeschaltet'); } }, 'Zahlung eingegangen'),
        el('button', { class: 'secondary', onclick: () => { if (confirm(`Bestellung ${o.code} ohne Zahlung schließen?`)) act(() => api('POST', `/staff/shop-orders/${o.id}/cancel`, {}), 'Bestellung geschlossen'); } }, 'Schließen')));
    return [el('h1', {}, 'Läden'),
      orders.length ? [el('h2', {}, `Abo-Zahlungen offen (${orders.length})`), orders.map(orderCard), el('h2', {}, 'Läden')] : null,
      el('p', { class: 'muted small' }, 'Laden-Profile mit Artikeln, Neuigkeiten und Bewertungen. Sichtbar nur mit freigegebenem Händlerprofil. Meldungen stehen unter „Gemeldete Nutzer“.'),
      list.length ? list.map(x => el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, x.name),
          el('div', { class: 'muted small' }, `${x.categoryName} · ${[x.street, x.zip, x.city].filter(Boolean).join(' ')} · ${x.articleCount} Artikel · ${x.followers} Follower · ${x.rating == null ? 'keine Bewertung' : `${String(x.rating).replace('.', ',')} Sterne (${x.ratingCount})`}`)), pill(...show(x))),
        el('div', { class: 'row' }, planPill(x), x.plan.payments.length ? el('span', { class: 'muted small' }, `${x.plan.payments.length} Abo-Zahlung${x.plan.payments.length === 1 ? '' : 'en'}${x.plan.payments.every(p => p.test) ? ' (Test, kein Geld)' : ''}`) : null,
          can('market.business') && (x.plan.plan === 'free' || x.plan.interval === 'grant') ? [el('button', { class: 'link', onclick: () => grant(x, 'plus', 'Plus') }, 'Plus testen lassen'), el('button', { class: 'link', onclick: () => grant(x, 'business', 'Business') }, 'Business testen lassen'),
            x.plan.plan !== 'free' ? el('button', { class: 'link', onclick: () => { if (confirm('Testzeitraum jetzt beenden?')) act(() => api('POST', `/staff/shops/${x.id}/plan`, { plan: 'free' }), 'Testzeitraum beendet'); } }, 'Test beenden') : null] : null),
        x.about ? el('p', { class: 'small' }, x.about) : null,
        x.hiddenReason ? el('p', { class: 'small error' }, 'Ausgeblendet: ' + x.hiddenReason) : null,
        x.reviews.length ? el('details', {}, el('summary', { class: 'small' }, `Bewertungen (${x.reviews.length})`), el('ul', { class: 'small' }, x.reviews.map(r => el('li', {}, `${r.stars} Sterne, ${r.name}, ${fmt(r.at)}${r.hidden ? ' (ausgeblendet)' : ''}${r.comment ? ': ' + r.comment : ''} `,
          rev ? el('button', { class: 'link', onclick: () => act(() => api('POST', `/staff/shops/reviews/${r.id}/visibility`, { hidden: !r.hidden }), 'Gespeichert') }, r.hidden ? 'Einblenden' : 'Ausblenden') : null)))) : null,
        el('div', { class: 'row' }, can('users.read') ? el('a', { href: '#/users/' + x.userId }, 'Konto ansehen') : null,
          mod ? (x.hiddenReason ? el('button', { onclick: () => act(() => api('POST', `/staff/shops/${x.id}/visibility`, { hidden: false }), 'Laden wieder sichtbar') }, 'Wieder einblenden') : el('button', { class: 'danger', onclick: () => hide(x) }, 'Ausblenden')) : null)))
        : empty('Noch keine Läden.')];
  }
  async function marketBusinesses() {
    const list = await api('GET', '/staff/market/businesses?status=' + (views.market.bst || 'pending'));
    const ok = can('market.business');
    const sub = (val, label) => el('button', { class: (views.market.bst || 'pending') === val ? 'on' : null, onclick: () => { views.market.bst = val; render(); } }, label);
    const BST = { pending: ['in Prüfung', 'blue'], approved: ['freigegeben', 'green'], rejected: ['abgelehnt', 'red'] };
    const line = (k, v) => v ? el('div', { class: 'small' }, el('b', {}, k + ': '), v) : null;
    return [el('h1', {}, 'Händler'),
      el('p', { class: 'muted small' }, 'Händlerprofile mit Pflichtangaben. Prüfen: Firma, Rechtsform, Register/USt-IdNr. plausibel, Widerrufsbelehrung vollständig. Freigeben/Ablehnen ab Administration.'),
      el('div', { class: 'tabs' }, sub('pending', 'In Prüfung'), sub('approved', 'Freigegeben'), sub('rejected', 'Abgelehnt'), sub('all', 'Alle')),
      list.length ? list.map(x => { const p = x.profile; return el('div', { class: 'card' },
        el('div', { class: 'row between' }, el('div', {}, el('h2', { style: 'margin:0' }, `${p.name} (${p.legalForm})`), el('div', { class: 'muted small' }, `${x.account} · eingereicht ${fmt(x.submittedAt)} · ${x.items} Inserat(e)`)), pill(...BST[x.status])),
        line('Anschrift', `${p.street}, ${p.zip} ${p.city}`), line('Vertreten durch', p.representative), line('Kontakt', `${p.email} · ${p.phone}`),
        line('Register', p.registerNo ? `${p.registerCourt || ''} ${p.registerNo}` : 'ohne Registereintrag'), line('USt', p.vatId || 'Kleinunternehmer (§ 19 UStG)'),
        el('details', {}, el('summary', { class: 'small' }, 'Widerrufsbelehrung' + (p.terms ? ' und AGB' : '')), el('p', { class: 'small', style: 'white-space:pre-wrap' }, p.withdrawal), p.terms ? el('p', { class: 'small', style: 'white-space:pre-wrap' }, p.terms) : null),
        x.rejectReason ? el('p', { class: 'small error' }, 'Abgelehnt: ' + x.rejectReason) : null,
        x.reviewedBy ? el('p', { class: 'muted small' }, `Entschieden von ${x.reviewedBy}, ${fmt(x.reviewedAt)}`) : null,
        ok && x.status === 'pending' ? el('div', { class: 'row' },
          el('button', { onclick: () => act(() => api('POST', `/staff/market/businesses/${x.userId}/approve`), 'Händlerprofil freigegeben') }, 'Freigeben'),
          el('button', { class: 'danger', onclick: () => { const r = prompt('Grund der Ablehnung (sieht der Händler, mind. 5 Zeichen):'); if (r && r.trim().length >= 5) act(() => api('POST', `/staff/market/businesses/${x.userId}/reject`, { reason: r.trim() }), 'Abgelehnt'); else if (r) toast('Bitte einen Grund mit mindestens 5 Zeichen angeben.'); } }, 'Ablehnen')) : null); })
        : empty('Keine Händlerprofile in dieser Liste.')];
  }
  /** Inseratsfotos (über fetch geladen, damit die strenge CSP greift und Uploads mit Anmeldung funktionieren) */
  function itemPhotos(urls) {
    const box = el('div', { class: 'photos' });
    (urls || []).slice(0, 6).forEach(async (u, n) => {
      try { const res = await fetch(u, { headers: { authorization: 'Bearer ' + token } }); if (!res.ok) throw new Error(); box.append(el('img', { src: URL.createObjectURL(await res.blob()), alt: `Foto ${n + 1}` })); }
      catch { box.append(el('span', { class: 'error small' }, `Foto ${n + 1} nicht verfügbar`)); }
    });
    return box;
  }
  function selfieCompare(uid) {
    const box = el('div', { class: 'photos docs' }, el('span', { class: 'muted small' }, 'Fotos werden geladen …'));
    api('GET', `/staff/users/${encodeURIComponent(uid)}/documents`).then(async docs => {
      const selfies = docs.filter(d => d.kind === 'selfie'), id = docs.find(d => d.kind === 'id_front');
      const pick = [[selfies[0], 'Neues Selfie'], [id, 'Ausweis Vorderseite'], [selfies[1], 'Vorheriges Selfie']].filter(([d]) => d);
      const figs = await Promise.all(pick.map(async ([d, label]) => {
        try {
          const res = await fetch(d.file, { headers: { authorization: 'Bearer ' + token } }); if (!res.ok) throw new Error();
          return el('figure', { style: 'margin:0' }, el('img', { src: URL.createObjectURL(await res.blob()), alt: label }), el('figcaption', { class: 'small muted' }, `${label} · ${fmt(d.uploadedAt)}`));
        } catch { return el('span', { class: 'error small' }, `${label}: nicht verfügbar`); }
      }));
      box.replaceChildren(...(figs.length ? figs : [el('span', { class: 'muted small' }, 'Keine Fotos vorhanden.')]));
    }).catch(e => box.replaceChildren(el('span', { class: 'error small' }, e.message)));
    return box;
  }

  function orderTable(list) {
    const C = { open: 'blue', confirmed: 'blue', at_pickup: 'orange', in_transit: 'orange', at_dropoff: 'orange', delivered: 'green', cancelled: 'red', expired: '' };
    return el('div', { class: 'table-wrap' }, el('table', { class: 't-orders' }, el('thead', {}, el('tr', {}, ['Auftrag', 'Termin', 'Strecke', 'Kunde / Kurier', 'Preis', 'Status'].map(h => el('th', {}, h)))),
      el('tbody', {}, list.map(o => el('tr', { class: 'click', tabindex: 0, onclick: () => { location.hash = '#/orders/' + o.id; } },
        el('td', {}, el('strong', {}, o.title), o.test ? [' ', pill('Test', 'orange')] : null, el('div', { class: 'muted small' }, o.category)), el('td', { class: 'small' }, o.date, el('div', {}, o.slot)), el('td', { class: 'small' }, `${o.from} → ${o.to}`),
        el('td', { class: 'small' }, o.customer.name, el('div', { class: 'muted' }, o.driver ? o.driver.name : 'noch kein Kurier')), el('td', {}, euro(o.priceCents)), el('td', {}, pill(o.statusLabel, C[o.status])))))));
  }

  /* ---------- Transport-Erstattungen (refunds.ts) ---------- */
  const LIAB = [['unclear', 'Ungeklärt (neutral, Kurierverdienst bleibt)'], ['platform', 'BringMove'], ['driver', 'Kurier/Unternehmen (Rückforderung mit Prüfung)'], ['customer', 'Kunde'], ['goodwill', 'Kulanz']];
  const LIAB_COLOR = { unclear: 'orange', platform: 'blue', driver: 'red', customer: '', goodwill: 'green', legacy: '' };
  const CLAIM_COLOR = { review: 'orange', disputed: 'red', confirmed: 'orange', settled_order: 'green', settled_transfer: 'green', settled_offset: 'green', waived: '' };
  const CLAIM_EVENT = { opened: 'Kurier informiert', statement: 'Stellungnahme des Kuriers', objection: 'Widerspruch des Kuriers', decision: 'Entscheidung', decision_again: 'Erneute Entscheidung', waived: 'Erlassen', transfer: 'Überweisung erhalten', offset_consent: 'Kurier stimmt Verrechnung zu' };
  // Frist für die Stellungnahme: legt das Team je Fall fest (Vorschlag aus CLAIM_STATEMENT_DAYS, sonst leer) – keine feste Frist, bis sie anwaltlich geklärt ist (H-21)
  const daysBox = (idAttr, d, sel) => {
    const input = el('input', { id: idAttr, type: 'number', min: 1, max: d.statementDaysMax || 90, inputmode: 'numeric', value: d.statementDaysDefault || '' });
    const box = el('div', { class: 'days-box', hidden: sel.value === 'driver' ? null : true }, el('label', { for: idAttr }, 'Frist für die Stellungnahme des Kuriers (Tage)'), input,
      el('div', { class: 'muted small' }, 'Pflicht bei „Kurier/Unternehmen“. Vorher entscheidet das Team nicht. Die angemessene Frist ist noch anwaltlich zu klären (H-21).'));
    sel.addEventListener('change', () => { box.hidden = sel.value !== 'driver'; });
    return { box, value: () => sel.value === 'driver' ? Number(input.value) || undefined : undefined };
  };
  const liabSelect = (idAttr, val) => el('select', { id: idAttr }, LIAB.map(([v, l]) => el('option', { value: v, selected: v === val ? true : null }, l)));
  const adjustBox = idAttr => el('label', { class: 'row small', style: 'gap:8px;margin-top:8px;font-weight:500' }, el('input', { type: 'checkbox', id: idAttr }), 'Beantragte Auszahlung anpassen (nur nötig, wenn für diese Fahrt eine Auszahlung beantragt ist)');
  function explain(err, e) { err.textContent = e.code === 'payout_pending' ? e.message + ' Setze den Haken „Beantragte Auszahlung anpassen“ und sende erneut.' : e.message; }
  async function refundCard(o) {
    let d; try { d = await api('GET', `/staff/orders/${encodeURIComponent(o.id)}/refunds`); } catch { return null; }
    if (!d.paidCents) return null;
    const card = el('div', { class: 'card', id: 'refunds' }, el('h2', {}, 'Zahlung & Erstattungen'),
      el('dl', { class: 'kv' }, el('dt', {}, 'Bezahlt'), el('dd', {}, euro(d.paidCents)), el('dt', {}, 'Erstattet'), el('dd', {}, euro(d.refundedCents)),
        el('dt', {}, 'Noch erstattbar'), el('dd', {}, euro(Math.round(d.refundable * 100))),
        el('dt', {}, 'Provision'), el('dd', {}, `${euro(d.feeNetCents)}${d.feeNetCents !== d.feeCents ? ` (ursprünglich ${euro(d.feeCents)})` : ''}`),
        el('dt', {}, 'Kurierverdienst'), el('dd', {}, `${euro(d.earningNetCents)}${d.earningNetCents !== d.earningCents ? ` (ursprünglich ${euro(d.earningCents)})` : ''}${d.earningInReviewCents ? ` · ${euro(d.earningInReviewCents)} in Prüfung` : ''}`),
        el('dt', {}, 'Auszahlung an Kurier'), el('dd', {}, `ausgezahlt ${euro(d.payoutParts.paid)} · beantragt ${euro(d.payoutParts.requested)}`)));
    for (const r of d.refunds) {
      const err = el('p', { class: 'error', role: 'alert' });
      const sel = liabSelect('liab-' + r.id, r.liability), note = el('input', { id: 'liabnote-' + r.id, maxlength: 300, placeholder: 'Begründung (Pflicht)' }), adj = adjustBox('adj-' + r.id), days = daysBox('liabdays-' + r.id, d, sel);
      card.append(el('div', { class: 'refund-row', style: 'border-top:1px solid #e5e7eb;padding:8px 0' },
        el('div', {}, el('strong', {}, euro(Math.round(r.amount * 100))), ' ', pill(r.liabilityLabel, LIAB_COLOR[r.liability]), r.claim ? [' ', pill('Rückforderung: ' + r.claim.statusLabel, CLAIM_COLOR[r.claim.status])] : null,
          el('div', { class: 'muted small' }, `${fmt(r.at)} · ${r.reason}${r.caseId ? ' · Fall ' + r.caseId : ''} · Preisanteil ${euro(Math.round(r.pricePart * 100))}, Servicegebühr ${euro(Math.round(r.servicePart * 100))}`)),
        el('details', {}, el('summary', { class: 'small' }, 'Verantwortung ändern'),
          el('label', { for: 'liab-' + r.id }, 'Verantwortung'), sel, el('label', { for: 'liabnote-' + r.id }, 'Begründung'), note, days.box, adj, err,
          el('button', { onclick: async () => { try { await api('POST', `/staff/refunds/${r.id}/liability`, { liability: sel.value, note: note.value.trim(), statementDays: days.value(), adjustPayout: adj.querySelector('input').checked }); toast('Verantwortung geändert'); render(); } catch (e) { explain(err, e); } } }, 'Speichern'))));
    }
    if (d.log.length) card.append(el('details', {}, el('summary', { class: 'small' }, `Protokoll der Zuordnungen (${d.log.length})`),
      el('ul', { class: 'small' }, d.log.map(l => el('li', {}, `${fmt(l.at)} · ${l.from ? l.from + ' → ' : ''}${l.to} · ${l.reason} (${l.actor || '–'})`)))));
    if (d.refundable > 0) {
      const err = el('p', { class: 'error', role: 'alert' });
      const amount = el('input', { id: 'rf-amount', inputmode: 'decimal', placeholder: `leer = alles (${String(d.refundable.toFixed(2)).replace('.', ',')} €)` });
      const reason = el('input', { id: 'rf-reason', maxlength: 300 }), sel = liabSelect('rf-liab', 'unclear'), note = el('input', { id: 'rf-note', maxlength: 300 }), adj = adjustBox('rf-adjust'), days = daysBox('rf-days', d, sel);
      const cs = el('select', { id: 'rf-case' }, el('option', { value: '' }, 'kein Support-Fall'), o.tickets.map(t => el('option', { value: t.id }, `${t.id} · ${t.type}`)));
      const idemKey = 'c-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      card.append(el('h3', {}, 'Erstatten'),
        el('p', { class: 'muted small' }, 'Ohne geklärte Verantwortung bleibt der Kurierverdienst unverändert. Wird der Kurier verantwortlich gemacht, entsteht nur eine Rückforderung „in Prüfung“ – der Kurier wird informiert und kann bis zur Frist Stellung nehmen. Entschieden wird erst danach. Nichts wird still verrechnet.'),
        el('label', { for: 'rf-amount' }, 'Betrag in €'), amount, el('label', { for: 'rf-reason' }, 'Grund der Erstattung (sieht der Kurier)'), reason,
        el('label', { for: 'rf-liab' }, 'Verantwortung'), sel, el('label', { for: 'rf-note' }, 'Begründung der Zuordnung (Pflicht außer bei „ungeklärt“)'), note, days.box,
        el('label', { for: 'rf-case' }, 'Support-Fall'), cs, adj, err,
        el('button', { class: 'danger', style: 'margin-top:10px', onclick: async () => {
          try {
            await api('POST', `/staff/orders/${encodeURIComponent(o.id)}/refunds`, { amount: amount.value.trim() || undefined, reason: reason.value.trim(), liability: sel.value, liabilityNote: note.value.trim() || undefined, statementDays: days.value(), caseId: cs.value || undefined, adjustPayout: adj.querySelector('input').checked, idemKey });
            toast('Erstattung ausgeführt'); render();
          } catch (e) { explain(err, e); }
        } }, 'Erstattung ausführen'));
    }
    return card;
  }

  /* Code-Sperre (3 Fehlversuche): Support kann die Fehlversuche zurücksetzen oder einen neuen Code erzeugen (Recht orders.manage).
   * Die Konsole sieht nie einen Code; ein neuer Code geht nur an den Kunden in der App. */
  function codeLockCard(o) {
    const locked = [o.status === 'at_pickup' && o.codeLock.pickup ? 'pickup' : null, o.status === 'at_dropoff' && o.codeLock.delivery ? 'delivery' : null].filter(Boolean);
    if (!locked.length) return null;
    return locked.map(field => {
      const label = field === 'pickup' ? 'Abholcode' : 'Übergabecode';
      const send = (newCode) => {
        const q = newCode
          ? `Neuen ${label} erzeugen? Der alte Code gilt dann nicht mehr. Der Kunde sieht den neuen Code in der App${field === 'pickup' ? ' und gibt ihn an den Verkäufer weiter' : ''}.`
          : `Fehlversuche für den ${label} zurücksetzen? Der bisherige Code gilt weiter.`;
        if (confirm(q)) act(() => api('POST', `/staff/orders/${encodeURIComponent(o.id)}/unlock-code`, { field, newCode }), newCode ? `Neuer ${label} erzeugt` : 'Code-Eingabe wieder frei');
      };
      return el('div', { class: 'card', id: 'code-lock-' + field }, el('h2', {}, `${label} gesperrt`, ' ', pill('3 Fehlversuche', 'red')),
        el('p', { class: 'small' }, 'Der Code wurde dreimal falsch eingegeben. Bitte kläre vorher mit Kunde und Kurier, was passiert ist.'),
        can('orders.manage')
          ? el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
            el('button', { onclick: () => send(false) }, 'Fehlversuche zurücksetzen'),
            el('button', { class: 'secondary', onclick: () => send(true) }, 'Neuen Code erzeugen'))
          : el('p', { class: 'muted small' }, 'Aufheben kann nur, wer das Recht „Aufträge bearbeiten“ hat (ab Support).'));
    });
  }

  /** Testauftrag (testorders.ts): Kuriere ohne Testkonto sehen ihn nicht und werden nicht benachrichtigt */
  function testCard(o) {
    const t = o.test, mayChange = can('orders.manage') && (!t || t.by === 'team');
    return el('div', { class: 'card', style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' },
      el('div', { style: 'flex:1;min-width:220px' }, el('strong', {}, t ? 'Testauftrag' : 'Echter Auftrag'), el('div', { class: 'muted small' },
        !t ? 'Alle passenden Kuriere sehen ihn. Als Test markiert sehen ihn nur Kuriere mit Testkonto.'
          : t.by === 'account' ? 'Bestellt von einem Testkonto (TESTER_EMAILS). Nur Kuriere mit Testkonto sehen ihn.'
          : `Markiert von ${t.setBy}, ${fmt(t.at)}. Nur Kuriere mit Testkonto sehen ihn.`)),
      mayChange ? el('button', { class: t ? 'secondary' : null, onclick: () => act(() => api('POST', `/staff/orders/${encodeURIComponent(o.id)}/test`, { test: !t }), t ? 'Markierung entfernt' : 'Als Testauftrag markiert') }, t ? 'Markierung entfernen' : 'Als Testauftrag markieren') : null);
  }
  async function orderDetail(oid) {
    const o = await api('GET', '/staff/orders/' + encodeURIComponent(oid));
    const refunds = can('payouts.manage') ? await refundCard(o) : null;
    return [el('a', { href: '#/orders', class: 'small' }, '← Alle Aufträge'), el('h1', { style: 'margin-top:8px' }, o.title, ' ', pill(o.statusLabel, 'blue'), o.test ? [' ', pill('Testauftrag', 'orange')] : null),
      testCard(o),
      el('div', { class: 'cols' },
        el('div', {}, codeLockCard(o), el('div', { class: 'card' }, el('h2', {}, 'Verlauf'), el('ul', { class: 'timeline' }, o.events.map(e => el('li', {}, e.text, el('div', { class: 'muted small' }, fmt(e.at)))))),
          el('div', { class: 'card' }, el('h2', {}, 'Angebote'), o.offers.length ? o.offers.map(f => el('div', { class: 'small', style: 'padding:4px 0' }, `${f.driver} · ${euro(f.priceCents)} · ${OFFER[f.status] ?? f.status} · ${fmt(f.at)}`)) : el('p', { class: 'muted small' }, 'Keine Angebote.'))),
        el('div', {}, el('div', { class: 'card' }, el('dl', { class: 'kv' }, el('dt', {}, 'Kategorie'), el('dd', {}, o.category), el('dt', {}, 'Termin'), el('dd', {}, `${o.date}, ${o.slot}`), el('dt', {}, 'Strecke'), el('dd', {}, `${o.from} → ${o.to}`),
          el('dt', {}, 'Fahrzeug'), el('dd', {}, o.vehicleNeed ? o.vehicleNeed.label : 'Passend (keine Vorgabe)'),
          o.express ? [el('dt', {}, 'Sofort'), el('dd', {}, `${o.express.label} · ${o.express.offerLabel}`)] : null,
          o.details ? [el('dt', {}, 'Zusatzangaben'), el('dd', {}, [o.details.furnitureType, o.details.fragile && 'zerbrechlich', o.details.sensitive && 'empfindlich', o.details.packed && 'gut verpackt',
            o.details.pickupPlace && `Abholung: ${o.details.pickupPlace.label}`, o.details.dropPlace && `Lieferung: ${o.details.dropPlace.label}${o.details.dropPlace.note ? ` (${o.details.dropPlace.note})` : ''}`,
            o.details.pickupAccess && `Zugang Abholung: ${o.details.pickupAccess}`, o.details.dropAccess && `Zugang Lieferung: ${o.details.dropAccess}`,
            o.details.dropContact && `Ansprechpartner: ${o.details.dropContact.name}${o.details.dropContact.phone ? ` (${o.details.dropContact.phone})` : ''}`].filter(Boolean).join(' · ') || '–')] : null,
          o.carryAgreed ? [el('dt', {}, 'Tragen (vereinbart)'), el('dd', {}, o.carryAgreed.label)] : null,
          o.recipient ? [el('dt', {}, 'Empfänger'), el('dd', {}, `${o.recipient.name} · ${o.recipient.email} · ${o.recipient.notifiedAt ? 'informiert ' + fmt(o.recipient.notifiedAt) : 'noch nicht informiert'}`)] : null,
          el('dt', {}, 'Warenwert'), el('dd', {}, o.valueCents ? euro(o.valueCents) : 'keine Angabe'), el('dt', {}, 'Preis'), el('dd', {}, o.serviceCents ? `${euro(o.priceCents + o.serviceCents)} (Lieferpreis ${euro(o.priceCents)} + Servicegebühr ${euro(o.serviceCents)})` : euro(o.priceCents)),
          el('dt', {}, 'Kunde'), el('dd', {}, can('users.read') ? el('a', { href: '#/users/' + o.customer.id }, o.customer.name) : o.customer.name),
          el('dt', {}, 'Kurier'), el('dd', {}, o.driver ? (can('users.read') ? el('a', { href: '#/users/' + o.driver.id }, o.driver.name) : o.driver.name) : '–'),
          o.cancelledBy ? [el('dt', {}, 'Storniert von'), el('dd', {}, { customer: 'Kunde', driver: 'Kurier', staff: 'Team (gesperrt)' }[o.cancelledBy] ?? o.cancelledBy)] : null,
          o.cancelReasons?.length ? [el('dt', {}, 'Grund'), el('dd', {}, o.cancelReasons.map(r => `${r.by === 'driver' ? 'Kurier' : 'Kunde'}: ${r.label} (${fmt(r.at)})`).join(' · '))] : null, o.notes ? [el('dt', {}, 'Hinweise'), el('dd', {}, o.notes)] : null,
          el('dt', {}, 'Auftrags-ID'), el('dd', { class: 'mono' }, o.id))),
          o.items ? el('div', { class: 'card' }, el('h2', {}, `Gegenstände (${o.items.pieces} Teile)`),
            el('table', {}, el('thead', {}, el('tr', {}, ['Anzahl', 'Bezeichnung', 'Größe', 'Abgeholt', 'Übergeben'].map(h => el('th', {}, h)))),
              el('tbody', {}, o.items.list.map(i => el('tr', {}, el('td', {}, `${i.quantity} ×`), el('td', {}, i.name), el('td', {}, i.size),
                el('td', {}, i.pickedUp ? pill('ja', 'green') : '–'), el('td', {}, i.delivered ? pill('ja', 'green') : '–')))))) : null,
          o.tickets.length ? el('div', { class: 'card' }, el('h2', {}, 'Support-Fälle'), o.tickets.map(t => el('div', { class: 'small' }, el('a', { href: '#/tickets/' + t.id }, t.id), ` · ${t.type} · ${t.status}`))) : null, refunds))];
  }

  /* ---------- Router ---------- */
  new MutationObserver(() => labelTables($app)).observe($app, { childList: true, subtree: true });
  let seq = 0;
  async function render() {
    // ohne Anmeldung erreichbar: Passwort vergessen und der Link aus der E-Mail (#/neues-passwort?token=…)
    const [route, query] = location.hash.slice(2).split('?');
    if (route === 'passwort-vergessen') { ++seq; return renderForgot(); }
    if (route === 'neues-passwort') { ++seq; return renderReset(new URLSearchParams(query || '').get('token')); }
    if (!token) return renderLogin();
    // Jarvis ist eine eigene Seite (jarvis.html); nach der Anmeldung dorthin zurück
    if (location.hash === '#/jarvis') { location.replace('jarvis.html'); return; }
    const my = ++seq;
    try {
      if (!me) me = await api('GET', '/staff/me');
      const [name, arg] = location.hash.slice(2).split('/').map(decodeURIComponent);
      const view = Object.prototype.hasOwnProperty.call(views, name || '') ? views[name || ''] : null;
      const content = view ? await view(arg) : [el('h1', {}, 'Seite nicht gefunden'), el('a', { href: '#/' }, 'Zur Übersicht')];
      if (my !== seq) return;
      shell(content, lastCounts);
      if (name && name !== 'cockpit' && name !== 'zahlen') void refreshCounts(); // Cockpit und Übersicht haben die Zahlen gerade selbst geladen
      const h = document.querySelector('main h1'); if (h) document.title = `${h.dataset.title || h.textContent} – BringMove Support`;
    } catch (e) {
      if (my !== seq || !token) return;
      shell([el('h1', {}, 'Das hat nicht geklappt'), el('p', { class: 'error' }, e.message), el('button', { onclick: render }, 'Erneut versuchen')], lastCounts);
    }
  }
  window.addEventListener('hashchange', async () => { views.market.bst = null; setMenu(false); if (phone.matches) $app.classList.add('busy'); try { await render(); } finally { $app.classList.remove('busy'); } if (phone.matches) window.scrollTo(0, 0); }); // Händlerliste beginnt immer bei „In Prüfung“
  render();
})();
