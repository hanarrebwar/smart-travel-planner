// TripController: UC003 Create Trip, UC004 Edit Trip, UC005 Delete Trip, trip list and home dashboard.
const tripDAO = require('../dao/tripDAO');
const expenseDAO = require('../dao/expenseDAO');
const itineraryDAO = require('../dao/itineraryDAO');
const notificationDAO = require('../dao/notificationDAO');
const scheduler = require('../services/notificationScheduler');
const v = require('../utils/validate');
const { localDate, daysBetween } = require('../utils/time');

function readTrip(body) {
  const destination = (body.destination ?? '').toString().trim();
  if (!destination) throw new v.ValidationError('DEST_REQUIRED', 'Destination is required.');
  if (destination.length > 200) throw new v.ValidationError('DEST_TOO_LONG', 'Destination is too long.');
  const start_date = v.date(body.start_date, 'START_DATE_REQUIRED', 'Start date is required.');
  const end_date = v.date(body.end_date, 'END_DATE_REQUIRED', 'End date is required.');
  // SRS UC003: "End date must be after start date." Data dictionary: end_date "on or after start_date" (1-day trips allowed).
  if (end_date < start_date) throw new v.ValidationError('END_BEFORE_START', 'End date must be after start date.');
  const budget = v.money(body.budget, 'BUDGET');
  let alert_threshold = body.alert_threshold === undefined || body.alert_threshold === '' ? 100 : Number(body.alert_threshold);
  if (!Number.isInteger(alert_threshold) || alert_threshold < 1 || alert_threshold > 200) {
    throw new v.ValidationError('THRESHOLD_INVALID', 'Alert threshold must be a whole number between 1 and 200.');
  }
  return {
    destination,
    start_date,
    end_date,
    travel_companions: v.optionalText(body.travel_companions, 1000),
    description: v.optionalText(body.description, 5000),
    budget,
    alert_threshold,
    origin_city: v.optionalText(body.origin_city, 100) || 'Erbil'
  };
}

async function loadTrip(req) {
  const trip = await tripDAO.findForUser(v.id(req.params.tripId), req.user.user_id);
  if (!trip) throw new v.ValidationError('TRIP_NOT_FOUND', 'Trip not found.', 404);
  return trip;
}

exports.loadTrip = loadTrip;

exports.list = async (req, res) => res.json({ trips: await tripDAO.listByUser(req.user.user_id) });

exports.get = async (req, res) => res.json({ trip: await loadTrip(req) });

exports.create = async (req, res) => {
  const data = readTrip(req.body);
  const id = await tripDAO.create(req.user.user_id, data);
  res.status(201).json({ ok: true, trip: await tripDAO.findForUser(id, req.user.user_id) });
};

exports.update = async (req, res) => {
  const trip = await loadTrip(req);
  const data = readTrip(req.body);
  // a shorter trip must not hide activities planned after the new last day
  const lastDay = daysBetween(data.start_date, data.end_date) + 1;
  if (await itineraryDAO.countAfterDay(trip.trip_id, lastDay)) {
    throw new v.ValidationError('ITEMS_AFTER_END', 'Some activities are planned after the new last day. Move or delete them first.');
  }
  await tripDAO.update(trip.trip_id, req.user.user_id, data);
  await scheduler.checkBudget(trip.trip_id); // budget or threshold may have changed
  res.json({ ok: true, trip: await tripDAO.findForUser(trip.trip_id, req.user.user_id) });
};

exports.remove = async (req, res) => {
  const trip = await loadTrip(req);
  await tripDAO.remove(trip.trip_id, req.user.user_id); // ON DELETE CASCADE removes related records
  res.json({ ok: true });
};

// Home Dashboard: upcoming trips, recent expenses and counts
exports.dashboard = async (req, res) => {
  const trips = await tripDAO.listByUser(req.user.user_id);
  const today = localDate();
  const upcoming = trips.filter(t => t.end_date >= today);
  const recent = await expenseDAO.recentForUser(req.user.user_id, 5);
  let activities = 0;
  for (const t of upcoming.slice(0, 5)) activities += (await itineraryDAO.listByTrip(t.trip_id)).length;
  res.json({
    upcoming: upcoming.slice(0, 5),
    past: trips.filter(t => t.end_date < today).length,
    recentExpenses: recent,
    totals: {
      trips: trips.length,
      budget: trips.reduce((s, t) => s + Number(t.budget), 0),
      spent: trips.reduce((s, t) => s + Number(t.total_spent), 0),
      activities
    },
    unread: await notificationDAO.unreadCount(req.user.user_id)
  });
};
