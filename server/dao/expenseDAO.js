// ExpenseDAO: all SQL for the expenses table.
const { query } = require('../config/db');

module.exports = {
  listByTrip: (tripId) => query('SELECT * FROM expenses WHERE trip_id = ? ORDER BY expense_date DESC, expense_id DESC', [tripId]),
  findForUser: async (expenseId, userId) => (await query('SELECT * FROM expenses WHERE expense_id = ? AND user_id = ?', [expenseId, userId]))[0],
  create: async (d) => (await query(
    'INSERT INTO expenses (trip_id, user_id, category, amount, description, expense_date) VALUES (?, ?, ?, ?, ?, ?)',
    [d.trip_id, d.user_id, d.category, d.amount, d.description, d.expense_date])).insertId,
  update: (expenseId, d) => query('UPDATE expenses SET category = ?, amount = ?, description = ?, expense_date = ? WHERE expense_id = ?',
    [d.category, d.amount, d.description, d.expense_date, expenseId]),
  remove: (expenseId) => query('DELETE FROM expenses WHERE expense_id = ?', [expenseId]),
  getTotalByTrip: async (tripId) => Number((await query('SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE trip_id = ?', [tripId]))[0].total),
  totalsByCategory: (tripId) => query('SELECT category, SUM(amount) AS total, COUNT(*) AS count FROM expenses WHERE trip_id = ? GROUP BY category ORDER BY total DESC', [tripId]),
  recentForUser: (userId, limit = 5) => query(
    `SELECT e.*, t.destination FROM expenses e JOIN trips t ON t.trip_id = e.trip_id WHERE e.user_id = ? ORDER BY e.expense_date DESC, e.expense_id DESC LIMIT ${Number(limit)}`, [userId])
};
