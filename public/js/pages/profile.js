// UC013 Edit Profile: update personal information / change password
(async function () {
  const user = await App.init('profile');
  if (!user) return;
  const { esc, fmtDate, fmtIQD } = App;
  const pf = document.getElementById('profile-form');
  const pw = document.getElementById('password-form');
  const r = await App.api('GET', '/api/profile');
  pf.elements.full_name.value = r.user.full_name;
  pf.elements.email.value = r.user.email;
  pf.elements.travel_preferences.value = r.user.travel_preferences || '';
  document.getElementById('lang-holder').innerHTML = App.langSelect().replace('lang-select', 'lang-select" style="background:#fff;color:var(--text);border-color:var(--border);width:100%');
  document.getElementById('my-trips').innerHTML = r.trips.length ? `<table><tbody>${r.trips.map(tr => `<tr><td><a href="/trip.html?trip=${tr.trip_id}">${esc(tr.destination)}</a></td><td>${fmtDate(tr.start_date)} – ${fmtDate(tr.end_date)}</td><td style="text-align:end">${fmtIQD(tr.budget)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${esc(t('trips.none'))}</div>`;
  const vp = App.liveValidate(pf, { full_name: App.V.name, email: App.V.email });
  pf.onsubmit = async e => {
    e.preventDefault(); App.formAlert(pf, '');
    if (!vp()) return;
    try { await App.api('PUT', '/api/profile', App.formData(pf)); App.formAlert(pf, t('profile.saved'), 'success'); } catch (err) { App.formAlert(pf, err.message); }
  };
  const vw = App.liveValidate(pw, {
    current_password: App.V.required('err.CURRENT_PASSWORD_REQUIRED'),
    new_password: App.V.password,
    confirm_password: (v, f) => (v !== f.elements.new_password.value ? t('err.PASSWORD_MISMATCH') : '')
  });
  pw.onsubmit = async e => {
    e.preventDefault(); App.formAlert(pw, '');
    if (!vw()) return;
    try { await App.api('PUT', '/api/profile/password', App.formData(pw)); pw.reset(); App.formAlert(pw, t('profile.passwordChanged'), 'success'); } catch (err) { App.formAlert(pw, err.message); }
  };
})().catch(e => App.toast(e.message, 'error'));
