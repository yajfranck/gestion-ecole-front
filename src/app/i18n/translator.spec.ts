import { Renderer2 } from '@angular/core';
import { translateRenderer } from './provide-language';
import { createTranslator } from './translator';

describe('Traduction de l’interface', () => {
  const translate = createTranslator({
    Frais: 'Fees', 'En retard': 'Late', 'Aucun paiement{0}.': 'No payment{0}.', 'sur cette période': 'in this period',
    '{0} élève{1} dans {2}': '{2}: {0} student{1}', '{0} classe{1}': '{0} class{1:es}', '{0} école{1} sélectionnée{2}': '{0} school{1} selected', 'Payer · {0}': 'Pay · {0}', 'Réessayez.': 'Try again.', 'Accès refusé.': 'Access denied.'
  });

  it('traduit un texte connu et garde les espaces qui l’entourent', () => {
    expect(translate(' Frais ')).toBe(' Fees ');
    expect(translate('En\n   retard')).toBe('Late');
  });
  it('replace les valeurs et traduit les libellés insérés', () => {
    expect(translate('3 élèves dans 6e A')).toBe('6e A: 3 students');
    expect(translate('Aucun paiement sur cette période.')).toBe('No payment in this period.');
    expect([translate('1 classe'), translate('2 classes'), translate('2 écoles sélectionnées')]).toEqual(['1 class', '2 classes', '2 schools selected']);
    expect(translate('Payer · Frais')).toBe('Pay · Fees');
  });
  it('traduit une suite de phrases seulement si toutes sont connues', () => {
    expect(translate('Accès refusé. Réessayez.')).toBe('Access denied. Try again.');
    expect(translate('Bonjour. Réessayez.')).toBe('Bonjour. Réessayez.');
  });
  it('laisse intacts les noms, les nombres et les codes', () => {
    for (const text of ['NGONO Ada', '25 000', 'constructor', '—', '']) expect(translate(text)).toBe(text);
  });

  it('traduit l’affichage sans toucher aux valeurs saisies', () => {
    const calls: unknown[][] = [];
    const record = (name: string) => (...values: unknown[]) => { calls.push([name, ...values.slice(name === 'createText' ? 0 : 1, name === 'createText' ? 1 : 3)]); };
    const renderer = { createText: record('createText'), setValue: record('setValue'), setAttribute: record('setAttribute'), setProperty: record('setProperty') } as unknown as Renderer2;
    translateRenderer(renderer, translate);
    renderer.createText('Frais');
    const message = document.createElement('p');
    message.translate = false;
    message.innerHTML = '<span>x</span>';
    renderer.setValue(message.firstChild!.firstChild, 'Frais');
    renderer.setAttribute({}, 'aria-label', 'Frais');
    renderer.setAttribute({}, 'name', 'Frais');
    renderer.setProperty({}, 'title', 'Frais');
    renderer.setProperty({}, 'value', 'Frais');
    expect(calls).toEqual([['createText', 'Fees'], ['setValue', 'Frais'], ['setAttribute', 'aria-label', 'Fees'], ['setAttribute', 'name', 'Frais'], ['setProperty', 'title', 'Fees'], ['setProperty', 'value', 'Frais']]);
  });
});
