// Home Dashboard (Figure 4.13): upcoming trips, recent expenses and shortcuts
(async function () {
  const user = await App.init('dashboard');
  if (!user) return;
  const { esc, fmtIQD, fmtDate } = App;
  document.getElementById('welcome').textContent = t('dashboard.welcome', { name: user.full_name.split(' ')[0] });
  const d = await App.api('GET', '/api/dashboard');
  document.getElementById('stats').innerHTML = [
    ['dashboard.totalTrips', `<span class="num">${d.totals.trips}</span>`],
    ['dashboard.totalBudget', fmtIQD(d.totals.budget)],
    ['dashboard.totalSpent', fmtIQD(d.totals.spent)],
    ['dashboard.unread', `<a href="/notifications.html"><span class="num">${d.unread}</span></a>`]
  ].map(([k, v]) => `<div class="card stat"><span class="label">${esc(t(k))}</span><span class="value">${v}</span></div>`).join('');

  document.getElementById('upcoming').innerHTML = d.upcoming.length ? d.upcoming.map(tr => {
    const pct = tr.budget > 0 ? Math.min(100, tr.total_spent / tr.budget * 100) : 0;
    const cls = pct > 100 || tr.total_spent > tr.budget ? 'over' : pct > 80 ? 'warning' : '';
    const days = App.daysBetween(App.today(), tr.start_date);
    const when = days > 0 ? t('dashboard.inDays', { n: days }) : t('dashboard.ongoing');
    return `<div style="padding:10px 0;border-bottom:1px solid var(--border)">
      <div class="row"><a href="/trip.html?trip=${tr.trip_id}"><strong>${esc(tr.destination)}</strong></a><span class="pill info">${esc(when)}</span></div>
      <div class="muted small">${fmtDate(tr.start_date)} – ${fmtDate(tr.end_date)}</div>
      <div class="small">${fmtIQD(tr.total_spent)} / ${fmtIQD(tr.budget)}</div>
      <div class="progress ${cls}"><span style="width:${pct}%"></span></div></div>`;
  }).join('') : `<div class="empty">${esc(t('dashboard.noUpcoming'))}<br><br><a class="btn" href="/trip-form.html">${esc(t('trips.create'))}</a></div>`;

  document.getElementById('recent').innerHTML = d.recentExpenses.length ? `<table><tbody>${d.recentExpenses.map(e => `
    <tr><td>${App.CAT_ICON[e.category] || ''} ${esc(t('cat.' + e.category))}<div class="muted small">${esc(e.destination)} · ${fmtDate(e.expense_date)}</div></td>
    <td style="text-align:end">${fmtIQD(e.amount)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${esc(t('expenses.none'))}</div>`;
})().catch(e => App.toast(e.message, 'error'));
