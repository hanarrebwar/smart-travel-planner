// Itinerary Management (UC007 Add, UC008 Edit, UC009 Delete, move up / move down)
(async function () {
  const user = await App.init('itinerary');
  if (!user) return;
  const { esc, fmtDate, fmtTime } = App;
  const trip = await App.tripSelector('itinerary');
  if (!trip) { document.getElementById('add-btn').classList.add('hidden'); return; }
  const nDays = App.daysBetween(trip.start_date, trip.end_date) + 1;
  let items = [];

  function render() {
    const host = document.getElementById('days');
    let html = '';
    for (let d = 1; d <= nDays; d++) {
      const list = items.filter(i => i.day_number === d);
      html += `<section class="day card"><h3>${esc(t('itinerary.day', { n: d }))} <span class="date">${fmtDate(App.addDays(trip.start_date, d - 1), { weekday: 'long', day: 'numeric', month: 'short' })}</span>
        <span class="spacer"></span><button class="btn small secondary" data-add-day="${d}">+ ${esc(t('itinerary.addShort'))}</button></h3>
        ${list.length ? list.map((i, idx) => `
          <div class="activity">
            <div class="time num">${i.start_time ? fmtTime(i.start_time) : '—'}${i.end_time ? ' – ' + fmtTime(i.end_time) : ''}</div>
            <div class="body"><div class="title">${esc(i.activity_name)}</div>
              ${i.location ? `<div class="small">📍 ${esc(i.location)} ${i.latitude == null ? `<span class="pill warn">${esc(t('itinerary.notOnMap'))}</span>` : ''}</div>` : ''}
              ${i.notes ? `<div class="small muted">${esc(i.notes)}</div>` : ''}</div>
            <div class="tools">
              <button class="icon-btn" title="${esc(t('btn.moveUp'))}" aria-label="${esc(t('btn.moveUp'))}" data-move="up" data-id="${i.item_id}" ${idx === 0 ? 'disabled' : ''}>▲</button>
              <button class="icon-btn" title="${esc(t('btn.moveDown'))}" aria-label="${esc(t('btn.moveDown'))}" data-move="down" data-id="${i.item_id}" ${idx === list.length - 1 ? 'disabled' : ''}>▼</button>
              <button class="btn small secondary" data-edit="${i.item_id}">${esc(t('btn.edit'))}</button>
              <button class="btn small danger" data-del="${i.item_id}">${esc(t('btn.delete'))}</button>
            </div></div>`).join('') : `<p class="muted small">${esc(t('itinerary.dayEmpty'))}</p>`}
      </section>`;
    }
    host.innerHTML = html;
    host.querySelectorAll('[data-add-day]').forEach(b => b.onclick = () => openForm(null, Number(b.dataset.addDay)));
    host.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(items.find(i => i.item_id === Number(b.dataset.edit))));
    host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!(await App.confirmDialog(t('confirm.deleteActivity')))) return;
      try { items = (await App.api('DELETE', `/api/itinerary/${b.dataset.del}`)).items; render(); App.toast(t('itinerary.deleted')); } catch (e) { App.toast(e.message, 'error'); }
    });
    host.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
      try { items = (await App.api('POST', `/api/itinerary/${b.dataset.id}/move`, { direction: b.dataset.move })).items; render(); } catch (e) { App.toast(e.message, 'error'); }
    });
  }

  function openForm(item, day) {
    const dayOptions = Array.from({ length: nDays }, (_, k) => `<option value="${k + 1}">${esc(t('itinerary.day', { n: k + 1 }))} – ${fmtDate(App.addDays(trip.start_date, k))}</option>`).join('');
    const m = App.modal(`<h2>${esc(t(item ? 'itinerary.editTitle' : 'itinerary.addTitle'))}</h2>
      <form class="form" novalidate>
        <div><label data-i18n="field.activity"></label><input name="activity_name" maxlength="200" data-i18n-placeholder="ph.activity"></div>
        <div><label data-i18n="field.location"></label><input name="location" maxlength="200" data-i18n-placeholder="ph.location"><div class="hint" data-i18n="hint.location"></div></div>
        <div><label data-i18n="field.day"></label><select name="day_number"><option value=""></option>${dayOptions}</select></div>
        <div class="two"><div><label data-i18n="field.startTime"></label><input name="start_time" type="time"></div>
          <div><label data-i18n="field.endTime"></label><input name="end_time" type="time"></div></div>
        <div><label data-i18n="field.notes"></label><textarea name="notes"></textarea></div>
        <div class="actions"><button type="button" class="btn secondary" data-cancel data-i18n="btn.cancel"></button><button class="btn" type="submit" data-i18n="itinerary.save"></button></div>
      </form>`);
    const form = m.el.querySelector('form');
    if (item) {
      ['activity_name', 'location', 'notes'].forEach(k => { form.elements[k].value = item[k] || ''; });
      form.elements.day_number.value = item.day_number;
      form.elements.start_time.value = fmtTime(item.start_time);
      form.elements.end_time.value = fmtTime(item.end_time);
    } else if (day) form.elements.day_number.value = day;
    const validate = App.liveValidate(form, {
      activity_name: App.V.required('err.ACTIVITY_REQUIRED'),
      day_number: App.V.required('err.DAY_REQUIRED'),
      end_time: (v, f) => (v && f.elements.start_time.value && v <= f.elements.start_time.value ? t('err.END_TIME_BEFORE_START') : '')
    });
    form.querySelector('[data-cancel]').onclick = m.close;
    form.elements.activity_name.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (!validate()) return;
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try {
        const d = App.formData(form);
        const r = item ? await App.api('PUT', `/api/itinerary/${item.item_id}`, d) : await App.api('POST', `/api/trips/${trip.trip_id}/itinerary`, d);
        items = r.items; render(); m.close();
        App.toast(t(item ? 'itinerary.updated' : 'itinerary.added') + (d.location && !r.geocoded ? ' ' + t('itinerary.notFoundOnMap') : ''));
      } catch (err) { App.formAlert(form, err.message); btn.disabled = false; }
    };
  }

  document.getElementById('add-btn').onclick = () => openForm(null, 1);
  items = (await App.api('GET', `/api/trips/${trip.trip_id}/itinerary`)).items;
  render();
})().catch(e => App.toast(e.message, 'error'));
