/* BringMove Website – Interaktion (ohne Abhängigkeiten)
 * Navigation · Ablauf-Tabs · PLZ-Check · Warteliste · UTM-Weitergabe · Einwilligung & Tracking (nur wenn konfiguriert) */
(() => {
  'use strict';
  const doc = document.documentElement;
  doc.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let CFG = { apiBase: '', tracking: {}, districts: [] };
  try { CFG = { ...CFG, ...JSON.parse($('#bm-config').textContent) }; } catch { /* Standardwerte */ }
  const DISTRICTS = new Map(CFG.districts);

  /* ---------- Kampagnen-Parameter (nur im Speicher, kein Cookie/Storage) ---------- */
  const params = new URLSearchParams(location.search);
  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  const utm = {};
  for (const k of UTM_KEYS) { const v = params.get(k); if (v) utm[k.slice(4)] = v.slice(0, 100); }
  if (Object.keys(utm).length) {
    // Beim Wechsel Startseite → Fahrer-Seite bleiben die Parameter erhalten
    for (const a of $$('a[data-keep-utm]')) {
      const url = new URL(a.getAttribute('href'), location.href);
      for (const k of UTM_KEYS) if (params.get(k)) url.searchParams.set(k, params.get(k));
      a.setAttribute('href', url.pathname + url.search + url.hash);
    }
  }

  /* ---------- Besucher aus Werbung: Wartelisten-Formular direkt unter den Kopfbereich ----------
   * Mit Kampagnen-Link (utm_* oder ?rolle=) muss niemand bis ans Seitenende scrollen. */
  if (Object.keys(utm).length || params.get('rolle')) {
    const hero = $('[data-hero]'), formSection = $('[data-waitlist]')?.closest('section');
    if (hero && formSection && formSection !== hero) {
      const after = hero.nextElementSibling?.classList.contains('strip-wrap') ? hero.nextElementSibling : hero;
      after.after(formSection);
      for (const el of $$('.reveal', formSection)) el.classList.add('is-in');
    }
  }

  /* ---------- Videos (Startseite, Kurier-Seite): überall im Querformat, lädt erst nach dem Tippen ---------- */
  for (const link of $$('[data-film]')) link.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const box = document.createElement('div'), v = document.createElement('video');
    box.className = 'film'; v.controls = true; v.playsInline = true; v.autoplay = true;
    v.setAttribute('aria-label', link.dataset.film || 'Vorstellungsvideo: BringMove in einer Minute');
    v.src = link.getAttribute('href');
    box.append(v); link.replaceWith(box); v.focus(); v.play()?.catch(() => { /* Browser verlangt einen zweiten Tipp */ });
  });

  /* ---------- Einwilligung & Tracking ---------- */
  const T = CFG.tracking || {};
  const trackingConfigured = !!(T.metaPixelId || T.tiktokPixelId || T.ga4Id);
  const CONSENT_KEY = 'bm-consent-v1';
  const readConsent = () => { try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch { return null; } };
  const writeConsent = v => { try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ marketing: v, at: Date.now() })); } catch { /* privater Modus */ } };
  let consent = trackingConfigured ? readConsent()?.marketing === true : false;
  const queue = [];

  function loadScript(src) { const s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  function startProviders() {
    // Anbieter-Skripte werden NUR nach Zustimmung geladen. CSP (script-src/connect-src) muss dafür erweitert werden.
    if (T.ga4Id) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date()); window.gtag('config', T.ga4Id, { anonymize_ip: true });
      loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(T.ga4Id));
    }
    if (T.metaPixelId) {
      const f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
      f.queue = []; f.loaded = true; f.version = '2.0'; window._fbq = f;
      loadScript('https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', T.metaPixelId); window.fbq('track', 'PageView');
    }
    if (T.tiktokPixelId) {
      const q = window.ttq = window.ttq || []; q.methods = ['page', 'track']; q._i = {};
      for (const m of q.methods) q[m] = function () { q.push([m, ...arguments]); };
      loadScript('https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=' + encodeURIComponent(T.tiktokPixelId) + '&lib=ttq');
      q.page();
    }
    while (queue.length) send(...queue.shift());
  }
  function send(event, data) {
    if (window.gtag) window.gtag('event', event, data);
    if (window.fbq && event === 'generate_lead') window.fbq('track', 'Lead', { content_category: data.role });
    if (window.ttq && event === 'generate_lead') window.ttq.track('SubmitForm', { content_type: data.role });
  }
  /** Öffentliche Schnittstelle für Ereignisse – tut nichts ohne Einwilligung */
  window.bmTrack = (event, data = {}) => {
    const payload = { ...data, page: location.pathname, ...utm };
    document.dispatchEvent(new CustomEvent('bm:track', { detail: { event, ...payload } }));
    if (!consent) return;
    window.gtag || window.fbq || window.ttq ? send(event, payload) : queue.push([event, payload]);
  };
  function consentBanner() {
    if ($('.consent-banner')) return;
    const box = document.createElement('div');
    box.className = 'consent-banner'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'consent-t'); box.setAttribute('aria-modal', 'false');
    box.innerHTML = '<h2 id="consent-t">Darf BringMove messen, wie Werbung wirkt?</h2><p>Mit deiner Zustimmung setzen wir Mess-Dienste ein, um zu verstehen, über welche Kampagnen Menschen zu uns kommen. Ohne Zustimmung wird nichts davon geladen. Mehr in der <a href="/datenschutz/">Datenschutzerklärung</a>.</p><div class="cta-row"><button type="button" class="btn btn--ghost" data-c="no">Ablehnen</button><button type="button" class="btn btn--dark" data-c="yes">Zustimmen</button></div>';
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      consent = b.dataset.c === 'yes'; writeConsent(consent); box.remove();
      if (consent) startProviders();
    });
    document.body.appendChild(box);
    $('[data-c="no"]', box).focus({ preventScroll: true });
  }
  if (trackingConfigured) {
    if (readConsent() === null) consentBanner(); else if (consent) startProviders();
    document.addEventListener('click', e => { if (e.target.closest('[data-consent-open]')) consentBanner(); });
  }
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-track]'); if (!el) return;
    window.bmTrack(el.dataset.track, { cta: el.dataset.cta || '', platform: el.dataset.platform || '' });
  });

  /* ---------- Header & Navigation ---------- */
  const header = $('[data-header]');
  const onScroll = () => header && header.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const toggle = $('[data-nav-toggle]'), nav = $('[data-nav]');
  if (toggle && nav) {
    const set = open => {
      toggle.setAttribute('aria-expanded', String(open));
      $('.sr-only', toggle).textContent = open ? 'Menü schließen' : 'Menü öffnen';
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
    };
    toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { set(false); toggle.focus(); } });
    matchMedia('(min-width: 1000px)').addEventListener('change', e => { if (e.matches) set(false); });
  }

  /* ---------- Einblenden beim Scrollen ---------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(entries => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    // Staffelung innerhalb einer Gruppe (Geschwister), nicht quer über die Seite
    reveals.forEach(el => {
      const sibs = [...el.parentElement.children].filter(c => c.classList.contains('reveal'));
      el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 5) * 70}ms`);
      io.observe(el);
    });
  } else reveals.forEach(el => el.classList.add('is-in'));

  /* ---------- Ablauf: Tabs mit wechselndem App-Screen ---------- */
  const steps = $('[data-steps]');
  if (steps) {
    const tabs = $$('[role="tab"]', steps), screens = $$('.ps-step', steps), panel = $('[role="tabpanel"]', steps);
    let current = 0, timer = null, userTook = false, visible = false;
    const show = (i, focus = false) => {
      current = (i + tabs.length) % tabs.length;
      tabs.forEach((t, j) => { const on = j === current; t.classList.toggle('is-active', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      screens.forEach((s, j) => s.classList.toggle('is-active', j === current));
      panel.setAttribute('aria-labelledby', tabs[current].id);
      if (focus) tabs[current].focus();
      const list = tabs[current].closest('ol');
      if (list && list.scrollWidth > list.clientWidth) list.scrollTo({ left: tabs[current].parentElement.offsetLeft - list.offsetLeft, behavior: reduced ? 'auto' : 'smooth' });
    };
    const STEP_MS = 4200;
    steps.style.setProperty('--step-ms', STEP_MS + 'ms');
    const playing = on => steps.classList.toggle('is-playing', on);
    const stop = () => { userTook = true; clearInterval(timer); timer = null; playing(false); };
    const play = () => { if (userTook || reduced || timer || !visible) return; playing(true); timer = setInterval(() => show(current + 1), STEP_MS); };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { stop(); show(i); });
      t.addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (k) { e.preventDefault(); stop(); show(current + k, true); }
        if (e.key === 'Home') { e.preventDefault(); stop(); show(0, true); }
        if (e.key === 'End') { e.preventDefault(); stop(); show(tabs.length - 1, true); }
      });
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? play() : (clearInterval(timer), timer = null, playing(false)); }, { threshold: 0.4 }).observe(steps);
  }

  /* ---------- Zahlen zählen beim Erscheinen hoch ---------- */
  const counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !reduced) {
    const fmt = n => n.toLocaleString('de-DE');
    const run = el => {
      const to = Number(el.dataset.count); if (!to) return;
      const t0 = performance.now(), dur = 1100 + Math.min(to, 1000) / 2;
      const tick = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 4)))); if (k < 1) requestAnimationFrame(tick); };
      el.textContent = '0'; requestAnimationFrame(tick);
    };
    const cio = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { run(en.target); cio.unobserve(en.target); } }), { threshold: 0.6 });
    counters.forEach(el => cio.observe(el));
  }

  /* ---------- Hero: leichte Tiefe (Foto-Parallaxe, Telefon folgt dem Zeiger) ---------- */
  const hero = $('[data-hero]');
  if (hero && !reduced) {
    const img = $('.hero-bg img', hero);
    let ticking = false;
    const par = () => { ticking = false; const y = Math.min(scrollY, hero.offsetHeight); if (img) img.style.setProperty('--py', `${(y * 0.18).toFixed(1)}px`); };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(par); } }, { passive: true });
    const tilt = $('[data-tilt]', hero);
    if (tilt && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      hero.addEventListener('pointermove', e => {
        const r = tilt.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
        tilt.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`); tilt.style.setProperty('--rx', `${(-y * 5).toFixed(2)}deg`);
      });
      hero.addEventListener('pointerleave', () => { tilt.style.setProperty('--ry', '0deg'); tilt.style.setProperty('--rx', '0deg'); });
    }
  }

  /* ---------- Handy: Wischleisten mit Punkten ---------- */
  for (const list of $$('[data-carousel]')) {
    const dots = document.createElement('div');
    dots.className = 'm-dots'; dots.setAttribute('aria-hidden', 'true');
    const items = [...list.children];
    items.forEach(() => dots.appendChild(document.createElement('i')));
    list.after(dots);
    const mark = () => {
      if (list.scrollWidth <= list.clientWidth + 4) { dots.hidden = true; return; }
      dots.hidden = false;
      const mid = list.scrollLeft + list.clientWidth / 2;
      let best = 0, d = Infinity;
      items.forEach((it, i) => { const c = it.offsetLeft - list.offsetLeft + it.offsetWidth / 2, x = Math.abs(c - mid); if (x < d) { d = x; best = i; } });
      [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === best));
    };
    list.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
    addEventListener('resize', mark); mark();
  }

  /* ---------- Vertrauen: Lichtkegel folgt dem Zeiger ---------- */
  const spot = $('[data-spotlight]');
  if (spot && !reduced && matchMedia('(hover: hover)').matches) {
    spot.addEventListener('pointermove', e => {
      for (const li of spot.children) { const r = li.getBoundingClientRect(); li.style.setProperty('--mx', `${e.clientX - r.left}px`); li.style.setProperty('--my', `${e.clientY - r.top}px`); }
    });
  }

  /* ---------- FAQ: Öffnen messen (nur mit Einwilligung) ---------- */
  for (const d of $$('[data-faq] details')) d.addEventListener('toggle', () => { if (d.open) window.bmTrack('faq_open', { question: $('summary', d).textContent.trim().slice(0, 80) }); });

  /* ---------- PLZ-Check Startgebiet ---------- */
  const zipForm = $('[data-zipcheck]');
  if (zipForm) {
    const input = $('input', zipForm), out = $('.zipcheck-result', zipForm);
    zipForm.addEventListener('submit', e => {
      e.preventDefault();
      const zip = input.value.trim();
      $$('.map-pt.is-hit').forEach(p => p.classList.remove('is-hit'));
      out.className = 'zipcheck-result';
      if (!/^\d{5}$/.test(zip)) { out.textContent = 'Bitte gib eine fünfstellige PLZ ein.'; out.classList.add('no'); input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      input.removeAttribute('aria-invalid');
      if (CFG.waitlist) {
        const show = name => {
          out.innerHTML = `✓ ${zip}${name ? ' ' + esc(name) : ''}: <a href="#app">Trag dich ein</a> – je mehr aus deiner Gegend mitmachen, desto früher starten wir bei dir.`; out.classList.add('ok');
          const wz = document.querySelector('#wl-zip'); if (wz && !wz.value) { wz.value = zip; wz.dispatchEvent(new Event('input', { bubbles: true })); }
        };
        if (CFG.preview) show(DISTRICTS.get(zip));
        else fetch(`${CFG.apiBase}/api/places/${zip}?source=website`).then(r => r.ok ? r.json() : null).then(p => {
          if (p && p.known === false) { out.textContent = 'Diese PLZ kennen wir nicht. Bitte prüfe sie noch einmal.'; out.classList.add('no'); }
          else show(p?.name || DISTRICTS.get(zip));
        }).catch(() => show(DISTRICTS.get(zip)));
      } else if (DISTRICTS.has(zip)) {
        out.innerHTML = `✓ ${zip} ${DISTRICTS.get(zip)} liegt im Startgebiet. <a href="#app">Jetzt eintragen</a> und zum Start Bescheid bekommen.`; out.classList.add('ok');
        const wz = document.querySelector('#wl-zip'); if (wz && !wz.value) { wz.value = zip; wz.dispatchEvent(new Event('input', { bubbles: true })); }
        $(`.map-pt[data-zip="${zip}"]`)?.classList.add('is-hit');
      } else {
        out.innerHTML = `${zip} ist noch nicht dabei. <a href="#app">Trag dich ein</a> – wir sagen dir Bescheid, wenn BringMove zu dir kommt.`; out.classList.add('no');
      }
      window.bmTrack('zip_check', { in_area: DISTRICTS.has(zip) });
    });
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 5); });
  }

  /* ---------- Warteliste (Kunde / Kurier / Unternehmen / Geschäft); alte Links mit anderer Rolle zählen als Kunde ---------- */
  const MSG = {
    role: 'Bitte wähle aus, wie du BringMove nutzen möchtest.',
    email: 'Bitte gib eine gültige E-Mail-Adresse ein.',
    zip: 'Bitte gib eine fünfstellige PLZ ein.',
    firstName: 'Bitte gib deinen Vornamen ein.',
    firstNameCompany: 'Bitte gib den Vornamen der Ansprechperson ein.',
    companyName: 'Bitte gib den Namen deines Unternehmens ein.',
    shopName: 'Bitte gib den Namen deines Geschäfts ein.',
    consent: 'Bitte bestätige, dass wir dich per E-Mail informieren dürfen.',
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const roleParam = { kunde: 'customer', fahrer: 'driver', kurier: 'driver', firma: 'company', unternehmen: 'company', geschaeft: 'shop', laden: 'shop', marktplatz: 'customer', market: 'customer' }[params.get('rolle')] || params.get('rolle');
  /** Startseite: Postleitzahl in fünf Kästchen. Nach der fünften Ziffer erscheinen der Ort und die übrigen Felder. */
  function startForm(form, setErr) {
    const zip = form.elements.zip, cells = $$('.plz-cells i', form), out = $('[data-zip-result]', form), more = $('[data-more]', form);
    let asked = '', unknown = '';
    more.hidden = true;
    const paint = () => cells.forEach((c, i) => { c.textContent = zip.value[i] || ''; c.classList.toggle('is-next', i === Math.min(zip.value.length, 4)); });
    const say = (text, ok) => { out.textContent = text; out.classList.toggle('ok', ok); };
    const firstField = () => $$('input', more).find(i => i.name !== 'website' && !i.closest('[hidden]'))?.focus();
    async function look(jump) {
      const v = zip.value; asked = v;
      let p = null;
      if (!CFG.preview) try { const r = await fetch(`${CFG.apiBase}/api/places/${v}?source=website`); p = r.ok ? await r.json() : null; } catch { /* ohne Antwort geht es trotzdem weiter */ }
      if (zip.value !== v) return;
      if (p && p.known === false) { asked = ''; unknown = v; say('', false); return setErr('zip', 'Diese Postleitzahl kennen wir nicht. Bitte prüfe sie noch einmal.'); }
      const name = p?.name || DISTRICTS.get(v) || '', here = p?.serviced ?? DISTRICTS.has(v);
      say(here ? `${name || v}: Hier starten wir zuerst.` : `${name || v}: Je mehr sich hier eintragen, desto früher starten wir.`, true);
      window.bmTrack('zip_check', { in_area: here });
      more.hidden = false; form.classList.add('is-open');
      if (jump) firstField();
    }
    zip.addEventListener('input', () => { paint(); setErr('zip', ''); if (zip.value !== asked) { asked = ''; say('', false); } if (zip.value.length === 5 && !asked) look(false); });
    zip.addEventListener('change', paint); // automatisch ausgefüllt
    const mail = form.elements.email;
    mail.addEventListener('input', () => mail.closest('.field').classList.toggle('is-ok', /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail.value.trim())));
    paint(); if (zip.value.length === 5) look(false); // vom Browser wiederhergestellt
    /** Beim Absenden: false, solange erst die Postleitzahl dran ist */
    return { open() {
      if (zip.value && zip.value === unknown) { setErr('zip', 'Diese Postleitzahl kennen wir nicht. Bitte prüfe sie noch einmal.'); zip.focus(); return false; }
      if (!more.hidden) return true;
      if (/^\d{5}$/.test(zip.value)) look(true); else { setErr('zip', MSG.zip); zip.focus(); }
      return false;
    } };
  }
  for (const form of $$('[data-waitlist]')) {
    const btn = $('button[type="submit"]', form), status = $('[data-status]', form);
    const field = n => form.elements[n];
    const radios = $$('input[name="role"]', form);
    const role = () => radios.find(r => r.checked)?.value || '';
    const start = form.dataset.fixedRole ? form.dataset.fixedRole : ['customer', 'driver', 'company', 'shop'].includes(roleParam) ? roleParam : form.dataset.defaultRole;
    const def = radios.find(r => r.value === start); if (def) def.checked = true;
    const applyRole = () => {
      const r = role();
      $$('[data-for]', form).forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(r); });
      $$('[data-label]', form).forEach(el => { el.hidden = !el.dataset.label.split(' ').includes(r); });
      setErr('role', '');
      const now = $('[data-shop-now]', form); if (now) now.hidden = r !== 'shop';
    };
    const setErr = (name, msg) => {
      const el = name === 'role' ? radios[0] : field(name), err = $(`[data-err="${name}"]`, form);
      if (err) { err.textContent = msg || ''; err.id = err.id || `wl-${name}-err`; }
      if (el) el.closest('.field')?.classList.remove('is-ok');
      if (el && name !== 'role') { msg ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); if (err && msg && el.type !== 'checkbox') el.setAttribute('aria-describedby', err.id); }
    };
    radios.forEach(r => r.addEventListener('change', applyRole));
    applyRole();
    const validate = () => {
      const errs = {}, r = role(), firm = r === 'company' || r === 'shop';
      if (!r) errs.role = MSG.role;
      if (firm && field('companyName').value.trim().length < 2) errs.companyName = r === 'shop' ? MSG.shopName : MSG.companyName;
      if ((r === 'driver' || firm) && field('firstName').value.trim().length < 2) errs.firstName = firm ? MSG.firstNameCompany : MSG.firstName;
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(field('email').value.trim())) errs.email = MSG.email;
      if (!/^\d{5}$/.test(field('zip').value.trim())) errs.zip = MSG.zip;
      if (!field('consent').checked) errs.consent = MSG.consent;
      for (const n of ['role', 'companyName', 'firstName', 'email', 'zip', 'consent', 'vehicleType']) setErr(n, errs[n]);
      return errs;
    };
    field('zip').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 5); });
    const start2 = 'start' in form.dataset ? startForm(form, setErr) : null;
    form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true') { const n = e.target.name; const errs = validate(); if (!errs[n]) setErr(n, ''); } });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.classList.contains('is-loading')) return;
      status.textContent = ''; status.className = 'form-status';
      if (start2 && !start2.open()) return;
      const errs = validate();
      const first = Object.keys(errs)[0];
      if (first) { (first === 'role' ? radios[0] : field(first)).focus(); return; }
      const r = role();
      const body = {
        role: r, email: field('email').value.trim(), zip: field('zip').value.trim(), consent: true,
        firstName: r === 'customer' ? '' : field('firstName').value.trim(),
        companyName: r === 'company' || r === 'shop' ? field('companyName').value.trim() : '',
        vehicleType: r === 'driver' ? field('vehicleType')?.value ?? '' : '',
        website: field('website')?.value || '', page: location.pathname, utm,
      };
      form.classList.add('is-loading'); btn.disabled = true;
      try {
        // Vorschau-Modus (statische Vorschau ohne Backend): nichts wird gesendet oder gespeichert
        const res = CFG.preview
          ? { ok: true, json: async () => ({ ok: true, inArea: DISTRICTS.has(body.zip), district: DISTRICTS.get(body.zip) || null }) }
          : await fetch(`${CFG.apiBase}/api/waitlist`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const map = { email: 'email', zip: 'zip', first_name: 'firstName', company_name: 'companyName', consent: 'consent', vehicle: 'vehicleType' };
          if (map[data.error]) { setErr(map[data.error], data.message); field(map[data.error]).focus(); }
          else { status.textContent = data.message || 'Das hat leider nicht geklappt. Bitte versuche es erneut.'; status.classList.add('err'); }
          return;
        }
        const name = body.firstName ? `, ${esc(body.firstName)}` : '';
        const town = data.district ? ` (${esc(data.district)})` : '';
        const area = CFG.waitlist
          ? `Deine PLZ: ${esc(body.zip)}${town}. Je mehr Leute sich aus deiner Gegend eintragen, desto früher starten wir dort.`
          : data.inArea
          ? `Die PLZ ${esc(body.zip)} liegt im Startgebiet${data.district ? ` (${esc(data.district)})` : ''}.`
          : `Die PLZ ${esc(body.zip)} liegt noch nicht im Startgebiet – wir melden uns trotzdem, sobald BringMove dorthin kommt.`;
        const what = { driver: 'sobald die Kurier-Registrierung in der App startet', company: 'sobald sich Transportunternehmen in der App registrieren können', shop: 'sobald sich Geschäfte aus deiner Region anmelden können', customer: 'sobald du die App nutzen kannst' }[r];
        const doi = `<p><b>Bitte bestätige noch deine Anmeldung:</b> Wir haben dir gerade eine E-Mail an <b>${esc(body.email)}</b> geschickt. Erst nach dem Klick auf den Link bist du auf der Liste. Schau auch im Spam-Ordner nach.</p>`;
        const done = document.createElement('div');
        done.className = 'form-done'; done.setAttribute('role', 'status'); done.tabIndex = -1;
        done.innerHTML = `<h3><svg class="ic" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.8L16.2 9.6"/></svg>Fast geschafft${name}!</h3>${doi}<p>Danach schreiben wir dir, ${what}. ${area}</p>${CFG.preview ? '<p><small>Vorschau: Dieser Eintrag wurde nicht gespeichert.</small></p>' : ''}`;
        if (form.id) done.id = form.id; // Ziel der Knöpfe „Kostenlos eintragen“
        form.replaceWith(done); done.focus({ preventScroll: false });
        if ('start' in form.dataset) {
          const again = document.createElement('button');
          again.type = 'button'; again.className = 'linklike'; again.textContent = 'E-Mail-Adresse falsch? Noch einmal eintragen';
          again.addEventListener('click', () => { done.replaceWith(form); field('email').focus(); field('email').select(); });
          done.append(again);
          $('[data-sticky-cta]')?.remove();
        }
        window.bmTrack('generate_lead', { role: r, in_area: !!data.inArea });
      } catch {
        status.textContent = 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung und versuche es erneut.'; status.classList.add('err');
      } finally {
        form.classList.remove('is-loading'); btn.disabled = false;
      }
    });
  }

  /* ---------- Startseite: vier Zielgruppen als Reiter; „eintragen“-Knöpfe stellen das Formular passend ein ---------- */
  const aud = $('[data-aud]');
  if (aud) {
    const list = $('[role="tablist"]', aud), tabs = $$('[role="tab"]', list), panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
    const show = (i, focus) => tabs.forEach((t, j) => { const on = i === j; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; panels[j].hidden = !on; if (on && focus) t.focus(); });
    list.hidden = false;
    panels.forEach((p, i) => { p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', tabs[i].id); });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', e => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to !== undefined) { e.preventDefault(); show((to + tabs.length) % tabs.length, true); }
      });
    });
    const fromHash = () => { const i = panels.findIndex(p => '#' + p.id === location.hash); if (i >= 0) { show(i); aud.scrollIntoView(); } return i >= 0; };
    addEventListener('hashchange', fromHash);
    if (!fromHash()) show(Math.max(0, ['customer', 'driver', 'company', 'shop'].indexOf(roleParam)));
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href$="#app"]'), form = $('[data-start]');
    if (!a || !form || new URL(a.href).pathname !== location.pathname) return;
    const r = $$('input[name="role"]', form).find(x => x.value === a.dataset.pick);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    e.preventDefault(); form.scrollIntoView(); // selbst scrollen: Der Sprung zum Anker nähme dem Feld den Fokus
    $('[data-more]', form).hidden ? form.elements.zip.focus({ preventScroll: true }) : form.elements.email.focus({ preventScroll: true });
  });

  /* ---------- Seite für Geschäfte: Sobald die Registrierung für Geschäfte offen ist, führt der Knopf direkt dorthin, sonst zur Warteliste ---------- */
  const shopPage = $('.shop-page');
  const appUrl = CFG.shopApp || `${CFG.apiBase}/laden/`; // eigene Adresse für Geschäfte: Links unter /app/ würde eine installierte BringMove-App übernehmen (backend/src/app.ts)
  const sites = document.querySelectorAll('[data-sites]'); // Link zur Übersicht aller Geschäfte: erst, wenn dort jemand steht
  if ((shopPage || sites.length) && !CFG.preview) fetch(`${CFG.apiBase}/api/meta`).then(r => r.ok ? r.json() : null).then(m => {
    if (m && m.localSites > 0) sites.forEach(e => { const s = e.querySelector('[data-to]'), a = document.createElement('a'); a.href = s.dataset.to; a.textContent = s.textContent; s.replaceWith(a); e.hidden = false; });
    if (m && m.shopOpen) doc.classList.add('shop-open'); // Startseite: Geschäfte müssen nicht auf die Warteliste
    // vorher kein Link, damit niemand (auch Google nicht) auf einer leeren Seite landet
    if (!shopPage || !m || !m.shopOpen) return; // Geschäfte kommen noch nicht ohne Einladungscode hinein
    shopPage.querySelectorAll('[data-shop-wait]').forEach(e => { e.hidden = true; });
    shopPage.querySelectorAll('[data-shop-open]').forEach(e => { e.hidden = false; });
    shopPage.querySelectorAll('[data-shop-cta]').forEach(a => { a.href = `${appUrl}register?role=shop&ziel=webseite`; });
    shopPage.querySelectorAll('[data-shop-login]').forEach(a => { a.href = `${appUrl}login?ziel=webseite`; });
  }).catch(() => { /* ohne Verbindung bleibt die Warteliste */ });

  /* ---------- Farbe unter der Seite (Gestenleiste auf Android): passend zum Inhalt am unteren Rand ---------- */
  const atEdge = { hero: false, footer: false };
  const edge = () => {
    const bar = document.querySelector('[data-sticky-cta].is-visible');
    doc.dataset.edge = (bar && getComputedStyle(bar).display !== 'none') || atEdge.hero ? 'dark' : atEdge.footer ? 'footer' : 'light';
  };
  if ('IntersectionObserver' in window) {
    for (const [key, sel] of [['hero', '.hero--photo, .start'], ['footer', '.site-footer']]) {
      const el = document.querySelector(sel);
      if (el) new IntersectionObserver(([en]) => { atEdge[key] = en.isIntersecting; edge(); }, { rootMargin: '-99% 0px 0px 0px' }).observe(el);
    }
  }

  /* ---------- Fahrer-Seite: mobile Sticky-CTA ---------- */
  const sticky = $('[data-sticky-cta]');
  if (sticky && 'IntersectionObserver' in window) {
    sticky.hidden = false;
    let heroOut = false, formIn = false, footIn = false;
    const upd = () => { sticky.classList.toggle('is-visible', heroOut && !formIn && !footIn); edge(); };
    new IntersectionObserver(([en]) => { heroOut = !en.isIntersecting; upd(); }).observe($('.hero'));
    new IntersectionObserver(([en]) => { formIn = en.isIntersecting; upd(); }, { rootMargin: '0px 0px 10% 0px' }).observe($(sticky.dataset.target || '#anmelden'));
    new IntersectionObserver(([en]) => { footIn = en.isIntersecting; upd(); }).observe($('.site-footer'));
  }

  /* ---------- Seiten aus E-Mail-Links (Bestätigen, Passwort, Abmelden) ---------- */
  const tp = $('[data-token-page]');
  if (tp) {
    const kind = tp.dataset.tokenPage;
    const token = new URLSearchParams(location.search).get('token') || '';
    // Token nicht in der Adresszeile/Historie stehen lassen
    if (token) history.replaceState(null, '', location.pathname);
    const show = (state, msg) => {
      $$('[data-state]', tp).forEach(el => { el.hidden = el.dataset.state !== state; });
      if (msg) { const t = $('[data-error-text]', tp); if (t) t.textContent = msg; }
      const shown = $(`[data-state="${state}"]`, tp);
      if (shown && state !== 'form') { shown.tabIndex = -1; shown.focus({ preventScroll: true }); }
    };
    const endpoints = { 'verify-email': '/api/auth/email/verify', 'password-reset': '/api/auth/password/reset', 'waitlist-confirm': '/api/waitlist/confirm', unsubscribe: '/api/waitlist/unsubscribe' };
    const post = async extra => {
      if (CFG.preview) return { ok: true, data: { ok: true, role: 'driver' } };
      const res = await fetch(CFG.apiBase + endpoints[kind], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, ...extra }) });
      return { ok: res.ok, data: await res.json().catch(() => ({})) };
    };
    const NET = 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung und lade die Seite neu.';
    if (!token) show('error', 'Dem Link fehlt ein Teil. Bitte öffne ihn direkt aus der E-Mail.');
    else if (kind === 'verify-email' || kind === 'waitlist-confirm') {
      post({}).then(({ ok, data }) => {
        if (!ok) return show('error', data.message);
        if (kind === 'waitlist-confirm') { const r = { customer: 'customer', market: 'customer', company: 'company', shop: 'shop' }[data.role] || 'driver'; $(`[data-ok-${r}]`, tp).hidden = false; window.bmTrack('waitlist_confirmed', { role: r }); }
        show('ok');
      }).catch(() => show('error', NET));
    } else {
      show('form');
      const form = $('form', tp), btn = $('button[type="submit"]', form), status = $('[data-status]', form);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        status.textContent = '';
        const extra = {};
        if (kind === 'password-reset') {
          const pw = form.elements.password, rep = form.elements.repeat;
          const errPw = pw.value.length < 10 || !/\d/.test(pw.value) || !/[^A-Za-z0-9]/.test(pw.value) ? 'Mindestens 10 Zeichen, eine Zahl und ein Sonderzeichen.' : '';
          const errRep = !errPw && pw.value !== rep.value ? 'Die Passwörter stimmen nicht überein.' : '';
          $('[data-err="password"]', form).textContent = errPw; $('[data-err="repeat"]', form).textContent = errRep;
          errPw ? pw.setAttribute('aria-invalid', 'true') : pw.removeAttribute('aria-invalid');
          errRep ? rep.setAttribute('aria-invalid', 'true') : rep.removeAttribute('aria-invalid');
          if (errPw) return pw.focus();
          if (errRep) return rep.focus();
          extra.password = pw.value;
        }
        form.classList.add('is-loading'); btn.disabled = true;
        try {
          const { ok, data } = await post(extra);
          if (ok) return show('ok');
          if (['invalid_token', 'token_used', 'token_expired', 'gone'].includes(data.error)) return show('error', data.message);
          status.textContent = data.message || 'Das hat leider nicht geklappt. Bitte versuche es erneut.';
        } catch { status.textContent = NET; }
        finally { form.classList.remove('is-loading'); btn.disabled = false; }
      });
    }
  }
})();
