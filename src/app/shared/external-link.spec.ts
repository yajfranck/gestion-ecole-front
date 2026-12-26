import { secureExternalUrl } from './external-link';

describe('secureExternalUrl', () => {
  it('accepte uniquement une adresse https complète', () => {
    expect(secureExternalUrl(' https://visio.exemple.test/salle ')).toBe('https://visio.exemple.test/salle');
    for (const value of ['http://exemple.test', 'javascript:alert(1)', 'data:text/html,x', 'visio.exemple.test', 'https://user:secret@exemple.test', '', null]) {
      expect(secureExternalUrl(value)).toBeNull();
    }
  });
});
