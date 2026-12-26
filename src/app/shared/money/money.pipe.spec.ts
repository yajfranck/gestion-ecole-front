import { CurrencyLabelPipe, MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  const plain = (text: string) => text.replace(/\s/g, ' ');
  const money = new MoneyPipe();
  const label = new CurrencyLabelPipe();

  it('affiche FCFA pour les deux francs CFA, sans code ISO', () => {
    expect(plain(money.transform(50000, 'XAF'))).toBe('50 000 FCFA');
    expect(plain(money.transform(50000, 'XOF'))).toBe('50 000 FCFA');
    expect(plain(money.transform(0, 'XAF'))).toBe('0 FCFA');
  });

  it('conserve les décimales réellement présentes', () => {
    expect(plain(money.transform(1250.5, 'XAF'))).toBe('1 250,50 FCFA');
  });

  it('garde le symbole des autres devises et ne casse pas sur un code inconnu', () => {
    expect(plain(money.transform(10, 'EUR'))).toBe('10 €');
    expect(plain(money.transform(10, '??'))).toBe('10 ??');
  });

  it('affiche un tiret sans montant ou sans devise', () => {
    expect(money.transform(null, 'XAF')).toBe('—');
    expect(money.transform(10, null)).toBe('—');
  });

  it('distingue les deux francs CFA par leur nom complet', () => {
    expect(label.transform('XAF')).toBe('FCFA');
    expect(label.transform('XAF', 'name')).not.toBe(label.transform('XOF', 'name'));
  });
});
