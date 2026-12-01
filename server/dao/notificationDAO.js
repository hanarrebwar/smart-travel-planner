// NotificationDAO: all SQL for the notifications table.
const { query } = require('../config/db');

module.exports = {
  create: async (userId, tripId, message, type) => (await query(
    'INSERT INTO notifications (user_id, trip_id, message, notification_type) VALUES (?, ?, ?, ?)', [userId, tripId, message, type])).insertId,
  getByUser: (userId) => query(
    `SELECT n.*, t.destination FROM notifications n LEFT JOIN trips t ON t.trip_id = n.trip_id
     WHERE n.user_id = ? ORDER BY n.sent_at DESC, n.notification_id DESC`, [userId]),
  markAsRead: (id, userId) => query('UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?', [id, userId]),
  markAllRead: (userId) => query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [userId]),
  unreadCount: async (userId) => Number((await query('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [userId]))[0].c)
};
