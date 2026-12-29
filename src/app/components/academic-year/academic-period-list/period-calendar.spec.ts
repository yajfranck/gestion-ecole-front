import { periodRows, yearMonths } from './period-calendar';

describe('period-calendar', () => {
  const period = (id: string, startsOn: string, endsOn: string) => ({ id, academicYearId: 'year', name: id, startsOn, endsOn });
  const rows = periodRows([period('T2', '2027-01-04', '2027-06-30'), period('T1', '2026-09-01', '2026-12-18')], '2026-09-01', '2027-06-30', '2026-12-29');

  it('range les périodes par date et montre l’interruption qui les sépare', () => {
    expect(rows.map(row => [row.period?.id ?? null, row.startsOn, row.endsOn, row.days, row.state])).toEqual([
      ['T1', '2026-09-01', '2026-12-18', 109, 'PAST'], [null, '2026-12-19', '2027-01-03', 16, 'CURRENT'], ['T2', '2027-01-04', '2027-06-30', 178, 'UPCOMING']]);
  });

  it('ignore un simple week-end entre deux périodes', () => {
    expect(periodRows([period('S1', '2026-09-01', '2027-01-29'), period('S2', '2027-02-01', '2027-06-30')], '2026-09-01', '2027-06-30', '2026-12-29').length).toBe(2);
  });

  it('dessine chaque mois de l’année à partir du lundi', () => {
    const months = yearMonths(rows, '2026-09-01', '2027-06-30');
    expect(months.length).toBe(10);
    expect([months[0].startsOn, months[0].offset, months[0].days.length]).toEqual(['2026-09-01', 1, 30]);
    expect(months[3].days.map(day => day.index)).toEqual([...Array(18).fill(0), ...Array(13).fill(-1)]);
  });
});
