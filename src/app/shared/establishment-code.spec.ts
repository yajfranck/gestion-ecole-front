import { establishmentCode } from './establishment-code';

describe('establishmentCode', () => {
  it('concatène le nom en majuscules sans accent ni ponctuation', () => {
    expect(establishmentCode(' Collège Sacré-Cœur n° 2 ')).toBe('COLLEGESACRECOEURN2');
  });
  it('respecte la longueur acceptée par le serveur', () => expect(establishmentCode('a'.repeat(60))).toHaveSize(40));
});
