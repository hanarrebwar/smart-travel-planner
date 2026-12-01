// UserDAO: all SQL for the users table (prepared statements only).
const { query } = require('../config/db');
const { localDateTime } = require('../utils/time');

const PUBLIC = 'user_id, full_name, email, role, travel_preferences, is_active, created_at, updated_at, preferred_language';

module.exports = {
  findByEmail: async (email) => (await query('SELECT * FROM users WHERE email = ?', [email]))[0],
  findById: async (id) => (await query(`SELECT ${PUBLIC} FROM users WHERE user_id = ?`, [id]))[0],
  findByIdWithHash: async (id) => (await query('SELECT * FROM users WHERE user_id = ?', [id]))[0],
  create: async ({ full_name, email, password_hash, role = 'user', preferred_language = 'en' }) => {
    const r = await query('INSERT INTO users (full_name, email, password_hash, role, preferred_language) VALUES (?, ?, ?, ?, ?)', [full_name, email, password_hash, role, preferred_language]);
    return r.insertId;
  },
  updateProfile: (id, { full_name, email, travel_preferences }) =>
    query('UPDATE users SET full_name = ?, email = ?, travel_preferences = ? WHERE user_id = ?', [full_name, email, travel_preferences, id]),
  updatePassword: (id, hash) => query('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL WHERE user_id = ?', [hash, id]),
  updateLanguage: (id, l) => query('UPDATE users SET preferred_language = ? WHERE user_id = ?', [l, id]),
  setResetToken: (id, hash, expires) => query('UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE user_id = ?', [hash, expires, id]),
  findByResetToken: async (hash) => (await query('SELECT * FROM users WHERE reset_token_hash = ? AND reset_token_expires > ?', [hash, localDateTime()]))[0],
  listAll: () => query(`SELECT ${PUBLIC}, (SELECT COUNT(*) FROM trips t WHERE t.user_id = u.user_id) AS trip_count FROM users u ORDER BY created_at DESC`),
  setActive: (id, active) => query('UPDATE users SET is_active = ? WHERE user_id = ?', [active ? 1 : 0, id]),
  setRole: (id, role) => query('UPDATE users SET role = ? WHERE user_id = ?', [role, id]),
  remove: (id) => query('DELETE FROM users WHERE user_id = ?', [id]),
  stats: async () => (await query(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE is_active = 1) AS active_users,
      (SELECT COUNT(*) FROM trips) AS trips,
      (SELECT COUNT(*) FROM itinerary_items) AS itinerary_items,
      (SELECT COUNT(*) FROM expenses) AS expenses,
      (SELECT COALESCE(SUM(amount),0) FROM expenses) AS total_expenses,
      (SELECT COUNT(*) FROM notifications) AS notifications,
      (SELECT COUNT(*) FROM ai_suggestions) AS ai_suggestions`))[0]
};
