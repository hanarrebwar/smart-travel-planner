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
