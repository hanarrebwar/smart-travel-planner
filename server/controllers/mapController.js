// MapController: UC006 View Map & Route. Sends the itinerary locations (with coordinates)
// in chronological order; the browser draws them with Leaflet + OpenStreetMap.
const itineraryDAO = require('../dao/itineraryDAO');
const { loadTrip } = require('./tripController');
const geo = require('../services/geocodeService');

exports.tripMap = async (req, res) => {
  const trip = await loadTrip(req);
  const items = await itineraryDAO.listByTrip(trip.trip_id);
  // try once more to find coordinates for items saved while the map service was unavailable
  for (const i of items) {
    if (i.location && (i.latitude == null || i.longitude == null)) {
      const g = await geo.geocode(i.location, trip.destination);
      if (g) { await itineraryDAO.setCoords(i.item_id, g.lat, g.lng); i.latitude = g.lat; i.longitude = g.lng; }
    }
  }
  const center = await geo.geocodeDestination(trip.destination);
  const markers = items.filter(i => i.latitude != null && i.longitude != null)
    .map(i => ({ item_id: i.item_id, day_number: i.day_number, activity_name: i.activity_name, location: i.location, start_time: i.start_time, end_time: i.end_time, lat: Number(i.latitude), lng: Number(i.longitude) }));
  res.json({ trip, center, markers, withoutCoords: items.filter(i => i.location && i.latitude == null).map(i => i.activity_name) });
};
