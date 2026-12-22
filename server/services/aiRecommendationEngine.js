// AIRecommendationEngine: the internal RULE-BASED engine (no external AI API).
//
// generate()           -> recommendation cards (UC015). Rules 1-3 are exactly the rules of
//                         SRS UC015; rules 4-7 are extra rules that use the starter cost dataset.
// buildPlan()          -> detailed day-by-day schedule with timings and estimated costs (IQD).
// destinationInfo()    -> basic travel recommendations shown while creating a trip (UC003 <<extend>>).
// budgetAlertAdvice()  -> the "smart advice" paragraph added to automated budget alert emails.

const cd = require('./costData');
const { t, cat, month } = require('../utils/i18n');
const { daysBetween, addDays, localDate } = require('../utils/time');

const RULES = { OVER_BUDGET_PCT: 80, GAP_HOURS: 2, REMAINING_PCT: 20, CHEAPER_MONTH_PCT: 15, ROUTE_SAVING_PCT: 20, TRANSPORT_SHARE_PCT: 40 };

const toMin = (tm) => { if (!tm) return null; const [h, m] = tm.split(':').map(Number); return h * 60 + m; };
const fmtTime = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const hoursLabel = (h) => (Math.round(h * 2) / 2).toString();
const hasCoords = (i) => i.latitude != null && i.longitude != null;
const pt = (i) => ({ lat: Number(i.latitude), lng: Number(i.longitude) });

function spending(trip, expenses) {
  const spent = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const byCat = {};
  for (const e of expenses) byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount);
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0] || ['other', 0];
  const budget = Number(trip.budget);
  return { spent, budget, byCat, top, pct: budget > 0 ? (spent / budget) * 100 : 0, remaining: budget - spent };
}

// ---------- Scheduling gaps (rule 2) ----------
function findGaps(items) {
  const gaps = [];
  const byDay = {};
  for (const i of items) (byDay[i.day_number] ||= []).push(i);
  for (const [day, list] of Object.entries(byDay)) {
    const timed = list.filter(i => i.start_time).sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
    const endOf = i => toMin(i.end_time) ?? toMin(i.start_time);
    let prev = timed[0]; // the activity that ends latest so far (activities may overlap)
    for (let k = 1; k < timed.length; k++) {
      const prevEnd = endOf(prev);
      const gap = (toMin(timed[k].start_time) - prevEnd) / 60;
      if (gap > RULES.GAP_HOURS) gaps.push({ day: Number(day), hours: gap, a: prev.activity_name, b: timed[k].activity_name });
      if (endOf(timed[k]) >= prevEnd) prev = timed[k];
    }
  }
  return gaps;
}

// ---------- Route efficiency (rule 6) ----------
function pathKm(points) {
  let s = 0;
  for (let k = 1; k < points.length; k++) s += cd.haversineKm(points[k - 1], points[k]);
  return s;
}

function routeImprovements(items) {
  const out = [];
  const byDay = {};
  for (const i of items) if (hasCoords(i)) (byDay[i.day_number] ||= []).push(i);
  for (const [day, list] of Object.entries(byDay)) {
    if (list.length < 3) continue;
    const current = pathKm(list.map(pt));
    // nearest-neighbour order starting from the first activity of the day
    const rest = list.slice(1);
    const order = [list[0]];
    while (rest.length) {
      const last = pt(order[order.length - 1]);
      let best = 0;
      for (let k = 1; k < rest.length; k++) if (cd.haversineKm(last, pt(rest[k])) < cd.haversineKm(last, pt(rest[best]))) best = k;
      order.push(rest.splice(best, 1)[0]);
    }
    const better = pathKm(order.map(pt));
    const saving = current - better;
    if (saving >= 1 && saving / current * 100 >= RULES.ROUTE_SAVING_PCT) {
      out.push({ day: Number(day), km: Math.round(saving * 10) / 10, order: order.map(i => i.activity_name).join(' → ') });
    }
  }
  return out;
}

// ---------- Cheapest flight month (rule 4) ----------
function monthlyFlights(originKey, cityKey) {
  const list = [];
  for (let m = 0; m < 12; m++) {
    const r = cd.roundTrip(originKey, cityKey, m, m);
    list.push({ month: m, out: r.out, ret: r.ret, total: r.total });
  }
  return list;
}

