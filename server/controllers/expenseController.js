// ExpenseController: UC010 Add Expense, UC011 Edit/Delete Expense, UC012 View Budget Dashboard.
const expenseDAO = require('../dao/expenseDAO');
const tripDAO = require('../dao/tripDAO');
const { loadTrip } = require('./tripController');
const scheduler = require('../services/notificationScheduler');
const v = require('../utils/validate');

function readExpense(body) {
  return {
    amount: v.money(body.amount, 'AMOUNT'),
    category: v.category(body.category),
    description: v.optionalText(body.description, 255),
    expense_date: v.date(body.expense_date, 'EXPENSE_DATE_REQUIRED', 'Expense date is required.')
  };
}

// Budget summary used by the expense list and the budget dashboard
async function summary(trip) {
  const fresh = await tripDAO.findById(trip.trip_id);
  const spent = await expenseDAO.getTotalByTrip(trip.trip_id);
  const budget = Number(fresh.budget);
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  return {
    budget, spent, remaining: budget - spent,
    percent: Math.round(pct * 10) / 10,
    threshold: fresh.alert_threshold,
    status: pct > 100 ? 'over' : pct > 80 ? 'warning' : 'ok', // TC012_03: amber/red above 80%
    byCategory: await expenseDAO.totalsByCategory(trip.trip_id)
  };
}

async function loadExpense(req) {
  const e = await expenseDAO.findForUser(v.id(req.params.expenseId), req.user.user_id);
  if (!e) throw new v.ValidationError('EXPENSE_NOT_FOUND', 'Expense not found.', 404);
  return e;
}

exports.list = async (req, res) => {
  const trip = await loadTrip(req);
  res.json({ trip, expenses: await expenseDAO.listByTrip(trip.trip_id), summary: await summary(trip) });
};

exports.create = async (req, res) => {
  const trip = await loadTrip(req);
  const data = readExpense(req.body);
  const id = await expenseDAO.create({ ...data, trip_id: trip.trip_id, user_id: req.user.user_id });
  const alert = await scheduler.checkBudget(trip.trip_id); // UC010 step 8 <<extend>> Receive Budget Notifications
  res.status(201).json({ ok: true, expense_id: id, alertSent: !!alert?.sent, summary: await summary(trip) });
};

exports.update = async (req, res) => {
  const e = await loadExpense(req);
  await expenseDAO.update(e.expense_id, readExpense(req.body));
  const alert = await scheduler.checkBudget(e.trip_id);
  res.json({ ok: true, alertSent: !!alert?.sent, summary: await summary({ trip_id: e.trip_id }) });
};

exports.remove = async (req, res) => {
  const e = await loadExpense(req);
  await expenseDAO.remove(e.expense_id);
  await scheduler.checkBudget(e.trip_id);
  res.json({ ok: true, summary: await summary({ trip_id: e.trip_id }) });
};

exports.budget = async (req, res) => {
  const trip = await loadTrip(req);
  res.json({ trip, summary: await summary(trip) });
};
