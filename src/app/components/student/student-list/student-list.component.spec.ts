import { PictureService } from '../../../service/picture-service/picture.service';
import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { StudentFormComponent } from '../student-form/student-form.component';
import { StudentListComponent } from './student-list.component';
import { flushStudentsPage, pageOf } from '../../../testing/page-fixture';
import type { Student } from '../../../models/student/student.model';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('StudentListComponent', () => {
  const base = `${environment.apiUrl}/establishments/school-1/students`;
  const student = { id: 'st-1', establishmentId: 'school-1', studentNumber: 'STU-00000001', firstName: 'Adèle', lastName: 'Lovelace', enabled: true };
  beforeEach(() => TestBed.configureTestingModule({
    imports: [StudentListComponent], providers: [providePermissionFixture(['can_student_read', 'can_student_create', 'can_student_update', 'can_student_delete', 'can_guardian_read', 'can_guardian_link', 'can_guardian_unlink']),
      provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), { provide: PictureService, useValue: { getPicture: () => of(null) } }, provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school-1' }), queryParamMap: convertToParamMap({}) } } }]
  }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  function configure(permissions: string[]): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [StudentListComponent], providers: [providePermissionFixture(permissions),
        provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), { provide: PictureService, useValue: { getPicture: () => of(null) } }, provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ establishmentId: 'school-1' }), queryParamMap: convertToParamMap({}) } } }]
    });
  }

  function selectYear(): void {
    const context = TestBed.inject(WorkspaceContextService);
    context.current.set({ establishmentId: 'school-1', establishmentName: 'École', academicYearId: 'year-1', academicYearName: '2026-2027' });
  }

  function create(students: Student[] = [student]) {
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
    expect(root.textContent).not.toContain('Inscrire');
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
    expect(fixture.nativeElement.textContent).toContain('Classe (2026-2027)');
  });

  describe('rattachement à une salle', () => {
    const classes = [{ id: 'class-1', establishmentId: 'school-1', code: 'CP', name: 'CP A', enabled: true, classroomCount: 1, totalCapacity: 30, enrolledStudentCount: 1 }];
    const enrollment = { id: 'enr-1', establishmentId: 'school-1', studentId: 'st-1', academicYearId: 'year-1', schoolClassId: 'class-1', classroomId: null, advanceAccepted: false, paymentDecisionBy: null, createdAt: '2026-09-01', status: 'ACTIVE' };
    function mountWith(permissions: string[]) {
      configure(permissions);
      selectYear();
      const fixture = create();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(`${environment.apiUrl}/establishments/school-1/classes?academicYearId=year-1`).flush(classes);
      http.expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-1/enrollments`).flush([enrollment]);
      fixture.detectChanges();
      return { fixture, http };
    }

    it('coche des élèves et interroge les candidats de leur classe commune, présélectionnée', async () => {
      const { fixture, http } = mountWith(['can_student_read', 'can_enrollment_read', 'can_enrollment_update', 'can_school_class_read']);
      const root = fixture.nativeElement as HTMLElement;
      const button = [...root.querySelectorAll('button')].find(item => item.textContent?.includes('Rattacher à une salle'))!;
      expect(button.disabled).toBeTrue();

      const box = root.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!;
      box.checked = true; box.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(button.disabled).toBeFalse();
      button.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.componentInstance['assignmentClassId']()).toBe('class-1');
      const classUrl = `${environment.apiUrl}/establishments/school-1/school-years/year-1/classes/class-1`;
      http.expectOne(`${classUrl}/classrooms`).flush([]);
      const candidates = http.expectOne(request => request.url === `${classUrl}/classroom-assignment-candidates`);
      expect(candidates.request.params.getAll('studentId')).toEqual(['st-1']);
      candidates.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
    });

    it('n’affiche ni cases ni bouton sans can_enrollment_update', () => {
      const { fixture } = mountWith(['can_student_read', 'can_enrollment_read', 'can_school_class_read']);
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('tbody input[type="checkbox"]')).toBeNull();
      expect(root.textContent).not.toContain('Rattacher à une salle');
    });

    it('vide la sélection au changement d’année', () => {
      const { fixture } = mountWith(['can_student_read', 'can_enrollment_read', 'can_enrollment_update', 'can_school_class_read']);
      fixture.componentInstance['toggleSelection']('st-1', true);
      TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school-1', establishmentName: 'École', academicYearId: 'year-2', academicYearName: '2027-2028' });
      fixture.detectChanges();
      expect(fixture.componentInstance['selectedIds']().size).toBe(0);
      const http = TestBed.inject(HttpTestingController);
      http.expectOne(`${environment.apiUrl}/establishments/school-1/classes?academicYearId=year-2`).flush([]);
      http.expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-2/enrollments`).flush([]);
    });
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
    TestBed.inject(HttpTestingController).expectOne(`${base}/st-1`).flush(student);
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

  describe('filtres', () => {
    const http = () => TestBed.inject(HttpTestingController);
    const classes = [{ id: 'class-1', establishmentId: 'school-1', code: 'CP', name: 'CP A', enabled: true, classroomCount: 1, totalCapacity: 30, enrolledStudentCount: 2 }];
    const roster = [
      { id: 'st-1', studentNumber: 'STU-00000001', firstName: 'Adèle', lastName: 'Lovelace' },
      { id: 'st-2', studentNumber: 'STU-00000002', firstName: 'Alan', lastName: 'Turing' }
    ];
    function withPlacements(permissions = ['can_student_read', 'can_student_update', 'can_enrollment_read', 'can_school_class_read']) {
      configure(permissions);
      selectYear();
      const fixture = create();
      http().expectOne(`${environment.apiUrl}/establishments/school-1/classes?academicYearId=year-1`).flush(classes);
      http().expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-1/enrollments`).flush([]);
      fixture.detectChanges();
      return fixture;
    }
    const rosterUrl = `${environment.apiUrl}/establishments/school-1/school-years/year-1/classes/class-1/students/search`;
    const flushRoster = (content: object[]) => {
      const request = http().expectOne(request => request.url === rosterUrl);
      request.flush(pageOf(content));
      return request.request.params;
    };
    const filterByClass = (fixture: ReturnType<typeof create>) => {
      fixture.componentInstance['onClassFilter']('class-1');
      flushRoster(roster);
      fixture.detectChanges();
    };

    it('recherche le nom sur tout l’établissement via le serveur au clic sur Rechercher', async () => {
      const fixture = create();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      const input = root.querySelector<HTMLInputElement>('#student-search')!;
      input.value = 'Lovelace Adèle'; input.dispatchEvent(new Event('input'));
      // La saisie seule ne lance aucune requête.
      http().expectNone(request => request.url === base);

      root.querySelector<HTMLButtonElement>('form[role="search"] button[type="submit"]')!.click();
      const request = http().expectOne(request => request.url === base);
      expect(request.request.params.get('search')).toBe('Lovelace Adèle');
      expect(request.request.params.get('page')).toBe('0');
      request.flush({ content: [], page: 0, first: true, last: true, totalElements: 0, totalPages: 0 });
      fixture.detectChanges();
      // La barre de filtres reste en place pendant et après la recherche.
      expect(root.querySelector('#student-search')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Aucun élève ne correspond à ces filtres');
    });

    it('filtre par classe puis par nom côté serveur', () => {
      const fixture = withPlacements();
      const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#student-class-filter')!;
      expect(select.disabled).toBeFalse();
      expect([...select.options].map(option => option.textContent?.trim())).toEqual(['Toutes les classes', 'CP A']);
      filterByClass(fixture);
      expect(fixture.nativeElement.textContent).toContain('2 élèves en CP A');

      const component = fixture.componentInstance;
      component['searchDraft'].set('lovelace');
      http().expectNone(() => true);
      component['submitSearch']();
      const params = flushRoster([roster[0]]);
      expect(params.get('search')).toBe('lovelace');
      expect(params.get('page')).toBe('0');
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent.replace(/\s+/g, ' ')).toContain('1 élève en CP A pour « lovelace »');
    });

    it('efface les filtres et revient à la liste paginée de l’établissement', () => {
      const fixture = withPlacements();
      filterByClass(fixture);
      fixture.componentInstance['searchDraft'].set('turing');
      fixture.componentInstance['submitSearch']();
      flushRoster([roster[1]]);
      fixture.componentInstance['clearFilters']();
      expect(fixture.componentInstance['searchDraft']()).toBe('');
      const request = http().expectOne(request => request.url === base);
      expect(request.request.params.has('search')).toBeFalse();
      request.flush({ content: [student], page: 0, first: true, last: true, totalElements: 1, totalPages: 1 });
      expect(fixture.componentInstance['classFilter']()).toBe('');
    });

    it('relit le dossier complet avant de modifier un élève trouvé par classe', () => {
      const fixture = withPlacements();
      filterByClass(fixture);
      fixture.componentInstance['startEdit'](fixture.componentInstance['students']()[0], new Event('click'));
      http().expectOne(`${base}/st-1`).flush({ ...student, dateOfBirth: '2015-01-01' });
      expect(fixture.componentInstance['editedStudent']()?.dateOfBirth).toBe('2015-01-01');
    });

    it('désactive le filtre par classe sans droit de lecture des inscriptions', async () => {
      configure(['can_student_read', 'can_school_class_read']);
      selectYear();
      const fixture = create();
      await fixture.whenStable(); fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector<HTMLSelectElement>('#student-class-filter')!.disabled).toBeTrue();
      expect(root.textContent).toContain('Le filtre par classe demande la consultation des inscriptions et des classes.');
    });

    it('retire la classe filtrée au changement d’année et recharge la liste', () => {
      const fixture = withPlacements();
      filterByClass(fixture);
      TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school-1', establishmentName: 'École', academicYearId: 'year-2', academicYearName: '2027-2028' });
      fixture.detectChanges();
      expect(fixture.componentInstance['classFilter']()).toBe('');
      http().expectOne(`${environment.apiUrl}/establishments/school-1/classes?academicYearId=year-2`).flush([]);
      http().expectOne(`${environment.apiUrl}/establishments/school-1/school-years/year-2/enrollments`).flush([]);
      flushStudentsPage(http(), base, [student]);
    });
  });

  it('affiche le sexe dans la liste, ou un tiret s’il n’est pas renseigné', () => {
    const fixture = create([{ ...student, gender: 'FEMALE' }, { ...student, id: 'st-2', gender: null }]);
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].map(row => row.textContent!);
    expect(rows[0]).toContain('Féminin'); expect(rows[1]).toContain('—');
  });

  it('affiche l’identité et les tuteurs en modale sans mutation possible', () => {
    const fixture = create(); const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click(); fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${base}/st-1`).flush(student);
    http.expectOne(`${base}/st-1/status-history`).flush([{ id: 'h1', fromStatus: 'ACTIVE', toStatus: 'TRANSFERRED', reason: 'Déménagement', effectiveDate: '2026-10-01', destinationSchool: 'École du Sud', changedBy: 'chef@example.org', changedAt: '2026-10-02T08:00:00Z' }]);
    http.expectOne(`${base}/st-1/guardians`).flush([{ id: 'guardian', firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.org' }]); fixture.detectChanges();
    expect(root.querySelector('dialog')!.textContent).toContain('STU-00000001');
    expect(root.querySelector('dialog')!.textContent).toContain('grace@example.org');
    expect(root.querySelector('dialog')!.textContent).toContain('École de destination : École du Sud');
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
    http.expectOne(`${base}/st-1/status-history`).flush([]); http.expectOne(`${base}/st-1`).flush(student); http.expectOne(`${base}/st-1/guardians`).flush([]); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).not.toBeNull();
  });

  it('demande une année scolaire lorsque le catalogue est vide et qu’aucune n’est ouverte', () => {
    const fixture = create([]);
    expect(fixture.nativeElement.textContent).toContain('Aucun élève enregistré');
    expect(fixture.nativeElement.textContent).toContain('Ouvrez une année scolaire');
    expect(fixture.nativeElement.textContent).not.toContain('Inscrire un élève');
  });

  it('oriente les nouveaux dossiers vers le parcours d’inscription de l’année ouverte', () => {
    configure(['can_student_read', 'can_school_class_read', 'can_enrollment_create']);
    selectYear();
    const fixture = create([]);
    TestBed.inject(HttpTestingController).match((request) => request.url.includes('/classes')).forEach((request) => request.flush([]));
    fixture.detectChanges();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].filter(item => ['Inscrire un élève', 'Commencer une inscription'].includes(item.textContent?.trim() ?? ''));
    expect(buttons.length).toBe(2);
    buttons[0].click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-enrollment-dialog')).not.toBeNull();
    TestBed.inject(HttpTestingController).match(() => true).filter(request => !request.cancelled).forEach(request => request.flush(request.request.url.endsWith('/students') ? pageOf([]) : []));
  });

  it('ne propose pas l’inscription sans la permission de créer une inscription', () => {
    configure(['can_student_read', 'can_school_class_read']);
    selectYear();
    const fixture = create([]);
    TestBed.inject(HttpTestingController).match((request) => request.url.includes('/classes')).forEach((request) => request.flush([]));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Inscrire un élève');
  });

  it('archive un dossier après confirmation et explique une inscription active', () => {
    const fixture = create();
    const http = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.callFake((_message, accept) => accept());
    fixture.componentInstance['archive'](student);
    fixture.componentInstance['archive'](student);
    http.expectOne(request => request.method === 'DELETE' && request.url === `${base}/st-1`).flush({ code: 'STUDENT_ACTIVE_ENROLLMENT' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('inscription active dans une année scolaire non terminée');
    fixture.componentInstance['archive'](student);
    http.expectOne(request => request.method === 'DELETE').flush(null);
    flushStudentsPage(http, base, []);
  });

  describe('statut du dossier', () => {
    const http = () => TestBed.inject(HttpTestingController);
    const listed = { ...student, status: 'TRANSFERRED' as const };
    beforeEach(() => configure(['can_student_read', 'can_student_update', 'can_student_delete', 'can_student_status_update']));

    it('affiche le statut et filtre côté serveur, archivés compris', () => {
      const fixture = create([listed]);
      expect((fixture.nativeElement as HTMLElement).querySelector('app-student-status-badge')!.textContent).toContain('Transféré');
      fixture.componentInstance['onStatusFilter']('ARCHIVED');
      const request = http().expectOne(r => r.url === base);
      expect(request.request.params.get('status')).toBe('ARCHIVED');
      request.flush(pageOf([{ ...student, enabled: false, status: 'ARCHIVED' }]));
      fixture.detectChanges();
      const row = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')!;
      expect(row.textContent).toContain('Archivé');
      expect(row.textContent).toContain('Changer le statut');
      expect(row.textContent).not.toContain('Modifier');
      expect(row.textContent).not.toContain('Archiver le dossier');
      fixture.componentInstance['clearFilters']();
      expect(http().expectOne(r => r.url === base).request.params.has('status')).toBeFalse();
    });

    it('ouvre le changement de statut puis relit la page après la réponse', () => {
      const fixture = create([listed]);
      fixture.componentInstance['startStatusChange'](listed, new Event('click'));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-student-status-form')).not.toBeNull();
      fixture.componentInstance['onStatusChanged']({ ...listed, status: 'PRE_REGISTERED' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-student-status-form')).toBeNull();
      flushStudentsPage(http(), base, [listed]);
    });

    it('relit un dossier sans statut avant de proposer un changement', () => {
      const fixture = create();
      fixture.componentInstance['startStatusChange'](student, new Event('click'));
      expect(fixture.componentInstance['statusStudent']()).toBeNull();
      http().expectOne(`${base}/st-1`).flush(listed);
      expect(fixture.componentInstance['statusStudent']()?.status).toBe('TRANSFERRED');
    });
  });

  it('ne propose pas de changer le statut sans la permission', () => {
    expect((create().nativeElement as HTMLElement).textContent).not.toContain('Changer le statut');
  });

  it('relit la fiche avant modification, même depuis la liste paginée', () => {
    const fixture = create();
    fixture.componentInstance['startEdit'](student, new Event('click'));
    expect(fixture.componentInstance['editedStudent']()).toBeNull();
    TestBed.inject(HttpTestingController).expectOne(`${base}/st-1`).flush({ ...student, healthNotes: null });
    expect(fixture.componentInstance['editedStudent']()?.id).toBe('st-1');
  });
});
