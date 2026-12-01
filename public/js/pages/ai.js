// UC015 Get AI Recommendation + detailed smart plan (rule-based, starter cost dataset)
(async function () {
  const user = await App.init('ai');
  if (!user) return;
  const { esc, fmtIQD, fmtDate, nameIn } = App;
  const trip = await App.tripSelector('ai');
  if (!trip) { document.getElementById('gen-btn').classList.add('hidden'); return; }
  const ICON = { cost_saving: '💰', scheduling: '🕑', activity: '🎯', route_efficiency: '🗺️', general: '💡' };
  const MONTHS = t('months.short').split(',');

  async function generate() {
    const btn = document.getElementById('gen-btn'); btn.disabled = true;
    const host = document.getElementById('recs');
    host.innerHTML = `<p class="muted">${esc(t('ai.thinking'))}</p>`;
    try {
      const r = await App.api('POST', `/api/trips/${trip.trip_id}/recommendations`);
      host.innerHTML = r.suggestions.length ? r.suggestions.map(s => `<div class="rec"><div class="icon">${ICON[s.type] || '💡'}</div>
        <div><div class="type">${esc(t('stype.' + s.type))}</div><div>${esc(s.text)}</div></div></div>`).join('')
        : `<div class="empty">${esc(r.empty)}</div>`;
    } catch (e) { host.innerHTML = `<div class="alert error">${esc(e.message)}</div>`; } finally { btn.disabled = false; }
  }

  const modeName = m => t('mode.' + m);
  function entryRow(e) {
    const time = e.time ? `${e.time}${e.end ? ' – ' + e.end : ''}` : '';
    let text = '', cost = e.cost != null ? fmtIQD(e.cost) : '', cls = '';
    switch (e.type) {
      case 'travel_out': case 'travel_back':
        text = `${e.mode === 'flight' ? '✈️' : '🚌'} <strong>${esc(modeName(e.mode))}</strong>: ${esc(nameIn(e.from))} → ${esc(nameIn(e.to))} <span class="muted small">(~${e.hours} ${esc(t('unit.hours'))})</span>`
          + (e.alt ? `<div class="small muted">${esc(t('plan.or'))} ${esc(modeName(e.alt.mode))}: ${fmtIQD(e.alt.cost)}</div>` : '');
        break;
      case 'transfer': case 'transfer_back':
        text = `🚏 ${esc(t(e.type === 'transfer' ? 'plan.toCity' : 'plan.toAirport'))}: <strong>${esc(modeName(e.mode))}</strong>` + (e.alt ? `<div class="small muted">${esc(t('plan.or'))} ${esc(modeName(e.alt.mode))}: ${fmtIQD(e.alt.cost)}</div>` : '');
        break;
      case 'checkin': text = `🏨 ${esc(t('plan.checkin'))}`; break;
      case 'activity': text = `📍 <strong>${esc(e.title)}</strong>${e.location ? ` <span class="small muted">· ${esc(e.location)}</span>` : ''}${e.cost ? `<div class="small muted">${esc(t('plan.ticket'))}</div>` : ''}`; cost = e.cost ? fmtIQD(e.cost) : esc(t('plan.free')); break;
      case 'suggested': text = `✨ <strong>${esc(e.title)}</strong> <span class="pill info">${esc(t('plan.suggested'))}</span>`; cost = e.cost ? fmtIQD(e.cost) : esc(t('plan.free')); break;
      case 'move':
        cls = 'sub';
        text = `↪ ${esc(e.from)} → ${esc(e.to)}: <strong>${esc(modeName(e.mode))}</strong> <span class="num">${e.km} km</span>, ~<span class="num">${e.minutes}</span> ${esc(t('unit.minutes'))}`
          + (e.alt ? `<div class="small muted">${esc(t('plan.or'))} ${esc(modeName(e.alt.mode))}: ${fmtIQD(e.alt.cost)}, ~${e.alt.minutes} ${esc(t('unit.minutes'))}</div>` : '');
        cost = e.cost ? fmtIQD(e.cost) : esc(t('plan.free'));
        break;
      case 'meals': cls = 'sub'; text = `🍽️ ${esc(t('plan.meals'))} <span class="small muted">(${esc(t('plan.saver'))}: ${App.fmtIQDText(e.saver)})</span>`; break;
      case 'hotel': cls = 'sub'; text = `🛏️ ${esc(t('plan.hotel'))} <span class="small muted">(${esc(t('plan.saver'))}: ${App.fmtIQDText(e.saver)})</span>`; break;
      default: text = esc(e.type);
    }
    return `<div class="plan-entry ${cls}"><div class="t">${esc(time)}</div><div>${text}</div><div class="c">${cost}</div></div>`;
  }

  async function loadPlan() {
    const { plan } = await App.api('GET', `/api/trips/${trip.trip_id}/plan`);
    const host = document.getElementById('plan');
    let html = '';
    if (!plan.matched) html += `<div class="alert info">${esc(t('plan.unknownDest'))}</div>`;
    if (plan.origin && plan.origin.note) html += `<div class="alert info small">${esc(plan.origin.note)}</div>`;
    if (plan.matched) {
      const tt = plan.totals;
      const over = tt.standard > plan.budget;
      html += `<div class="grid grid-4" style="margin-bottom:14px">
        <div class="card stat"><span class="label">${esc(t('plan.travel'))}</span><span class="value" style="font-size:1.05rem">${fmtIQD(tt.travel)}</span></div>
        <div class="card stat"><span class="label">${esc(t('plan.hotelFood'))}</span><span class="value" style="font-size:1.05rem">${fmtIQD(tt.accommodation + tt.food)}</span></div>
        <div class="card stat"><span class="label">${esc(t('plan.localActivities'))}</span><span class="value" style="font-size:1.05rem">${fmtIQD(tt.local_transport + tt.activities)}</span></div>
        <div class="card stat" style="border-color:${over ? 'var(--bad)' : 'var(--ok)'}"><span class="label">${esc(t('plan.estimate'))}</span><span class="value" style="font-size:1.05rem;color:${over ? 'var(--bad)' : 'var(--ok)'}">${fmtIQD(tt.standard)}</span>
          <span class="small muted">${esc(t('plan.saverTotal'))}: ${App.fmtIQDText(tt.saver)} · ${esc(t('field.budget'))}: ${App.fmtIQDText(plan.budget)}</span></div></div>`;
      if (plan.flights && plan.flights.monthly) {
        const max = Math.max(...plan.flights.monthly.map(m => m.total));
        const best = [...plan.flights.monthly].sort((a, b) => a.total - b.total)[0].month;
        const sm = Number(trip.start_date.slice(5, 7)) - 1;
        html += `<details class="card" style="margin-bottom:14px"><summary><strong>${esc(t('plan.flightMonths'))}</strong></summary>
          <div class="month-bars">${plan.flights.monthly.map(m => `<div class="${m.month === best ? 'best' : ''} ${m.month === sm ? 'current' : ''}" style="height:${Math.round(m.total / max * 100)}%" title="${esc(MONTHS[m.month])}: ${App.fmtIQDText(m.total)}"></div>`).join('')}</div>
          <div class="month-labels">${MONTHS.map(m => `<span>${esc(m.slice(0, 3))}</span>`).join('')}</div>
          <div class="table-wrap"><table class="small" style="margin-top:10px"><thead><tr><th>${esc(t('plan.month'))}</th><th>${esc(t('plan.outbound'))}</th><th>${esc(t('plan.return'))}</th><th>${esc(t('plan.total'))}</th></tr></thead><tbody>
          ${plan.flights.monthly.map(m => `<tr${m.month === sm ? ' style="background:#fff8e6"' : ''}><td>${esc(MONTHS[m.month])}${m.month === best ? ' ✅' : ''}</td><td>${fmtIQD(m.out)}</td><td>${fmtIQD(m.ret)}</td><td><strong>${fmtIQD(m.total)}</strong></td></tr>`).join('')}</tbody></table></div></details>`;
      }
    }
    html += plan.days.map(d => `<div class="plan-day"><header><span>${esc(t('itinerary.day', { n: d.day }))} · ${fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>${plan.matched ? `<span>${fmtIQD(d.cost)}</span>` : ''}</header>
      ${d.entries.length ? d.entries.map(entryRow).join('') : `<div class="plan-entry"><div></div><div class="muted">${esc(t('itinerary.dayEmpty'))}</div><div></div></div>`}</div>`).join('');
    html += `<p class="small muted">${esc(t('plan.note'))}</p>`;
    host.innerHTML = html;
  }

  document.getElementById('gen-btn').onclick = generate;
  await Promise.all([generate(), loadPlan()]);
})().catch(e => App.toast(e.message, 'error'));
