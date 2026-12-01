// UC002 Register
(function () {
  App.applyI18n();
  document.getElementById('lang-row').innerHTML = App.langSelect();
  const form = document.getElementById('register-form');
  const validate = App.liveValidate(form, {
    full_name: App.V.name,
    email: App.V.email,
    password: App.V.password,
    confirm_password: (v, f) => (v !== f.elements.password.value ? t('err.PASSWORD_MISMATCH') : '')
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    App.formAlert(form, '');
    if (!validate()) return;
    const d = App.formData(form);
    d.language = App.getLang();
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      await App.api('POST', '/api/auth/register', d);
      location.href = '/login.html?registered=1';
    } catch (err) {
      App.formAlert(form, err.message);
      btn.disabled = false;
    }
  });
})();
