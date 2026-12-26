import { signal } from '@angular/core';
import { paginate } from './paginate';

describe('paginate', () => {
  const numbers = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

  it('découpe la liste par dix', () => {
    const pages = paginate(signal(numbers(23)));
    expect(pages.rows()).toEqual(numbers(10));
    pages.go(2);
    expect(pages.rows()).toEqual([21, 22, 23]);
    expect(pages.info()).toEqual(jasmine.objectContaining({ page: 2, first: false, last: true, totalElements: 23, totalPages: 3 }));
  });

  it('garde la page quand la liste est relue et recule si elle a disparu', () => {
    const list = signal(numbers(21));
    const pages = paginate(list);
    pages.go(2);
    list.set(numbers(22));
    expect(pages.rows()).toEqual([21, 22]);
    list.set(numbers(20));
    expect(pages.info().page).toBe(1);
  });

  it('revient au début lorsque le filtre change', () => {
    const filter = signal('');
    const pages = paginate(signal(numbers(30)), filter);
    pages.go(2);
    filter.set('ada');
    expect(pages.info().page).toBe(0);
  });

  it('ouvre la page d’un élément donné', () => {
    const pages = paginate(signal(numbers(30)));
    pages.reveal(item => item === 15);
    expect(pages.info().page).toBe(1);
    pages.reveal(item => item === 99);
    expect(pages.info().page).toBe(1);
  });
});
