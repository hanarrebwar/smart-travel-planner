// JWT session handling (SDD: "JWT - JSON Web Token for stateless session management").
// The token is kept in an httpOnly cookie so page scripts cannot read it.
const jwt = require('jsonwebtoken');
const userDAO = require('../dao/userDAO');

const COOKIE = 'stp_token';
const secret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  // Never sign real sessions with a key that is published in the source code
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is not set. Add it to the environment variables of the server.');
  return 'dev-only-secret-change-me';
};

function issue(res, user) {
  const token = jwt.sign({ uid: user.user_id, role: user.role }, secret(), { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 3600 * 1000
  });
}

function clear(res) { res.clearCookie(COOKIE); }

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[COOKIE];
    if (!token) return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Please log in.' });
    const payload = jwt.verify(token, secret());
    const user = await userDAO.findById(payload.uid);
    if (!user) { clear(res); return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Please log in.' }); }
    if (!user.is_active) { clear(res); return res.status(403).json({ error: 'ACCOUNT_DEACTIVATED', message: 'Your account has been deactivated. Contact admin.' }); }
    req.user = user;
    next();
  } catch {
    clear(res);
    res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Please log in.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'ADMIN_ONLY', message: 'Administrator access only.' });
  next();
}

// wraps async route handlers so errors reach the error handler
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { issue, clear, requireAuth, requireAdmin, wrap };
