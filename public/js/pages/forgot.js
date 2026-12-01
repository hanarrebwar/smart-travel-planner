// Forgot password (login screen option, Figure 4.11)
(function () {
  App.applyI18n();
  document.getElementById('lang-row').innerHTML = App.langSelect();
  const form = document.getElementById('forgot-form');
  const validate = App.liveValidate(form, { email: App.V.email });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validate()) return;
    try {
      await App.api('POST', '/api/auth/forgot-password', App.formData(form));
      App.formAlert(form, t('forgot.sent'), 'success');
    } catch (err) { App.formAlert(form, err.message); }
  });
})();
