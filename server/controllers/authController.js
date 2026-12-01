// AuthController: UC001 Login, UC002 Register, logout, forgot / reset password.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const userDAO = require('../dao/userDAO');
const v = require('../utils/validate');
const { issue, clear } = require('../middleware/auth');
const email = require('../services/emailService');
const { t, lang: pickLang } = require('../utils/i18n');
const { localDateTime } = require('../utils/time');

const BCRYPT_COST = 10; // SRS 3.4: bcrypt with a minimum cost factor of 10

exports.register = async (req, res) => {
  const full_name = v.fullName(req.body.full_name);
  const mail = v.email(req.body.email);
  const password = v.password(req.body.password);
  if (req.body.confirm_password !== undefined && req.body.confirm_password !== password) {
    throw new v.ValidationError('PASSWORD_MISMATCH', 'Passwords do not match.');
  }
  if (await userDAO.findByEmail(mail)) throw new v.ValidationError('EMAIL_IN_USE_LOGIN', 'This email is already in use. Please log in.', 409);
  const password_hash = await bcrypt.hash(password, BCRYPT_COST);
  const id = await userDAO.create({ full_name, email: mail, password_hash, preferred_language: pickLang(req.body.language) });
  res.status(201).json({ ok: true, user_id: id, message: 'Account created. Please log in.' });
};

exports.login = async (req, res) => {
  const mail = (req.body.email ?? '').toString().trim().toLowerCase();
  const password = (req.body.password ?? '').toString();
  if (!mail && !password) throw new v.ValidationError('ALL_REQUIRED', 'All fields are required.');
  if (!mail) throw new v.ValidationError('EMAIL_REQUIRED', 'Email is required.');
  if (!password) throw new v.ValidationError('PASSWORD_REQUIRED', 'Password is required.');
  const user = await userDAO.findByEmail(mail);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new v.ValidationError('INVALID_LOGIN', 'Invalid email or password.', 401);
  }
  if (!user.is_active) throw new v.ValidationError('ACCOUNT_DEACTIVATED', 'Your account has been deactivated. Contact admin.', 403);
  issue(res, user);
  res.json({ ok: true, user: { user_id: user.user_id, full_name: user.full_name, email: user.email, role: user.role, preferred_language: user.preferred_language } });
};

exports.logout = async (req, res) => { clear(res); res.json({ ok: true }); };

exports.me = async (req, res) => res.json({ user: req.user });

exports.forgotPassword = async (req, res) => {
  const mail = v.email(req.body.email);
  const user = await userDAO.findByEmail(mail);
  // Same answer whether or not the email exists, so accounts cannot be discovered.
  if (user && user.is_active) {
    const token = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await userDAO.setResetToken(user.user_id, hash, localDateTime(new Date(Date.now() + 3600e3)));
    const base = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const link = `${base}/reset-password.html?token=${token}`;
    const lang = user.preferred_language;
    await email.send({ to: user.email, subject: t(lang, 'email_subject_reset'), paragraphs: [t(lang, 'email_reset', { link })], lang });
  }
  res.json({ ok: true, message: 'If this email is registered, a reset link has been sent.' });
};

exports.resetPassword = async (req, res) => {
  const token = (req.body.token ?? '').toString();
  const password = v.password(req.body.password);
  if (req.body.confirm_password !== password) throw new v.ValidationError('PASSWORD_MISMATCH', 'Passwords do not match.');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const user = token ? await userDAO.findByResetToken(hash) : null;
  if (!user) throw new v.ValidationError('RESET_INVALID', 'This reset link is invalid or has expired.');
  await userDAO.updatePassword(user.user_id, await bcrypt.hash(password, BCRYPT_COST));
  res.json({ ok: true, message: 'Password changed. Please log in.' });
};
