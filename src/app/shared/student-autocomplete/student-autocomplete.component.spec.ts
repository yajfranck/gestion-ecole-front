import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Student } from '../../models/student/student.model';
import { StudentAutocompleteComponent } from './student-autocomplete.component';

describe('StudentAutocompleteComponent', () => {
  const student = (id: string, changes = {}) => ({ id, establishmentId: 'school', studentNumber: `STU-${id}`, firstName: 'Ada', lastName: 'Lovelace', enabled: true, ...changes }) as Student;
  // debounceTime lit aussi l'heure courante : elle doit avancer avec l'horloge simulée.
  beforeEach(() => jasmine.clock().install().mockDate());
  afterEach(() => jasmine.clock().uninstall());

  function create() {
    TestBed.configureTestingModule({ imports: [StudentAutocompleteComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(StudentAutocompleteComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.detectChanges();
    const field = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const type = (value: string) => { field.value = value; field.dispatchEvent(new Event('input')); jasmine.clock().tick(300); fixture.detectChanges(); };
    return { fixture, field, type, http: TestBed.inject(HttpTestingController) };
  }
  const search = (http: HttpTestingController, value: string) => http.expectOne(request => request.url.endsWith('/establishments/school/students') && request.params.get('search') === value);
  const page = (content: Student[]) => ({ content, page: 0, size: 10, totalElements: content.length, totalPages: 1 });

  it('attend deux caractères, puis propose les seuls élèves actifs de l’école', () => {
    const { fixture, type, http } = create();
    type('a');
    http.expectNone(() => true);
    type('ad');
    search(http, 'ad').flush(page([student('1'), student('2', { enabled: false }), student('3', { establishmentId: 'other' })]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role="option"]').length).toBe(1);
    http.verify();
  });

  it('choisit au clavier et signale l’abandon du choix', () => {
    const { fixture, field, type, http } = create();
    const picked: string[] = []; let cleared = 0;
    fixture.componentInstance.selected.subscribe(item => picked.push(item.id));
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    type('ada');
    search(http, 'ada').flush(page([student('1'), student('2')]));
    fixture.detectChanges();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    field.dispatchEvent(enter);
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBeTrue();
    expect(picked).toEqual(['2']);
    expect(field.value).toContain('STU-2');
    type('b');
    expect(cleared).toBe(1);
    http.verify();
  });

  it('abandonne une recherche dépassée et affiche une erreur', () => {
    const { fixture, type, http } = create();
    type('ad');
    const stale = search(http, 'ad');
    type('ada');
    expect(stale.cancelled).toBeTrue();
    search(http, 'ada').flush(null, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Accès refusé');
  });

  it('affiche l’élève initial sans rechercher, puis signale une saisie modifiée', () => {
    const { fixture, field, type, http } = create();
    const cleared = jasmine.createSpy('cleared');
    fixture.componentInstance.cleared.subscribe(cleared);
    fixture.componentRef.setInput('initialStudent', student('1'));
    fixture.detectChanges();
    expect(field.value).toBe('Ada Lovelace · STU-1');
    http.expectNone(() => true);
    type('Ad');
    expect(cleared).toHaveBeenCalledTimes(1);
    search(http, 'Ad').flush(page([]));
  });
});
