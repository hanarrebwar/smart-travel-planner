// ItineraryDAO: all SQL for the itinerary_items table.
const { query, getPool } = require('../config/db');
const { localDateTime } = require('../utils/time');

const ORDER = 'ORDER BY day_number ASC, sort_order ASC, start_time IS NULL, start_time ASC, item_id ASC';

module.exports = {
  listByTrip: (tripId) => query(`SELECT * FROM itinerary_items WHERE trip_id = ? ${ORDER}`, [tripId]),
  findForUser: async (itemId, userId) => (await query(
    `SELECT i.* FROM itinerary_items i JOIN trips t ON t.trip_id = i.trip_id WHERE i.item_id = ? AND t.user_id = ?`, [itemId, userId]))[0],
  create: async (tripId, d) => {
    const [{ next }] = await query('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM itinerary_items WHERE trip_id = ? AND day_number = ?', [tripId, d.day_number]);
    const r = await query(
      `INSERT INTO itinerary_items (trip_id, day_number, activity_name, location, start_time, end_time, notes, sort_order, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tripId, d.day_number, d.activity_name, d.location, d.start_time, d.end_time, d.notes, next, d.latitude, d.longitude]);
    return r.insertId;
  },
  update: async (itemId, d, dayChanged) => {
    let sort = null;
    if (dayChanged) {
      const [{ next }] = await query('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM itinerary_items WHERE trip_id = ? AND day_number = ?', [d.trip_id, d.day_number]);
      sort = next;
    }
    return query(
      `UPDATE itinerary_items SET day_number = ?, activity_name = ?, location = ?, start_time = ?, end_time = ?, notes = ?,
         latitude = ?, longitude = ?, reminder_sent = 0, sort_order = COALESCE(?, sort_order) WHERE item_id = ?`,
      [d.day_number, d.activity_name, d.location, d.start_time, d.end_time, d.notes, d.latitude, d.longitude, sort, itemId]);
  },
  remove: (itemId) => query('DELETE FROM itinerary_items WHERE item_id = ?', [itemId]),
  // Move an item one place up or down inside its day (swaps sort_order with its neighbour).
  move: async (item, direction) => {
    const list = await query(`SELECT item_id, sort_order FROM itinerary_items WHERE trip_id = ? AND day_number = ? ${ORDER}`, [item.trip_id, item.day_number]);
    const idx = list.findIndex(r => r.item_id === item.item_id);
    const swapWith = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapWith < 0 || swapWith >= list.length) return false;
    [list[idx], list[swapWith]] = [list[swapWith], list[idx]];
    const conn = await getPool().getConnection();
    try {
      await conn.beginTransaction();
      for (let i = 0; i < list.length; i++) {
        await conn.execute('UPDATE itinerary_items SET sort_order = ? WHERE item_id = ?', [i + 1, list[i].item_id]);
      }
      await conn.commit();
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
    return true;
  },
  setCoords: (itemId, lat, lng) => query('UPDATE itinerary_items SET latitude = ?, longitude = ? WHERE item_id = ?', [lat, lng, itemId]),
  // Items that start within the next 2 hours (for activity reminders).
  dueForReminder: () => query(
    `SELECT i.*, t.destination, t.user_id, t.start_date, u.email, u.full_name, u.preferred_language,
            TIMESTAMP(DATE_ADD(t.start_date, INTERVAL (i.day_number - 1) DAY), i.start_time) AS starts_at
     FROM itinerary_items i JOIN trips t ON t.trip_id = i.trip_id JOIN users u ON u.user_id = t.user_id
     WHERE u.is_active = 1 AND i.reminder_sent = 0 AND i.start_time IS NOT NULL
       AND TIMESTAMP(DATE_ADD(t.start_date, INTERVAL (i.day_number - 1) DAY), i.start_time) BETWEEN ? AND ?`,
    [localDateTime(), localDateTime(new Date(Date.now() + 2 * 3600e3))]),
  setReminderSent: (itemId) => query('UPDATE itinerary_items SET reminder_sent = 1 WHERE item_id = ?', [itemId])
};
