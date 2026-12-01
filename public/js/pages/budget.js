// Budget Dashboard (UC012): totals, progress bar and category bar chart
(async function () {
  const user = await App.init('expenses');
  if (!user) return;
  const { esc, fmtIQD } = App;
  const trip = await App.tripSelector('budget');
  if (!trip) return;
  document.getElementById('to-expenses').href = `/expenses.html?trip=${trip.trip_id}`;
  const { summary: s } = await App.api('GET', `/api/trips/${trip.trip_id}/budget`);
  document.getElementById('budget-stats').innerHTML = [
    ['budget.total', fmtIQD(s.budget)], ['budget.spent', fmtIQD(s.spent)], ['budget.remaining', fmtIQD(s.remaining)]
  ].map(([k, v]) => `<div class="card stat"><span class="label">${esc(t(k))}</span><span class="value">${v}</span></div>`).join('');
  const label = s.status === 'over' ? t('budget.statusOver') : s.status === 'warning' ? t('budget.statusWarning') : t('budget.statusOk');
  document.getElementById('progress').innerHTML = `
    <div class="progress ${s.status === 'ok' ? '' : s.status}" style="height:22px"><span style="width:${Math.min(100, s.percent)}%"></span></div>
    <div class="row" style="margin-top:8px"><span class="pill ${s.status === 'ok' ? 'ok' : s.status === 'warning' ? 'warn' : 'bad'}">${s.status !== 'ok' ? '⚠ ' : ''}${esc(label)}</span>
    <span class="num">${s.percent}%</span><span class="spacer"></span><span class="small muted">${esc(t('budget.alertAt', { n: s.threshold }))}</span></div>`;

  if (!s.byCategory.length) {
    document.querySelector('.chart-box').classList.add('hidden');
    document.getElementById('chart-empty').classList.remove('hidden');
    return;
  }
  const colors = { accommodation: '#2c4f8a', transport: '#f0a500', food: '#1f9d55', entertainment: '#8e44ad', other: '#7f8c8d' };
  const overBudget = s.spent > s.budget;
  // eslint-disable-next-line no-undef
  new Chart(document.getElementById('chart'), {
    type: 'bar',
    data: {
      labels: s.byCategory.map(c => t('cat.' + c.category)),
      datasets: [{ label: t('budget.spent'), data: s.byCategory.map(c => c.total), backgroundColor: s.byCategory.map(c => overBudget ? '#d64545' : colors[c.category]), borderRadius: 6 }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => App.fmtIQDText(ctx.parsed.y) } } },
      scales: { y: { beginAtZero: true, ticks: { callback: v => App.fmtNumber(v) } } }
    }
  });
  document.getElementById('cat-table').innerHTML = `<table style="margin-top:14px"><thead><tr><th>${esc(t('field.category'))}</th><th>${esc(t('budget.count'))}</th><th style="text-align:end">${esc(t('field.amount'))}</th><th style="text-align:end">%</th></tr></thead><tbody>
    ${s.byCategory.map(c => `<tr><td>${App.CAT_ICON[c.category]} ${esc(t('cat.' + c.category))}</td><td class="num">${c.count}</td><td style="text-align:end">${fmtIQD(c.total)}</td><td style="text-align:end" class="num">${Math.round(c.total / s.spent * 100)}%</td></tr>`).join('')}</tbody></table>`;
})().catch(e => App.toast(e.message, 'error'));
