// Reset password from the emailed link
(function () {
  App.applyI18n();
  document.getElementById('lang-row').innerHTML = App.langSelect();
  const form = document.getElementById('reset-form');
  const token = new URLSearchParams(location.search).get('token') || '';
  const validate = App.liveValidate(form, {
    password: App.V.password,
    confirm_password: (v, f) => (v !== f.elements.password.value ? t('err.PASSWORD_MISMATCH') : '')
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validate()) return;
    try {
      await App.api('POST', '/api/auth/reset-password', Object.assign(App.formData(form), { token }));
      location.href = '/login.html?reset=1';
    } catch (err) { App.formAlert(form, err.message); }
  });
})();
