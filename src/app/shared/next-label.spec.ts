import { Label, nextLabel } from './next-label';

const label = (code: string, name: string): Label => ({ code, name });
const next = (code: string, name: string, level: Label | null = null): Label => nextLabel(label(code, name), [label(code, name)], level);

describe('nextLabel', () => {
  it('continue une suite de numéros ou de lettres', () => {
    expect(next('1', 'Sixième 1')).toEqual(label('2', 'Sixième 2'));
    expect(next('A', 'Sixième A')).toEqual(label('B', 'Sixième B'));
    expect(next('6A', '6e A')).toEqual(label('6B', '6e B'));
    expect(next('S09', 'Salle 9')).toEqual(label('S10', 'Salle 10'));
    expect(next('SIXA', 'Sixième A')).toEqual(label('SIXB', 'Sixième B'));
    expect(next('6E', 'Sixième E')).toEqual(label('6F', 'Sixième F'));
  });

  it('se contente du code ou du nom quand l’autre est vide', () => {
    expect(next('A', '')).toEqual(label('B', ''));
    expect(next('', 'Sixième A')).toEqual(label('', 'Sixième B'));
    expect(next('', '')).toEqual(label('', ''));
  });

  it('recopie la ligne quand la suite est ambiguë', () => {
    for (const [code, name] of [['6', 'Sixième'], ['6E', '6e'], ['Z', 'Sixième Z'], ['HUGO', 'Salle Victor Hugo']]) {
      expect(next(code, name)).toEqual(label(code, name));
    }
  });

  it('ne prend pas le nom de la classe pour un rang', () => {
    const level = label('TD', 'Terminale D');
    expect(next('TD', 'Terminale D', level)).toEqual(label('TD', 'Terminale D'));
    expect(next('TD1', 'Terminale D 1', level)).toEqual(label('TD2', 'Terminale D 2'));
  });

  it('saute les valeurs déjà présentes', () => {
    const rows = [label('B', 'Sixième B'), label('C', 'Sixième C'), label('A', 'Sixième A')];
    expect(nextLabel(rows[2], rows)).toEqual(label('D', 'Sixième D'));
    const levels = [label('6D', '6D'), label('6E', '6E')];
    expect(nextLabel(levels[1], levels)).toEqual(label('6F', '6F'));
  });
});
