// AdminController: UC016 Manage Users (View User Data, Update User, Delete User) + usage statistics.
const userDAO = require('../dao/userDAO');
const email = require('../services/emailService');
const scheduler = require('../services/notificationScheduler');
const v = require('../utils/validate');

exports.listUsers = async (req, res) => res.json({ users: await userDAO.listAll() });

exports.updateUser = async (req, res) => {
  const id = v.id(req.params.id);
  if (id === req.user.user_id) throw new v.ValidationError('ADMIN_SELF', 'You cannot deactivate or change your own account.');
  const target = await userDAO.findById(id);
  if (!target) throw new v.ValidationError('USER_NOT_FOUND', 'User not found.', 404);
  if (req.body.is_active !== undefined) await userDAO.setActive(id, req.body.is_active === true || req.body.is_active === 'true' || req.body.is_active === 1);
  if (req.body.role !== undefined) {
    if (!['user', 'admin'].includes(req.body.role)) throw new v.ValidationError('ROLE_INVALID', 'Unknown role.');
    await userDAO.setRole(id, req.body.role);
  }
  res.json({ ok: true, user: await userDAO.findById(id) });
};

exports.deleteUser = async (req, res) => {
  const id = v.id(req.params.id);
  if (id === req.user.user_id) throw new v.ValidationError('ADMIN_SELF_DELETE', 'You cannot delete your own account.');
  await userDAO.remove(id); // cascades to trips, itinerary, expenses, notifications, suggestions
  res.json({ ok: true });
};

exports.stats = async (req, res) => res.json({ stats: await userDAO.stats(), realEmail: email.isRealSmtp() });

exports.testMailbox = async (req, res) => res.json({ realEmail: email.isRealSmtp(), emails: await email.listTestMailbox() });

exports.runScheduler = async (req, res) => res.json({ ok: true, result: await scheduler.runOnce() });
