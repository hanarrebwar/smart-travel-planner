// Trip Details page (shown after Create Trip, UC003 step 10)
(async function () {
  const user = await App.init('trips');
  if (!user) return;
  const { esc, fmtIQD, fmtDate } = App;
  const trip = await App.tripSelector('trip');
  if (!trip) return;
  const [{ items }, { summary }] = await Promise.all([
    App.api('GET', `/api/trips/${trip.trip_id}/itinerary`),
    App.api('GET', `/api/trips/${trip.trip_id}/expenses`)
  ]);
  const created = new URLSearchParams(location.search).get('created');
  const pct = Math.min(100, summary.percent);
  document.getElementById('trip-details').innerHTML = `
    ${created ? `<div class="alert success">${esc(t('tripForm.created'))}</div>` : ''}
    <div class="page-head"><h1>${esc(trip.destination)}</h1>
      <div class="row"><a class="btn secondary" href="/trip-form.html?edit=${trip.trip_id}">${esc(t('btn.edit'))}</a>
      <button class="btn danger" id="del">${esc(t('btn.delete'))}</button></div></div>
    <div class="grid grid-2">
      <div class="card">
        <table><tbody>
          <tr><th>${esc(t('field.destination'))}</th><td>${esc(trip.destination)}</td></tr>
          <tr><th>${esc(t('field.origin'))}</th><td>${esc(trip.origin_city)}</td></tr>
          <tr><th>${esc(t('field.dates'))}</th><td>${fmtDate(trip.start_date)} – ${fmtDate(trip.end_date)} (<span class="num">${App.daysBetween(trip.start_date, trip.end_date) + 1}</span> ${esc(t('unit.days'))})</td></tr>
          <tr><th>${esc(t('field.companions'))}</th><td>${esc(trip.travel_companions || '—')}</td></tr>
          <tr><th>${esc(t('field.budget'))}</th><td>${fmtIQD(trip.budget)}</td></tr>
          <tr><th>${esc(t('field.threshold'))}</th><td><span class="num">${trip.alert_threshold}%</span></td></tr>
          <tr><th>${esc(t('field.description'))}</th><td>${esc(trip.description || '—')}</td></tr>
        </tbody></table>
      </div>
      <div class="card">
        <h2>${esc(t('budget.title'))}</h2>
        <div class="row"><span>${esc(t('budget.spent'))}: <strong>${fmtIQD(summary.spent)}</strong></span><span class="spacer"></span><span>${esc(t('budget.remaining'))}: <strong>${fmtIQD(summary.remaining)}</strong></span></div>
        <div class="progress ${summary.status === 'ok' ? '' : summary.status}" style="margin:10px 0"><span style="width:${pct}%"></span></div>
        <p class="small muted"><span class="num">${summary.percent}%</span> ${esc(t('budget.used'))}</p>
        <div class="row"><a class="btn small" href="/expenses.html?trip=${trip.trip_id}">${esc(t('nav.expenses'))}</a><a class="btn small secondary" href="/budget.html?trip=${trip.trip_id}">${esc(t('nav.budget'))}</a></div>
        <h2 style="margin-top:18px">${esc(t('itinerary.title'))}</h2>
        <p>${items.length ? esc(t('tripDetails.activities', { n: items.length })) : esc(t('itinerary.none'))}</p>
        <div class="row"><a class="btn small" href="/itinerary.html?trip=${trip.trip_id}">${esc(t('itinerary.add'))}</a><a class="btn small secondary" href="/map.html?trip=${trip.trip_id}">${esc(t('nav.map'))}</a><a class="btn small secondary" href="/ai.html?trip=${trip.trip_id}">${esc(t('nav.ai'))}</a></div>
      </div>
    </div>`;
  document.getElementById('del').onclick = async () => {
    if (!(await App.confirmDialog(t('confirm.deleteTrip')))) return;
    try { await App.api('DELETE', `/api/trips/${trip.trip_id}`); location.href = '/trips.html'; } catch (e) { App.toast(e.message, 'error'); }
  };
})().catch(e => App.toast(e.message, 'error'));
