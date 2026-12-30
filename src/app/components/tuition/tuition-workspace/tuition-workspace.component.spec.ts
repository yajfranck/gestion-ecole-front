import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { TuitionWorkspaceComponent } from './tuition-workspace.component';
import { pageOf } from '../../../testing/page-fixture';
import { EnrollmentJourneyComponent } from '../../enrollment/enrollment-journey/enrollment-journey.component';
import { OutstandingChargesComponent } from '../outstanding-charges/outstanding-charges.component';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Student } from '../../../models/student/student.model';
import { TuitionFee } from '../../../models/tuition/tuition.model';

const FEE_TYPE = { id: 'fee-type-1', establishmentId: 'school-1', code: 'TUITION', name: 'Frais de scolarité', enabled: true, createdAt: '', updatedAt: '' };

describe('TuitionWorkspaceComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [TuitionWorkspaceComponent],
    providers: [providePermissionFixture(['can_payment_plan_read', 'can_tuition_fee_type_read', 'can_student_read', 'can_tuition_read', 'can_tuition_create', 'can_tuition_apply', 'can_tuition_outstanding_read', 'can_tuition_fee_type_create', 'can_tuition_fee_type_update', 'can_tuition_fee_type_delete', 'can_payment_method_update', 'can_payment_method_delete', 'can_payment_record', 'can_payment_receipt_read']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  function create(classes: unknown[] = [], initialTab = 'Frais') {
    const fixture = TestBed.createComponent(TuitionWorkspaceComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('classes', classes);
    fixture.detectChanges();
    // L'onglet « Encaissement », ouvert en premier, charge aussi les soldes et leurs moyens de paiement.
    http.match((request) => request.url.endsWith('/establishments/school-1/payment-methods')).forEach(request => request.flush([]));
    http.expectOne((request) => request.url.endsWith('/tuition-fees/outstanding')).flush({ ...pageOf([]), totals: [] });
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/tuition-fee-types')).flush([FEE_TYPE]);
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/school-years/year-1/tuition-fees')).flush([]);
    fixture.detectChanges();
    if (initialTab) openTab(fixture, initialTab);
    return { fixture, http };
  }

  const NO_PAYMENTS = { ...pageOf([]), totals: [] };
  const payments = (http: HttpTestingController) => http.expectOne(request => request.url.endsWith('/school-years/year-1/payments'));

  function openTab(fixture: ComponentFixture<TuitionWorkspaceComponent>, label: string) {
    (Array.from(fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button, [role="menu"][aria-label="Autres rubriques financières"] button')) as HTMLButtonElement[]).find(tab => tab.textContent?.trim() === label)!.click();
    fixture.detectChanges();
  }

  it('crée un élève depuis l’encaissement, puis relit les soldes à la fermeture', () => {
    TestBed.overrideProvider(WorkspaceAccessService, providePermissionFixture(['can_student_read', 'can_student_create', 'can_enrollment_read', 'can_enrollment_create', 'can_school_class_read', 'can_tuition_read', 'can_tuition_outstanding_read', 'can_tuition_fee_type_read', 'can_guardian_read']) as { useValue: unknown });
    const { fixture, http } = create([], '');
    const root = fixture.nativeElement as HTMLElement;
    const students = () => http.expectOne(request => request.url.endsWith('/establishments/school-1/students'));
    [...root.querySelectorAll<HTMLButtonElement>('header button')].find(button => button.textContent?.trim() === 'Nouvel élève')!.click();
    fixture.detectChanges();
    students().flush(pageOf([]));
    http.expectOne(request => request.url.endsWith('/establishments/school-1/classes')).flush([]);
    http.expectOne(request => request.url.endsWith('/school-years/year-1/enrollments')).flush([]);
    fixture.detectChanges();
    expect(root.querySelector('dialog [name="studentDateOfBirth"]')).not.toBeNull();
    const student = { id: 'st-new', establishmentId: 'school-1', studentNumber: 'STU-9', firstName: 'Awa', lastName: 'Ngo', enabled: true } as Student;
    const journey = fixture.debugElement.query(By.directive(EnrollmentJourneyComponent)).componentInstance as EnrollmentJourneyComponent;
    journey.studentSaved.emit(student);
    journey.created.emit({ id: 'e', studentId: 'st-new' } as never);
    fixture.detectChanges();
    expect(root.querySelector('app-enrollment-dialog')).toBeNull();
    http.expectOne(request => request.url.endsWith('/tuition-fees/outstanding')).flush({ ...pageOf([]), totals: [] });
    expect(fixture.componentInstance['knownStudents']()).toEqual([student]);
  });

  it('n’offre pas « Nouvel élève » sans le droit de créer un dossier', () => {
    const { fixture } = create([], '');
    expect((fixture.nativeElement as HTMLElement).querySelector('header')!.textContent).not.toContain('Nouvel élève');
  });

  it('ouvre Finances sur l’encaissement, avec les soldes à régler', () => {
    const { fixture, http } = create([], '');
    const tabs = Array.from(fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button') as NodeListOf<HTMLButtonElement>);
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Encaissement', 'Historique']);
    const managed = Array.from(fixture.nativeElement.querySelectorAll('[role="menu"][aria-label="Autres rubriques financières"] button') as NodeListOf<HTMLButtonElement>);
    expect(managed.map(item => item.textContent?.trim())).toEqual(['Paiement en ligne', 'Frais', 'Modèles de paiement', 'Configuration']);
    // Le formulaire d'encaissement ne s'ouvre qu'à la demande.
    expect(fixture.nativeElement.querySelector('app-fee-collection')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Encaisser un frais');
    expect(fixture.nativeElement.textContent).toContain('Créances et soldes à régler');
    // Sans le droit d'encaisser, le bouton disparaît et la liste des soldes reste.
    const access = TestBed.inject(WorkspaceAccessService);
    (access.authorities as unknown as { set(value: string[]): void }).set(access.authorities().filter(code => code !== 'can_payment_record'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Encaisser un frais');
    expect(fixture.nativeElement.textContent).toContain('Créances et soldes à régler');
    http.verify();
  });

  it('encaisse un élève sans créance et relit les soldes à la fermeture', () => {
    const { fixture, http } = create([], '');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    [...root.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Encaisser un frais')!.click();
    fixture.detectChanges();
    expect(root.querySelector('dialog app-fee-collection select[name="collectionFeeType"]')).not.toBeNull();
    fixture.componentInstance['collection']()!.collected.emit();
    http.expectNone(request => request.url.endsWith('/tuition-fees/outstanding'));
    fixture.componentInstance['closeCollection']();
    fixture.detectChanges();
    expect(root.querySelector('app-fee-collection')).toBeNull();
    http.expectOne(request => request.url.endsWith('/tuition-fees/outstanding')).flush(NO_PAYMENTS);
    http.expectOne(request => request.url.endsWith('/school-years/year-1/tuition-fees')).flush([]);
    http.verify();
  });

  it('choisit les types de frais exigés pour le certificat, y compris un type système', () => {
    const { fixture, http } = create([], 'Configuration');
    http.match(() => true).forEach(request => request.flush([]));
    fixture.componentInstance['feeTypes'].set([{ ...FEE_TYPE, system: true, certificateRequired: false }]);
    fixture.detectChanges();
    const box = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Exiger « Frais de scolarité » pour le certificat de scolarité"]')!;
    const url = '/establishments/school-1/tuition-fee-types/fee-type-1/certificate-requirement';
    box().click();
    const request = http.expectOne(item => item.url.endsWith(url));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ required: true });
    request.flush({ ...FEE_TYPE, system: true, certificateRequired: true });
    fixture.detectChanges();
    expect(box().checked).toBeTrue();

    box().click();
    http.expectOne(item => item.url.endsWith(url)).flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(box().checked).toBeTrue();
  });

  it('charge les modèles seulement à l’ouverture de leur onglet', () => {
    const { fixture, http } = create();
    http.expectNone(request => request.url.endsWith('/payment-plans'));
    openTab(fixture, 'Modèles de paiement');
    http.expectOne(request => request.url.endsWith('/payment-plans')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun modèle');
    http.verify();
  });

  it('recharge les frais après un encaissement fait depuis la liste des soldes', () => {
    const { fixture, http } = create([], '');
    const outstanding = fixture.debugElement.query(By.directive(OutstandingChargesComponent)).componentInstance as OutstandingChargesComponent;
    outstanding.collected.emit();
    http.expectOne(request => request.url.endsWith('/school-years/year-1/tuition-fees')).flush([{ id: 'fee-9', name: 'Cantine' }]);
    expect(fixture.componentInstance['fees']().map(fee => fee.id)).toEqual(['fee-9']);
    http.verify();
  });

  it('n’affiche qu’une rubrique à la fois', () => {
    const { fixture, http } = create();
    expect(fixture.nativeElement.querySelector('app-outstanding-charges')).toBeNull();

    expect(fixture.nativeElement.textContent).toContain('Frais de l’année');
    expect(fixture.nativeElement.textContent).toContain('Nouveau frais');
    expect(fixture.nativeElement.querySelector('app-tuition-fee-wizard')).toBeNull();

    fixture.componentInstance['selectView']('history'); fixture.detectChanges();
    payments(http).flush(NO_PAYMENTS);
    expect(fixture.nativeElement.textContent).toContain('Paiements de l’année');
    expect(fixture.nativeElement.textContent).not.toContain('Frais de l’année');

    openTab(fixture, 'Configuration');
    http.expectOne(request => request.url.endsWith('/tuition-fee-types/payment-order')).flush({enabled:false,mode:'FULL_PAYMENT',version:0,feeTypes:[{feeTypeId:FEE_TYPE.id,name:FEE_TYPE.name,priority:1,blocking:true}]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Priorité des paiements');
    expect(fixture.nativeElement.textContent).toContain('Moyens de paiement');
    expect(fixture.nativeElement.textContent).toContain('Types de frais');
    expect(fixture.nativeElement.textContent).toContain('TUITION');
    expect(fixture.nativeElement.textContent).not.toContain('Frais de l’année');
    http.verify();
  });

  it('ouvre une rubrique de « Gérer » comme une page et revient aux onglets', () => {
    const { fixture } = create([], 'Frais');
    const root = fixture.nativeElement as HTMLElement;
    const tabs = () => root.querySelector('nav[aria-label="Rubriques financières"]');
    expect(root.querySelector('h2')!.textContent).toBe('Frais');
    expect(tabs()).toBeNull();
    [...root.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Retour aux finances')!.click();
    fixture.detectChanges();
    expect(root.querySelector('h2')!.textContent).toBe('Finances');
    expect(tabs()!.querySelector('[aria-pressed="true"]')!.textContent).toBe('Encaissement');
  });

  it('ouvre l’assistant de création depuis « Nouveau frais » et le referme à l’annulation', () => {
    const { fixture, http } = create();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(item => item.textContent?.includes('Nouveau frais'))!;
    button.click();
    http.expectOne(request => request.url.endsWith('/payment-plans')).flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-tuition-fee-wizard')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Créer un frais scolaire');

    fixture.componentInstance['feeWizardOpen'].set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-tuition-fee-wizard')).toBeNull();
    http.verify();
  });

  it('recharge les frais après la création et annonce le résultat', () => {
    const { fixture, http } = create();
    fixture.componentInstance['feeWizardOpen'].set(true);
    fixture.componentInstance['onFeeCreated']({ fee: { name: 'Scolarité T1' } as TuitionFee, chargesCreated: 5 });

    expect(fixture.componentInstance['feeWizardOpen']()).toBeFalse();
    expect(fixture.componentInstance['successMessage']()).toBe('Frais « Scolarité T1 » créé ; 5 créance(s) générée(s).');
    http.expectOne((request) => request.url.endsWith('/school-years/year-1/tuition-fees')).flush([]);
    http.expectNone((request) => request.url.endsWith('/tuition-fees/outstanding'));
    http.verify();
  });

  it('ajoute à la liste un type de frais créé dans l’assistant', () => {
    const { fixture, http } = create();
    fixture.componentInstance['onFeeTypeCreated']({ ...FEE_TYPE, id: 'fee-type-2', code: 'CANTEEN', name: 'Cantine' });

    expect(fixture.componentInstance['feeTypes']().map(type => type.code)).toEqual(['TUITION', 'CANTEEN']);
    http.verify();
  });

  it('affiche toutes les classes du frais et conserve la lecture des anciens frais à une classe', () => {
    const classes = ['class-1', 'class-2'].map((id, index) => ({
      id, establishmentId: 'school-1', academicYearId: 'year-1', code: `P${index + 1}`, name: `Classe ${index + 1}`, enabled: true
    }));
    const { fixture, http } = create(classes);
    const component = fixture.componentInstance;
    expect(component['scopeLabel']({ scope: 'SCHOOL_CLASS', schoolClassId: null, schoolClassIds: ['class-2', 'class-1'] } as TuitionFee)).toBe('Classes : Classe 2, Classe 1');
    expect(component['scopeLabel']({ scope: 'SCHOOL_CLASS', schoolClassId: 'class-1' } as TuitionFee)).toBe('Classe : Classe 1');
    expect(component['scopeLabel']({ scope: 'ACADEMIC_YEAR', schoolClassIds: [] } as unknown as TuitionFee)).toBe('Toute l’année');
    http.verify();
  });

  it('ne transmet à l’assistant que les classes permanentes actives de l’établissement', () => {
    const base = { establishmentId: 'school-1', code: 'P1', name: 'Classe 1', enabled: true };
    const { fixture, http } = create([
      { ...base, id: 'class-1' },
      { ...base, id: 'archived', enabled: false },
      { ...base, id: 'other-school', establishmentId: 'other' }
    ]);
    expect(fixture.componentInstance['availableClasses']().map(item => item.id)).toEqual(['class-1']);
    http.verify();
  });
  describe('historique', () => {
    const ada = { id: 'student-1', establishmentId: 'school-1', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true };
    const charge = { id: 'charge-1', feeId: 'fee-1', establishmentId: 'school-1', academicYearId: 'year-1', studentId: 'student-1', studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace',
      name: 'Scolarité T1', amount: 100, currency: 'XAF', dueDate: '2027-01-15', totalPaid: 30, balance: 70, overdue: false, payments: [] };

    it('garde l’élève choisi en changeant d’onglet et relit ses paiements au retour', () => {
      const { fixture, http } = create(); fixture.componentInstance['selectView']('history'); fixture.detectChanges();
      payments(http).flush(NO_PAYMENTS);
      const charges = (r: { url: string }) => r.url.endsWith('/school-years/year-1/students/student-1/tuition-fees');
      fixture.componentInstance['openStudentHistory'](ada);
      fixture.detectChanges();
      http.expectOne(charges).flush([charge]);
      openTab(fixture, 'Frais');
      fixture.componentInstance['backTo']('history');
      fixture.detectChanges();
      payments(http).flush(NO_PAYMENTS);
      http.expectOne(charges).flush([{ ...charge, name: 'Scolarité relue' }]);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Scolarité relue');
      http.verify();
    });

    it('affiche dans le champ l’élève ouvert par lien profond', () => {
      const fixture = TestBed.createComponent(TuitionWorkspaceComponent);
      const http = TestBed.inject(HttpTestingController);
      fixture.componentRef.setInput('establishmentId', 'school-1');
      fixture.componentRef.setInput('academicYearId', 'year-1');
      fixture.componentRef.setInput('students', [ada]);
      fixture.componentRef.setInput('initialStudentId', 'student-1');
      fixture.detectChanges();
      http.match(r => r.url.endsWith('/payment-methods')).forEach(r => r.flush([]));
      http.match(r => r.url.endsWith('/tuition-fee-types')).forEach(r => r.flush([FEE_TYPE]));
      http.match(r => r.url.endsWith('/school-years/year-1/tuition-fees')).forEach(r => r.flush([]));
      http.expectOne(r => r.url.endsWith('/students/student-1/tuition-fees')).flush([charge]);
      fixture.detectChanges();
      const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('app-student-autocomplete input')!;
      expect(field.value).toBe('Ada Lovelace · STU-1');
      http.verify();
    });
  });

  it('ouvre l’encaissement de l’élève venu d’une demande d’admission', () => {
    const { fixture } = create();
    const component = fixture.componentInstance;
    const access = TestBed.inject(WorkspaceAccessService);
    (access.authorities as unknown as { set(value: string[]): void }).set([...access.authorities(), 'can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read']);
    fixture.componentRef.setInput('students', [{ id: 'student-1', firstName: 'Ada', lastName: 'Lovelace' }]);
    fixture.componentRef.setInput('initialStudentId', 'student-1');
    fixture.componentRef.setInput('initialCollection', { feeTypeId: 'type-1', classId: 'class-1' });
    component.ngOnInit();
    expect(component['collectionOpen']()).toBeTrue();
    expect(component['collectionStudent']()?.id).toBe('student-1');
    component['closeCollection']();
    expect(component['collectionStudent']()).toBeNull();
  });

  it('demande un motif lorsque l’application d’un frais exige l’approbation du report', () => {
    const { fixture, http } = create();
    const access = TestBed.inject(WorkspaceAccessService);
    (access.authorities as unknown as { set(value: string[]): void }).set([...access.authorities(), 'can_payment_schedule_override']);
    const url = (request: { url: string }) => request.url.endsWith('/tuition-fees/fee-1/apply');
    const fee = { id: 'fee-1', name: 'Scolarité', establishmentId: 'school-1', academicYearId: 'year-1' } as TuitionFee;
    fixture.componentInstance['applyFee'](fee);
    http.expectOne(url).flush({ detail: 'This deferral requires approval by an authorized user and a reason' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Approuver le report de paiement');
    fixture.componentInstance['applyFee'](fee, 'Accord de la direction');
    const approved = http.expectOne(url);
    expect(approved.request.body).toEqual({ deferralApprovalReason: 'Accord de la direction' });
    approved.flush({ chargesCreated: 2 });
    expect(fixture.componentInstance['deferralFee']()).toBeNull();
  });

  it('sélectionne puis désélectionne toutes les classes à ajouter', () => {
    const classes = ['Cinquième', 'Sixième', 'Seconde'].map((name, index) => ({ id: `class-${index}`, name, enabled: true, establishmentId: 'school-1', enrolledStudentCount: 10 }));
    const { fixture } = create(classes);
    const component = fixture.componentInstance;
    component['openClassExtension']({ id: 'fee-1', name: 'Inscription', amount: 100000, currency: 'XAF', scope: 'SCHOOL_CLASS', schoolClassIds: ['class-0'] } as TuitionFee);
    fixture.detectChanges();
    const button = (label: string) => [...fixture.nativeElement.querySelectorAll('app-dialog button')].find((item: HTMLButtonElement) => item.textContent?.includes(label)) as HTMLButtonElement;
    button('Tout sélectionner').click(); fixture.detectChanges();
    expect(component['addedClassIds']()).toEqual(['class-1', 'class-2']);
    expect(component['addedStudentCount']()).toBe(20);
    expect(button('Ajouter 2 classes').disabled).toBeFalse();
    button('Tout désélectionner').click(); fixture.detectChanges();
    expect(component['addedClassIds']()).toEqual([]);
  });

  it('ajoute des classes à un frais existant sans en créer un second', () => {
    const classes = ['Cinquième', 'Sixième'].map((name, index) => ({ id: `class-${index}`, name, enabled: true, establishmentId: 'school-1', enrolledStudentCount: 26 }));
    const { fixture, http } = create(classes);
    const component = fixture.componentInstance;
    const fee = { id: 'fee-1', name: 'Inscription', amount: 100000, currency: 'XAF', dueDate: '2026-12-12', scope: 'SCHOOL_CLASS', schoolClassIds: ['class-0'] } as TuitionFee;
    expect(component['missingClasses']({ ...fee, scope: 'ACADEMIC_YEAR', schoolClassIds: [] })).toEqual([]);
    expect(component['missingClasses'](fee).map(item => item.id)).toEqual(['class-1']);

    component['openClassExtension'](fee);
    fixture.detectChanges();
    const url = (request: { url: string }) => request.url.endsWith('/tuition-fees/fee-1/classes');
    component['addClasses'](fee);
    http.expectNone(url);
    (fixture.nativeElement.querySelector('app-dialog input[type="checkbox"]') as HTMLInputElement).click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('app-dialog') as HTMLElement;
    expect(dialog.textContent).toContain('Déjà appliqué à : Cinquième');
    expect(dialog.textContent).toContain('26 élèves déjà inscrits');
    expect(dialog.textContent).toContain('Ajouter la classe');
    component['addClasses'](fee);
    const refused = http.expectOne(url);
    expect(refused.request.body).toEqual({ schoolClassIds: ['class-1'] });
    refused.flush({ detail: 'This deferral requires approval by an authorized user and a reason' }, { status: 400, statusText: 'Bad Request' });
    expect(component['extensionDeferral']()).toBeTrue();
    component['extensionReason'].set('Accord');
    component['addClasses'](fee);
    const accepted = http.expectOne(url);
    expect(accepted.request.body).toEqual({ schoolClassIds: ['class-1'], deferralApprovalReason: 'Accord' });
    accepted.flush({ fee, chargesCreated: 26 });
    expect(component['extensionFee']()).toBeNull();
    http.expectOne(request => request.url.endsWith('/year-1/tuition-fees')).flush([]);
  });
});
