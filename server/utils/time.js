// Date/time helpers that use the application time zone (default: Iraq, Asia/Baghdad),
// so results do not depend on the time zone of the hosting server or the database.
const TZ = () => process.env.APP_TIMEZONE || 'Asia/Baghdad';

function parts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

// 'YYYY-MM-DD' in the app time zone
function localDate(d = new Date()) { const p = parts(d); return `${p.year}-${p.month}-${p.day}`; }
// 'YYYY-MM-DD HH:MM:SS' in the app time zone
function localDateTime(d = new Date()) { const p = parts(d); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; }

// UTC offset of the app time zone in the form MySQL expects, e.g. '+03:00'
function utcOffset(d = new Date()) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: TZ(), timeZoneName: 'longOffset' }).formatToParts(d).find(p => p.type === 'timeZoneName').value;
  return name.replace('GMT', '') || '+00:00';
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}

module.exports = { localDate, localDateTime, utcOffset, addDays, daysBetween };
