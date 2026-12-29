import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { paymentChange } from '../../../testing/payment-change-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { PaymentPlanManagerComponent } from './payment-plan-manager.component';

const PLAN = { id: 'plan', establishmentId: 'school', feeTypeId: 'type', academicYearId: 'year', schoolClassIds: ['class'], studentIds: [], name: 'Deux tranches', version: 1, enabled: true, defaultPlan: true, createdAt: '', createdBy: '',
  terms: { mode: 'INSTALLMENTS', chargeMode: 'ANNUAL', partialPaymentPolicy: 'REFUSED', installments: [
    { label: 'T1', value: { percentage: 60 }, due: { anchor: 'ENROLLMENT', offsetDays: 0 }, requiredAtEnrollment: true, graceDays: 0 }, { label: 'T2', value: { percentage: 40 }, due: { anchor: 'ENROLLMENT', offsetDays: 30 }, graceDays: 0 }] } };

describe('PaymentPlanManagerComponent', () => {
  function create(permissions = ['can_payment_plan_read', 'can_payment_plan_create', 'can_payment_plan_delete', 'can_student_read']) {
    TestBed.configureTestingModule({ imports: [PaymentPlanManagerComponent], providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(PaymentPlanManagerComponent);
    const inputs = { establishmentId: 'school', academicYearId: 'year', feeTypes: [{ id: 'type', name: 'Scolarité' }], classes: [{ id: 'class', name: 'CP A' }] };
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(request => request.method === 'GET' && request.url.endsWith('/payment-plans')).flush([PLAN, { ...PLAN, id: 'old', name: 'Ancien', enabled: false }]);
    fixture.detectChanges();
    const post = () => http.expectOne(request => request.method === 'POST' && request.url.endsWith('/payment-plans'));
    return { fixture, http, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement, post };
  }

  it('liste les modèles actifs avec leurs règles et leur portée', () => {
    const { root } = create();
    expect(root.textContent).toContain('2 tranches');
    expect(root.textContent).toContain('Versement partiel refusé');
    expect(root.textContent).toContain('CP A');
    expect(root.textContent).not.toContain('Ancien');
  });

  it('crée un modèle par tranches depuis le formulaire', () => {
    const { fixture, component, root, post } = create();
    component['create'](); fixture.detectChanges();
    expect(root.querySelector('input[name="modelName"]')).not.toBeNull();
    component['setInstallments'](true); component['setCount'](4); fixture.detectChanges();
    expect(root.querySelectorAll('input[aria-label^="Libellé de la tranche"]').length).toBe(4);
    component['patch']({ name: 'Quatre tranches' });
    component['toggleClass']('class', true);
    component['save']();
    const body = post().request.body;
    expect(body.terms.installments.length).toBe(4);
    expect(body).toEqual(jasmine.objectContaining({ feeTypeId: 'type', academicYearId: 'year', schoolClassIds: ['class'], replacesPlanId: null }));
  });

  it('annonce les classes que le modèle ajoutera au frais lié', () => {
    const { fixture, component, root } = create();
    fixture.componentRef.setInput('classes', [{ id: 'class', name: 'Cinquième' }, { id: 'other', name: 'Sixième' }]);
    fixture.componentRef.setInput('fees', [{ id: 'fee', name: 'Inscription', scope: 'SCHOOL_CLASS', schoolClassIds: ['class'] }]);
    component['edit']({ ...PLAN, feeId: 'fee' } as never); fixture.detectChanges();
    expect(root.textContent).not.toContain('sera étendu');
    component['toggleClass']('other', true); fixture.detectChanges();
    expect(root.textContent).toContain('Le frais « Inscription » sera étendu à : Sixième.');
    component['patch']({ feeId: null });
    expect(component['addedToFee'](component['draft']()!)).toEqual([]);
  });

  it('enregistre une modification comme nouvelle version', () => {
    const { component, post } = create();
    component['edit'](PLAN as never);
    component['patch']({ acceptPartial: true, partialDerogation: true });
    component['save']();
    const body = post().request.body;
    expect(body.replacesPlanId).toBe('plan');
    expect(body.terms.partialPaymentPolicy).toBe('DEROGATION_REQUIRED');
    expect(body.terms.installments.map((item: { value: { percentage: number } }) => item.value.percentage)).toEqual([60, 40]);
  });

  it('duplique un modèle vers un nouveau sans remplacer l’original', () => {
    const { fixture, component, root, post } = create();
    component['duplicate']({ ...PLAN, feeId: 'fee' } as never); fixture.detectChanges();
    expect(root.textContent).toContain('Dupliquer le modèle de paiement');
    expect(root.textContent).toContain('réservé au frais');
    expect(component['draft']()?.name).toBe('Copie de Deux tranches');
    component['patch']({ name: 'Cantine' }); component['setFeeType']('other');
    component['save']();
    const body = post().request.body;
    expect(body).toEqual(jasmine.objectContaining({ name: 'Cantine', feeTypeId: 'other', feeId: null, schoolClassIds: ['class'], defaultPlan: false, replacesPlanId: null }));
    expect(body.terms.partialPaymentPolicy).toBe('REFUSED');
    expect(body.terms.installments.map((item: { value: { percentage: number } }) => item.value.percentage)).toEqual([60, 40]);
  });

  it('refuse la duplication sans le droit de création', () => {
    const { component } = create(['can_payment_plan_read']);
    component['duplicate'](PLAN as never);
    expect(component['draft']()).toBeNull();
  });

  it('garde la saisie et explique un conflit de modèle par défaut', () => {
    const { component, post } = create();
    component['create'](); component['patch']({ name: 'Doublon' }); component['save']();
    post().flush(null, { status: 409, statusText: 'Conflict' });
    expect(component['draft']()?.name).toBe('Doublon');
    expect(component['error']()).toContain('par défaut existe déjà');
  });

  it('propose une modification motivée à la caisse, sans toucher au modèle avant l’accord', () => {
    const { fixture, component, http } = create(['can_payment_plan_read', 'can_payment_change_create']);
    component['create'](); component['duplicate'](PLAN as never);
    expect(component['draft']()).toBeNull();
    component['edit'](PLAN as never); fixture.detectChanges();
    component['patch']({ acceptPartial: true });
    component['save']();
    expect(component['error']()).toContain('motif');
    component['changeReason'].set('Demande des parents');
    component['save']();
    const call = http.expectOne(request => request.method === 'POST' && request.url.endsWith('/payment-changes/payment-plans'));
    expect(call.request.body.reason).toBe('Demande des parents');
    expect(call.request.body.plan.replacesPlanId).toBe('plan');
    call.flush(paymentChange());
    expect(component['draft']()).toBeNull();
    http.verify();
  });

  it('masque la création et la désactivation sans les droits', () => {
    const { root } = create(['can_payment_plan_read']);
    expect(root.textContent).not.toContain('Nouveau modèle');
    expect(root.textContent).not.toContain('Désactiver');
  });
});
