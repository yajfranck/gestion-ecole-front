import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { pageInfoOf, type PageInfo } from '../../models/page/page.model';
import { PaginationComponent } from './pagination.component';

describe('PaginationComponent', () => {
  function create(page: PageInfo, size: number | null = null) {
    TestBed.configureTestingModule({ imports: [PaginationComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('noun', 'annonces');
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('size', size);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const asked = jasmine.createSpy('pageChange');
    fixture.componentInstance.pageChange.subscribe(asked);
    return {
      fixture, root, asked,
      button: (text: string) => [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!,
      range: () => root.querySelector('.pager-range')!.textContent!.replace(/\s+/g, ' ').trim(),
      numbers: () => [...root.querySelectorAll('.pager-numbers li')].map(item => item.textContent!.trim())
    };
  }

  it('demande la page voisine et bloque les extrémités', () => {
    const { button, asked, range, root } = create(pageInfoOf(0, 20, 41), 20);
    expect(button('Précédent').disabled).toBeTrue();
    button('Suivant').click();
    expect(asked).toHaveBeenCalledOnceWith(1);
    expect(range()).toBe('1–20 sur 41 annonces');
    expect(root.querySelector('.pager-compact')!.textContent).toContain('Page 1 sur 3');
  });

  it('ouvre directement une page et signale la page courante sans la redemander', () => {
    const { button, asked, root } = create(pageInfoOf(1, 20, 41), 20);
    expect([...root.querySelectorAll('[aria-current="page"]')].map(item => item.textContent!.trim())).toEqual(['2']);
    button('2').click();
    expect(asked).not.toHaveBeenCalled();
    button('3').click();
    expect(asked).toHaveBeenCalledOnceWith(2);
  });

  it('déduit la plage du contenu lorsque la taille de page n’est pas fournie', () => {
    expect(create({ ...pageInfoOf(1, 2, 5), content: [1, 2] }).range()).toBe('3–4 sur 5 annonces');
  });

  it('déduit la plage de la dernière page à partir du total', () => {
    expect(create({ ...pageInfoOf(2, 2, 5), content: [1] }).range()).toBe('5–5 sur 5 annonces');
  });

  it('garde sept emplacements quel que soit le nombre de pages', () => {
    const { fixture, numbers } = create(pageInfoOf(0, 10, 200), 10);
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '…', '20']);
    fixture.componentRef.setInput('page', pageInfoOf(9, 10, 200));
    fixture.detectChanges();
    expect(numbers()).toEqual(['1', '…', '9', '10', '11', '…', '20']);
    fixture.componentRef.setInput('page', pageInfoOf(19, 10, 200));
    fixture.detectChanges();
    expect(numbers()).toEqual(['1', '…', '16', '17', '18', '19', '20']);
  });

  it('se passe des numéros lorsque le total est inconnu', () => {
    const { button, asked, range, numbers } = create({ page: 1, first: false, last: false, totalElements: null, totalPages: null, content: Array(50).fill(0) }, 50);
    expect(range()).toBe('51–100 annonces');
    expect(numbers()).toEqual([]);
    button('Suivant').click();
    expect(asked).toHaveBeenCalledOnceWith(2);
  });

  it('bloque tous les boutons pendant un chargement', () => {
    const { fixture, root } = create(pageInfoOf(1, 20, 60), 20);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect([...root.querySelectorAll('button')].every(item => item.disabled)).toBeTrue();
  });

  it('disparaît lorsqu’une seule page suffit', () => {
    expect(create(pageInfoOf(0, 20, 12), 20).root.querySelector('nav')).toBeNull();
  });
});
