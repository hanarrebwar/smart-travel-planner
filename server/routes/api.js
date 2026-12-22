// RESTful JSON API. One section per module (SRS 3.2).
const express = require('express');
const { requireAuth, requireAdmin, wrap } = require('../middleware/auth');
const auth = require('../controllers/authController');
const trip = require('../controllers/tripController');
const itinerary = require('../controllers/itineraryController');
const expense = require('../controllers/expenseController');
const map = require('../controllers/mapController');
const ai = require('../controllers/aiController');
const profile = require('../controllers/profileController');
const notif = require('../controllers/notificationController');
const admin = require('../controllers/adminController');
const scheduler = require('../services/notificationScheduler');

const r = express.Router();

// Module 1: Authentication
r.post('/auth/register', wrap(auth.register));
r.post('/auth/login', wrap(auth.login));
r.post('/auth/logout', wrap(auth.logout));
r.get('/auth/me', requireAuth, wrap(auth.me));
r.post('/auth/forgot-password', wrap(auth.forgotPassword));
r.post('/auth/reset-password', wrap(auth.resetPassword));

// Module 2: Trip Management (+ home dashboard)
r.get('/dashboard', requireAuth, wrap(trip.dashboard));
r.get('/trips', requireAuth, wrap(trip.list));
r.post('/trips', requireAuth, wrap(trip.create));
r.get('/trips/:tripId', requireAuth, wrap(trip.get));
r.put('/trips/:tripId', requireAuth, wrap(trip.update));
r.delete('/trips/:tripId', requireAuth, wrap(trip.remove));

// Module 3: Map
r.get('/trips/:tripId/map', requireAuth, wrap(map.tripMap));

// Module 4: Itinerary Management
r.get('/trips/:tripId/itinerary', requireAuth, wrap(itinerary.list));
r.post('/trips/:tripId/itinerary', requireAuth, wrap(itinerary.create));
r.put('/itinerary/:itemId', requireAuth, wrap(itinerary.update));
r.delete('/itinerary/:itemId', requireAuth, wrap(itinerary.remove));
r.post('/itinerary/:itemId/move', requireAuth, wrap(itinerary.move));

// Module 5: Expense & Budget
r.get('/trips/:tripId/expenses', requireAuth, wrap(expense.list));
r.post('/trips/:tripId/expenses', requireAuth, wrap(expense.create));
r.put('/expenses/:expenseId', requireAuth, wrap(expense.update));
r.delete('/expenses/:expenseId', requireAuth, wrap(expense.remove));
r.get('/trips/:tripId/budget', requireAuth, wrap(expense.budget));

// Module 6: Profile Management
r.get('/profile', requireAuth, wrap(profile.get));
r.put('/profile', requireAuth, wrap(profile.update));
r.put('/profile/password', requireAuth, wrap(profile.changePassword));
r.put('/profile/language', requireAuth, wrap(profile.setLanguage));

// Module 7: Notifications
r.get('/notifications', requireAuth, wrap(notif.list));
r.get('/notifications/unread-count', requireAuth, wrap(notif.unreadCount));
r.put('/notifications/read-all', requireAuth, wrap(notif.markAllRead));
r.put('/notifications/:id/read', requireAuth, wrap(notif.markRead));

// Module 8: AI Recommendations
r.post('/trips/:tripId/recommendations', requireAuth, wrap(ai.recommend));
r.get('/trips/:tripId/recommendations', requireAuth, wrap(ai.history));
r.get('/trips/:tripId/plan', requireAuth, wrap(ai.plan));
r.get('/destinations', requireAuth, wrap(ai.destinations));
r.get('/destinations/info', requireAuth, wrap(ai.destinationInfo));

// Module 9: Admin
r.get('/admin/users', requireAuth, requireAdmin, wrap(admin.listUsers));
r.put('/admin/users/:id', requireAuth, requireAdmin, wrap(admin.updateUser));
r.delete('/admin/users/:id', requireAuth, requireAdmin, wrap(admin.deleteUser));
r.get('/admin/stats', requireAuth, requireAdmin, wrap(admin.stats));
r.get('/admin/test-mailbox', requireAuth, requireAdmin, wrap(admin.testMailbox));
r.post('/admin/run-scheduler', requireAuth, requireAdmin, wrap(admin.runScheduler));

// Free external "pinger" (e.g. cron-job.org) can call this to run the scheduler when the free host sleeps.
r.get('/cron/run', wrap(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const daily = req.headers.authorization === `Bearer ${secret}`; // Vercel Cron, once a day
  const ok = secret && (daily || req.query.key === secret);
  if (!ok) return res.status(403).json({ error: 'FORBIDDEN' });
  res.json({ ok: true, result: await scheduler.runOnce({ activityHours: daily ? 24 : 2 }) });
}));

r.get('/health', (req, res) => res.json({ ok: true }));

module.exports = r;
