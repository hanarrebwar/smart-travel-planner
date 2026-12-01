// AISuggestionDAO: all SQL for the ai_suggestions table.
const { query } = require('../config/db');

module.exports = {
  save: async (tripId, userId, suggestions) => {
    for (const s of suggestions) {
      await query('INSERT INTO ai_suggestions (trip_id, user_id, suggestion_text, suggestion_type) VALUES (?, ?, ?, ?)', [tripId, userId, s.text, s.type]);
    }
  },
  getByTrip: (tripId) => query('SELECT * FROM ai_suggestions WHERE trip_id = ? ORDER BY created_at DESC, suggestion_id DESC LIMIT 50', [tripId])
};
