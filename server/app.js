// Express application (Business Logic Layer entry point).
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { ValidationError } = require('./utils/validate');

const app = express();
app.set('trust proxy', 1); // HTTPS is provided by the hosting platform's proxy

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Redirect to HTTPS in production (SRS: all client-server communication over HTTPS)
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production' && process.env.FORCE_HTTPS !== 'false' && req.headers['x-forwarded-proto'] === 'http') {
    return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
  }
  next();
});

app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

app.use('/api', require('./routes/api'));
app.use('/api', (req, res) => res.status(404).json({ error: 'NOT_FOUND', message: 'Not found.' }));

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
app.get('/', (req, res) => res.redirect('/login.html'));

// Error handler: helpful messages for the user, details only in the server log
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ValidationError) return res.status(err.status).json({ error: err.code, message: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'BAD_REQUEST', message: 'Invalid request.' });
  console.error(err);
  const dbDown = ['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ETIMEDOUT', 'ENOTFOUND'].includes(err.code);
  res.status(dbDown ? 503 : 500).json({
    error: dbDown ? 'DB_UNAVAILABLE' : 'SERVER_ERROR',
    message: dbDown ? 'The database is not reachable at the moment. Please try again shortly.' : 'Something went wrong. Please try again.'
  });
});

module.exports = app;
