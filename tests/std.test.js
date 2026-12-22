// Automated black-box tests that follow the STD (Appendix D) test cases.
// Needs a MySQL server; uses a separate database (default: smart_travel_test).
// Run with:  npm test
require('dotenv').config({ quiet: true });
process.env.DB_NAME = process.env.TEST_DB_NAME || 'smart_travel_test';
process.env.GEOCODING = 'off';
const test = require('node:test');
const assert = require('node:assert');
const db = require('../server/config/db');
const { ensureSchema } = require('../database/setup');
const app = require('../server/app');
const { localDate, addDays } = require('../server/utils/time');

let server, base;
const jar = {};
async function call(who, method, url, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (jar[who]) headers.Cookie = jar[who];
  const res = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const c = res.headers.get('set-cookie');
  if (c) jar[who] = c.split(';')[0];
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

test.before(async () => {
  await ensureSchema();
  for (const tbl of ['ai_suggestions', 'notifications', 'expenses', 'itinerary_items', 'trips']) await db.query(`DELETE FROM ${tbl}`);
  await db.query("DELETE FROM users WHERE role <> 'admin'");
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
});
test.after(async () => { server.close(); await db.close(); });

const start = addDays(localDate(), 10);
let tripId, itemId, expenseId, userId;

test('TC002 Register', async () => {
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'Hanar Rostam', email: 'hanar@email.com', password: 'Travel@2025' })).status, 201); // TC002_01
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'X Y', email: 'hanar@email.com', password: 'Travel@2025' })).body.error, 'EMAIL_IN_USE_LOGIN'); // TC002_02
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: '', email: 'a@b.co', password: 'Travel@2025' })).body.error, 'NAME_REQUIRED'); // TC002_03
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'Al', email: 'hanarexample', password: 'Travel@2025' })).body.error, 'EMAIL_INVALID'); // TC002_04
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'Al', email: 'x@y.co', password: 'abc12' })).body.error, 'PASSWORD_TOO_SHORT'); // TC002_05
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'A', email: 'x@y.co', password: 'Travel12' })).body.error, 'NAME_TOO_SHORT'); // BVA
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'A'.repeat(101), email: 'x@y.co', password: 'Travel12' })).body.error, 'NAME_TOO_LONG');
  assert.strictEqual((await call('u', 'POST', '/api/auth/register', { full_name: 'Al', email: 'a@b.c', password: 'Travel12' })).status, 201); // BVA min email + 8 char pw
});

test('TC001 Login', async () => {
  assert.strictEqual((await call('u', 'POST', '/api/auth/login', { email: 'hanar@email.com', password: 'nope1234' })).body.error, 'INVALID_LOGIN'); // TC001_02
  assert.strictEqual((await call('u', 'POST', '/api/auth/login', { email: 'nobody@email.com', password: 'x' })).body.error, 'INVALID_LOGIN'); // TC001_03
  assert.strictEqual((await call('u', 'POST', '/api/auth/login', { email: '', password: 'x' })).body.error, 'EMAIL_REQUIRED'); // TC001_04
  const r = await call('u', 'POST', '/api/auth/login', { email: 'hanar@email.com', password: 'Travel@2025' }); // TC001_01
  assert.strictEqual(r.status, 200); userId = r.body.user.user_id;
});

test('TC003/TC004 Create and edit trip', async () => {
  const good = { destination: 'Erbil', start_date: start, end_date: addDays(start, 6), travel_companions: 'Ali', budget: '500' };
  const r = await call('u', 'POST', '/api/trips', good); // TC003_01
  assert.strictEqual(r.status, 201); tripId = r.body.trip.trip_id;
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, destination: '' })).body.error, 'DEST_REQUIRED'); // TC003_02
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, end_date: addDays(start, -2) })).body.error, 'END_BEFORE_START'); // TC003_03
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, budget: '-200' })).body.error, 'BUDGET_NOT_POSITIVE'); // TC003_04
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, budget: 'USD500' })).body.error, 'NUMBER_INVALID');
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, budget: '0' })).body.error, 'BUDGET_NOT_POSITIVE');
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, budget: '0.01' })).status, 201); // BVA min
  const info = await call('u', 'GET', '/api/destinations/info?name=Paris'); // TC003_05
  assert.ok(info.body.matched && info.body.attractions.length);
  const e = await call('u', 'PUT', `/api/trips/${tripId}`, { ...good, destination: 'Sulaymaniyah', end_date: addDays(start, 8), budget: '700' }); // TC004_01
  assert.strictEqual(e.body.trip.destination, 'Sulaymaniyah');
  assert.strictEqual((await call('u', 'PUT', `/api/trips/${tripId}`, { ...good, destination: '' })).body.error, 'DEST_REQUIRED'); // TC004_02
  assert.strictEqual((await call('u', 'PUT', `/api/trips/${tripId}`, { ...good, end_date: addDays(start, -1) })).body.error, 'END_BEFORE_START'); // TC004_03
  await call('u', 'PUT', `/api/trips/${tripId}`, { ...good, budget: '500' });
});

