import type { AcademicPeriod } from '../../../models/academic-period/academic-period.model';

const DAY = 86400000;
/** Une coupure plus courte, comme un week-end, n'est pas signalée. */
const MIN_BREAK_DAYS = 4;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export interface PeriodRow {
  readonly id: string;
  /** `null` : jours de l'année qu'aucune période ne couvre. */
  readonly period: AcademicPeriod | null;
  readonly startsOn: string;
  readonly endsOn: string;
  readonly days: number;
  readonly state: 'PAST' | 'CURRENT' | 'UPCOMING';
  /** Rang de la période, pour sa couleur ; -1 hors période. */
  readonly index: number;
}

/** Périodes par date, avec les interruptions qui les séparent. */
export function periodRows(periods: readonly AcademicPeriod[], startsOn: string, endsOn: string, today: string): PeriodRow[] {
  const rows: PeriodRow[] = [];
  const add = (period: AcademicPeriod | null, from: string, to: string, index: number) => rows.push({
    id: period?.id ?? `break-${from}`, period, startsOn: from, endsOn: to, index,
    days: (Date.parse(to) - Date.parse(from)) / DAY + 1, state: to < today ? 'PAST' : from > today ? 'UPCOMING' : 'CURRENT' });
  const addBreak = (from: number, to: number) => { if ((to - from) / DAY + 1 >= MIN_BREAK_DAYS) add(null, isoDay(from), isoDay(to), -1); };
  let next = Date.parse(startsOn);
  [...periods].sort((a, b) => a.startsOn.localeCompare(b.startsOn)).forEach((period, index) => {
    addBreak(next, Date.parse(period.startsOn) - DAY);
    add(period, period.startsOn, period.endsOn, index);
    next = Date.parse(period.endsOn) + DAY;
  });
  if (periods.length) addBreak(next, Date.parse(endsOn));
  return rows;
}

export interface CalendarDay { readonly date: string; readonly day: number; readonly index: number; readonly inYear: boolean }
/** `offset` : cases vides avant le 1er, la semaine commençant le lundi. */
export interface CalendarMonth { readonly startsOn: string; readonly offset: number; readonly days: readonly CalendarDay[] }

export function yearMonths(rows: readonly PeriodRow[], startsOn: string, endsOn: string): CalendarMonth[] {
  const months: CalendarMonth[] = [];
  if (!startsOn || !endsOn) return months;
  const periods = rows.filter(row => row.period);
  const [year, month] = startsOn.split('-').map(Number);
  for (let step = 0; ; step++) {
    const first = Date.UTC(year, month - 1 + step, 1);
    if (isoDay(first) > endsOn) return months;
    const count = new Date(Date.UTC(year, month + step, 0)).getUTCDate();
    months.push({ startsOn: isoDay(first), offset: (new Date(first).getUTCDay() + 6) % 7, days: Array.from({ length: count }, (_, day) => {
      const date = isoDay(first + day * DAY);
      return { date, day: day + 1, inYear: date >= startsOn && date <= endsOn, index: periods.find(row => row.startsOn <= date && row.endsOn >= date)?.index ?? -1 };
    }) });
  }
}