function generate({ trip, items, expenses, lang }) {
  const s = [];
  const sp = spending(trip, expenses);
  const match = cd.findCity(trip.destination);

  // Rule 1 (SRS UC015): budget utilisation > 80% -> cost-saving suggestion
  if (sp.pct > RULES.OVER_BUDGET_PCT) {
    s.push({ type: 'cost_saving', rule: 'R1', text: t(lang, 'rule_over80', { pct: Math.round(sp.pct), spent: sp.spent, budget: sp.budget, topCat: cat(lang, sp.top[0]), topAmt: sp.top[1] }) });
  }

  // Rule 2 (SRS UC015): scheduling gap > 2 hours between activities -> efficiency suggestion
  for (const g of findGaps(items)) {
    s.push({ type: 'scheduling', rule: 'R2', text: t(lang, 'rule_gap', { hours: hoursLabel(g.hours), day: g.day, a: g.a, b: g.b }) });
  }

  // Rule 3 (SRS UC015): remaining budget > 20% -> suggest adding more activities
  const remainingPct = sp.budget > 0 ? (sp.remaining / sp.budget) * 100 : 0;
  if (remainingPct > RULES.REMAINING_PCT) {
    let idea = null;
    if (match) {
      const names = items.map(i => cd.norm(i.activity_name + ' ' + (i.location || '')));
      const a = match.city.attractions.find(x => !names.some(n => n.includes(cd.norm(x.name))));
      if (a) idea = a.name;
    }
    s.push({ type: 'activity', rule: 'R3', text: t(lang, 'rule_remaining', { remaining: sp.remaining, pct: Math.round(remainingPct), idea }) });
  }

  if (match) {
    const origin = cd.findOrigin(trip.origin_city);
    const cc = match.city.country;

    // Rule 4: a different month is clearly cheaper for flights (only while the trip is still being planned)
    if (trip.start_date >= localDate()) {
      const current = cd.roundTrip(origin.key, match.key, Number(trip.start_date.slice(5, 7)) - 1, Number(trip.end_date.slice(5, 7)) - 1);
      if (current.leg.mode === 'flight') {
        const best = monthlyFlights(origin.key, match.key).sort((a, b) => a.total - b.total)[0];
        const save = current.total - best.total;
        if (save >= 25000 && save / current.total * 100 >= RULES.CHEAPER_MONTH_PCT) {
          s.push({ type: 'cost_saving', rule: 'R4', text: t(lang, 'rule_cheaper_month', { month: month(lang, best.month), cheap: best.total, current: current.total, save }) });
        }
      }
    }

    // Rule 5: estimated cost of the whole trip is above the budget
    const plan = buildPlan({ trip, items, lang });
    if (plan.matched && plan.totals.standard > sp.budget) {
      s.push({ type: 'cost_saving', rule: 'R5', text: t(lang, 'rule_plan_over_budget', { estimate: plan.totals.standard, diff: plan.totals.standard - sp.budget, cheapEstimate: plan.totals.saver }) });
    }

    // Rule 7: a large share of spending goes on transport although public transport exists
    const ride = cd.publicRide(cc);
    const transport = sp.byCat.transport || 0;
    if (ride && sp.spent > 0 && transport / sp.spent * 100 > RULES.TRANSPORT_SHARE_PCT) {
      s.push({ type: 'cost_saving', rule: 'R7', text: t(lang, 'rule_taxi', { pct: Math.round(transport / sp.spent * 100), city: match.city.names[lang] || match.city.names.en, ride: ride.cost, taxi: cd.taxiCost(cc, 5) }) });
    }
  }

  // Rule 6: activities of one day could be visited in a shorter order
  for (const r of routeImprovements(items)) {
    s.push({ type: 'route_efficiency', rule: 'R6', text: t(lang, 'rule_route', r) });
  }

  return s;
}

// ---------- Detailed schedule with timings and costs ----------
function moveBetween(cc, a, b) {
  const km = cd.haversineKm(a, b) * 1.3; // road distance is longer than a straight line
  const roundKm = Math.round(km * 10) / 10;
  if (km < 1.2) return { mode: 'walk', km: roundKm, minutes: Math.max(5, Math.round(km / 5 * 60)), cost: 0 };
  const taxi = cc ? cd.taxiCost(cc, km / 1.3) : null;
  const ride = cc ? cd.publicRide(cc) : null;
  const taxiMin = Math.round(km / 25 * 60) + 5;
  if (ride && km < 25) {
    return { mode: ride.mode, km: roundKm, minutes: Math.round(km / 18 * 60) + 10, cost: ride.cost, alt: taxi != null ? { mode: 'taxi', cost: taxi, minutes: taxiMin } : null };
  }
  return { mode: 'taxi', km: roundKm, minutes: taxiMin, cost: taxi, alt: null };
}

