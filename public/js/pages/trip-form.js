// UC003 Create Trip / UC004 Edit Trip, with <<extend>> View Travel Recommendations for the destination
(async function () {
  const user = await App.init('trips');
  if (!user) return;
  const { esc, fmtIQD, nameIn } = App;
  const form = document.getElementById('trip-form');
  const editId = new URLSearchParams(location.search).get('edit');
  const MONTHS = t('months.short').split(',');

  // destination suggestions and departure cities from the starter dataset
  const ds = await App.api('GET', '/api/destinations');
  document.getElementById('dest-list').innerHTML = ds.destinations.map(d => `<option value="${esc(nameIn(d.names))}">${esc(nameIn(d.country))}</option>`).join('');
  form.elements.origin_city.innerHTML = ds.origins.map(o => `<option value="${esc(o.key)}">${esc(nameIn(o.names))}</option>`).join('');

  const validate = App.liveValidate(form, {
    destination: App.V.required('err.DEST_REQUIRED'),
    start_date: App.V.required('err.START_DATE_REQUIRED'),
    end_date: (v, f) => { if (!v) return t('err.END_DATE_REQUIRED'); return f.elements.start_date.value && v < f.elements.start_date.value ? t('err.END_BEFORE_START') : ''; },
    budget: App.V.money('BUDGET'),
    alert_threshold: v => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 200 ? '' : t('err.THRESHOLD_INVALID'); }
  });

  if (editId) {
    document.getElementById('form-title').textContent = t('tripForm.editTitle');
    document.body.dataset.title = 'tripForm.editTitle'; App.applyI18n(document.head);
    document.getElementById('save-btn').textContent = t('btn.saveChanges');
    const { trip } = await App.api('GET', `/api/trips/${editId}`);
    ['destination', 'start_date', 'end_date', 'travel_companions', 'description', 'alert_threshold', 'origin_city'].forEach(k => { if (trip[k] != null) form.elements[k].value = trip[k]; });
    form.elements.budget.value = Number(trip.budget);
  } else {
    form.elements.start_date.value = App.addDays(App.today(), 14);
    form.elements.end_date.value = App.addDays(App.today(), 18);
  }

  // live travel tips for the destination
  let timer;
  async function showTips() {
    const name = form.elements.destination.value.trim();
    const box = document.getElementById('tips');
    if (!name) { box.innerHTML = `<p class="muted">${esc(t('tips.empty'))}</p>`; return; }
    const info = await App.api('GET', `/api/destinations/info?name=${encodeURIComponent(name)}&origin=${encodeURIComponent(form.elements.origin_city.value)}`);
    if (!info.matched) { box.innerHTML = `<p class="muted">${esc(t('tips.unknown'))}</p>`; return; }
    const max = Math.max(...info.monthly.map(m => m.total));
    const sm = form.elements.start_date.value ? Number(form.elements.start_date.value.slice(5, 7)) - 1 : -1;
    const travelLabel = info.travelMode === 'flight' ? t('mode.flight') : info.travelMode === 'none' ? t('tips.sameCity') : t('mode.' + info.travelMode);
    box.innerHTML = `<div class="tips">
      <strong>${esc(nameIn(info.names))}, ${esc(nameIn(info.country))}</strong>
      <ul>
        <li>${esc(t('tips.travel'))}: ${esc(travelLabel)}${info.travelHours ? ` (~<span class="num">${info.travelHours}</span> ${esc(t('unit.hours'))})` : ''}</li>
        ${info.travelMode !== 'none' ? `<li>${esc(t('tips.cheapestMonth'))}: <strong>${esc(MONTHS[info.cheapestMonth])}</strong> (${fmtIQD(info.monthly[info.cheapestMonth].total)} ${esc(t('tips.return'))}) · ${esc(t('tips.priciestMonth'))}: ${esc(MONTHS[info.priciestMonth])}</li>` : ''}
        <li>${esc(t('tips.hotel'))}: ${fmtIQD(info.hotel[0])} – ${fmtIQD(info.hotel[1])} / ${esc(t('unit.night'))}</li>
        <li>${esc(t('tips.food'))}: ${fmtIQD(info.food[0])} – ${fmtIQD(info.food[1])} / ${esc(t('unit.day'))}</li>
        <li>${esc(t('tips.localTransport'))}: ${info.transport.metro ? `${esc(t('mode.metro'))} ${fmtIQD(info.transport.metro)}, ` : ''}${info.transport.bus ? `${esc(t('mode.bus'))} ${fmtIQD(info.transport.bus)}, ` : ''}${esc(t('mode.taxi'))} ~${fmtIQD(info.transport.taxi_base + info.transport.taxi_per_km * 5)} (5 km)</li>
        <li>${esc(t('tips.sample'))}: ${fmtIQD(info.sample3Nights.saver)} – ${fmtIQD(info.sample3Nights.standard)}</li>
        <li>${esc(t('tips.see'))}: ${info.attractions.map(a => esc(a.name)).join(', ')}</li>
      </ul>
      ${info.travelMode === 'flight' ? `<div class="small muted" style="margin-top:8px">${esc(t('tips.monthly'))}</div>
      <div class="month-bars">${info.monthly.map(m => `<div class="${m.month === info.cheapestMonth ? 'best' : ''} ${m.month === sm ? 'current' : ''}" style="height:${Math.round(m.total / max * 100)}%" title="${esc(MONTHS[m.month])}: ${App.fmtIQDText(m.total)}"></div>`).join('')}</div>
      <div class="month-labels">${MONTHS.map(m => `<span>${esc(m.slice(0, 3))}</span>`).join('')}</div>` : ''}
      <p class="small muted" style="margin-bottom:0">${esc(t('tips.disclaimer'))}</p></div>`;
  }
  const queueTips = () => { clearTimeout(timer); timer = setTimeout(() => showTips().catch(() => {}), 350); };
  ['input', 'change'].forEach(ev => form.elements.destination.addEventListener(ev, queueTips));
  form.elements.origin_city.addEventListener('change', queueTips);
  form.elements.start_date.addEventListener('change', queueTips);
  queueTips();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    App.formAlert(form, '');
    if (!validate()) return;
    const btn = document.getElementById('save-btn'); btn.disabled = true;
    try {
      const d = App.formData(form);
      if (editId) {
        await App.api('PUT', `/api/trips/${editId}`, d);
        App.toast(t('tripForm.updated'));
        setTimeout(() => { location.href = `/trip.html?trip=${editId}`; }, 700);
      } else {
        const r = await App.api('POST', '/api/trips', d);
        App.rememberTrip(r.trip.trip_id);
        location.href = `/trip.html?trip=${r.trip.trip_id}&created=1`;
      }
    } catch (err) { App.formAlert(form, err.message); btn.disabled = false; }
  });
})().catch(e => App.toast(e.message, 'error'));
