// TripDAO: all SQL for the trips table.
const { query } = require('../config/db');
const { localDate, addDays } = require('../utils/time');

const COLS = `t.*, (SELECT COALESCE(SUM(e.amount),0) FROM expenses e WHERE e.trip_id = t.trip_id) AS total_spent`;

module.exports = {
  create: async (userId, d) => {
    const r = await query(
      `INSERT INTO trips (user_id, destination, start_date, end_date, travel_companions, description, budget, alert_threshold, origin_city)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, d.destination, d.start_date, d.end_date, d.travel_companions, d.description, d.budget, d.alert_threshold, d.origin_city]);
    return r.insertId;
  },
  listByUser: (userId) => query(`SELECT ${COLS} FROM trips t WHERE t.user_id = ? ORDER BY t.start_date ASC`, [userId]),
  findForUser: async (tripId, userId) => (await query(`SELECT ${COLS} FROM trips t WHERE t.trip_id = ? AND t.user_id = ?`, [tripId, userId]))[0],
  findById: async (tripId) => (await query(`SELECT ${COLS} FROM trips t WHERE t.trip_id = ?`, [tripId]))[0],
  update: (tripId, userId, d) => query(
    `UPDATE trips SET destination = ?, start_date = ?, end_date = ?, travel_companions = ?, description = ?, budget = ?,
       alert_threshold = ?, origin_city = ?, trip_reminder_sent = IF(start_date = ?, trip_reminder_sent, 0)
     WHERE trip_id = ? AND user_id = ?`,
    [d.destination, d.start_date, d.end_date, d.travel_companions, d.description, d.budget, d.alert_threshold, d.origin_city, d.start_date, tripId, userId]),
  remove: (tripId, userId) => query('DELETE FROM trips WHERE trip_id = ? AND user_id = ?', [tripId, userId]),
  setBudgetAlertSent: (tripId, sent) => query('UPDATE trips SET budget_alert_sent = ? WHERE trip_id = ?', [sent ? 1 : 0, tripId]),
  setTripReminderSent: (tripId) => query('UPDATE trips SET trip_reminder_sent = 1 WHERE trip_id = ?', [tripId]),
  // For the notification scheduler
  allWithTotals: () => query(`SELECT ${COLS}, u.email, u.full_name, u.preferred_language, u.is_active FROM trips t JOIN users u ON u.user_id = t.user_id`),
  startingSoon: (days) => { const today = localDate(); return query(
    `SELECT t.*, u.email, u.full_name, u.preferred_language FROM trips t JOIN users u ON u.user_id = t.user_id
     WHERE u.is_active = 1 AND t.trip_reminder_sent = 0 AND t.start_date BETWEEN ? AND ?`, [today, addDays(today, days)]); }
};
