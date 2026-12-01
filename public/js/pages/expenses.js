// Expense Tracking (UC010 Add Expense, UC011 Edit/Delete Expense)
(async function () {
  const user = await App.init('expenses');
  if (!user) return;
  const { esc, fmtIQD, fmtDate } = App;
  const trip = await App.tripSelector('expenses');
  if (!trip) { document.getElementById('add-btn').classList.add('hidden'); return; }
  const CATS = ['accommodation', 'transport', 'food', 'entertainment', 'other'];
  let data;

  function renderSummary(s) {
    const pct = Math.min(100, s.percent);
    document.getElementById('summary').innerHTML = `
      <div class="row"><div class="stat"><span class="label">${esc(t('budget.total'))}</span><span class="value">${fmtIQD(s.budget)}</span></div><span class="spacer"></span>
      <div class="stat"><span class="label">${esc(t('budget.spent'))}</span><span class="value">${fmtIQD(s.spent)}</span></div><span class="spacer"></span>
      <div class="stat"><span class="label">${esc(t('budget.remaining'))}</span><span class="value" style="color:${s.remaining < 0 ? 'var(--bad)' : 'inherit'}">${fmtIQD(s.remaining)}</span></div></div>
      <div class="progress ${s.status === 'ok' ? '' : s.status}" style="margin-top:12px"><span style="width:${pct}%"></span></div>
      <div class="row small muted" style="margin-top:6px"><span><span class="num">${s.percent}%</span> ${esc(t('budget.used'))}</span><span class="spacer"></span>
      <a href="/budget.html?trip=${trip.trip_id}">${esc(t('budget.open'))}</a></div>
      ${s.status === 'over' ? `<div class="alert error" style="margin:10px 0 0">${esc(t('budget.overMsg'))}</div>` : ''}`;
  }

  function render() {
    renderSummary(data.summary);
    const host = document.getElementById('expense-table');
    if (!data.expenses.length) { host.innerHTML = `<div class="empty">${esc(t('expenses.none'))}</div>`; return; }
    host.innerHTML = `<table><thead><tr><th>${esc(t('field.date'))}</th><th>${esc(t('field.category'))}</th><th>${esc(t('field.description'))}</th><th style="text-align:end">${esc(t('field.amount'))}</th><th></th></tr></thead><tbody>
      ${data.expenses.map(e => `<tr><td>${fmtDate(e.expense_date)}</td><td>${App.CAT_ICON[e.category]} ${esc(t('cat.' + e.category))}</td><td>${esc(e.description || '')}</td>
        <td style="text-align:end;white-space:nowrap">${fmtIQD(e.amount)}</td>
        <td style="text-align:end;white-space:nowrap"><button class="btn small secondary" data-edit="${e.expense_id}">${esc(t('btn.edit'))}</button>
        <button class="btn small danger" data-del="${e.expense_id}">${esc(t('btn.delete'))}</button></td></tr>`).join('')}</tbody></table>`;
    host.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(data.expenses.find(e => e.expense_id === Number(b.dataset.edit))));
    host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!(await App.confirmDialog(t('confirm.deleteExpense')))) return;
      try { await App.api('DELETE', `/api/expenses/${b.dataset.del}`); App.toast(t('expenses.deleted')); await load(); } catch (e) { App.toast(e.message, 'error'); }
    });
  }

  function openForm(exp) {
    const m = App.modal(`<h2>${esc(t(exp ? 'expenses.editTitle' : 'expenses.addTitle'))}</h2>
      <form class="form" novalidate>
        <div><label><span data-i18n="field.amount"></span> (<span data-i18n="currency"></span>)</label><input name="amount" inputmode="decimal" data-i18n-placeholder="ph.amount"></div>
        <div><label data-i18n="field.category"></label><select name="category"><option value="">${esc(t('expenses.selectCategory'))}</option>${CATS.map(c => `<option value="${c}">${App.CAT_ICON[c]} ${esc(t('cat.' + c))}</option>`).join('')}</select></div>
        <div><label data-i18n="field.description"></label><input name="description" maxlength="255"></div>
        <div><label data-i18n="field.date"></label><input name="expense_date" type="date"></div>
        <div class="actions"><button type="button" class="btn secondary" data-cancel data-i18n="btn.cancel"></button><button class="btn" type="submit" data-i18n="expenses.save"></button></div>
      </form>`);
    const form = m.el.querySelector('form');
    if (exp) { form.elements.amount.value = Number(exp.amount); form.elements.category.value = exp.category; form.elements.description.value = exp.description || ''; form.elements.expense_date.value = exp.expense_date; }
    else {
      const td = App.today();
      form.elements.expense_date.value = td >= trip.start_date && td <= trip.end_date ? td : trip.start_date;
    }
    const validate = App.liveValidate(form, {
      amount: App.V.money('AMOUNT'),
      category: App.V.required('err.CATEGORY_REQUIRED'),
      expense_date: App.V.required('err.EXPENSE_DATE_REQUIRED')
    });
    form.querySelector('[data-cancel]').onclick = m.close;
    form.elements.amount.focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (!validate()) return;
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try {
        const d = App.formData(form);
        const r = exp ? await App.api('PUT', `/api/expenses/${exp.expense_id}`, d) : await App.api('POST', `/api/trips/${trip.trip_id}/expenses`, d);
        m.close();
        App.toast(r.alertSent ? t('expenses.alertSent') : t(exp ? 'expenses.updated' : 'expenses.added'), r.alertSent ? 'error' : '');
        if (r.alertSent) App.refreshBadge();
        await load();
      } catch (err) { App.formAlert(form, err.message); btn.disabled = false; }
    };
  }

  async function load() { data = await App.api('GET', `/api/trips/${trip.trip_id}/expenses`); render(); }
  document.getElementById('add-btn').onclick = () => openForm(null);
  await load();
})().catch(e => App.toast(e.message, 'error'));
