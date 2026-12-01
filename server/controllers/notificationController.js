// UC014 View Notifications
const notificationDAO = require('../dao/notificationDAO');
const v = require('../utils/validate');

exports.list = async (req, res) => {
  res.json({ notifications: await notificationDAO.getByUser(req.user.user_id), unread: await notificationDAO.unreadCount(req.user.user_id) });
};
exports.unreadCount = async (req, res) => res.json({ unread: await notificationDAO.unreadCount(req.user.user_id) });
exports.markRead = async (req, res) => {
  await notificationDAO.markAsRead(v.id(req.params.id), req.user.user_id);
  res.json({ ok: true, unread: await notificationDAO.unreadCount(req.user.user_id) });
};
exports.markAllRead = async (req, res) => {
  await notificationDAO.markAllRead(req.user.user_id);
  res.json({ ok: true, unread: 0 });
};
