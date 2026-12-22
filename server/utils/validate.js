// Input validation rules taken from the SRS use cases and STD (Appendix D, section 3).
class ValidationError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fullName(v) {
  const s = (v ?? '').toString().trim();
  if (!s) throw new ValidationError('NAME_REQUIRED', 'Full name is required.');
  if (s.length < 2) throw new ValidationError('NAME_TOO_SHORT', 'Name too short.');
  if (s.length > 100) throw new ValidationError('NAME_TOO_LONG', 'Name too long.');
  return s;
}

function email(v) {
  const s = (v ?? '').toString().trim().toLowerCase();
  if (!s) throw new ValidationError('EMAIL_REQUIRED', 'Email is required.');
  if (s.length > 150 || !EMAIL_RE.test(s)) throw new ValidationError('EMAIL_INVALID', 'Please enter a valid email address.');
  return s;
}

function password(v, code = 'PASSWORD') {
  const s = (v ?? '').toString();
  if (!s) throw new ValidationError(`${code}_REQUIRED`, 'Password is required.');
  if (s.length < 8) throw new ValidationError('PASSWORD_TOO_SHORT', 'Password must be at least 8 characters.');
  if (s.length > 200) throw new ValidationError('PASSWORD_TOO_LONG', 'Password is too long.');
  return s;
}

// Positive money amount (IQD). Accepts "1,500,000" style input.
const MAX_AMOUNT = 99999999.99; // DECIMAL(10,2) limit from the data dictionary
function money(v, kind) {
  // kind: 'AMOUNT' or 'BUDGET'
  const raw = (v ?? '').toString().trim().replace(/,/g, '');
  const label = kind === 'BUDGET' ? 'Budget' : 'Amount';
  if (raw === '') throw new ValidationError(`${kind}_REQUIRED`, `${label} is required.`);
  if (!/^-?\d+(\.\d+)?$/.test(raw)) throw new ValidationError('NUMBER_INVALID', 'Please enter a valid number.');
  const n = Number(raw);
  if (n < 0 && kind === 'BUDGET') throw new ValidationError('BUDGET_NOT_POSITIVE', 'Budget must be a positive number.');
  if (n <= 0) throw new ValidationError(`${kind}_NOT_POSITIVE`, kind === 'BUDGET' ? 'Budget must be greater than zero.' : 'Amount must be greater than zero.');
  if (n > MAX_AMOUNT) throw new ValidationError(`${kind}_TOO_LARGE`, `${label} is too large.`);
  return Math.round(n * 100) / 100;
}

function date(v, code, message) {
  const s = (v ?? '').toString().trim();
  const d = new Date(s + 'T00:00:00Z');
  // the last check rejects dates that do not exist, such as 2026-02-30
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(d) || d.toISOString().slice(0, 10) !== s) throw new ValidationError(code, message);
  return s;
}

function time(v) {
  const s = (v ?? '').toString().trim();
  if (!s) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(s)) throw new ValidationError('TIME_INVALID', 'Please enter a valid time.');
  return s.length === 5 ? s + ':00' : s;
}

function optionalText(v, max) {
  const s = (v ?? '').toString().trim();
  if (!s) return null;
  return s.slice(0, max);
}

function id(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError('NOT_FOUND', 'Not found.', 404);
  return n;
}

const CATEGORIES = ['accommodation', 'transport', 'food', 'entertainment', 'other'];
function category(v) {
  const s = (v ?? '').toString().trim().toLowerCase();
  if (!CATEGORIES.includes(s)) throw new ValidationError('CATEGORY_REQUIRED', 'Please select a category.');
  return s;
}

module.exports = { ValidationError, fullName, email, password, money, date, time, optionalText, id, category, CATEGORIES };