test('TC007/TC008/TC009 Itinerary + reorder', async () => {
  const r = await call('u', 'POST', `/api/trips/${tripId}/itinerary`, { activity_name: 'Visit Citadel', location: 'Erbil Citadel', day_number: 1, start_time: '09:00', end_time: '11:00' }); // TC007_01
  assert.strictEqual(r.status, 201); assert.ok(r.body.geocoded); itemId = r.body.item_id;
  assert.strictEqual((await call('u', 'POST', `/api/trips/${tripId}/itinerary`, { activity_name: '', day_number: 1 })).body.error, 'ACTIVITY_REQUIRED'); // TC007_02
  assert.strictEqual((await call('u', 'POST', `/api/trips/${tripId}/itinerary`, { activity_name: 'X' })).body.error, 'DAY_REQUIRED'); // TC007_03
  await call('u', 'POST', `/api/trips/${tripId}/itinerary`, { activity_name: 'Qaysari Bazaar', location: 'Qaysari Bazaar', day_number: 1, start_time: '14:00' });
  const u = await call('u', 'PUT', `/api/itinerary/${itemId}`, { activity_name: 'Visit Museum', location: 'Erbil Citadel', day_number: 1, start_time: '10:00', end_time: '11:00' }); // TC008_01
  assert.ok(u.body.items.some(i => i.activity_name === 'Visit Museum'));
  assert.strictEqual((await call('u', 'PUT', `/api/itinerary/${itemId}`, { activity_name: '', day_number: 1 })).body.error, 'ACTIVITY_REQUIRED'); // TC008_02
  const m = await call('u', 'POST', `/api/itinerary/${itemId}/move`, { direction: 'down' });
  assert.strictEqual(m.body.items[1].item_id, itemId);
  const map = await call('u', 'GET', `/api/trips/${tripId}/map`); // TC006_01 (markers in order)
  assert.strictEqual(map.body.markers.length, 2);
});

test('TC015 AI rules', async () => {
  // TC015_02: 3-hour gap on day 1 (Qaysari 14:00 ... after Visit Museum 10-11 order by time)
  const r = await call('u', 'POST', `/api/trips/${tripId}/recommendations`);
  assert.ok(r.body.suggestions.some(s => s.type === 'scheduling'));
  assert.ok(r.body.suggestions.some(s => s.type === 'activity')); // TC015_03 remaining > 20%
});

