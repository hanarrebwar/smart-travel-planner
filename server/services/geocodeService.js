// MapAPI helper: turns an itinerary "location" text into map coordinates.
// 1) looks in the starter dataset (cities and attractions) - works offline;
// 2) otherwise asks OpenStreetMap Nominatim (free, max 1 request per second).
const cd = require('./costData');

const cache = new Map();
let lastCall = 0;

function fromDataset(location, destination) {
  const loc = cd.norm(location);
  if (!loc) return null;
  for (const city of Object.values(cd.data.cities)) {
    for (const a of city.attractions) {
      const n = cd.norm(a.name);
      if (loc === n || loc.includes(n) || (n.includes(loc) && loc.length >= 5)) return { lat: a.lat, lng: a.lng, source: 'dataset' };
    }
  }
  const c = cd.findCity(location);
  if (c && !c.countryOnly) return { lat: c.city.lat, lng: c.city.lng, source: 'dataset' };
  return null;
}

async function nominatim(q) {
  const wait = 1100 - (Date.now() - lastCall);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastCall = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'SmartTravelPlanner/1.0 (student project)', 'Accept-Language': 'en' }, signal: ctrl.signal });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.length) return null;
    return { lat: Number(json[0].lat), lng: Number(json[0].lon), source: 'osm' };
  } catch {
    return null;
  } finally { clearTimeout(timer); }
}

async function geocode(location, destination) {
  if (!location || !location.trim()) return null;
  const key = `${location}|${destination}`.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  let r = fromDataset(location, destination);
  if (!r && process.env.GEOCODING !== 'off') {
    r = await nominatim(`${location}, ${destination}`);
    if (!r) r = await nominatim(location);
  }
  cache.set(key, r);
  return r;
}

async function geocodeDestination(destination) {
  const c = cd.findCity(destination);
  if (c) return { lat: c.city.lat, lng: c.city.lng, source: 'dataset' };
  const key = `dest|${destination}`.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const r = process.env.GEOCODING !== 'off' ? await nominatim(destination) : null;
  cache.set(key, r);
  return r;
}

module.exports = { geocode, geocodeDestination };
