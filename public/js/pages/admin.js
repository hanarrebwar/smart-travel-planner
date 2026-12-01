// UC016 Manage Users (View User Data, Update User, Delete User) + usage statistics + test mailbox
(async function () {
  const user = await App.init('admin', { admin: true });
  if (!user) return;
  const { esc, fmtDate, fmtDateTime, fmtIQD } = App;
  let users = [];

  async function loadStats() {
    const { stats } = await App.api('GET', '/api/admin/stats');
    document.getElementById('admin-stats').innerHTML = [
      ['admin.statUsers', `${stats.users} <span class="small muted">(${stats.active_users} ${esc(t('admin.active'))})</span>`],
      ['admin.statTrips', stats.trips], ['admin.statExpenses', `${stats.expenses} <span class="small muted">· ${fmtIQD(stats.total_expenses)}</span>`],
      ['admin.statAi', stats.ai_suggestions]
    ].map(([k, v]) => `<div class="card stat"><span class="label">${esc(t(k))}</span><span class="value num" style="font-size:1.15rem">${v}</span></div>`).join('');
  }

  function renderUsers() {
    const q = document.getElementById('user-search').value.trim().toLowerCase();
    const list = users.filter(u => !q || u.full_name.toLowerCase().includes(q) || u.email.includes(q));
    document.getElementById('users-table').innerHTML = `<table><thead><tr><th>${esc(t('field.fullName'))}</th><th>${esc(t('field.email'))}</th><th>${esc(t('admin.role'))}</th><th>${esc(t('admin.status'))}</th><th>${esc(t('admin.registered'))}</th><th>${esc(t('admin.actions'))}</th></tr></thead><tbody>
      ${list.map(u => {
        const self = u.user_id === user.user_id;
        return `<tr><td>${esc(u.full_name)}<div class="small muted">${u.trip_count} ${esc(t('nav.trips'))}</div></td><td>${esc(u.email)}</td>
          <td><select data-role="${u.user_id}" ${self ? 'disabled' : ''} style="width:auto"><option value="user" ${u.role === 'user' ? 'selected' : ''}>${esc(t('admin.roleUser'))}</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>${esc(t('admin.roleAdmin'))}</option></select></td>
          <td><span class="pill ${u.is_active ? 'ok' : 'bad'}">${esc(t(u.is_active ? 'admin.active' : 'admin.inactive'))}</span></td>
          <td>${fmtDate(u.created_at)}</td>
          <td style="white-space:nowrap">${self ? `<span class="small muted">${esc(t('admin.you'))}</span>` : `
            <button class="btn small secondary" data-toggle="${u.user_id}">${esc(t(u.is_active ? 'admin.deactivate' : 'admin.activate'))}</button>
            <button class="btn small danger" data-del="${u.user_id}">${esc(t('btn.delete'))}</button>`}</td></tr>`;
      }).join('')}</tbody></table>`;
    document.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      const u = users.find(x => x.user_id === Number(b.dataset.toggle));
      const ok = await App.confirmDialog(t(u.is_active ? 'confirm.deactivate' : 'confirm.activate', { name: u.full_name }), { ok: t(u.is_active ? 'admin.deactivate' : 'admin.activate'), danger: !!u.is_active });
      if (!ok) return;
      try { await App.api('PUT', `/api/admin/users/${u.user_id}`, { is_active: !u.is_active }); await loadUsers(); App.toast(t('admin.updated')); } catch (e) { App.toast(e.message, 'error'); }
    });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const u = users.find(x => x.user_id === Number(b.dataset.del));
      if (!(await App.confirmDialog(t('confirm.deleteUser', { name: u.full_name })))) return;
      try { await App.api('DELETE', `/api/admin/users/${u.user_id}`); await loadUsers(); loadStats(); App.toast(t('admin.deleted')); } catch (e) { App.toast(e.message, 'error'); }
    });
    document.querySelectorAll('[data-role]').forEach(s => s.onchange = async () => {
      const u = users.find(x => x.user_id === Number(s.dataset.role));
      const ok = await App.confirmDialog(t('confirm.role', { name: u.full_name }), { ok: t('btn.saveChanges'), danger: false });
      if (!ok) { s.value = u.role; return; }
      try { await App.api('PUT', `/api/admin/users/${u.user_id}`, { role: s.value }); await loadUsers(); App.toast(t('admin.updated')); } catch (e) { App.toast(e.message, 'error'); }
    });
  }

  async function loadUsers() { users = (await App.api('GET', '/api/admin/users')).users; renderUsers(); }

  async function loadMailbox() {
    const r = await App.api('GET', '/api/admin/test-mailbox');
    document.getElementById('mail-mode').textContent = t(r.realEmail ? 'admin.mailReal' : 'admin.mailTest');
    document.getElementById('mailbox').innerHTML = r.emails.length ? r.emails.map(m => `<details class="card" style="padding:12px;margin-top:8px">
      <summary><strong>${esc(m.subject)}</strong> <span class="small muted">→ ${esc(m.to)} · ${fmtDateTime(m.sent_at)}</span></summary>
      <div style="margin-top:10px">${m.html}</div></details>`).join('') : `<div class="empty">${esc(t('admin.mailEmpty'))}</div>`;
  }

  document.getElementById('user-search').oninput = renderUsers;
  document.getElementById('run-scheduler').onclick = async () => {
    const r = await App.api('POST', '/api/admin/run-scheduler');
    App.toast(t('admin.schedulerDone', { a: r.result.budgetAlerts, b: r.result.tripReminders, c: r.result.activityReminders }));
    loadMailbox(); App.refreshBadge();
  };
  await Promise.all([loadStats(), loadUsers(), loadMailbox()]);
})().catch(e => App.toast(e.message, 'error'));
