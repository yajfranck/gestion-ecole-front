import { randomId } from './random-id';

describe('randomId', () => {
  it('produit un UUID v4 différent à chaque appel, même sans randomUUID', () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(randomId()).toMatch(uuid);
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(randomId()).toMatch(uuid);
      expect(randomId()).not.toBe(randomId());
    } finally { delete (crypto as { randomUUID?: unknown }).randomUUID; }
    expect(typeof crypto.randomUUID).toBe('function');
  });
});