test('TC010/TC011/TC012 Expenses, budget and alert', async () => {
  const add = b => call('u', 'POST', `/api/trips/${tripId}/expenses`, { category: 'food', expense_date: start, ...b });
  assert.strictEqual((await add({ amount: '0' })).body.error, 'AMOUNT_NOT_POSITIVE'); // TC010_02
  assert.strictEqual((await add({ amount: '-30', category: 'transport' })).body.error, 'AMOUNT_NOT_POSITIVE'); // TC010_03
  assert.strictEqual((await add({ amount: '25.00', category: '' })).body.error, 'CATEGORY_REQUIRED'); // TC010_04
  assert.strictEqual((await add({ amount: 'abc' })).body.error, 'NUMBER_INVALID');
  const ok = await add({ amount: '250' }); // TC010_01 (+ TC012_01 50%)
  assert.strictEqual(ok.body.alertSent, false); expenseId = ok.body.expense_id;
  assert.strictEqual(ok.body.summary.percent, 50);
  const e = await call('u', 'PUT', `/api/expenses/${expenseId}`, { amount: '480', category: 'accommodation', expense_date: start }); // TC011_01
  assert.strictEqual(e.body.summary.spent, 480);
  const ai = await call('u', 'POST', `/api/trips/${tripId}/recommendations`); // TC015_01 (>80%)
  assert.ok(ai.body.suggestions.some(s => s.type === 'cost_saving'));
  const over = await add({ amount: '50' }); // TC010_05 budget 500, current 480, new 50
  assert.strictEqual(over.body.alertSent, true); assert.strictEqual(over.body.summary.status, 'over');
  const n = await call('u', 'GET', '/api/notifications'); // TC014_04
  assert.ok(n.body.notifications.some(x => x.notification_type === 'budget_alert'));
  const read = await call('u', 'PUT', `/api/notifications/${n.body.notifications[0].notification_id}/read`); // TC014_03
  assert.strictEqual(read.body.unread, 0);
  assert.strictEqual((await call('u', 'PUT', `/api/expenses/${expenseId}`, { amount: '0', category: 'food', expense_date: start })).body.error, 'AMOUNT_NOT_POSITIVE'); // TC011_02
  assert.strictEqual((await call('u', 'DELETE', `/api/expenses/${expenseId}`)).status, 200); // TC011_03
});

test('TC013 Edit profile', async () => {
  assert.strictEqual((await call('u', 'PUT', '/api/profile', { full_name: 'Hanar R. Rostam', email: 'hanar2@email.com' })).status, 200); // TC013_01
  assert.strictEqual((await call('u', 'PUT', '/api/profile', { full_name: 'Hanar', email: 'a@b.c' })).body.error, 'EMAIL_IN_USE'); // TC013_02
  const pw = b => call('u', 'PUT', '/api/profile/password', b);
  assert.strictEqual((await pw({ current_password: 'wrong123', new_password: 'NewPass@123', confirm_password: 'NewPass@123' })).body.error, 'CURRENT_PASSWORD_WRONG'); // TC013_04
  assert.strictEqual((await pw({ current_password: 'Travel@2025', new_password: 'abc12', confirm_password: 'abc12' })).body.error, 'PASSWORD_TOO_SHORT'); // TC013_05
  assert.strictEqual((await pw({ current_password: 'Travel@2025', new_password: 'NewPass@123', confirm_password: 'Other@123' })).body.error, 'PASSWORD_MISMATCH'); // TC013_06
  assert.strictEqual((await pw({ current_password: 'Travel@2025', new_password: 'NewPass@123', confirm_password: 'NewPass@123' })).status, 200); // TC013_03
});

test('Date validation, chronological itinerary order, shorter trip, cron reminders', async () => {
  const good = { destination: 'Istanbul', start_date: start, end_date: addDays(start, 3), budget: '2000000' };
  const year = Number(start.slice(0, 4)) + 1;
  assert.strictEqual((await call('u', 'POST', '/api/trips', { ...good, start_date: `${year}-02-30`, end_date: `${year}-03-05` })).body.error, 'START_DATE_REQUIRED');
  const id = (await call('u', 'POST', '/api/trips', good)).body.trip.trip_id;
  const add = b => call('u', 'POST', `/api/trips/${id}/itinerary`, b);
  await add({ activity_name: 'Late', day_number: 1, start_time: '15:00' });
  await add({ activity_name: 'No time', day_number: 1 });
  let r = await add({ activity_name: 'Early', day_number: 1, start_time: '09:00' });
  const names = () => r.body.items.filter(i => i.day_number === 1).map(i => i.activity_name).join();
  assert.strictEqual(names(), 'Early,Late,No time');
  const early = r.body.item_id;
  r = await call('u', 'PUT', `/api/itinerary/${early}`, { activity_name: 'Early', day_number: 1, start_time: '16:00' });
  assert.strictEqual(names(), 'Late,Early,No time');
  r = await call('u', 'POST', `/api/itinerary/${early}/move`, { direction: 'up' });
  r = await call('u', 'PUT', `/api/itinerary/${early}`, { activity_name: 'Early', day_number: 1, start_time: '16:00', notes: 'x' });
  assert.strictEqual(names(), 'Early,Late,No time'); // the traveller's own order is kept when the time does not change
  await add({ activity_name: 'Last day', day_number: 4 });
  assert.strictEqual((await call('u', 'PUT', `/api/trips/${id}`, { ...good, end_date: addDays(start, 1) })).body.error, 'ITEMS_AFTER_END');
  assert.strictEqual((await call('u', 'PUT', `/api/trips/${id}`, { ...good, end_date: addDays(start, 5) })).status, 200);
});

