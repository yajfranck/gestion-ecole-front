import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Student } from '../../../models/student/student.model';
import type { CollectionOption, FeeCollectionForm } from '../../../models/tuition/fee-collection.model';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { FeeCollectionComponent } from './fee-collection.component';

const CASHIER = ['can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read'];
const ADA = { id: 'ada', establishmentId: 'school', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true } as Student;
const TYPE = { id: 'type', establishmentId: 'school', code: 'SCOLARITE', name: 'Scolarité', enabled: true, createdAt: '', updatedAt: '' };

describe('FeeCollectionComponent', () => {
  const option = (changes: Partial<CollectionOption> = {}): CollectionOption => ({
    feeId: 'fee', chargeId: null, name: 'Scolarité annuelle', description: null, currency: 'XOF', allowedPlans: [{ id: 'plan', name: 'Trois tranches', defaultPlan: true }],
    selectedPlanId: 'plan', selectionRequired: false, gross: 300, discount: 0, net: 300, paid: 0, balance: 300, expectedAmount: 100,
    partialPaymentPolicy: 'ALLOWED', discountProposal: null, installments: [], paymentEligibility: null, ...changes
  });
  const form = (changes: Partial<FeeCollectionForm> = {}): FeeCollectionForm => ({
    feeTypeId: 'type', feeTypeCode: 'SCOLARITE', feeTypeName: 'Scolarité', nextStep: 'COLLECT', studentCreationAllowed: false, descriptionRequired: false, customFeeAllowed: false,
    studentId: 'ada', enrollmentId: 'enrollment', schoolClassId: 'class', options: [option()], ...changes
  });

  function create(permissions = CASHIER) {
    TestBed.configureTestingModule({ imports: [FeeCollectionComponent], providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(FeeCollectionComponent);
    const inputs = { establishmentId: 'school', academicYearId: 'year', feeTypes: [TYPE], paymentMethods: [{ code: 'CASH', name: 'Espèces', enabled: true }] };
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController), component = fixture.componentInstance, root = fixture.nativeElement as HTMLElement;
    const load = (value: FeeCollectionForm) => { http.expectOne(request => request.url.endsWith('/school-years/year/fee-collections/form')).flush(value); fixture.detectChanges(); };
    const open = (value: FeeCollectionForm) => {
      component['selectType']('type'); load(form({ nextStep: 'IDENTIFY_STUDENT', studentId: null, enrollmentId: null, options: [], studentCreationAllowed: value.studentCreationAllowed }));
      component['selectStudent'](ADA); load(value);
    };
    const post = () => http.expectOne(request => request.method === 'POST' && request.url.endsWith('/school-years/year/fee-collections'));
    return { fixture, http, component, root, load, open, post };
  }

  it('demande si l’élève existe avant une inscription, puis propose la recherche ou la création', () => {
    const { fixture, component, root, load } = create([...CASHIER, 'can_student_create']);
    component['selectType']('type');
    load(form({ nextStep: 'IDENTIFY_STUDENT', studentCreationAllowed: true, studentId: null, options: [] }));
    expect(root.textContent).toContain('L’élève a-t-il déjà un dossier');
    expect(root.querySelector('app-student-autocomplete')).toBeNull();
    const [yes, no] = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="studentExists"]'));
    yes.click(); fixture.detectChanges();
    expect(root.querySelector('app-student-autocomplete')).not.toBeNull();
    no.click(); fixture.detectChanges();
    expect(root.querySelector('app-student-autocomplete')).toBeNull();
    expect(root.querySelector('app-student-form')).not.toBeNull();
  });

  it('passe directement à la recherche pour les autres types de frais', () => {
    const { component, root, load } = create();
    component['selectType']('type');
    load(form({ nextStep: 'IDENTIFY_STUDENT', studentId: null, options: [] }));
    expect(root.textContent).not.toContain('L’élève a-t-il déjà un dossier');
    expect(root.querySelector('app-student-autocomplete')).not.toBeNull();
  });

  it('préremplit la tranche attendue et encaisse avec une clé d’idempotence', () => {
    const { component, open, post, fixture, root, http } = create();
    let collected = 0; component.collected.subscribe(() => collected++);
    open(form());
    expect(component['amount']()).toBe(100);
    component['submit']();
    const call = post();
    expect(call.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(call.request.body).toEqual({ studentId: 'ada', feeTypeId: 'type', feeId: 'fee', paymentPlanId: 'plan', amount: 100, paymentMethodCode: 'CASH' });
    call.flush({ feeId: 'fee', chargeId: 'charge', discount: 0, net: 300, totalPaid: 100, balance: 200, payment: { id: 'p', receiptNumber: 'REC-1', amount: 100, currency: 'XOF' } });
    http.expectOne(request => request.url.endsWith('/form')).flush(form({ options: [option({ chargeId: 'charge', paid: 100, balance: 200 })] }));
    fixture.detectChanges();
    expect(root.textContent).toContain('REC-1');
    expect(collected).toBe(1);
    http.verify();
  });

  it('réutilise la même clé lorsque le réseau échoue', () => {
    const { component, open, post } = create();
    open(form());
    component['submit']();
    const first = post(); const key = first.request.headers.get('Idempotency-Key');
    first.error(new ProgressEvent('error'));
    component['submit']();
    expect(post().request.headers.get('Idempotency-Key')).toBe(key);
  });

  it('bloque un versement partiel que le modèle refuse', () => {
    const { component, open, fixture, root, http } = create();
    open(form({ options: [option({ partialPaymentPolicy: 'REFUSED' })] }));
    component['amount'].set(40); fixture.detectChanges();
    expect(root.textContent).toContain('n’accepte pas un versement inférieur');
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    component['submit']();
    http.verify();
  });

  it('exige un motif et l’habilitation pour une dérogation', () => {
    const { component, open, fixture, root, http, post } = create([...CASHIER, 'can_payment_schedule_override']);
    open(form({ options: [option({ partialPaymentPolicy: 'DEROGATION_REQUIRED' })] }));
    component['amount'].set(40); fixture.detectChanges();
    expect(root.querySelector('textarea[name="derogationReason"]')).not.toBeNull();
    component['submit']();
    expect(component['error']()).toContain('motif');
    http.verify();
    component['derogationReason'].set(' Accord de la direction '); component['submit']();
    expect(post().request.body).toEqual(jasmine.objectContaining({ amount: 40, derogationReason: 'Accord de la direction' }));
  });

  it('ne propose pas le motif à un compte non habilité', () => {
    const { component, open, fixture, root, http } = create();
    open(form({ options: [option({ partialPaymentPolicy: 'DEROGATION_REQUIRED' })] }));
    component['amount'].set(40); fixture.detectChanges();
    expect(root.querySelector('textarea[name="derogationReason"]')).toBeNull();
    component['submit']();
    http.verify();
  });

  it('déduit la remise choisie du solde encaissable', () => {
    const { component, open, post } = create();
    open(form({ options: [option({ expectedAmount: 300, discountProposal: { label: 'Fratrie', amount: 30, validUntil: null, derogationRequired: false } })] }));
    component['toggleDiscount'](true);
    expect(component['amount']()).toBe(270);
    component['submit']();
    expect(post().request.body).toEqual(jasmine.objectContaining({ amount: 270, applyProposedDiscount: true }));
  });

  it('exige la description d’un paiement « Autres »', () => {
    const { component, open, post, http } = create([...CASHIER, 'can_tuition_create']);
    open(form({ customFeeAllowed: true, descriptionRequired: true, options: [] }));
    expect(component['choice']()).toBe('custom');
    component['setOtherAmount'](5000);
    expect(component['amount']()).toBe(5000);
    component['submit']();
    expect(component['error']()).toContain('Décrivez');
    http.verify();
    component['otherDescription'].set('Tenue'); component['submit']();
    expect(post().request.body).toEqual({ studentId: 'ada', feeTypeId: 'type', otherFee: { description: 'Tenue', amount: 5000, currency: 'XAF' }, amount: 5000, paymentMethodCode: 'CASH' });
  });

  it('oriente un élève non inscrit vers le parcours d’inscription', () => {
    const { open, root } = create([...CASHIER, 'can_enrollment_create', 'can_school_class_read']);
    open(form({ nextStep: 'ENROLL_STUDENT', studentCreationAllowed: true, enrollmentId: null, options: [] }));
    expect(root.textContent).toContain('Inscrire cet élève');
    expect(root.querySelector('form[aria-busy]')).toBeNull();
  });

  it('efface le dossier en cours au changement d’année', () => {
    const { component, open, fixture } = create();
    open(form());
    fixture.componentRef.setInput('academicYearId', 'year-2'); fixture.detectChanges();
    expect(component['student']()).toBeNull();
    expect(component['form']()).toBeNull();
  });
});
