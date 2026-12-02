import { DAY_NAMES, TZ, WEEK_ORDER, pacificDate, pacificTime } from '../../../shared/time.js';

const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' });
const dateFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });

const dayNumber = (dateStr) => Date.parse(`${dateStr}T00:00:00Z`) / 86400000;

/** "Tonight · 8:00 PM", "Tomorrow · 7:00 AM", "Sat · 10:00 AM", "Mon, Nov 24 · 7:00 AM" */
export function whenLabel(iso) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const diff = dayNumber(pacificDate(at)) - dayNumber(pacificDate());
  let day;
  if (diff === 0) day = Number(pacificTime(at).slice(0, 2)) >= 17 ? 'Tonight' : 'Today';
  else if (diff === 1) day = 'Tomorrow';
  else if (diff > 1 && diff < 7) day = weekdayFmt.format(at);
  else day = dateFmt.format(at);
  return `${day} · ${timeFmt.format(at)}`;
}

const money = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Card style: "Free", "~$12", or "" when the host gave no estimate. */
export function costLabel(cost) {
  if (cost === null || cost === undefined) return '';
  return Number(cost) === 0 ? 'Free' : `~$${money(Number(cost))}`;
}

export function costLong(cost) {
  if (cost === null || cost === undefined) return '';
  return Number(cost) === 0 ? 'Free' : `About $${money(Number(cost))} per person`;
}

/** Text field value -> { value } (null = not given, 0 = free) or { error }. */
export function parseCost(text) {
  const raw = String(text || '').trim();
  if (!raw) return { value: null };
  if (/^free$/i.test(raw)) return { value: 0 };
  const n = Number(raw.replace(/^\$/, ''));
  if (!Number.isFinite(n) || n < 0 || n > 999.99) return { error: 'Cost must be "Free" or between $0.01 and $999.99' };
  return { value: Math.round(n * 100) / 100 };
}

export function costInput(cost) {
  if (cost === null || cost === undefined) return '';
  return Number(cost) === 0 ? 'Free' : `$${Number(cost).toFixed(2)}`;
}

export function spotsLeft(outing) {
  return Math.max(0, outing.expected_size - outing.going_count);
}

export function spotsLabel(outing) {
  if (outing.status === 'cancelled') return 'Cancelled';
  if (!outing.hard_limit) return 'No limit';
  const left = spotsLeft(outing);
  if (left === 0) return 'Full';
  return `${left} ${left === 1 ? 'spot' : 'spots'} left`;
}

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

/** "Maya Rodriguez" -> "Maya R." */
export function shortName(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] || '';
  const last = words[words.length - 1];
  return `${words[0]} ${last[0].toUpperCase()}.`;
}

export function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** Group badge: "Unit 2, Floor 4" -> U2, "CS 61A study crew" -> 61, "Foothill Building B" -> FB */
export function groupInitials(name) {
  const text = String(name || '').trim();
  const digits = /\d+/.exec(text)?.[0];
  if (digits && digits.length >= 2) return digits.slice(0, 2);
  if (digits) return `${text[0]}${digits}`.toUpperCase();
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return text.slice(0, 2).toUpperCase() || '?';
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function goingLabel(outing) {
  const others = Math.max(0, (outing.going_count || 1) - 1);
  // "Host + N going"; with nobody else yet, say so instead of "+ 0 going".
  if (others === 0) return `Just ${firstName(outing.host_name)} so far`;
  return `${firstName(outing.host_name)} + ${others} going`;
}

const listWords = (items) => {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};

const ordered = (days) => WEEK_ORDER.filter((d) => (days || []).includes(d));

/** [1,3,5] -> "M/W/F" */
export const repeatShort = (days) => ordered(days).map((d) => (d === 4 ? 'Th' : d === 0 ? 'Su' : DAY_NAMES[d][0])).join('/');
/** [1,3,5] -> "Mon, Wed and Fri" */
export const repeatWords = (days) => listWords(ordered(days).map((d) => DAY_NAMES[d]));
/** [1,3,5] -> "Mon, Wed, Fri" */
export const repeatList = (days) => ordered(days).map((d) => DAY_NAMES[d]).join(', ');

export function visibilityLabel(outing) {
  if (outing.is_public) return 'Visible to everyone at Berkeley';
  const parts = [];
  if (outing.share_with_friends) parts.push('Friends');
  for (const g of outing.groups || []) parts.push(g.name);
  return parts.length ? `Visible to ${listWords(parts)}` : 'Visible to a private group';
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
