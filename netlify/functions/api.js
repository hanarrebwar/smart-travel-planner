// Entry point for Netlify (free plan): the whole Express API runs as one Netlify Function.
// Static pages in /public are served by Netlify's CDN. The database is prepared once per instance.
const serverless = require('serverless-http');
const app = require('../../server/app');
const setup = require('../../database/setup');

const handler = serverless(app, {
  // Requests reach this function through the /api/* redirect in netlify.toml.
  // Make sure Express always sees the original /api/... path.
  request(req) {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = '/api' + req.url.slice('/.netlify/functions/api'.length);
    }
  }
});

let ready;
exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false; // keep the database pool open between requests
  if (!ready) ready = setup.prepare().catch(err => { ready = null; throw err; });
  try { await ready; } catch (err) {
    console.error('Database setup failed:', err.message);
    return {
      statusCode: 503,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'DB_UNAVAILABLE', message: 'The database is not reachable at the moment. Please try again shortly.' })
    };
  }
  return handler(event, context);
};
