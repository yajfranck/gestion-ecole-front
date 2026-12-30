import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { EnrollmentDraft } from '../../../models/enrollment/enrollment-draft.model';
import { ENROLLMENT_DRAFT_OWNER, ENROLLMENT_DRAFT_STORAGE, EnrollmentDraftService } from '../../../service/enrollment-draft-service/enrollment-draft.service';
import { of, throwError } from 'rxjs';
import { FeeCollectionService } from '../../../service/fee-collection-service/fee-collection.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { EnrollmentJourneyComponent } from './enrollment-journey.component';
import { FEATURE_PERMISSIONS } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';

const student = { id: 'student', establishmentId: 'school', firstName: 'Ada', lastName: 'Lovelace', studentNumber: 'STU-1', enabled: true };
const schoolClass = { id: 'class', establishmentId: 'school', academicYearId: 'year', name: 'Sixième', code: '6', series: null, enabled: true };
const guardian = { id: 'guardian', firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.org' };
const room = { id: 'room', establishmentId: 'school', academicYearId: 'year', schoolClassId: 'class', name: 'Salle A', code: 'A', maxStudents: 40, enabled: true };

describe('EnrollmentJourneyComponent', () => {
  const base = `${environment.apiUrl}/establishments/school`;
  let http: HttpTestingController;
  let values: Map<string, string>;
  let collections: jasmine.SpyObj<FeeCollectionService>;
  beforeEach(() => {
    values = new Map();
    collections = jasmine.createSpyObj<FeeCollectionService>('FeeCollectionService', ['openCharges']);
    collections.openCharges.and.returnValue(of({ chargesCreated: 0 }));
    TestBed.configureTestingModule({
      imports: [EnrollmentJourneyComponent], providers: [{ provide: FeeCollectionService, useValue: collections }, provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        providePermissionFixture(['can_student_read', 'can_student_create', 'can_student_update', 'can_guardian_read', 'can_guardian_link', 'can_guardian_unlink', 'can_school_class_read', 'can_enrollment_read', 'can_enrollment_create', 'can_tuition_read', 'can_payment_record']),
        { provide: ENROLLMENT_DRAFT_OWNER, useValue: () => 'operator' },
        { provide: ENROLLMENT_DRAFT_STORAGE, useValue: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function setup(draft: EnrollmentDraft | null = null) {
    const fixture = TestBed.createComponent(EnrollmentJourneyComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'year');
    fixture.componentRef.setInput('students', [student]);
    fixture.componentRef.setInput('classes', [schoolClass]);
    fixture.componentRef.setInput('draft', draft);
    fixture.detectChanges();
    return fixture;
  }
  function fill(fixture: { nativeElement: HTMLElement }, fields: Record<string, string>) {
    for (const [name, value] of Object.entries(fields)) {
      const input = fixture.nativeElement.querySelector(`input[name^="${name}"]`) as HTMLInputElement;
      input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  const primary = (fixture: { nativeElement: HTMLElement }) => (fixture.nativeElement.querySelector('footer .btn-primary') as HTMLButtonElement).click();
  function guardians(list: unknown[] = [], awaitedParent: string | null = null) {
    http.expectOne(`${base}/students/student/guardians`).flush(list);
    if (!list.length) http.expectOne(`${base}/students/student/pending-admission`).flush({ awaitingPayment: !!awaitedParent, guardianName: awaitedParent });
  }

  it('n’enregistre rien, ni sur le serveur ni sur l’appareil, tant que le nouvel élève n’a pas de classe', async () => {
    const fixture = setup(); await fixture.whenStable();
    const closed = jasmine.createSpy('closed'); fixture.componentInstance.closed.subscribe(closed);
    const confirm = spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.stub();
    fill(fixture, { studentFirstName: 'Ada', studentLastName: 'Lovelace' }); await fixture.whenStable();
    primary(fixture); await fixture.whenStable();
    expect(fixture.componentInstance['step']()).toBe(2);
    expect(values.size).toBe(0);
    expect(TestBed.inject(PendingChangesService).dirty()).toBeTrue();
    expect(fixture.nativeElement.textContent).not.toContain('Enregistrer et quitter');
    fixture.componentInstance.saveAndClose();
    expect(closed).not.toHaveBeenCalled();
    confirm.calls.mostRecent().args[1]();
    expect(closed).toHaveBeenCalled();
    expect(TestBed.inject(PendingChangesService).dirty()).toBeFalse();
    http.expectNone(() => true);
  });

  /** Nouvel élève complet, jusqu'au récapitulatif, sans aucune écriture. */
  async function readyToConfirm() {
    const fixture = setup(); await fixture.whenStable();
    fill(fixture, { studentFirstName: ' Ada ', studentLastName: ' Lovelace ', studentDateOfBirth: '2014-03-08' }); await fixture.whenStable();
    primary(fixture); await fixture.whenStable();
    fill(fixture, { guardianFirstName: 'Grace', guardianLastName: 'Hopper', guardianEmail: 'grace@example.org' }); await fixture.whenStable();
    primary(fixture); await fixture.whenStable();
    const select = fixture.nativeElement.querySelector('select[name="enrollmentClassId"]') as HTMLSelectElement;
    select.value = 'class'; select.dispatchEvent(new Event('change', { bubbles: true })); await fixture.whenStable();
    http.expectOne(`${base}/school-years/year/classes/class/classrooms`).flush([room]); await fixture.whenStable();
    primary(fixture);
    http.expectOne(`${base}/school-years/year/tuition-fees`).flush([]); await fixture.whenStable();
    primary(fixture); await fixture.whenStable();
    http.expectNone(request => request.method === 'POST');
    expect(collections.openCharges).not.toHaveBeenCalled();
    const created = jasmine.createSpy('created'); fixture.componentInstance.created.subscribe(created);
    primary(fixture);
    return { fixture, created, call: http.expectOne(`${base}/school-years/year/enrollments`) };
  }
  const enrollment = { id: 'enrollment', establishmentId: 'school', academicYearId: 'year', studentId: 'student', schoolClassId: 'class', classroomId: 'room' };

  it('crée le nouvel élève avec son inscription, puis enregistre ses tuteurs sans autre clic', async () => {
    const { fixture, created, call } = await readyToConfirm();
    const saved = jasmine.createSpy('saved'); fixture.componentInstance.studentSaved.subscribe(saved);
    expect(call.request.body).toEqual({ newStudent: { firstName: 'Ada', lastName: 'Lovelace', dateOfBirth: '2014-03-08' }, schoolClassId: 'class', classroomId: 'room' });
    call.flush(enrollment); await fixture.whenStable();
    http.expectOne(`${base}/students/student`).flush(student); await fixture.whenStable();
    expect(saved).toHaveBeenCalledOnceWith(student);
    http.expectOne({ method: 'GET', url: `${base}/students/student/guardians` }).flush([]); await fixture.whenStable();
    const link = http.expectOne({ method: 'POST', url: `${base}/students/student/guardians` });
    expect(link.request.body.email).toBe('grace@example.org');
    expect(created).not.toHaveBeenCalled();
    link.flush({ guardian, accessStatus: 'INVITATION_SENT' });
    expect(created).toHaveBeenCalledOnceWith(enrollment);
    expect(values.size).toBe(0);
  });

  it('garde la saisie si l’inscription est refusée', async () => {
    const { fixture, created, call } = await readyToConfirm();
    call.flush({}, { status: 409, statusText: 'Conflict' }); await fixture.whenStable();
    expect(created).not.toHaveBeenCalled();
    expect(fixture.componentInstance['student']()).toBeNull();
    expect(fixture.componentInstance['newStudent']()?.firstName).toBe('Ada');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('laisse corriger un tuteur refusé sans réinscrire l’élève, et termine à la fermeture', async () => {
    const { fixture, created, call } = await readyToConfirm();
    call.flush(enrollment); await fixture.whenStable();
    http.expectOne(`${base}/students/student`).flush(student); await fixture.whenStable();
    http.expectOne({ method: 'GET', url: `${base}/students/student/guardians` }).flush([]); await fixture.whenStable();
    http.expectOne({ method: 'POST', url: `${base}/students/student/guardians` }).flush({}, { status: 409, statusText: 'Conflict' }); await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Il reste à enregistrer ses tuteurs');
    expect((fixture.nativeElement.querySelector('input[name^="guardianFirstName"]') as HTMLInputElement).value).toBe('Grace');
    fixture.componentInstance['navigate'](3);
    expect(fixture.componentInstance['step']()).toBe(2);
    fixture.componentInstance.saveAndClose();
    expect(created).toHaveBeenCalledOnceWith(enrollment);
  });

  it('n’offre pas la création sans le droit d’inscrire', () => {
    const access = TestBed.inject(WorkspaceAccessService);
    const allows = access.allows.bind(access);
    spyOn(access, 'allows').and.callFake((requirement, id) => requirement !== FEATURE_PERMISSIONS.newStudent && allows(requirement, id));
    expect(setup().nativeElement.querySelector('app-student-form')).toBeNull();
  });

  it('laisse inscrire sans tuteur l’élève dont le parent sera invité après paiement', async () => {
    const fixture = TestBed.createComponent(EnrollmentJourneyComponent);
    for (const [name, value] of Object.entries({ establishmentId: 'school', academicYearId: 'year', students: [student], classes: [schoolClass], initialStudentId: 'student', initialClassId: 'class' })) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    guardians([], 'Awa Exemple');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Awa Exemple recevra son invitation');
    [...root.querySelectorAll('button')].find(item => item.textContent?.includes('Enregistrer et continuer'))!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-enrollment-form')).toBeTruthy();
    http.expectNone(request => request.method === 'POST' && request.url.endsWith('/guardians'));
    http.match(() => true);
  });

  it('revérifie les tuteurs à la reprise au lieu de faire confiance à une étape locale', () => {
    const store = TestBed.inject(EnrollmentDraftService);
    const draft = store.create('school', 'year'); draft.studentId = 'student'; draft.step = 3;
    const fixture = setup(draft); guardians([]); fixture.detectChanges();
    expect(fixture.componentInstance['step']()).toBe(2);
    expect(fixture.componentInstance['guardianReady']()).toBeFalse();
    http.expectNone(request => request.url.includes('/enrollments') || request.url.includes('/tuition-fees'));
  });

  it('bloque la fermeture si le brouillon ne peut pas être enregistré', async () => {
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = 'student'; draft.step = 2;
    const fixture = setup(draft); guardians([guardian]); await fixture.whenStable();
    spyOn(TestBed.inject(EnrollmentDraftService), 'save').and.returnValue(false);
    const closed = jasmine.createSpy('closed'); fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.saveAndClose();
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.componentInstance['storageError']()).toContain('indisponible');
    expect(TestBed.inject(PendingChangesService).dirty()).toBeTrue();
  });

  it('refuse un élève transféré ou sorti et indique comment le réintégrer', () => {
    const fixture = setup();
    fixture.componentInstance['switchMode']('existing');
    fixture.componentInstance['existing'].set({ ...student, status: 'TRANSFERRED' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('utilisez « Changer le statut » pour le réintégrer');
    expect(fixture.componentInstance['canContinue']()).toBeFalse();
    fixture.componentInstance['chooseExisting']();
    expect(fixture.componentInstance['student']()).toBeNull();
  });

  it('ne réutilise pas une fiche archivée, inconnue ou déjà inscrite', () => {
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = 'absent'; draft.step = 3;
    const fixture = setup(draft);
    expect(fixture.componentInstance['unavailable']()).toBeTrue();
    expect(fixture.componentInstance['student']()).toBeNull();
    http.expectNone(request => request.method === 'POST');
  });

  it('conserve le tuteur après un refus serveur sans recréer l’élève ni préparer de paiement', async () => {
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = 'student'; draft.step = 2;
    const fixture = setup(draft); guardians([]); fixture.detectChanges(); await fixture.whenStable();
    const fields = [...fixture.nativeElement.querySelectorAll('app-student-guardians input')] as HTMLInputElement[];
    for (const [index, value] of ['Grace', 'Hopper', 'grace@example.org'].entries()) { fields[index].value = value; fields[index].dispatchEvent(new Event('input', { bubbles: true })); }
    await fixture.whenStable();
    fixture.nativeElement.querySelector('app-student-guardians form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne(`${base}/students/student/guardians`).flush({}, { status: 503, statusText: 'Service Unavailable' }); fixture.detectChanges();
    expect(fixture.componentInstance.saving()).toBeFalse();
    expect(fixture.componentInstance['guardianReady']()).toBeFalse();
    fixture.componentInstance.saveAndClose();
    expect(TestBed.inject(EnrollmentDraftService).list('school', 'year')[0].guardian.email).toBe('grace@example.org');
    http.expectNone(request => request.method === 'POST' || request.url.includes('/tuition-fees'));
  });

  it('ne crée l’inscription qu’après vérification des frais et retire le brouillon après succès', async () => {
    const store = TestBed.inject(EnrollmentDraftService);
    const draft = store.create('school', 'year'); draft.studentId = 'student'; draft.step = 3;
    draft.selection.schoolClassId = 'class';
    store.save(draft);
    const fixture = setup(draft); guardians([guardian]); fixture.detectChanges();
    http.expectOne(`${base}/school-years/year/classes/class/classrooms`).flush([room]); fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('footer .btn-primary').click();
    http.expectOne(`${base}/school-years/year/tuition-fees`).flush([]); fixture.detectChanges();
    await fixture.whenStable();
    http.expectNone(request => request.method === 'POST');
    fixture.nativeElement.querySelector('footer .btn-primary').click(); fixture.detectChanges();
    await fixture.whenStable();
    expect([...fixture.nativeElement.querySelectorAll('footer button')].map((button: unknown) => (button as HTMLButtonElement).textContent?.trim())).toEqual(['Étape précédente', 'Confirmer l’inscription']);
    fixture.nativeElement.querySelector('footer .btn-secondary').click(); fixture.detectChanges(); await fixture.whenStable();
    expect([...fixture.nativeElement.querySelectorAll('footer button')].map((button: unknown) => (button as HTMLButtonElement).textContent?.trim())).toEqual(['Étape précédente', 'Enregistrer et quitter', 'Enregistrer et continuer']);
    http.expectNone(request => request.method === 'POST');
    fixture.nativeElement.querySelector('footer .btn-primary').click(); fixture.detectChanges(); await fixture.whenStable();
    const created = jasmine.createSpy('created'); fixture.componentInstance.created.subscribe(created);
    fixture.nativeElement.querySelector('footer .btn-primary').click();
    const call = http.expectOne(`${base}/school-years/year/enrollments`);
    expect(call.request.body).toEqual({ studentId: 'student', schoolClassId: 'class', classroomId: 'room' });
    const result = { id: 'enrollment', establishmentId: 'school', academicYearId: 'year', studentId: 'student', schoolClassId: 'class', classroomId: 'room', advanceAccepted: false, paymentDecisionBy: 'operator', createdAt: '' };
    call.flush(result); fixture.detectChanges();
    expect(created).toHaveBeenCalledWith(result);
    expect(store.list('school', 'year')).toEqual([]);
  });

  it('revient modifier l’identité, reprend la correction après une pause et conserve l’affectation', async () => {
    const store = TestBed.inject(EnrollmentDraftService);
    const draft = store.create('school', 'year'); draft.studentId = student.id; draft.step = 3;
    draft.identity = { firstName: student.firstName, lastName: student.lastName };
    draft.selection = { schoolClassId: 'class', classroomId: 'room', phase: 2 };
    function fees() {
      http.expectOne(`${base}/school-years/year/classes/class/classrooms`).flush([room]);
      http.expectOne(`${base}/school-years/year/tuition-fees`).flush([{ id: 'fee', establishmentId: 'school', academicYearId: 'year', name: 'Inscription', scope: 'ACADEMIC_YEAR', amount: 100, currency: 'XOF' }]);
      http.expectOne(`${base}/school-years/year/students/student/tuition-fees`).flush([]);
    }
    const fixture = setup(draft); guardians([guardian]); fixture.detectChanges(); fees(); fixture.detectChanges(); await fixture.whenStable();
    function previous(element: HTMLElement) { [...element.querySelectorAll<HTMLButtonElement>('footer button')].find(button => button.textContent?.trim() === 'Étape précédente')!.click(); }
    fixture.componentInstance['navigate'](2); fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input[name^="guardianFirstName"]').value).toBe('Grace');
    http.expectNone(request => request.method === 'GET');
    previous(fixture.nativeElement); fixture.detectChanges(); await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[name="studentFirstName"]') as HTMLInputElement;
    expect(input.value).toBe('Ada');
    input.value = 'Augusta'; input.dispatchEvent(new Event('input', { bubbles: true })); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('button[aria-label="Parent ou tuteur"]').disabled).toBeTrue();
    fixture.componentInstance['navigate'](3); expect(fixture.componentInstance['step']()).toBe(1);
    fixture.componentInstance.saveAndClose();
    const saved = store.list('school', 'year')[0];
    expect(saved.identity.firstName).toBe('Augusta'); expect(saved.step).toBe(1); expect(saved.selection).toEqual(draft.selection);
    fixture.destroy();
    const resumed = setup(saved); await resumed.whenStable();
    expect(resumed.nativeElement.querySelector('input[name="studentFirstName"]').value).toBe('Augusta');
    http.expectNone(request => request.method === 'PATCH' || request.method === 'POST');
    resumed.nativeElement.querySelector('app-student-form form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const call = http.expectOne(`${base}/students/student`); expect(call.request.method).toBe('PATCH'); expect(call.request.body).toEqual({ firstName: 'Augusta' });
    resumed.componentInstance['navigate'](3); expect(resumed.componentInstance['step']()).toBe(1);
    call.flush({ ...student, firstName: 'Augusta' }); resumed.detectChanges();
    http.expectOne(`${base}/students/student/guardians`).flush([guardian]); resumed.detectChanges();
    resumed.componentInstance['navigate'](3); resumed.detectChanges(); fees(); resumed.detectChanges(); await resumed.whenStable();
    expect(resumed.nativeElement.querySelector('app-enrollment-form').textContent).toContain('À régler');
    expect(resumed.nativeElement.textContent).toContain('Augusta Lovelace');
    expect(resumed.componentInstance['student']()?.studentNumber).toBe('STU-1');
    http.expectNone(request => request.method === 'POST' || request.method === 'PATCH');
  });

  it('laisse consulter l’étape précédente sans autorisation de modifier l’identité', async () => {
    const access = TestBed.inject(WorkspaceAccessService);
    const hasPermission = access.hasPermission.bind(access);
    spyOn(access, 'hasPermission').and.callFake((permission, id) => permission !== 'can_student_update' && hasPermission(permission, id));
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = student.id; draft.step = 2;
    const fixture = setup(draft); guardians([guardian]); fixture.detectChanges();
    fixture.componentInstance['navigate'](1); fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-student-form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Votre compte ne permet pas de modifier l’identité');
    fixture.componentInstance['navigate'](2); fixture.detectChanges();
    http.expectNone(request => request.method === 'GET');
    expect(fixture.componentInstance['step']()).toBe(2);
    http.expectNone(request => request.method === 'POST' || request.method === 'PATCH');
  });

  it('restitue les données et les corrections sur plusieurs retours sans rappeler les API', async () => {
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year');
    draft.studentId = student.id; draft.step = 3;
    draft.selection = { schoolClassId: 'class', classroomId: 'room', phase: 2 };
    const fixture = setup(draft); guardians([guardian]); fixture.detectChanges();
    http.expectOne(`${base}/school-years/year/classes/class/classrooms`).flush([room]);
    http.expectOne(`${base}/school-years/year/tuition-fees`).flush([{ id: 'fee', establishmentId: 'school', academicYearId: 'year', name: 'Inscription', scope: 'ACADEMIC_YEAR', amount: 100, currency: 'XOF' }]);
    http.expectOne(`${base}/school-years/year/students/student/tuition-fees`).flush([]);
    fixture.detectChanges(); await fixture.whenStable();
    for (let round = 0; round < 3; round++) {
      fixture.componentInstance['navigate'](2); fixture.detectChanges(); await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('input[name^="guardianFirstName"]').value).toBe('Grace');
      fixture.componentInstance['navigate'](1); fixture.detectChanges(); await fixture.whenStable();
      const firstName = fixture.nativeElement.querySelector('input[name="studentFirstName"]') as HTMLInputElement;
      expect(firstName.value).toBe(round === 0 ? 'Ada' : 'Augusta');
      if (round === 0) {
        firstName.value = 'Augusta'; firstName.dispatchEvent(new Event('input', { bubbles: true })); await fixture.whenStable();
      }
      fixture.nativeElement.querySelector('app-student-form form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      if (round === 0) http.expectOne(`${base}/students/student`).flush({ ...student, firstName: 'Augusta' });
      fixture.detectChanges(); await fixture.whenStable();
      expect(fixture.componentInstance['student']()?.firstName).toBe('Augusta');
      fixture.componentInstance['navigate'](3); fixture.detectChanges(); await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('app-enrollment-form').textContent).toContain('À régler');
      http.expectNone(() => true);
    }
    // Le retour à l’affectation puis au règlement réutilise également les frais.
    fixture.nativeElement.querySelector('footer .btn-secondary').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('select[name="enrollmentClassId"]').value).toBe('class');
    expect(fixture.nativeElement.querySelector('select[name="enrollmentClassroomId"]').value).toBe('room');
    fixture.nativeElement.querySelector('app-enrollment-form form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-enrollment-form').textContent).toContain('À régler');
    http.expectNone(() => true);
  });

  it('permet de corriger les liens de tuteurs avec confirmation et bloque la suite si le dernier lien est retiré', async () => {
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = student.id; draft.step = 2;
    const fixture = setup(draft); guardians([guardian]); fixture.detectChanges();
    const pending = `${base}/students/student/pending-admission`;
    const confirmation = spyOn(TestBed.inject(ConfirmationDialogService), 'confirm').and.stub();
    fixture.nativeElement.querySelector('button[aria-label="Supprimer le tuteur 1"]').click();
    expect(confirmation).toHaveBeenCalled(); http.expectNone(request => request.method === 'DELETE');
    confirmation.calls.mostRecent().args[1]();
    expect(fixture.componentInstance.saving()).toBeTrue();
    fixture.componentInstance['navigate'](1); expect(fixture.componentInstance['step']()).toBe(2);
    http.expectOne(`${base}/students/student/guardians/guardian`).flush(null);
    http.expectOne(pending).flush({ awaitingPayment: false, guardianName: null });
    fixture.detectChanges();
    expect(fixture.componentInstance.saving()).toBeFalse();
    expect(fixture.componentInstance['guardianReady']()).toBeFalse();
    fixture.componentInstance['navigate'](3); expect(fixture.componentInstance['step']()).toBe(2);
    fixture.componentInstance['navigate'](1); fixture.detectChanges();
    fixture.componentInstance['navigate'](2); fixture.detectChanges();
    http.expectOne(pending).flush({ awaitingPayment: false, guardianName: null });
    expect(fixture.componentInstance['guardianReady']()).toBeFalse();
    http.expectNone(request => request.method === 'GET');
    http.expectNone(request => request.method === 'POST' || request.method === 'PATCH');
  });

  it('conserve plusieurs lignes de tuteurs après une pause puis les enregistre depuis les trois actions communes', async () => {
    const store = TestBed.inject(EnrollmentDraftService);
    const draft = store.create('school', 'year'); draft.studentId = student.id; draft.step = 2;
    const fixture = setup(draft); guardians([]); fixture.detectChanges(); await fixture.whenStable();
    async function fill(element: HTMLElement, firstName: string, lastName: string, email: string) {
      const inputs = [...element.querySelectorAll<HTMLInputElement>('app-guardian-form input[name^=guardianFirstName]:not([readonly]),app-guardian-form input[name^=guardianLastName]:not([readonly]),app-guardian-form input[name^=guardianEmail]:not([readonly])')].slice(-3);
      [firstName, lastName, email].forEach((value, index) => { inputs[index].value = value; inputs[index].dispatchEvent(new Event('input', { bubbles: true })); });
      await fixture.whenStable();
    }
    const footer = fixture.nativeElement.querySelector('app-enrollment-journey > div > footer, footer') as HTMLElement;
    expect([...footer.querySelectorAll('button')].map(button => button.textContent?.trim())).toEqual(['Étape précédente', 'Enregistrer et quitter', 'Enregistrer et continuer']);
    await fill(fixture.nativeElement, 'Grace', 'Hopper', 'grace@example.org');
    const add = [...fixture.nativeElement.querySelectorAll('app-guardian-form button')] as HTMLButtonElement[];
    add.find(button => button.textContent?.trim() === 'Ajouter un tuteur')!.click(); fixture.detectChanges(); await fixture.whenStable();
    await fill(fixture.nativeElement, 'Marie', 'Diallo', 'marie@example.org');
    fixture.componentInstance.saveAndClose(); const saved = store.list('school', 'year')[0]; fixture.destroy();
    expect(saved.guardians?.length).toBe(2);
    const resumed = setup(saved); guardians([]); resumed.detectChanges(); await resumed.whenStable();
    expect([...resumed.nativeElement.querySelectorAll('app-guardian-form input[name^=guardianFirstName],app-guardian-form input[name^=guardianLastName],app-guardian-form input[name^=guardianEmail]')].map((input: unknown) => (input as HTMLInputElement).value)).toEqual(['Grace', 'Hopper', 'grace@example.org', 'Marie', 'Diallo', 'marie@example.org']);
    resumed.nativeElement.querySelector('footer .btn-primary').click();
    const first = http.expectOne(`${base}/students/student/guardians`); expect(first.request.body.email).toBe('grace@example.org'); first.flush({ guardian, accessStatus: 'INVITATION_SENT' });
    const second = http.expectOne(`${base}/students/student/guardians`); expect(second.request.body.email).toBe('marie@example.org'); second.flush({ guardian: { id: 'other', firstName: 'Marie', lastName: 'Diallo', email: 'marie@example.org' }, accessStatus: 'INVITATION_SENT' });
    resumed.detectChanges(); await resumed.whenStable();
    expect(resumed.componentInstance['step']()).toBe(3); expect(resumed.componentInstance.saving()).toBeFalse();
    resumed.nativeElement.querySelector('footer .btn-secondary').click(); resumed.detectChanges(); await resumed.whenStable();
    expect(resumed.componentInstance['step']()).toBe(2); expect(resumed.nativeElement.querySelectorAll('app-guardian-form input[name^=guardianFirstName],app-guardian-form input[name^=guardianLastName],app-guardian-form input[name^=guardianEmail]').length).toBe(6);
    http.expectNone(() => true);
  });

  it('n’active l’enregistrement de l’étape 3 qu’une fois la classe et la salle choisies', async () => {
    const fixture = TestBed.createComponent(EnrollmentJourneyComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'year');
    fixture.componentRef.setInput('students', [student]);
    fixture.componentRef.setInput('classes', [schoolClass]);
    fixture.componentRef.setInput('initialStudentId', 'student');
    fixture.detectChanges();
    await fixture.whenStable();
    guardians([{ id: 'guardian', firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.org' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance['navigate'](3);
    fixture.detectChanges();
    await fixture.whenStable();

    const submit = () => [...fixture.nativeElement.querySelectorAll('footer button')].find((button: HTMLButtonElement) => button.textContent?.includes('Enregistrer et continuer')) as HTMLButtonElement;
    expect(fixture.componentInstance['step']()).toBe(3);
    expect(submit().disabled).withContext('aucune classe choisie').toBeTrue();

    const classSelect = fixture.nativeElement.querySelector('select[name="enrollmentClassId"]') as HTMLSelectElement;
    classSelect.value = 'class';
    classSelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne(`${base}/school-years/year/classes/class/classrooms`).flush([room, { ...room, id: 'room-b', name: 'Salle B' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(submit().disabled).withContext('salle non choisie parmi deux').toBeTrue();

    const roomSelect = fixture.nativeElement.querySelector('select[name="enrollmentClassroomId"]') as HTMLSelectElement;
    roomSelect.value = [...roomSelect.options].find(option => option.textContent?.includes('Salle B'))!.value;
    roomSelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(submit().disabled).withContext('affectation complète').toBeFalse();
    http.expectNone(() => true);
  });

  it('ouvre les frais d’un dossier existant choisi, puis pour la classe choisie, sans confirmer l’inscription', () => {
    const info = spyOn(TestBed.inject(ToastService), 'info');
    collections.openCharges.and.returnValue(of({ chargesCreated: 1 }));
    const fixture = TestBed.createComponent(EnrollmentJourneyComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('academicYearId', 'year');
    fixture.detectChanges();
    expect(collections.openCharges).not.toHaveBeenCalled();
    fixture.componentInstance['existing'].set(student);
    fixture.componentInstance['chooseExisting']();
    expect(collections.openCharges).toHaveBeenCalledOnceWith('school', 'year', 'student', undefined);
    expect(info).toHaveBeenCalledWith(jasmine.stringContaining('Finances › Encaissement'));
    fixture.componentInstance['openCharges']('class');
    expect(collections.openCharges.calls.mostRecent().args).toEqual(['school', 'year', 'student', 'class']);
  });

  it('ouvre les frais d’un parcours repris et prévient en cas d’échec sans le bloquer', () => {
    const warning = spyOn(TestBed.inject(ToastService), 'warning');
    collections.openCharges.and.returnValue(throwError(() => new Error('indisponible')));
    const draft = TestBed.inject(EnrollmentDraftService).create('school', 'year'); draft.studentId = 'student'; draft.step = 3; draft.selection.schoolClassId = 'class';
    const fixture = setup(draft);
    guardians([guardian]);
    expect(collections.openCharges).toHaveBeenCalledOnceWith('school', 'year', 'student', 'class');
    expect(warning).toHaveBeenCalled();
    expect(fixture.componentInstance['student']()?.id).toBe('student');
  });

});
