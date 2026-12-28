const DAY = 86400000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Découpe une période inclusive en fenêtres contiguës acceptées par l'API, limitée à 366 jours par appel. */
export function dateWindows(from: string, to: string, maxDays = 366): { from: string; to: string }[] {
  const windows: { from: string; to: string }[] = [];
  const end = Date.parse(to);
  for (let start = Date.parse(from); start <= end; start += maxDays * DAY) {
    windows.push({ from: isoDay(start), to: isoDay(Math.min(start + (maxDays - 1) * DAY, end)) });
  }
  return windows;
}

/** Déborde l'année scolaire d'un an : une préinscription se règle avant la rentrée, un solde parfois après. */
export function paymentPeriod(year: { startsOn: string; endsOn: string }): { from: string; to: string } {
  const [startYear, startMonth] = year.startsOn.split('-').map(Number);
  const [endYear, endMonth] = year.endsOn.split('-').map(Number);
  return { from: isoDay(Date.UTC(startYear - 1, startMonth - 1, 1)), to: isoDay(Date.UTC(endYear + 1, endMonth, 0)) };
}

export function validDateRange(from: string, to: string): boolean {
  const start = Date.parse(from);
  const end = Date.parse(to);
  return /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) &&
    Number.isFinite(start) && Number.isFinite(end) && end >= start && (end - start) / 86400000 < 366;
}
export function localDateKey(date = new Date()): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function isPastOrPresentDate(value: string, today = localDateKey()): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= today;
}
