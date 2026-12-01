// My Trips (Figure 4.14): list, edit and delete trips (UC004, UC005)
(async function () {
  const user = await App.init('trips');
  if (!user) return;
  const { esc, fmtIQD, fmtDate } = App;
  const list = document.getElementById('trip-list');

  async function load() {
    const { trips } = await App.api('GET', '/api/trips');
    if (!trips.length) {
      list.outerHTML = `<div class="card empty" id="trip-list"><p>${esc(t('trips.none'))}</p><a class="btn" href="/trip-form.html">${esc(t('trips.create'))}</a></div>`;
      return;
    }
    const today = App.today();
    list.innerHTML = trips.map(tr => {
      const pct = tr.budget > 0 ? tr.total_spent / tr.budget * 100 : 0;
      const status = tr.end_date < today ? ['done', 'pill'] : tr.start_date <= today ? ['ongoing', 'pill ok'] : ['upcoming', 'pill info'];
      const cls = pct > 100 ? 'over' : pct > 80 ? 'warning' : '';
      return `<div class="card trip-card">
        <div class="row"><span class="dest">${esc(tr.destination)}</span><span class="spacer"></span><span class="${status[1]}">${esc(t('trips.status.' + status[0]))}</span></div>
        <div class="muted small">📅 ${fmtDate(tr.start_date)} – ${fmtDate(tr.end_date)} · ${App.daysBetween(tr.start_date, tr.end_date) + 1} ${esc(t('unit.days'))}</div>
        ${tr.travel_companions ? `<div class="small">👥 ${esc(tr.travel_companions)}</div>` : ''}
        <div class="small">${fmtIQD(tr.total_spent)} / ${fmtIQD(tr.budget)}</div>
        <div class="progress ${cls}"><span style="width:${Math.min(100, pct)}%"></span></div>
        <div class="actions">
          <a class="btn small" href="/trip.html?trip=${tr.trip_id}">${esc(t('btn.view'))}</a>
          <a class="btn small secondary" href="/trip-form.html?edit=${tr.trip_id}">${esc(t('btn.edit'))}</a>
          <button class="btn small danger" data-del="${tr.trip_id}">${esc(t('btn.delete'))}</button>
        </div></div>`;
    }).join('');
    list.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!(await App.confirmDialog(t('confirm.deleteTrip')))) return;
      try { await App.api('DELETE', `/api/trips/${b.dataset.del}`); App.toast(t('trips.deleted')); load(); } catch (e) { App.toast(e.message, 'error'); }
    });
  }
  await load();
})().catch(e => App.toast(e.message, 'error'));
