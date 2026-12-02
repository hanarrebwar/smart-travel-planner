// Starts the web server and the notification scheduler.
require('dotenv').config({ quiet: true });
const app = require('./app');
const scheduler = require('./services/notificationScheduler');
const setup = require('../database/setup');

const PORT = Number(process.env.PORT || 3000);

(async () => {
  try {
    await setup.ensureSchema(); // creates the tables and the first admin account if missing
    // SEED_DEMO=true loads the STD demo users and trips once (for hosts without a command line)
    if (process.env.SEED_DEMO === 'true') {
      const db = require('./config/db');
      const exists = await db.query('SELECT user_id FROM users WHERE email = ?', ['hanar@email.com']);
      if (!exists.length) await require('../database/seed').seedDemo({ closeAfter: false });
    }
  } catch (err) {
    console.error('Could not prepare the database:', err.message);
    console.error('Check DB_HOST, DB_USER, DB_PASSWORD and DB_NAME in your .env file.');
  }
  app.listen(PORT, () => {
    console.log(`Smart Travel Planner is running: http://localhost:${PORT}`);
    if (process.env.SCHEDULER !== 'off') scheduler.start();
  });
})();