function buildPlan({ trip, items, lang = 'en' }) {
  const match = cd.findCity(trip.destination);
  const origin = cd.findOrigin(trip.origin_city);
  const nDays = daysBetween(trip.start_date, trip.end_date) + 1;
  const nights = Math.max(0, nDays - 1);
  const cc = match ? match.city.country : null;
  const tr = cc ? cd.data.countries[cc].transport : null;
  const days = [];
  const totals = { travel: 0, local_transport: 0, accommodation: 0, food: 0, activities: 0 };
  const saverTotals = { travel: 0, local_transport: 0, accommodation: 0, food: 0, activities: 0 };

  let flights = null;
  if (match) {
    const sm = Number(trip.start_date.slice(5, 7)) - 1;
    const em = Number(trip.end_date.slice(5, 7)) - 1;
    const rt = cd.roundTrip(origin.key, match.key, sm, em);
    flights = { mode: rt.leg.mode, outbound: rt.out, return: rt.ret, hours: rt.leg.hours, km: rt.leg.km, alt: rt.leg.alt || null, monthly: rt.leg.mode === 'flight' ? monthlyFlights(origin.key, match.key) : null };
    totals.travel = saverTotals.travel = rt.total;
  }

  // used attractions for days without activities
  const usedText = items.map(i => cd.norm(`${i.activity_name} ${i.location || ''}`));
  const freeAttractions = match ? match.city.attractions.filter(a => !usedText.some(u => u.includes(cd.norm(a.name)))) : [];
  let nextSuggestion = 0;

  for (let d = 1; d <= nDays; d++) {
    const date = addDays(trip.start_date, d - 1);
    const entries = [];
    let clock = 9 * 60; // 09:00 default start of the day
    let dayCost = 0;
    const isFirst = d === 1;
    const isLast = d === nDays;

    if (isFirst && match && flights.mode !== 'none') {
      const dep = 8 * 60;
      const arr = dep + flights.hours * 60;
      entries.push({ type: 'travel_out', mode: flights.mode, time: fmtTime(dep), end: fmtTime(arr), from: origin.origin.names, to: match.city.names, cost: flights.outbound, hours: flights.hours, alt: flights.alt });
      dayCost += flights.outbound;
      clock = arr;
      if (flights.mode === 'flight') {
        const cheap = tr.airport_cheap;
        const recommended = cheap ? { mode: 'airport_bus', cost: cheap } : { mode: 'taxi', cost: tr.airport_taxi };
        entries.push({ type: 'transfer', time: fmtTime(clock + 30), end: fmtTime(clock + 90), mode: recommended.mode, cost: recommended.cost, alt: cheap ? { mode: 'taxi', cost: tr.airport_taxi } : null });
        totals.local_transport += recommended.cost; saverTotals.local_transport += recommended.cost; dayCost += recommended.cost;
        clock += 90;
      }
      if (nDays > 1) { // no hotel on a day trip
        entries.push({ type: 'checkin', time: fmtTime(clock + 15) });
        clock += 60;
      }
    }

    // the traveller's own itinerary items for this day
    const dayItems = items.filter(i => Number(i.day_number) === d);
    let prev = null;
    for (const i of dayItems) {
      const start = toMin(i.start_time);
      if (prev && hasCoords(prev) && hasCoords(i)) {
        const mv = moveBetween(cc, pt(prev), pt(i));
        entries.push({ type: 'move', from: prev.activity_name, to: i.activity_name, ...mv, time: fmtTime(clock) });
        totals.local_transport += mv.cost; saverTotals.local_transport += mv.cost; dayCost += mv.cost;
        clock += mv.minutes;
      }
      const attraction = match ? match.city.attractions.find(a => cd.norm(i.activity_name).includes(cd.norm(a.name)) || cd.norm(i.location || '').includes(cd.norm(a.name))) : null;
      const fee = attraction ? attraction.fee : 0;
      const s = start ?? clock;
      const e = toMin(i.end_time) ?? s + (attraction ? attraction.hours * 60 : 90);
      entries.push({ type: 'activity', item_id: i.item_id, title: i.activity_name, location: i.location, time: fmtTime(s), end: fmtTime(e), cost: fee, timeGuessed: start == null });
      totals.activities += fee; saverTotals.activities += fee; dayCost += fee;
      clock = Math.max(clock, e);
      prev = i;
    }

    // a free day in a known city -> suggest attractions from the dataset
    if (!dayItems.length && match && !(isLast && nDays > 1) && freeAttractions.length) {
      let prevPoint = null;
      for (let k = 0; k < 2 && nextSuggestion < freeAttractions.length; k++) {
        const a = freeAttractions[nextSuggestion++];
        if (prevPoint) {
          const mv = moveBetween(cc, prevPoint, a);
          entries.push({ type: 'move', from: prevPoint.name, to: a.name, ...mv, time: fmtTime(clock), suggested: true });
          totals.local_transport += mv.cost; saverTotals.local_transport += mv.cost; dayCost += mv.cost;
          clock += mv.minutes;
        }
        const s = Math.max(clock, 10 * 60);
        entries.push({ type: 'suggested', title: a.name, time: fmtTime(s), end: fmtTime(s + a.hours * 60), cost: a.fee, lat: a.lat, lng: a.lng });
        totals.activities += a.fee; saverTotals.activities += a.fee; dayCost += a.fee;
        clock = s + a.hours * 60;
        prevPoint = a;
      }
    }

    if (match) {
      // daily food; one hotel night for every day except the last
      totals.food += match.city.food[1]; saverTotals.food += match.city.food[0];
      dayCost += match.city.food[1];
      entries.push({ type: 'meals', cost: match.city.food[1], saver: match.city.food[0] });
      if (!isLast) {
        totals.accommodation += match.city.hotel[1]; saverTotals.accommodation += match.city.hotel[0];
        dayCost += match.city.hotel[1];
        entries.push({ type: 'hotel', cost: match.city.hotel[1], saver: match.city.hotel[0] });
      }
    }

    if (isLast && match && flights.mode !== 'none') {
      const dep = 18 * 60;
      if (flights.mode === 'flight') {
        const cheap = tr.airport_cheap;
        const recommended = cheap ? { mode: 'airport_bus', cost: cheap } : { mode: 'taxi', cost: tr.airport_taxi };
        entries.push({ type: 'transfer_back', time: fmtTime(dep - 180), end: fmtTime(dep - 120), mode: recommended.mode, cost: recommended.cost, alt: cheap ? { mode: 'taxi', cost: tr.airport_taxi } : null });
        totals.local_transport += recommended.cost; saverTotals.local_transport += recommended.cost; dayCost += recommended.cost;
      }
      entries.push({ type: 'travel_back', mode: flights.mode, time: fmtTime(dep), end: fmtTime(dep + flights.hours * 60), from: match.city.names, to: origin.origin.names, cost: flights.return, hours: flights.hours });
      dayCost += flights.return;
    }

    days.push({ day: d, date, entries, cost: dayCost });
  }

  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  return {
    matched: !!match,
    destination: match ? { key: match.key, names: match.city.names, country: match.country.names, lat: match.city.lat, lng: match.city.lng } : null,
    origin: { key: origin.key, names: origin.origin.names, note: origin.origin.note || null },
    nights, nDays,
    flights,
    transport: tr,
    days,
    totals: { ...totals, standard: sum(totals), saver: sum(saverTotals), saverBreakdown: saverTotals },
    budget: Number(trip.budget),
    currency: 'IQD',
    note: cd.data.meta.note
  };
}

