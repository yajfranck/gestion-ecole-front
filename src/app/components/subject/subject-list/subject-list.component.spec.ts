import { flushSubjectsPage } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SubjectListComponent } from './subject-list.component';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('SubjectListComponent', () => {
  const url = `${environment.apiUrl}/establishments/school-1/subjects`;

  beforeEach(() => TestBed.configureTestingModule({
    imports: [SubjectListComponent],
    providers: [providePermissionFixture(['can_subject_create', 'can_subject_read', 'can_subject_update', 'can_subject_delete'], ['school', 'school-1', 'other-school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
  }));

  /** Le bouton d'ajout est sur la ligne de recherche, à droite de « Rechercher ». */
  const addButton = (fixture: ReturnType<typeof create>) => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
    .find(item => item.textContent?.trim() === 'Ajouter une matière') as HTMLButtonElement | undefined;
  function openCreate(fixture: ReturnType<typeof create>): void {
    const button = addButton(fixture);
    if (!button) throw new Error('Bouton « Ajouter une matière » introuvable');
    button.click();
    fixture.detectChanges();
  }

  function create() {
    const fixture = TestBed.createComponent(SubjectListComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.detectChanges();
    return fixture;
  }

  it('affiche les matières de l’établissement', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, [{ id: 's-1', establishmentId: 'school-1', code: 'MATH', name: 'Mathematics', enabled: true }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mathematics');
    http.verify();
  });

  it('lit une page de 20 matières et navigue vers la suivante', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    const first = http.expectOne(request => request.url === url);
    expect(first.request.params.get('page')).toBe('0');
    expect(first.request.params.get('size')).toBe('10');
    first.flush({ content: [{ id: 's-1', establishmentId: 'school-1', code: 'MATH', name: 'Mathematics', enabled: true }], page: 0, first: true, last: false, totalElements: 21, totalPages: 2 });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('21 matières');
    expect(root.textContent).toContain('Page 1 sur 2');
    [...root.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Suivant')!.click();
    const next = http.expectOne(request => request.url === url);
    expect(next.request.params.get('page')).toBe('1');
    next.flush({ content: [], page: 1, first: false, last: true, totalElements: 21, totalPages: 2 });
    // Page vide (matière archivée entre-temps) : retour à la précédente.
    flushSubjectsPage(http, url, []);
    http.verify();
  });

  it('recherche par nom ou code via le serveur au clic sur Rechercher, en gardant le champ affiché', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges(); await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#subject-search')!;
    input.value = 'math'; input.dispatchEvent(new Event('input'));
    http.expectNone(r => r.url === url);
    root.querySelector<HTMLButtonElement>('form[role="search"] button[type="submit"]')!.click();
    const request = http.expectOne(r => r.url === url);
    expect(request.request.params.get('search')).toBe('math');
    expect(request.request.params.get('page')).toBe('0');
    request.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
    fixture.detectChanges();
    expect(root.querySelector('#subject-search')).not.toBeNull();
    expect(root.textContent).toContain('Aucune matière ne correspond à cette recherche.');
    http.verify();
  });

  it('place « Ajouter une matière » sur la ligne de recherche, après « Rechercher »', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const row = root.querySelector('form[role="search"]')!.parentElement!;
    const add = addButton(fixture)!;
    expect(add.parentElement).toBe(row);
    expect(add.classList).toContain('sm:ml-auto');
    expect(root.querySelector('.section-header button')).toBeNull();
    expect(root.querySelector('app-form-modal > div > button')).toBeNull();
    expect(root.textContent).not.toContain('Ajouter ou modifier');
    http.verify();
  });

  it('rend le focus au bouton d’ajout à la fermeture de la fenêtre', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges();
    const add = addButton(fixture)!;
    add.focus();
    openCreate(fixture);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('dialog')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('dialog [aria-label="Fermer la fenêtre"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(add);
    http.verify();
  });

  it('masque le bouton d’ajout sans can_subject_create', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SubjectListComponent],
      providers: [providePermissionFixture(['can_subject_read'], ['school-1']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Ajouter une matière');
    http.verify();
  });

  it('indique l’absence de matière', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Aucune matière');
    http.verify();
  });

  it('ouvre la création en modale, avec champs obligatoires marqués et action principale', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, []);
    fixture.detectChanges();
    openCreate(fixture);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('dialog')).toBeTruthy();
    expect(root.querySelector<HTMLInputElement>('#subject-name')!.required).toBeTrue();
    expect(root.querySelector<HTMLInputElement>('#subject-code')!.required).toBeFalse();
    expect(root.querySelector('dialog button[type="submit"]')?.textContent?.trim()).toBe('Créer la matière');
    expect(root.querySelector('dialog [aria-label="Fermer la fenêtre"]')).toBeTruthy();
    http.verify();
  });

  it('distingue la modification : badge, Annuler secondaire et Enregistrer principal', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = create();
    flushSubjectsPage(http, url, [{ id: 's-1', establishmentId: 'school-1', code: 'MATH', name: 'Mathematics', enabled: true }]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('dialog')).toBeNull();

    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Modifier')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('dialog')).toBeTruthy();
    expect(root.querySelector('.form-mode')?.textContent).toContain('Modification');
    expect(root.querySelector('dialog .form-actions button.btn-secondary')?.textContent?.trim()).toBe('Annuler');
    expect(root.querySelector('dialog button[type="submit"]')?.textContent?.trim()).toBe('Enregistrer');
    expect((root.querySelector('#subject-name') as HTMLInputElement).value).toBe('Mathematics');
    http.verify();
  });

  for (const successful of [true, false]) {
    it(successful ? 'confirme la création par un toast et ferme la modale' : 'signale le refus dans le formulaire, sans notification en double, et conserve la saisie', async () => {
      const http = TestBed.inject(HttpTestingController);
      const fixture = create();
      flushSubjectsPage(http, url, []);
      fixture.detectChanges();
      openCreate(fixture);
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      for (const [selector, value] of [['#subject-name', 'Mathématiques'], ['#subject-code', 'MATH']]) {
        const input = root.querySelector<HTMLInputElement>(selector)!;
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await fixture.whenStable();
      root.querySelector('dialog form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      if (successful) {
        const request = http.expectOne(url);
        expect(request.request.body).toEqual({ subjects: [{ name: 'Mathématiques', code: 'MATH' }] });
        request.flush([{ id: 's-1', name: 'Mathématiques', code: 'MATH', enabled: true }]);
        flushSubjectsPage(http, url, []);
      } else {
        http.expectOne(request => request.method === 'POST' && request.url === url).flush({}, { status: 409, statusText: 'Conflict' });
      }
      fixture.detectChanges();
      await fixture.whenStable();
      const notifications = TestBed.inject(ToastService).notifications();
      expect(notifications.map((item) => item.type)).toEqual(successful ? ['success'] : []);
      expect(root.querySelectorAll('dialog [role="alert"]')).toHaveSize(successful ? 0 : 1);
      if (successful) expect(root.querySelector('dialog')).toBeNull();
      else expect(root.querySelector<HTMLInputElement>('#subject-name')!.value).toBe('Mathématiques');
      http.verify();
    });
  }
});
