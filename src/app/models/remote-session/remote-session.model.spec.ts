import { remoteSessionPeriod } from './remote-session.model';

describe('remoteSessionPeriod', () => {
  it('sépare aujourd’hui et hier, y compris au changement d’année', () => {
    const today = new Date(2027, 0, 1, 0, 30);
    expect(remoteSessionPeriod(false, today)).toEqual({ from: '2027-01-01' });
    expect(remoteSessionPeriod(true, today)).toEqual({ to: '2026-12-31' });
  });
});
