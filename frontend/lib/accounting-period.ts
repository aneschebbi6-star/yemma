export const periods = {
  day: 'Jour', last7: '7 derniers jours', week: 'Semaine', half: 'Demi-mois',
  month: 'Mois', quarter: 'Trimestre', semester: 'Semestre', year: 'Année', custom: 'Personnalisée',
};
export type Period = keyof typeof periods;
export type Range = { start: string; end: string };

const dayMs = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const shift = (day: string, days: number) => iso(new Date(Date.parse(day) + days * dayMs));
const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= '0002-01-01' && Number.isFinite(Date.parse(day)) && iso(new Date(day)) === day;

export function rangeError({ start, end }: Range) {
  if (!validDay(start) || !validDay(end)) return 'Renseignez les deux dates de la période.';
  if (start > end) return 'La date de fin doit suivre la date de début ou être identique.';
  if (Date.parse(end) - Date.parse(start) > 366 * dayMs) return 'Sélectionnez au maximum 367 jours.';
  return '';
}

export function bounds(day: string, period: Period, throughToday = false): Range {
  if (!validDay(day)) return { start: '', end: '' };
  const date = new Date(day);
  const month = date.getUTCMonth();
  const monthDay = (m: number, d: number) => iso(new Date(Date.UTC(date.getUTCFullYear(), m, d)));
  if (period === 'day') return { start: day, end: day };
  if (period === 'last7') return { start: shift(day, -6), end: day };
  if (period === 'week') {
    const start = shift(day, -((date.getUTCDay() + 6) % 7));
    return { start, end: throughToday ? day : shift(start, 6) };
  }
  if (period === 'half') return date.getUTCDate() <= 15
    ? { start: monthDay(month, 1), end: monthDay(month, 15) }
    : { start: monthDay(month, 16), end: monthDay(month + 1, 0) };
  const size = period === 'year' ? 12 : period === 'semester' ? 6 : period === 'quarter' ? 3 : 1;
  const first = Math.floor(month / size) * size;
  return { start: monthDay(first, 1), end: throughToday ? day : monthDay(first + size, 0) };
}

export function previousRange(range: Range, period: Period): Range {
  const end = shift(range.start, -1);
  if (period !== 'custom') return bounds(end, period);
  return { start: shift(end, -(Date.parse(range.end) - Date.parse(range.start)) / dayMs), end };
}

export type Flow = { day: string; receipts: string; expenses: string; result: string };

// A grouped report omits inactive days. Keep the gap on the time axis.
export function timeline(range: Range, rows: Flow[]) {
  const byDay = new Map(rows.map(row => [row.day, row]));
  const length = 1 + (Date.parse(range.end) - Date.parse(range.start)) / dayMs;
  return Array.from({ length }, (_, i) => {
    const day = shift(range.start, i);
    return { day, row: byDay.get(day) };
  });
}

// Only group the complete daily series, never a paginated transaction list.
// Keep signed millimes exact, including supplier credits and refunds.
function sumMillimes(rows: Flow[], key: 'receipts' | 'expenses' | 'result') {
  const sum = rows.reduce((total, row) => {
    const [whole, fraction = ''] = row[key].split('.');
    return total + BigInt(whole + fraction.padEnd(3, '0'));
  }, BigInt(0));
  const digits = sum.toString().replace('-', '').padStart(4, '0');
  return (sum < 0 ? '-' : '') + digits.slice(0, -3) + '.' + digits.slice(-3);
}

export function groupedTimeline(days: ReturnType<typeof timeline>, step: 'day' | 'week' | 'month') {
  const groups: { day: string; end: string; rows: Flow[]; key: string }[] = [];
  for (const { day, row } of days) {
    const key = step === 'month' ? day.slice(0, 7) : step === 'week' ? bounds(day, 'week').start : day;
    let group = groups.at(-1);
    if (!group || key !== group.key) {
      group = { day, end: day, rows: [], key };
      groups.push(group);
    }
    group.end = day;
    if (row) group.rows.push(row);
  }
  return groups.map(({ day, end, rows }) => ({
    day, end,
    row: rows.length <= 1 ? rows[0] : {
      day, receipts: sumMillimes(rows, 'receipts'), expenses: sumMillimes(rows, 'expenses'), result: sumMillimes(rows, 'result'),
    },
  }));
}
