// The building of the day: one number for every player, from the calendar day.
import { LAST, randomTable } from '../sim/buildings/random.js';

const pad = (n) => String(n).padStart(2, '0');
/** '2026-12-30' from the local date of the given moment */
export function dayOf(date = new Date()) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
/** a whole number 1..LAST from the day's text: FNV-1a, the same text always the same number */
export function numberOf(day) {
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  return (h >>> 0) % LAST + 1;
}
let day = '', no = 0;
/** the number of today's building: a number that would not stand leads to the next one */
export function todayNo() { const now = dayOf(); if (now !== day) { day = now; no = randomTable(numberOf(now)).no; } return no; }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** '30 December' from '2026-12-30' */
export function dayText(day) { const [, m, d] = day.split('-'); return `${Number(d)} ${MONTHS[Number(m) - 1]}`; }
