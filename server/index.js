// Starts the web server and the notification scheduler.
require('dotenv').config({ quiet: true });
const app = require('./app');
const scheduler = require('./services/notificationScheduler');
const setup = require('../database/setup');

const PORT = Number(process.env.PORT || 3000);

(async () => {
  try {
    await setup.prepare(); // creates the tables, the first admin account and (optionally) demo data
  } catch (err) {
    console.error('Could not prepare the database:', err.message);
    console.error('Check DB_HOST, DB_USER, DB_PASSWORD and DB_NAME in your .env file.');
  }
  app.listen(PORT, () => {
    console.log(`Smart Travel Planner is running: http://localhost:${PORT}`);
    if (process.env.SCHEDULER !== 'off') scheduler.start();
  });
})();
