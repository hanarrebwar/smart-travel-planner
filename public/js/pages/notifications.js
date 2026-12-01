// UC014 View Notifications
(async function () {
  const user = await App.init('notifications');
  if (!user) return;
  const { esc, fmtDateTime } = App;
  const ICON = { budget_alert: '💰', trip_reminder: '🧳', activity_reminder: '⏰' };
  let list = [];

  function render() {
    const host = document.getElementById('notif-list');
    if (!list.length) { host.innerHTML = `<div class="card empty">${esc(t('notifications.none'))}</div>`; return; }
    host.innerHTML = list.map(n => `<div class="notif ${n.is_read ? '' : 'unread'}" data-id="${n.notification_id}" tabindex="0" role="button">
      <div class="icon">${ICON[n.notification_type] || '🔔'}</div>
      <div style="flex:1"><div class="row"><strong>${esc(t('ntype.' + n.notification_type))}</strong>${n.is_read ? '' : `<span class="pill warn">${esc(t('notifications.new'))}</span>`}</div>
      <div>${esc(n.message)}</div>
      <div class="meta">${fmtDateTime(n.sent_at)}${n.destination ? ' · ' + esc(n.destination) : ''}</div></div></div>`).join('');
    host.querySelectorAll('.notif.unread').forEach(el => {
      const open = async () => {
        const id = Number(el.dataset.id);
        try {
          await App.api('PUT', `/api/notifications/${id}/read`);
          list.find(n => n.notification_id === id).is_read = 1;
          render(); App.refreshBadge();
        } catch (e) { App.toast(e.message, 'error'); }
      };
      el.onclick = open;
      el.onkeydown = e => { if (e.key === 'Enter') open(); };
    });
  }
  document.getElementById('read-all').onclick = async () => {
    await App.api('PUT', '/api/notifications/read-all');
    list.forEach(n => { n.is_read = 1; }); render(); App.refreshBadge();
  };
  list = (await App.api('GET', '/api/notifications')).notifications;
  render();
})().catch(e => App.toast(e.message, 'error'));
