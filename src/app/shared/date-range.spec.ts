import { dateWindows, isPastOrPresentDate, paymentPeriod, validDateRange } from './date-range';

describe('isPastOrPresentDate', () => {
  it('accepte une date facultative, une date passée et le jour courant', () => {
    for (const value of ['', '2016-02-29', '2026-10-18']) expect(isPastOrPresentDate(value, '2026-10-18')).toBeTrue();
  });
  it('refuse les dates futures, inexistantes et les horodatages', () => {
    for (const value of ['2026-10-19', '2025-02-29', '2026-04-31', '18/10/2026', '2026-10-18T00:00:00Z']) expect(isPastOrPresentDate(value, '2026-10-18')).toBeFalse();
  });
});

describe('dateWindows', () => {
  it('couvre toute la période sans trou, recouvrement ni fenêtre trop longue', () => {
    const windows = dateWindows('2025-09-01', '2028-06-30');
    expect(windows[0].from).toBe('2025-09-01');
    expect(windows.at(-1)!.to).toBe('2028-06-30');
    for (const [index, window] of windows.entries()) {
      expect(validDateRange(window.from, window.to)).toBeTrue();
      if (index) expect(Date.parse(window.from) - Date.parse(windows[index - 1].to)).toBe(86400000);
    }
    expect(dateWindows('2026-01-01', '2026-01-01')).toEqual([{ from: '2026-01-01', to: '2026-01-01' }]);
  });

  it('déborde l’année scolaire d’un an de chaque côté', () => {
    expect(paymentPeriod({ startsOn: '2026-09-07', endsOn: '2027-02-15' })).toEqual({ from: '2025-09-01', to: '2028-02-29' });
  });
});
