// Access to the starter travel-cost dataset (server/data/travel-costs.json).
const data = require('../data/travel-costs.json');

function norm(s) {
  return (s || '').toString().toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '') // remove Latin accents
    .replace(/[ً-ْ]/g, '') // remove Arabic diacritics
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function namesOf(key, obj) {
  return [key, ...Object.values(obj.names || {}), ...(obj.aliases || [])].map(norm).filter(Boolean);
}

function containsWord(text, name) {
  if (!name) return false;
  if (text === name) return true;
  return (` ${text} `).includes(` ${name} `);
}

// Find a city of the dataset inside free text such as "Paris, France" or "باريس".
function findCity(text) {
  const t = norm(text);
  if (!t) return null;
  for (const [key, city] of Object.entries(data.cities)) {
    if (namesOf(key, city).some(n => containsWord(t, n))) return { key, city, country: data.countries[city.country], countryCode: city.country };
  }
  // A country name on its own -> the first (main) city of that country in the dataset
  for (const [code, country] of Object.entries(data.countries)) {
    if (namesOf('', country).some(n => containsWord(t, n))) {
      const entry = Object.entries(data.cities).find(([, c]) => c.country === code);
      if (entry) return { key: entry[0], city: entry[1], country, countryCode: code, countryOnly: true };
    }
  }
  return null;
}

function findOrigin(text) {
  const t = norm(text);
  for (const [key, o] of Object.entries(data.origins)) {
    if (namesOf(key, o).some(n => containsWord(t, n))) return { key, origin: o };
  }
  return { key: 'Erbil', origin: data.origins.Erbil, defaulted: true };
}

function haversineKm(a, b) {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const round = (n, step = 500) => Math.round(n / step) * step;

// How the traveller gets from the origin city to the destination (one way, base month factor 1).
function intercity(originKey, cityKey) {
  const o = data.origins[originKey];
  const c = data.cities[cityKey];
  const straightKm = haversineKm(o, c);
  if (straightKm < 15) return { mode: 'none', cost: 0, hours: 0, km: 0 };
  if (c.country === 'IQ' && straightKm < 450) {
    const roadKm = Math.round(straightKm * 1.35);
    const t = data.countries.IQ.transport;
    return {
      mode: 'bus', km: roadKm, hours: Math.round(roadKm / 65 * 2) / 2,
      cost: round(roadKm * t.intercity_bus_per_km, 1000),
      alt: { mode: 'shared_taxi', cost: round(roadKm * t.intercity_taxi_per_km, 1000) }
    };
  }
  let base;
  if (c.flight_from_erbil) base = c.flight_from_erbil * o.flight_factor;
  else base = 70000 + 110 * straightKm; // domestic flight to a city without its own fare
  return { mode: 'flight', cost: round(base, 5000), hours: c.flight_hours || Math.max(1, Math.round(straightKm / 600 * 2) / 2), km: Math.round(straightKm) };
}

function monthFactor(countryCode, month, direction) {
  const season = data.seasons[data.countries[countryCode].season];
  return season[direction === 'return' ? 'ret' : 'out'][month];
}

// Round-trip estimate for a given departure and return month
function roundTrip(originKey, cityKey, outMonth, retMonth) {
  const leg = intercity(originKey, cityKey);
  const cc = data.cities[cityKey].country;
  if (leg.mode !== 'flight') return { leg, out: leg.cost, ret: leg.cost, total: leg.cost * 2 };
  const out = round(leg.cost * monthFactor(cc, outMonth, 'out'), 5000);
  const ret = round(leg.cost * monthFactor(cc, retMonth, 'return'), 5000);
  return { leg, out, ret, total: out + ret };
}

function taxiCost(countryCode, km) {
  const t = data.countries[countryCode].transport;
  return round(t.taxi_base + t.taxi_per_km * km * 1.3, 250);
}

function publicRide(countryCode) {
  const t = data.countries[countryCode].transport;
  if (t.metro) return { mode: 'metro', cost: t.metro };
  if (t.bus) return { mode: 'bus', cost: t.bus };
  return null;
}

function listDestinations() {
  return Object.entries(data.cities).map(([key, c]) => ({
    key, names: c.names, country: data.countries[c.country].names, countryCode: c.country
  }));
}

function listOrigins() {
  return Object.entries(data.origins).map(([key, o]) => ({ key, names: o.names, note: o.note || null }));
}

module.exports = { data, norm, findCity, findOrigin, haversineKm, intercity, roundTrip, monthFactor, taxiCost, publicRide, round, listDestinations, listOrigins };
