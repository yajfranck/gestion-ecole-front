import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { Page } from '../../models/page/page.model';
import { ServerPages, serverPages } from './server-pages';

describe('serverPages', () => {
  const scope = signal<string | null>('a');
  const filters = signal<{ search: string; type: string }>({ search: '', type: '' });
  let calls: { search: string; type: string; page: number; answer: Subject<Page<number>> }[];
  let pages: ServerPages<Page<number>>;

  const result = (content: number[], page = 0, totalPages = 1): Page<number> =>
    ({ content, page, first: page === 0, last: page >= totalPages - 1, totalElements: content.length, totalPages });
  const last = () => calls[calls.length - 1];

  beforeEach(() => {
    jasmine.clock().install();
    scope.set('a');
    filters.set({ search: '', type: '' });
    calls = [];
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    pages = TestBed.runInInjectionContext(() => serverPages({
      scope, filters,
      load: (query, page) => { const answer = new Subject<Page<number>>(); calls.push({ ...query, page, answer }); return answer; }
    }));
    TestBed.tick();
  });
  afterEach(() => jasmine.clock().uninstall());

  it('charge la première page puis celle demandée', () => {
    expect(pages.loading()).toBeTrue();
    last().answer.next(result([1, 2], 0, 2));
    expect(pages.rows()).toEqual([1, 2]);
    pages.go(1);
    expect(last().page).toBe(1);
  });

  it('attend la fin de la saisie mais applique tout de suite un autre filtre', () => {
    filters.set({ search: 'a', type: '' });
    TestBed.tick();
    filters.set({ search: 'ad', type: '' });
    TestBed.tick();
    expect(calls.length).toBe(1);
    jasmine.clock().tick(350);
    expect(calls.map(call => call.search)).toEqual(['', 'ad']);
    filters.set({ search: 'ad', type: 'x' });
    TestBed.tick();
    expect(last()).toEqual(jasmine.objectContaining({ search: 'ad', type: 'x', page: 0 }));
  });

  it('ignore une réponse dépassée', () => {
    const old = last().answer;
    filters.set({ search: '', type: 'x' });
    TestBed.tick();
    old.next(result([9]));
    expect(pages.page()).toBeNull();
    last().answer.next(result([1]));
    expect(pages.rows()).toEqual([1]);
  });

  it('recule lorsque la page affichée a disparu', () => {
    last().answer.next(result([1], 0, 3));
    pages.go(2);
    last().answer.next(result([], 2, 2));
    expect(last().page).toBe(1);
  });

  it('vide la liste quand le contexte change et ne charge rien sans contexte', () => {
    last().answer.next(result([1]));
    scope.set(null);
    TestBed.tick();
    expect(pages.page()).toBeNull();
    expect(pages.loading()).toBeFalse();
    expect(calls.length).toBe(1);
    pages.reload();
    expect(calls.length).toBe(1);
  });

  it('signale l’erreur puis permet de réessayer', () => {
    last().answer.error('panne');
    expect(pages.error()).toBe('panne');
    pages.reload();
    expect(pages.error()).toBeNull();
    last().answer.next(result([4]));
    expect(pages.rows()).toEqual([4]);
  });
});
