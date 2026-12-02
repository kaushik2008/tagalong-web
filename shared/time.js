// TagAlong is Berkeley-only, so every date and time is entered and shown in Pacific time,
// whatever the browser or server timezone is.
export const TZ = 'America/Los_Angeles';

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function parts(date) {
  const p = {};
  for (const { type, value } of partsFmt.formatToParts(date)) p[type] = value;
  return p;
}

/** 'YYYY-MM-DD' of an instant, in Pacific time. */
export function pacificDate(date = new Date()) {
  const p = parts(new Date(date));
  return `${p.year}-${p.month}-${p.day}`;
}

/** 'HH:MM' (24h) of an instant, in Pacific time. */
export function pacificTime(date = new Date()) {
  const p = parts(new Date(date));
  return `${p.hour}:${p.minute}`;
}

function offsetMs(utcMs) {
  const p = parts(new Date(utcMs));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** Pacific wall-clock date + time -> the UTC instant. Returns an invalid Date on bad input. */
export function zonedToUtc(dateStr, timeStr) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  const t = /^(\d{2}):(\d{2})$/.exec(timeStr || '');
  if (!d || !t) return new Date(NaN);
  const local = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  const guess = local - offsetMs(local);
  return new Date(local - offsetMs(guess));
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Display order for the repeat picker: Monday first.
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
