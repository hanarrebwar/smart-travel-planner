// Entry point for Vercel (free Hobby plan): the whole Express API runs as one serverless function.
// Static pages in /public are served by Vercel's CDN. The database is prepared once per instance.
const app = require('../server/app');
const setup = require('../database/setup');

let ready;
module.exports = async (req, res) => {
  if (!ready) ready = setup.prepare().catch(err => { ready = null; throw err; });
  try { await ready; } catch (err) {
    console.error('Database setup failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'DB_UNAVAILABLE', message: 'The database is not reachable at the moment. Please try again shortly.' }));
  }
  return app(req, res);
};
