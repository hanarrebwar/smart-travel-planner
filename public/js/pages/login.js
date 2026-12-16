// UC001 Login
(function () {
  App.applyI18n();
  document.getElementById('lang-row').innerHTML = App.langSelect();
  const form = document.getElementById('login-form');
  const q = new URLSearchParams(location.search);
  if (q.get('registered')) document.getElementById('registered-msg').classList.remove('hidden');
  if (q.get('reset')) { const m = document.getElementById('registered-msg'); m.textContent = t('reset.success'); m.classList.remove('hidden'); }
  // already logged in? go to the dashboard
  App.api('GET', '/api/auth/me').then(() => { location.href = '/dashboard.html'; }).catch(() => {});

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const d = App.formData(form);
    if (!d.email && !d.password) return App.formAlert(form, t('err.ALL_REQUIRED'));
    if (!d.email) return App.formAlert(form, t('err.EMAIL_REQUIRED'));
    if (!d.password) return App.formAlert(form, t('err.PASSWORD_REQUIRED'));
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      const r = await App.api('POST', '/api/auth/login', d);
      // use the language saved in the account unless the visitor picked one on this page
      try { if (!localStorage.getItem('stp_lang') && r.user.preferred_language) localStorage.setItem('stp_lang', r.user.preferred_language); } catch (x) { /* ignore */ }
      // and save a language picked on this page in the account too, so AI recommendations,
      // notifications and emails use the same language as the screens
      const picked = App.getLang();
      if (picked !== r.user.preferred_language) { try { await App.api('PUT', '/api/profile/language', { language: picked }); } catch (x) { /* not important */ } }
      const next = q.get('next');
      location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard.html';
    } catch (err) {
      App.formAlert(form, err.message);
      btn.disabled = false;
    }
  });
})();
