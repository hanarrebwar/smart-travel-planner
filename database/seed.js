// Loads demo test data as described in the STD (Appendix D, section 4.3):
// 1 admin + 2 regular users, 2 trips per user, 3+ itinerary items with locations and 5+ expenses per trip.
// Run with:  npm run db:seed      (safe to run again: it replaces the demo users' data)
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const db = require('../server/config/db');
const { ensureSchema } = require('./setup');
const { localDate, addDays } = require('../server/utils/time');

const PASSWORD = 'Travel@2025';

const users = [
  { full_name: 'Hanar Rostam', email: 'hanar@email.com', lang: 'en' },
  { full_name: 'Ali Ahmed', email: 'ali@email.com', lang: 'ckb' }
];

function tripsFor(i) {
  const today = localDate();
  if (i === 0) return [
    { destination: 'Istanbul', origin_city: 'Erbil', start: addDays(today, 2), days: 4, budget: 2500000, companions: 'Ali', description: 'Spring holiday in Istanbul', threshold: 90,
      items: [
        [1, 'Visit Hagia Sophia', 'Hagia Sophia', '13:00', '14:30'], [1, 'Grand Bazaar shopping', 'Grand Bazaar', '15:00', '17:00'],
        [2, 'Topkapi Palace', 'Topkapi Palace', '09:00', '11:30'], [2, 'Galata Tower sunset', 'Galata Tower', '17:00', '18:00']],
      expenses: [['accommodation', 450000, 'Hotel deposit', 0], ['transport', 35000, 'Airport bus', 0], ['food', 60000, 'Dinner', 0], ['entertainment', 105000, 'Topkapi ticket', 1], ['food', 40000, 'Lunch', 1]] },
    { destination: 'Erbil', origin_city: 'Sulaymaniyah', start: addDays(today, -20), days: 3, budget: 500000, companions: '', description: 'Weekend in Erbil', threshold: 100,
      items: [[1, 'Visit Citadel', 'Erbil Citadel', '09:00', '11:00'], [1, 'Qaysari Bazaar', 'Qaysari Bazaar', '11:30', '13:00'], [2, 'Sami Abdulrahman Park', 'Sami Abdulrahman Park', '16:00', '18:00']],
      expenses: [['transport', 24000, 'Bus from Sulaymaniyah', 0], ['accommodation', 90000, 'Hotel', 0], ['food', 30000, 'Kebab dinner', 0], ['food', 25000, 'Breakfast and lunch', 1], ['other', 15000, 'Souvenirs', 1]] }
  ];
  return [
    { destination: 'Paris', origin_city: 'Baghdad', start: addDays(today, 30), days: 5, budget: 4000000, companions: 'Hanar', description: 'Paris museums trip', threshold: 80,
      items: [[1, 'Eiffel Tower', 'Eiffel Tower', '15:00', '17:00'], [2, 'Louvre Museum', 'Louvre Museum', '09:30', '12:30'], [2, 'Montmartre walk', 'Montmartre', '16:00', '18:00'], [3, 'Notre-Dame Cathedral', 'Notre-Dame Cathedral', '10:00', '11:00']],
      expenses: [['transport', 1200000, 'Return flights', 0], ['accommodation', 640000, 'Hotel 4 nights', 0], ['food', 110000, 'Meals', 1], ['entertainment', 45000, 'Eiffel ticket', 1], ['transport', 20000, 'Metro tickets', 2]] },
    { destination: 'Dubai', origin_city: 'Erbil', start: addDays(today, 60), days: 4, budget: 3000000, companions: '', description: 'Shopping in Dubai', threshold: 100,
      items: [[1, 'Burj Khalifa', 'Burj Khalifa', '17:00', '18:30'], [2, 'The Dubai Mall', 'The Dubai Mall', '10:00', '13:00'], [2, 'Dubai Creek walk', 'Al Fahidi & Dubai Creek', '16:00', '18:00']],
      expenses: [['transport', 520000, 'Flights', 0], ['accommodation', 690000, 'Hotel', 0], ['food', 85000, 'Food court', 1], ['entertainment', 67000, 'Burj Khalifa ticket', 1], ['other', 150000, 'Gifts', 2]] }
  ];
}

const geo = require('../server/services/geocodeService');

async function seedDemo({ closeAfter = true } = {}) {
  await ensureSchema();
  const hash = await bcrypt.hash(PASSWORD, 10);
  for (let u = 0; u < users.length; u++) {
    const user = users[u];
    await db.query('DELETE FROM users WHERE email = ?', [user.email]);
    const r = await db.query('INSERT INTO users (full_name, email, password_hash, role, preferred_language) VALUES (?, ?, ?, ?, ?)', [user.full_name, user.email, hash, 'user', user.lang]);
    const userId = r.insertId;
    for (const tr of tripsFor(u)) {
      const t = await db.query(
        'INSERT INTO trips (user_id, destination, start_date, end_date, travel_companions, description, budget, alert_threshold, origin_city) VALUES (?,?,?,?,?,?,?,?,?)',
        [userId, tr.destination, tr.start, addDays(tr.start, tr.days - 1), tr.companions || null, tr.description, tr.budget, tr.threshold, tr.origin_city]);
      let order = 0;
      for (const [day, name, loc, st, en] of tr.items) {
        const g = await geo.geocode(loc, tr.destination);
        await db.query('INSERT INTO itinerary_items (trip_id, day_number, activity_name, location, start_time, end_time, sort_order, latitude, longitude) VALUES (?,?,?,?,?,?,?,?,?)',
          [t.insertId, day, name, loc, st + ':00', en + ':00', ++order, g?.lat ?? null, g?.lng ?? null]);
      }
      for (const [catg, amount, desc, offset] of tr.expenses) {
        await db.query('INSERT INTO expenses (trip_id, user_id, category, amount, description, expense_date) VALUES (?,?,?,?,?,?)',
          [t.insertId, userId, catg, amount, desc, addDays(tr.start, offset)]);
      }
    }
  }
  console.log(`Demo data loaded. Users: ${users.map(u => u.email).join(', ')} (password: ${PASSWORD})`);
  if (closeAfter) await db.close();
}

module.exports = { seedDemo };

if (require.main === module) {
  seedDemo().catch(async err => { console.error('Seeding failed:', err.message); await db.close(); process.exit(1); });
}
