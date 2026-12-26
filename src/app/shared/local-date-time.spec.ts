import { deviceTimeZoneHint, toInstant, toLocalInput } from './local-date-time';

describe('Dates-heures locales', () => {
  it('conserve l’heure locale saisie dans l’instant UTC envoyé', () => {
    const instant = toInstant('2027-01-15T14:30')!;
    expect(instant).toMatch(/Z$/);
    expect(new Date(instant).getHours()).toBe(14);
    expect(toLocalInput(instant)).toBe('2027-01-15T14:30');
  });

  it('nomme le fuseau de l’appareil', () => {
    expect(deviceTimeZoneHint()).toContain(Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' '));
  });

  it('refuse une saisie incomplète et tolère une valeur absente', () => {
    expect(toInstant('')).toBeNull();
    expect(toInstant('2027-01-15')).toBeNull();
    expect(toLocalInput(null)).toBe('');
  });
});
