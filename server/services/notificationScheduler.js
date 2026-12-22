// NotificationScheduler: background job that checks budget thresholds, upcoming trips and
// upcoming activities, saves notification records and sends the emails (SRS UC014 / Figure 4.5).
const cron = require('node-cron');
const tripDAO = require('../dao/tripDAO');
const itineraryDAO = require('../dao/itineraryDAO');
const expenseDAO = require('../dao/expenseDAO');
const notificationDAO = require('../dao/notificationDAO');
const engine = require('./aiRecommendationEngine');
const email = require('./emailService');
const { t } = require('../utils/i18n');
const { localDate, daysBetween } = require('../utils/time');

function limitReached(spent, budget, threshold) {
  const limit = budget * threshold / 100;
  // threshold 100% = "exceeds the budget" (SRS UC010); lower thresholds fire when reached
  return threshold >= 100 ? spent > limit : spent >= limit;
}

// Called after every expense change (UC010/UC011) and by the scheduler.
async function checkBudget(tripOrId) {
  const trip = typeof tripOrId === 'object' ? tripOrId : await tripDAO.findById(tripOrId);
  if (!trip) return null;
  const spent = await expenseDAO.getTotalByTrip(trip.trip_id);
  const budget = Number(trip.budget);
  const threshold = Number(trip.alert_threshold) || 100;
  const reached = limitReached(spent, budget, threshold);

  if (!reached) {
    if (trip.budget_alert_sent) await tripDAO.setBudgetAlertSent(trip.trip_id, false); // re-arm after spending drops
    return { sent: false, reached: false };
  }
  if (trip.budget_alert_sent) return { sent: false, reached: true };

  const user = await require('../dao/userDAO').findById(trip.user_id);
  if (!user || !user.is_active) return { sent: false, reached: true };
  const lang = user.preferred_language;
  const expenses = await expenseDAO.listByTrip(trip.trip_id);
  const p = { destination: trip.destination, spent, budget, pct: Math.round(spent / budget * 100), threshold };
  const message = t(lang, 'budget_alert', p);
  const advice = engine.budgetAlertAdvice({ trip, expenses, lang });
  await notificationDAO.create(user.user_id, trip.trip_id, `${message} ${advice}`, 'budget_alert');
  await tripDAO.setBudgetAlertSent(trip.trip_id, true);
  await email.send({ to: user.email, subject: t(lang, 'email_subject_budget', p), paragraphs: [message, advice], lang });
  return { sent: true, reached: true };
}

async function tripReminders() {
  const trips = await tripDAO.startingSoon(Number(process.env.TRIP_REMINDER_DAYS || 3));
  for (const trip of trips) {
    const lang = trip.preferred_language;
    const p = { destination: trip.destination, date: trip.start_date, days: daysBetween(localDate(), trip.start_date), budget: trip.budget };
    const message = t(lang, 'trip_reminder', p);
    await notificationDAO.create(trip.user_id, trip.trip_id, message, 'trip_reminder');
    await tripDAO.setTripReminderSent(trip.trip_id);
    await email.send({ to: trip.email, subject: t(lang, 'email_subject_trip', p), paragraphs: [message], lang });
  }
  return trips.length;
}

async function activityReminders(hours) {
  const items = await itineraryDAO.dueForReminder(hours);
  for (const i of items) {
    const lang = i.preferred_language;
    const p = { activity: i.activity_name, day: i.day_number, destination: i.destination, time: i.start_time.slice(0, 5), location: i.location };
    const message = t(lang, 'activity_reminder', p);
    await notificationDAO.create(i.user_id, i.trip_id, message, 'activity_reminder');
    await itineraryDAO.setReminderSent(i.item_id);
    await email.send({ to: i.email, subject: t(lang, 'email_subject_activity', p), paragraphs: [message], lang });
  }
  return items.length;
}

// activityHours: how far ahead activity reminders look. The daily Vercel Cron run uses 24 hours,
// because with 2 hours it would miss every activity that starts later in the day.
async function runOnce({ activityHours = 2 } = {}) {
  const result = { budgetAlerts: 0, tripReminders: 0, activityReminders: 0 };
  try {
    for (const trip of await tripDAO.allWithTotals()) {
      if (!trip.is_active) continue;
      const r = await checkBudget(trip);
      if (r && r.sent) result.budgetAlerts++;
    }
    result.tripReminders = await tripReminders();
    result.activityReminders = await activityReminders(activityHours);
  } catch (err) {
    console.error('[scheduler] error:', err.message);
    result.error = err.message;
  }
  return result;
}

function start() {
  const expr = process.env.SCHEDULER_CRON || '*/5 * * * *'; // every 5 minutes
  cron.schedule(expr, () => runOnce().then(r => {
    if (r.budgetAlerts || r.tripReminders || r.activityReminders) console.log('[scheduler]', r);
  }), { timezone: process.env.APP_TIMEZONE || 'Asia/Baghdad' });
  console.log(`[scheduler] running (${expr})`);
}

module.exports = { start, runOnce, checkBudget, limitReached };