test('AI engine: overlapping activities and day trips', async () => {
  const engine = require('../server/services/aiRecommendationEngine');
  const it = (n, a, b) => ({ day_number: 1, activity_name: n, start_time: a, end_time: b });
  const trip = { destination: 'Istanbul', origin_city: 'Erbil', start_date: start, end_date: start, budget: 100 };
  const types = items => engine.generate({ trip, items, expenses: [], lang: 'en' }).map(s => s.rule);
  assert.ok(!types([it('A', '09:00', '15:00'), it('B', '10:00', '11:00'), it('C', '15:30', '16:00')]).includes('R2'));
  assert.ok(types([it('A', '09:00', '10:00'), it('C', '13:00', '16:00')]).includes('R2'));
  const plan = engine.buildPlan({ trip, items: [], lang: 'en' });
  assert.strictEqual(plan.days.reduce((s, d) => s + d.cost, 0), plan.totals.standard); // day costs add up to the total
});

test('Reminders: daily cron covers the whole day, wrong key refused', async () => {
  process.env.CRON_SECRET = 'test-secret';
  const cron = h => fetch(base + '/api/cron/run', { headers: h });
  assert.strictEqual((await cron({ Authorization: 'Bearer wrong' })).status, 403);
  const { localDateTime } = require('../server/utils/time');
  const [day, time] = localDateTime(new Date(Date.now() + 10 * 3600e3)).split(' ');
  const id = (await call('u', 'POST', '/api/trips', { destination: 'Erbil', start_date: day, end_date: day, budget: '1000' })).body.trip.trip_id;
  await call('u', 'POST', `/api/trips/${id}/itinerary`, { activity_name: 'Tonight', day_number: 1, start_time: time.slice(0, 5) });
  const near = await (await fetch(base + '/api/cron/run?key=test-secret')).json();
  assert.strictEqual(near.result.activityReminders, 0);
  const daily = await (await cron({ Authorization: 'Bearer test-secret' })).json();
  assert.strictEqual(daily.result.activityReminders, 1);
  assert.strictEqual(daily.result.error, undefined);
});

test('TC016 Admin manage users + TC001_05 deactivated login + TC005 delete trip', async () => {
  const a = await call('a', 'POST', '/api/auth/login', { email: process.env.ADMIN_EMAIL || 'admin@travel.local', password: process.env.ADMIN_PASSWORD || 'Admin@12345' });
  assert.strictEqual(a.status, 200);
  const list = await call('a', 'GET', '/api/admin/users'); // TC016_01
  assert.ok(list.body.users.length >= 3);
  assert.strictEqual((await call('u', 'GET', '/api/admin/users')).status, 403);
  await call('a', 'PUT', `/api/admin/users/${userId}`, { is_active: false }); // TC016_02
  assert.strictEqual((await call('x', 'POST', '/api/auth/login', { email: 'hanar2@email.com', password: 'NewPass@123' })).body.error, 'ACCOUNT_DEACTIVATED'); // TC001_05
  await call('a', 'PUT', `/api/admin/users/${userId}`, { is_active: true }); // TC016_03
  assert.strictEqual((await call('x', 'POST', '/api/auth/login', { email: 'hanar2@email.com', password: 'NewPass@123' })).status, 200);
  assert.strictEqual((await call('x', 'DELETE', `/api/trips/${tripId}`)).status, 200); // TC005_01 cascade
  assert.strictEqual((await db.query('SELECT COUNT(*) c FROM expenses WHERE trip_id = ?', [tripId]))[0].c, 0);
  assert.strictEqual((await db.query('SELECT COUNT(*) c FROM itinerary_items WHERE trip_id = ?', [tripId]))[0].c, 0);
  assert.strictEqual((await call('a', 'DELETE', `/api/admin/users/${userId}`)).status, 200); // TC016_04
  assert.strictEqual((await call('x', 'GET', '/api/trips')).status, 401);
});
