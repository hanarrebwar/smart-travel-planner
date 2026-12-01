/* Shared front-end code: API calls, language switching (English / Arabic / Sorani Kurdish),
   navigation bar, formatting in IQD, dialogs and the trip selector. */
(function () {
  const LANGS = { en: 'English', ar: 'العربية', ckb: 'کوردی' };
  const RTL = ['ar', 'ckb'];

  // ---------- language ----------
  function getLang() {
    try { const l = localStorage.getItem('stp_lang'); if (LANGS[l]) return l; } catch (e) { /* storage blocked */ }
    return 'en';
  }
  function storeLang(l) { try { localStorage.setItem('stp_lang', l); } catch (e) { /* ignore */ } }

  function t(key, params) {
    const lang = getLang();
    const dict = (window.I18N && window.I18N[lang]) || {};
    let s = dict[key];
    if (s === undefined) s = (window.I18N && window.I18N.en[key]);
    if (s === undefined) return key;
    if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m));
    return s;
  }

  function applyI18n(root) {
    root = root || document;
    const lang = getLang();
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL.includes(lang) ? 'rtl' : 'ltr';
    root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
    if (document.body && document.body.dataset.title) document.title = `${t(document.body.dataset.title)} | ${t('app.short')}`;
  }

  async function setLang(l) {
    if (!LANGS[l]) return;
    storeLang(l);
    if (App.user) { try { await api('PUT', '/api/profile/language', { language: l }); } catch (e) { /* not important */ } }
    location.reload();
  }

  function langSelect() {
    const cur = getLang();
    return `<select class="lang-select" aria-label="Language" onchange="App.setLang(this.value)">${
      Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  }

  // ---------- API ----------
  async function api(method, url, body) {
    const opts = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(url, opts); } catch (e) {
      const err = new Error(t('err.NETWORK')); err.code = 'NETWORK'; throw err;
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) {
      if (res.status === 401 && !document.body.classList.contains('public-page')) {
        location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
      }
      const err = new Error(errorText(data));
      err.code = data.error; err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  }

  function errorText(data) {
    if (!data || !data.error) return t('err.SERVER_ERROR');
    const key = 'err.' + data.error;
    const tr = t(key);
    if (tr !== key) {
      // messages with numbers coming from the server (e.g. day range)
      const m = (data.message || '').match(/between (\d+) and (\d+)/);
      return m ? tr.replace('{min}', m[1]).replace('{max}', m[2]) : tr;
    }
    return data.message || t('err.SERVER_ERROR');
  }

  // ---------- formatting ----------
  function fmtNumber(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function fmtIQD(n) { return `<span class="num">${fmtNumber(n)}</span> ${t('currency')}`; }
  function fmtIQDText(n) { return `${fmtNumber(n)} ${t('currency')}`; }
  function locale() { const l = getLang(); return (l === 'ar' ? 'ar-IQ' : l === 'ckb' ? 'ckb-IQ' : 'en-GB') + '-u-nu-latn'; }
  function fmtDate(s, opts) {
    if (!s) return '';
    if (getLang() === 'ckb') {
      // browsers often lack Sorani month names, so build the date from our own list
      const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
      const months = t('months.short').split(',');
      return opts && !opts.year ? `${d}ی ${months[m - 1]}` : `${d}ی ${months[m - 1]} ${y}`;
    }
    try {
      const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z');
      return new Intl.DateTimeFormat(locale(), Object.assign({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }, opts || {})).format(d);
    } catch (e) { return String(s).slice(0, 10); }
  }
  function fmtDateTime(s) {
    if (!s) return '';
    try {
      const d = new Date(String(s).replace(' ', 'T'));
      return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
    } catch (e) { return s; }
  }
  function fmtTime(s) { return s ? String(s).slice(0, 5) : ''; }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function nameIn(names) { if (!names) return ''; return names[getLang()] || names.en; }
  function today() {
    const d = new Date(); const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000); }
  function addDays(a, n) { const d = new Date(a + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  // ---------- UI helpers ----------
  function toast(msg, type) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.className = type === 'error' ? 'error' : '';
    el.style.display = 'block';
    clearTimeout(el._t); el._t = setTimeout(() => { el.style.display = 'none'; }, 3500);
  }

  function modal(html) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(bg);
    applyI18n(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', e => { if (e.target === bg) close(); });
    document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } });
    return { el: bg.querySelector('.modal'), close };
  }

  // Confirmation dialog for destructive actions (SRS 2.1.2)
  function confirmDialog(message, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      const m = modal(`<h2>${esc(opts.title || t('confirm.title'))}</h2><p>${esc(message)}</p>
        <div class="actions"><button class="btn secondary" data-a="no">${esc(t('btn.cancel'))}</button>
        <button class="btn ${opts.danger === false ? '' : 'danger'}" data-a="yes">${esc(opts.ok || t('btn.confirmDelete'))}</button></div>`);
      m.el.querySelector('[data-a=no]').onclick = () => { m.close(); resolve(false); };
      m.el.querySelector('[data-a=yes]').onclick = () => { m.close(); resolve(true); };
      const bg = m.el.parentElement;
      bg.addEventListener('click', e => { if (e.target === bg) resolve(false); });
    });
  }

  function formAlert(form, msg, type) {
    let box = form.querySelector('.form-alert');
    if (!box) { box = document.createElement('div'); form.prepend(box); }
    box.className = `alert ${type || 'error'} form-alert`;
    box.textContent = msg;
    box.classList.toggle('hidden', !msg);
  }

  function fieldError(input, msg) {
    if (!input) return;
    input.classList.toggle('invalid', !!msg);
    let el = input.parentElement.querySelector('.field-error');
    if (!el) { el = document.createElement('div'); el.className = 'field-error'; input.insertAdjacentElement('afterend', el); }
    el.textContent = msg || '';
  }

  // Real-time inline validation: rules = { fieldName: value => errorMessageOrEmpty }
  function liveValidate(form, rules) {
    Object.entries(rules).forEach(([name, fn]) => {
      const input = form.elements[name];
      if (!input) return;
      const run = () => { if (input.dataset.touched) fieldError(input, fn(input.value, form)); };
      input.addEventListener('blur', () => { input.dataset.touched = '1'; run(); });
      input.addEventListener('input', run);
      input.addEventListener('change', run);
    });
    return function validateAll() {
      let ok = true;
      Object.entries(rules).forEach(([name, fn]) => {
        const input = form.elements[name];
        if (!input) return;
        input.dataset.touched = '1';
        const msg = fn(input.value, form);
        fieldError(input, msg);
        if (msg) ok = false;
      });
      return ok;
    };
  }

  const V = {
    required: key => v => (String(v).trim() ? '' : t(key)),
    email: v => { v = String(v).trim(); if (!v) return t('err.EMAIL_REQUIRED'); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : t('err.EMAIL_INVALID'); },
    name: v => { v = String(v).trim(); if (!v) return t('err.NAME_REQUIRED'); if (v.length < 2) return t('err.NAME_TOO_SHORT'); if (v.length > 100) return t('err.NAME_TOO_LONG'); return ''; },
    password: v => { if (!v) return t('err.PASSWORD_REQUIRED'); return v.length < 8 ? t('err.PASSWORD_TOO_SHORT') : ''; },
    money: kind => v => {
      const raw = String(v).trim().replace(/,/g, '');
      if (!raw) return t(`err.${kind}_REQUIRED`);
      if (!/^-?\d+(\.\d+)?$/.test(raw)) return t('err.NUMBER_INVALID');
      const n = Number(raw);
      if (n < 0 && kind === 'BUDGET') return t('err.BUDGET_NOT_POSITIVE');
      if (n <= 0) return t(`err.${kind}_NOT_POSITIVE`);
      return '';
    }
  };

  function formData(form) {
    const o = {};
    new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
    return o;
  }

  // ---------- navigation ----------
  const NAV = [
    ['dashboard', '/dashboard.html', 'nav.dashboard'],
    ['trips', '/trips.html', 'nav.trips'],
    ['map', '/map.html', 'nav.map'],
    ['itinerary', '/itinerary.html', 'nav.itinerary'],
    ['expenses', '/expenses.html', 'nav.expenses'],
    ['notifications', '/notifications.html', 'nav.notifications'],
    ['ai', '/ai.html', 'nav.ai'],
    ['profile', '/profile.html', 'nav.profile']
  ];

  function renderNav(active) {
    const host = document.getElementById('nav');
    if (!host) return;
    const links = NAV.map(([k, href, key]) => {
      const badge = k === 'notifications' ? '<span class="badge hidden" id="notif-badge">0</span>' : '';
      return `<a href="${href}" class="${k === active ? 'active' : ''}">${esc(t(key))}${badge}</a>`;
    });
    if (App.user && App.user.role === 'admin') links.push(`<a href="/admin.html" class="${active === 'admin' ? 'active' : ''}">${esc(t('nav.admin'))}</a>`);
    links.push(`<a href="#" id="logout-link">${esc(t('nav.logout'))}</a>`);
    host.innerHTML = `<nav class="topnav"><div class="inner">
      <a class="brand" href="/dashboard.html"><span class="logo">✈</span><span>${esc(t('app.short'))}</span></a>
      <button class="menu-btn" aria-label="Menu" id="menu-btn">☰</button>
      <div class="navlinks" id="navlinks">${links.join('')} ${langSelect()}</div></div></nav>`;
    document.getElementById('menu-btn').onclick = () => document.getElementById('navlinks').classList.toggle('open');
    document.getElementById('logout-link').onclick = async e => {
      e.preventDefault();
      try { await api('POST', '/api/auth/logout'); } catch (err) { /* ignore */ }
      location.href = '/login.html';
    };
    refreshBadge();
  }

  async function refreshBadge() {
    try {
      const r = await api('GET', '/api/notifications/unread-count');
      const b = document.getElementById('notif-badge');
      if (b) { b.textContent = r.unread; b.classList.toggle('hidden', !r.unread); }
    } catch (e) { /* ignore */ }
  }

  // Page start for logged-in pages
  async function init(active, opts) {
    opts = opts || {};
    applyI18n();
    const me = await api('GET', '/api/auth/me');
    App.user = me.user;
    if (opts.admin && App.user.role !== 'admin') { location.href = '/dashboard.html'; return null; }
    renderNav(active);
    document.body.insertAdjacentHTML('beforeend', `<footer class="site">${esc(t('app.name'))} · ${esc(t('footer.currency'))}</footer>`);
    return App.user;
  }

  // ---------- trip selector used by Itinerary / Expenses / Budget / Map / AI pages ----------
  const TABS = [
    ['trip', '/trip.html', 'tab.details'],
    ['itinerary', '/itinerary.html', 'nav.itinerary'],
    ['expenses', '/expenses.html', 'nav.expenses'],
    ['budget', '/budget.html', 'nav.budget'],
    ['map', '/map.html', 'nav.map'],
    ['ai', '/ai.html', 'nav.ai']
  ];

  function rememberTrip(id) { try { localStorage.setItem('stp_trip', id); } catch (e) { /* ignore */ } }

  async function tripSelector(page) {
    const host = document.getElementById('trip-bar');
    const r = await api('GET', '/api/trips');
    const trips = r.trips;
    if (!trips.length) {
      host.outerHTML = `<div class="card empty"><p>${esc(t('trips.none'))}</p><a class="btn" href="/trip-form.html">${esc(t('trips.create'))}</a></div>`;
      return null;
    }
    const q = new URLSearchParams(location.search).get('trip');
    let saved = null; try { saved = localStorage.getItem('stp_trip'); } catch (e) { /* ignore */ }
    const todayStr = today();
    const pick = trips.find(x => String(x.trip_id) === q) || trips.find(x => String(x.trip_id) === saved) ||
      trips.find(x => x.end_date >= todayStr) || trips[0];
    rememberTrip(pick.trip_id);
    if (q !== String(pick.trip_id)) history.replaceState(null, '', `${location.pathname}?trip=${pick.trip_id}`);
    host.className = 'trip-bar';
    host.innerHTML = `<label for="trip-select" style="margin:0">${esc(t('trip.select'))}</label>
      <select id="trip-select">${trips.map(x => `<option value="${x.trip_id}" ${x.trip_id === pick.trip_id ? 'selected' : ''}>${esc(x.destination)} (${fmtDate(x.start_date)} – ${fmtDate(x.end_date)})</option>`).join('')}</select>
      <div class="trip-tabs">${TABS.map(([k, href, key]) => `<a href="${href}?trip=${pick.trip_id}" class="${k === page ? 'active' : ''}">${esc(t(key))}</a>`).join('')}</div>`;
    document.getElementById('trip-select').onchange = e => { rememberTrip(e.target.value); location.href = `${location.pathname}?trip=${e.target.value}`; };
    return pick;
  }

  const CAT_ICON = { accommodation: '🏨', transport: '🚕', food: '🍽️', entertainment: '🎟️', other: '🛍️' };

  window.App = { user: null, t, api, applyI18n, getLang, setLang, langSelect, fmtIQD, fmtIQDText, fmtNumber, fmtDate, fmtDateTime, fmtTime, esc, nameIn, today, daysBetween, addDays,
    toast, modal, confirmDialog, formAlert, fieldError, liveValidate, V, formData, init, renderNav, refreshBadge, tripSelector, rememberTrip, CAT_ICON, errorText };
  window.t = t;
})();