// ---------- UC003 <<extend>> View Travel Recommendations ----------
function destinationInfo(name, originName, lang = 'en') {
  const match = cd.findCity(name);
  if (!match) return { matched: false };
  const origin = cd.findOrigin(originName);
  const cc = match.city.country;
  const monthly = monthlyFlights(origin.key, match.key);
  const leg = cd.intercity(origin.key, match.key);
  const sorted = [...monthly].sort((a, b) => a.total - b.total);
  return {
    matched: true,
    key: match.key,
    names: match.city.names,
    country: match.country.names,
    origin: { key: origin.key, names: origin.origin.names },
    travelMode: leg.mode,
    travelHours: leg.hours,
    monthly,
    cheapestMonth: sorted[0].month,
    priciestMonth: sorted[sorted.length - 1].month,
    hotel: match.city.hotel,
    food: match.city.food,
    transport: cd.data.countries[cc].transport,
    attractions: match.city.attractions,
    // a simple 3-night estimate to help choose a budget
    sample3Nights: {
      saver: sorted[0].total + match.city.hotel[0] * 3 + match.city.food[0] * 4,
      standard: Math.round((monthly.reduce((a, b) => a + b.total, 0) / 12) / 5000) * 5000 + match.city.hotel[1] * 3 + match.city.food[1] * 4
    }
  };
}

// ---------- Smart advice for automated budget alert emails ----------
function budgetAlertAdvice({ trip, expenses, lang }) {
  const sp = spending(trip, expenses);
  const today = localDate();
  let daysLeft;
  if (today < trip.start_date) daysLeft = daysBetween(trip.start_date, trip.end_date) + 1;
  else daysLeft = Math.max(0, daysBetween(today, trip.end_date) + 1);
  const perDay = daysLeft > 0 ? Math.max(0, Math.floor(sp.remaining / daysLeft / 500) * 500) : 0;
  let tip = '';
  const match = cd.findCity(trip.destination);
  if (match) {
    const free = match.city.attractions.filter(a => a.fee === 0).map(a => a.name);
    if (sp.top[0] === 'transport' && cd.publicRide(match.city.country)) tip = t(lang, 'tip_public_transport');
    else if (free.length) tip = t(lang, 'tip_free', { city: match.city.names[lang] || match.city.names.en, places: free.slice(0, 3).join(', ') });
  }
  return t(lang, 'budget_alert_ai', { topCat: cat(lang, sp.top[0]), topAmt: sp.top[1], daysLeft, remaining: sp.remaining, perDay, tip });
}

module.exports = { generate, buildPlan, destinationInfo, budgetAlertAdvice, spending, RULES };
