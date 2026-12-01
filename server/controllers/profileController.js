// ProfileController: UC013 Edit Profile (update personal information / change password) and language.
const bcrypt = require('bcryptjs');
const userDAO = require('../dao/userDAO');
const tripDAO = require('../dao/tripDAO');
const v = require('../utils/validate');
const { LANGS } = require('../utils/i18n');

exports.get = async (req, res) => {
  res.json({ user: req.user, trips: await tripDAO.listByUser(req.user.user_id) });
};

exports.update = async (req, res) => {
  const full_name = v.fullName(req.body.full_name);
  const mail = v.email(req.body.email);
  const other = await userDAO.findByEmail(mail);
  if (other && other.user_id !== req.user.user_id) throw new v.ValidationError('EMAIL_IN_USE', 'This email is already in use.', 409);
  await userDAO.updateProfile(req.user.user_id, { full_name, email: mail, travel_preferences: v.optionalText(req.body.travel_preferences, 2000) });
  res.json({ ok: true, user: await userDAO.findById(req.user.user_id) });
};

exports.changePassword = async (req, res) => {
  const current = (req.body.current_password ?? '').toString();
  if (!current) throw new v.ValidationError('CURRENT_PASSWORD_REQUIRED', 'Current password is required.');
  const next = v.password(req.body.new_password, 'NEW_PASSWORD');
  if (next !== req.body.confirm_password) throw new v.ValidationError('PASSWORD_MISMATCH', 'Passwords do not match.');
  const user = await userDAO.findByIdWithHash(req.user.user_id);
  if (!(await bcrypt.compare(current, user.password_hash))) throw new v.ValidationError('CURRENT_PASSWORD_WRONG', 'Current password is incorrect.');
  await userDAO.updatePassword(user.user_id, await bcrypt.hash(next, 10));
  res.json({ ok: true });
};

exports.setLanguage = async (req, res) => {
  const l = req.body.language;
  if (!LANGS.includes(l)) throw new v.ValidationError('LANGUAGE_INVALID', 'Unknown language.');
  await userDAO.updateLanguage(req.user.user_id, l);
  res.json({ ok: true });
};
