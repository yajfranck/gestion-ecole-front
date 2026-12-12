import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { StudentFormComponent } from '../student-form/student-form.component';
import { StudentListComponent } from './student-list.component';
import { flushStudentsPage } from '../../../testing/page-fixture';

describe('StudentListComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1/students`;
  const student = { id: 'st-1', establishmentId: 'school-1', studentNumber: 'STU-00000001', firstName: 'Adèle', lastName: 'Lovelace', enabled: true };
  beforeEach(() => TestBed.configureTestingModule({
    imports: [StudentListComponent], providers: [providePermissionFixture(['can_student_read', 'can_student_create', 'can_student_update', 'can_student_delete', 'can_guardian_read', 'can_guardian_link', 'can_guardian_unlink']),
      provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school-1' }), queryParamMap: convertToParamMap({}) } } }]
  }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  function configure(permissions: string[]): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StudentListComponent], providers: [providePermissionFixture(permissions),
        provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school-1' }), queryParamMap: convertToParamMap({}) } } }]
    });
  }

  function selectYear(): void {
    const context = TestBed.inject(WorkspaceContextService);
    context.current.set({ establishmentId: 'school-1', establishmentName: 'École', academicYearId: 'year-1', academicYearName: '2026-2027' });
  }

  function create(students = [student]) {
    const fixture = TestBed.createComponent(StudentListComponent); fixture.detectChanges();
    flushStudentsPage(TestBed.inject(HttpTestingController), base, students); fixture.detectChanges(); return fixture;
  }

  it('propose la consultation et la modification, sans création depuis cette page', () => {
    const root = create().nativeElement as HTMLElement;
    expect(root.textContent).toContain('Adèle Lovelace');
    expect(root.textContent).toContain('Voir le dossier');
    expect(root.textContent).toContain('Modifier');
    // Le formulaire n'est instancié qu'à l'ouverture de la fenêtre.
    expect(root.querySelector('app-student-form, app-form-modal')).toBeNull();
    expect(root.textContent).not.toContain('Ajouter un élève');
    expect(root.querySelector('a[href*="enrollments"]')).toBeNull();
  });

  it('affiche la classe de l’année en cours', () => {
    configure(['can_student_read', 'can_enrollment_read', 'can_school_class_read']);
    selectYear();
    const fixture = create();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.apiUrl}/establishments/school-1/classes?academicYearId=year-1`)
      .flush([{ id: 'class-1', establishmentId: 'school-1', code: 'CP', name: 'CP A', enabled: true, classroomCount: 1, totalCapacity: 30, enrolledStudentCount: 1 }]);
    http.expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-1/enrollments`)
      .flush([{ id: 'enr-1', establishmentId: 'school-1', studentId: 'st-1', academicYearId: 'year-1', schoolClassId: 'class-1', classroomId: 'room-1', advanceAccepted: false, paymentDecisionBy: null, createdAt: '2026-09-01', status: 'ACTIVE' }]);
    // La salle demanderait une requête par classe : elle n'est pas affichée dans cette liste.
    http.expectNone((request) => request.url.includes('/classrooms'));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('tbody tr')!.textContent).toContain('CP A');
    expect(fixture.nativeElement.textContent).toContain('Classe de l’année 2026-2027');
  });

  it('n’interroge ni les inscriptions ni les classes sans les droits de lecture', () => {
    configure(['can_student_read']);
    selectYear();
    const fixture = create();
    const http = TestBed.inject(HttpTestingController);
    http.expectNone((request) => request.url.includes('/enrollments') || request.url.includes('/classes'));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('tbody tr')!.textContent).toContain('—');
  });

  it('modifie le dossier d’un élève et remplace la ligne par la réponse du serveur', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelectorAll<HTMLButtonElement>('tbody button[aria-haspopup="dialog"]')[1].click();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const form = fixture.debugElement.query(By.directive(StudentFormComponent));
    expect(form).not.toBeNull();
    expect(root.querySelector('dialog')!.textContent).toContain('Modification du dossier STU-00000001');
    const formComponent = form.componentInstance as StudentFormComponent & { lastName: string; save: () => void };
    formComponent.lastName = 'Lovelace-Byron';
    formComponent.save();

    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne(`${base}/st-1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ lastName: 'Lovelace-Byron' });
    request.flush({ ...student, lastName: 'Lovelace-Byron' });
    fixture.detectChanges();

    expect(component['editedStudent']()).toBeNull();
    expect(root.querySelector('tbody tr')!.textContent).toContain('Lovelace-Byron');
  });

  it('recherche par identité sans accents ou par numéro sans modifier les données sources', () => {
    const fixture = create(); const component = fixture.componentInstance;
    component['searchTerm'].set('adele'); fixture.detectChanges();
    expect(component['filteredStudents']()).toHaveSize(1);
    component['searchTerm'].set('STU-00000001'); expect(component['filteredStudents']()).toHaveSize(1);
    component['searchTerm'].set('inconnu'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun élève ne correspond');
    expect(component['students']()).toHaveSize(1);
  });

  it('affiche l’identité et les tuteurs en modale sans mutation possible', () => {
    const fixture = create(); const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click(); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/st-1`).flush(student);
    http.expectOne(`${base}/st-1/guardians`).flush([{ id: 'guardian', firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.org' }]); fixture.detectChanges();
    expect(root.querySelector('dialog')!.textContent).toContain('STU-00000001');
    expect(root.querySelector('dialog')!.textContent).toContain('grace@example.org');
    expect(root.querySelector('dialog form')).toBeNull();
    expect(root.querySelector('dialog')!.textContent).not.toContain('Lier un tuteur');
    expect(root.querySelector('dialog')!.textContent).not.toContain('Retirer');
    http.expectNone(request => request.method !== 'GET');
  });

  it('ouvre la fiche demandée dans l’URL', () => {
    const route = TestBed.inject(ActivatedRoute) as unknown as { snapshot: { queryParamMap: unknown } };
    route.snapshot.queryParamMap = convertToParamMap({ studentId: 'st-1' });
    const fixture = create();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/st-1`).flush(student); http.expectOne(`${base}/st-1/guardians`).flush([]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).not.toBeNull();
  });

  it('oriente les nouveaux dossiers vers l’encaissement lorsque le catalogue est vide', () => {
    const fixture = create([]);
    expect(fixture.nativeElement.textContent).toContain('Aucun élève enregistré');
    expect(fixture.nativeElement.textContent).toContain('Finances, onglet Encaissement');
  });
});
