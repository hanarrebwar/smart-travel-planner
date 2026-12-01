// Controller for UC015 Get AI Recommendation, the detailed smart plan, and destination tips (UC003 <<extend>>).
const engine = require('../services/aiRecommendationEngine');
const cd = require('../services/costData');
const aiSuggestionDAO = require('../dao/aiSuggestionDAO');
const itineraryDAO = require('../dao/itineraryDAO');
const expenseDAO = require('../dao/expenseDAO');
const { loadTrip } = require('./tripController');
const { t } = require('../utils/i18n');

exports.recommend = async (req, res) => {
  const trip = await loadTrip(req);
  const lang = req.user.preferred_language;
  const [items, expenses] = await Promise.all([itineraryDAO.listByTrip(trip.trip_id), expenseDAO.listByTrip(trip.trip_id)]);
  const suggestions = engine.generate({ trip, items, expenses, lang });
  if (suggestions.length) await aiSuggestionDAO.save(trip.trip_id, req.user.user_id, suggestions);
  res.json({ trip, suggestions, empty: suggestions.length ? null : t(lang, 'no_recommendations') });
};

exports.history = async (req, res) => {
  const trip = await loadTrip(req);
  res.json({ suggestions: await aiSuggestionDAO.getByTrip(trip.trip_id) });
};

exports.plan = async (req, res) => {
  const trip = await loadTrip(req);
  const items = await itineraryDAO.listByTrip(trip.trip_id);
  res.json({ trip, plan: engine.buildPlan({ trip, items, lang: req.user.preferred_language }) });
};

exports.destinationInfo = async (req, res) => {
  res.json(engine.destinationInfo(req.query.name || '', req.query.origin || 'Erbil', req.user.preferred_language));
};

exports.destinations = async (req, res) => {
  res.json({ destinations: cd.listDestinations(), origins: cd.listOrigins() });
};
