// ItineraryController: UC007 Add, UC008 Edit, UC009 Delete itinerary item, plus move up / move down.
const itineraryDAO = require('../dao/itineraryDAO');
const { loadTrip } = require('./tripController');
const geo = require('../services/geocodeService');
const v = require('../utils/validate');
const { daysBetween } = require('../utils/time');

async function readItem(body, trip) {
  const activity_name = (body.activity_name ?? '').toString().trim();
  if (!activity_name) throw new v.ValidationError('ACTIVITY_REQUIRED', 'Activity name is required.');
  if (activity_name.length > 200) throw new v.ValidationError('ACTIVITY_TOO_LONG', 'Activity name is too long.');
  if (body.day_number === undefined || body.day_number === null || body.day_number === '') {
    throw new v.ValidationError('DAY_REQUIRED', 'Day number is required.');
  }
  const day_number = Number(body.day_number);
  const maxDay = daysBetween(trip.start_date, trip.end_date) + 1;
  if (!Number.isInteger(day_number) || day_number < 1 || day_number > maxDay) {
    throw new v.ValidationError('DAY_RANGE', `Day number must be between 1 and ${maxDay}.`);
  }
  const start_time = v.time(body.start_time);
  const end_time = v.time(body.end_time);
  if (start_time && end_time && end_time <= start_time) throw new v.ValidationError('END_TIME_BEFORE_START', 'End time must be after start time.');
  const location = v.optionalText(body.location, 200);
  let latitude = null; let longitude = null;
  if (body.latitude !== undefined && body.latitude !== null && body.latitude !== '' && body.longitude !== undefined && body.longitude !== '') {
    latitude = Number(body.latitude); longitude = Number(body.longitude);
    if (!isFinite(latitude) || !isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) { latitude = null; longitude = null; }
  }
  return { trip_id: trip.trip_id, day_number, activity_name, location, start_time, end_time, notes: v.optionalText(body.notes, 5000), latitude, longitude };
}

async function withCoords(data, trip) {
  if (data.location && (data.latitude == null || data.longitude == null)) {
    const g = await geo.geocode(data.location, trip.destination);
    if (g) { data.latitude = g.lat; data.longitude = g.lng; }
  }
  if (!data.location) { data.latitude = null; data.longitude = null; }
  return data;
}

async function loadItem(req) {
  const item = await itineraryDAO.findForUser(v.id(req.params.itemId), req.user.user_id);
  if (!item) throw new v.ValidationError('ITEM_NOT_FOUND', 'Activity not found.', 404);
  return item;
}

exports.list = async (req, res) => {
  const trip = await loadTrip(req);
  res.json({ trip, items: await itineraryDAO.listByTrip(trip.trip_id) });
};

exports.create = async (req, res) => {
  const trip = await loadTrip(req);
  const data = await withCoords(await readItem(req.body, trip), trip);
  const id = await itineraryDAO.create(trip.trip_id, data);
  res.status(201).json({ ok: true, item_id: id, geocoded: data.latitude != null, items: await itineraryDAO.listByTrip(trip.trip_id) });
};

exports.update = async (req, res) => {
  const item = await loadItem(req);
  req.params.tripId = item.trip_id;
  const trip = await loadTrip(req);
  const data = await readItem(req.body, trip);
  // keep the stored coordinates when the location text did not change
  if (data.latitude == null && data.location && data.location === item.location) { data.latitude = item.latitude; data.longitude = item.longitude; }
  await withCoords(data, trip);
  await itineraryDAO.update(item.item_id, data, data.day_number !== item.day_number || data.start_time !== item.start_time);
  res.json({ ok: true, geocoded: data.latitude != null, items: await itineraryDAO.listByTrip(trip.trip_id) });
};

exports.remove = async (req, res) => {
  const item = await loadItem(req);
  await itineraryDAO.remove(item.item_id);
  res.json({ ok: true, items: await itineraryDAO.listByTrip(item.trip_id) });
};

exports.move = async (req, res) => {
  const item = await loadItem(req);
  const dir = req.body.direction === 'up' ? 'up' : 'down';
  const moved = await itineraryDAO.move(item, dir);
  res.json({ ok: true, moved, items: await itineraryDAO.listByTrip(item.trip_id) });
};
