import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Student } from '../../../models/student/student.model';
import type { CollectionOption, FeeCollectionForm } from '../../../models/tuition/fee-collection.model';
import { paymentChange } from '../../../testing/payment-change-fixture';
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

  it('demande si l’élève existe avant une inscription, puis propose la recherche ou renvoie au parcours d’inscription', () => {
    const { fixture, component, root, load } = create([...CASHIER, 'can_student_create', 'can_enrollment_create', 'can_school_class_read']);
    const requested = jasmine.createSpy('requested'); component.newStudentRequested.subscribe(requested);
    component['selectType']('type');
    load(form({ nextStep: 'IDENTIFY_STUDENT', studentCreationAllowed: true, studentId: null, options: [] }));
    expect(root.textContent).toContain('L’élève a-t-il déjà un dossier');
    expect(root.querySelector('app-student-autocomplete')).toBeNull();
    const [yes, no] = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="studentExists"]'));
    yes.click(); fixture.detectChanges();
    expect(root.querySelector('app-student-autocomplete')).not.toBeNull();
    no.click();
    expect(requested).toHaveBeenCalledTimes(1);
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

  it('envoie une demande de dérogation, sans encaisser, pour une caisse non habilitée', () => {
    const { fixture, component, open, root, http, load } = create([...CASHIER, 'can_payment_change_create']);
    let collected = 0; component.collected.subscribe(() => collected++);
    open(form({ options: [option({ partialPaymentPolicy: 'DEROGATION_REQUIRED' })] }));
    component['amount'].set(40); fixture.detectChanges();
    expect(root.textContent).toContain('Demander la dérogation');
    component['submit']();
    expect(component['error']()).toContain('motif');
    component['derogationReason'].set('Accord oral'); component['submit']();
    const call = http.expectOne(request => request.method === 'POST' && request.url.endsWith('/payment-changes/school-years/year/fee-collections'));
    expect(call.request.body).toEqual(jasmine.objectContaining({ amount: 40, derogationReason: 'Accord oral', feeId: 'fee' }));
    expect(call.request.headers.get('Idempotency-Key')).toBeTruthy();
    call.flush(paymentChange({ kind: 'COLLECTION' }));
    expect(collected).toBe(0);
    expect(component['result']()).toBeNull();
    load(form());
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

  describe('tranches à encaisser', () => {
    const installments = [
      { order: 3, label: 'Tranche 3', amount: 100, dueOn: '2027-04-01', graceEndsOn: null },
      { order: 1, label: 'Tranche 1', amount: 100, dueOn: '2026-10-01', graceEndsOn: null },
      { order: 2, label: 'Tranche 2', amount: 100, dueOn: '2027-01-01', graceEndsOn: null }];
    const boxes = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLInputElement>('input[name^="tranche-"]'));
    const checked = (root: HTMLElement) => boxes(root).map(box => box.checked);

    it('coche la tranche attendue, puis additionne les cases cochées dans l’ordre', () => {
      const { component, open, fixture, root, post } = create();
      open(form({ options: [option({ installments })] }));
      expect(boxes(root).map(box => box.name)).toEqual(['tranche-1', 'tranche-2', 'tranche-3']);
      expect(checked(root)).toEqual([true, false, false]);
      boxes(root)[1].click(); fixture.detectChanges();
      boxes(root)[2].click(); fixture.detectChanges();
      expect(checked(root)).toEqual([true, true, true]);
      expect(component['amount']()).toBe(300);
      boxes(root)[2].click(); fixture.detectChanges();
      component['submit']();
      const body = post().request.body;
      expect(body).toEqual(jasmine.objectContaining({ amount: 200, paymentPlanId: 'plan' }));
      expect(body.installmentOrders).toBeUndefined();
    });

    /** Décoche la première tranche et coche la deuxième. */
    const pickSecond = ({ fixture, root }: ReturnType<typeof create>) => {
      boxes(root)[0].click(); fixture.detectChanges();
      boxes(root)[1].click(); fixture.detectChanges();
    };

    it('règle une tranche avant la précédente avec un motif de dérogation', () => {
      const ctx = create([...CASHIER, 'can_payment_schedule_override']), { component, open, fixture, root, post, http } = ctx;
      open(form({ options: [option({ installments })] }));
      pickSecond(ctx);
      expect(checked(root)).toEqual([false, true, false]);
      expect(component['amount']()).toBe(100);
      expect(root.textContent).toContain('« Tranche 1 » : non soldé');
      component['submit']();
      expect(component['error']()).toContain('motif');
      component['derogationReason'].set('Accord');
      component['amount'].set(150); component['submit']();
      expect(component['error']()).toContain('dépasse les tranches cochées');
      http.verify();
      component['amount'].set(100); component['submit']();
      expect(post().request.body).toEqual(jasmine.objectContaining({ amount: 100, installmentOrders: [2], derogationReason: 'Accord' }));
      // Recocher la première tranche rétablit l'ordre.
      boxes(root)[0].click(); fixture.detectChanges();
      expect(component['needsDerogation']()).toBeFalse();
      expect(component['amount']()).toBe(200);
    });

    it('envoie ce choix à la double validation pour la caisse', () => {
      const ctx = create([...CASHIER, 'can_payment_change_create']), { component, open, root, http } = ctx;
      open(form({ options: [option({ installments })] }));
      pickSecond(ctx);
      expect(root.textContent).toContain('Demander la dérogation');
      component['derogationReason'].set('Demande des parents'); component['submit']();
      const call = http.expectOne(request => request.url.endsWith('/payment-changes/school-years/year/fee-collections'));
      expect(call.request.body).toEqual(jasmine.objectContaining({ amount: 100, installmentOrders: [2] }));
    });

    it('oriente vers la tranche précédente sans droit de dérogation', () => {
      const ctx = create(), { component, open, root, http } = ctx;
      open(form({ options: [option({ installments })] }));
      pickSecond(ctx);
      expect(root.textContent).toContain('Réglez d’abord « Tranche 1 »');
      component['submit']();
      http.verify();
    });

    it('signale une tranche entamée par un montant saisi à la main', () => {
      const { component, open, fixture, root } = create();
      open(form({ options: [option({ installments })] }));
      component['amount'].set(150); fixture.detectChanges();
      expect(checked(root)).toEqual([true, false, false]);
      expect(root.textContent).toContain('Réglée en partie');
    });

    it('déduit la remise choisie des dernières tranches', () => {
      const { component, open, fixture, root } = create();
      open(form({ options: [option({ installments, discountProposal: { label: 'Fratrie', amount: 150, validUntil: null, derogationRequired: false } })] }));
      component['toggleDiscount'](true); fixture.detectChanges();
      expect(component['tranches']().map(item => item.due)).toEqual([100, 50, 0]);
      expect(boxes(root)[2].disabled).toBeTrue();
      boxes(root)[1].click(); fixture.detectChanges();
      expect(component['amount']()).toBe(150);
    });

    it('montre la dernière tranche restante d’un frais déjà entamé', () => {
      const { open, root } = create();
      open(form({ options: [option({ chargeId: 'charge', paid: 200, balance: 100, installments: [installments[0]] })] }));
      expect(boxes(root).length).toBe(1);
    });
  });

  it('laisse choisir le modèle d’une créance ouverte sans versement', () => {
    const { component, open, fixture, root, http, post } = create();
    const allowedPlans = [{ id: 'full', name: 'En une fois', defaultPlan: true }, { id: 'plan', name: 'Trois tranches', defaultPlan: false }];
    open(form({ options: [option({ chargeId: 'charge', allowedPlans, selectedPlanId: 'full', expectedAmount: 300 })] }));
    expect(root.querySelector('select[name="collectionPlan"]')).not.toBeNull();
    component['selectPlan']('plan');
    const request = http.expectOne(item => item.url.endsWith('/form'));
    expect(request.request.params.get('paymentPlanId')).toBe('plan');
    request.flush(form({ options: [option({ chargeId: 'charge', allowedPlans })] })); fixture.detectChanges();
    component['submit']();
    expect(post().request.body).toEqual(jasmine.objectContaining({ paymentPlanId: 'plan', amount: 100 }));
  });

  it('explique l’absence de modèle', () => {
    const { open, root } = create();
    open(form({ options: [option({ allowedPlans: [], selectedPlanId: null })] }));
    expect(root.textContent).toContain('il se règle en une fois');
  });

  it('efface le dossier en cours au changement d’année', () => {
    const { component, open, fixture } = create();
    open(form());
    fixture.componentRef.setInput('academicYearId', 'year-2'); fixture.detectChanges();
    expect(component['student']()).toBeNull();
    expect(component['form']()).toBeNull();
  });

  describe('élève imposé depuis une ligne', () => {
    function fixed(permissions = CASHIER) {
      const ctx = create(permissions);
      ctx.fixture.componentRef.setInput('fixedStudent', ADA);
      ctx.fixture.detectChanges();
      return ctx;
    }
    const chooseType = (ctx: ReturnType<typeof fixed>, value: FeeCollectionForm) => {
      ctx.component['selectType']('type');
      const request = ctx.http.expectOne(r => r.url.endsWith('/school-years/year/fee-collections/form'));
      expect(request.request.params.get('studentId')).toBe('ada');
      request.flush(value); ctx.fixture.detectChanges();
    };

    it('affiche l’élève, puis seulement le type de frais, sans recherche ni changement d’élève', () => {
      const { root, http } = fixed();
      expect(root.textContent).toContain('Ada Lovelace');
      expect(root.querySelector('select[name="collectionFeeType"]')).not.toBeNull();
      expect(root.querySelector('app-student-autocomplete')).toBeNull();
      expect(root.textContent).not.toContain('Changer d’élève');
      expect(root.querySelector('.section-header')).toBeNull();
      expect(root.textContent).toContain('Le type choisi détermine si l’élève peut payer maintenant');
      http.expectNone(r => r.url.endsWith('/fee-collections/form'));
    });

    it('reprend le type et la classe d’une demande d’admission, puis laisse choisir une autre classe', () => {
      const ctx = create(CASHIER);
      for (const [name, value] of Object.entries({ initialFeeTypeId: 'type', initialClassId: 'class-1', classes: [{ id: 'class-1', name: 'Sixième' }, { id: 'class-2', name: 'Cinquième' }], fixedStudent: ADA })) ctx.fixture.componentRef.setInput(name, value);
      ctx.fixture.detectChanges();
      const requests = ctx.http.match(r => r.url.endsWith('/school-years/year/fee-collections/form'));
      const request = requests.at(-1)!;
      expect(request.request.params.get('schoolClassId')).toBe('class-1');
      // Sans frais pour cette classe, le choix de la classe reste possible.
      request.flush(form({ enrollmentId: null, options: [] })); ctx.fixture.detectChanges();
      expect(ctx.root.textContent).toContain('Aucun frais à encaisser pour ce type');
      expect(ctx.root.querySelector('select[name="collectionClass"]')).not.toBeNull();
    });

    it('explique qu’une inscription est requise', () => {
      const ctx = fixed([...CASHIER, 'can_enrollment_create', 'can_school_class_read']);
      chooseType(ctx, form({ nextStep: 'ENROLL_STUDENT', enrollmentId: null, options: [] }));
      expect(ctx.root.textContent).toContain('Inscription requise');
      expect(ctx.root.textContent).toContain('Ada Lovelace n’a pas encore d’inscription pour cette année');
      expect(ctx.root.textContent).toContain('« Scolarité » ne peut pas être réglé maintenant');
      expect(ctx.root.querySelector('input[name="collectionAmount"]')).toBeNull();
    });

    it('explique que tous les frais du type sont soldés', () => {
      const ctx = fixed();
      chooseType(ctx, form({ options: [option({ balance: 0, paid: 300 })] }));
      expect(ctx.root.textContent).toContain('Frais déjà soldés');
      expect(ctx.root.textContent).toContain('Tous les frais « Scolarité » de Ada Lovelace sont déjà réglés');
      expect(ctx.root.querySelector('input[name="collectionAmount"]')).toBeNull();
    });

    it('liste les frais prioritaires quand l’ordre de paiement bloque tout le type', () => {
      const ctx = fixed();
      const blockingFees = [{ chargeId: 'c-ins', name: 'Inscription', priority: 1, remainingDue: 5000, remainingTotal: 5000, currency: 'XOF' }];
      chooseType(ctx, form({ options: [option({ paymentEligibility: { enabled: true, mode: 'FULL_PAYMENT', priority: 2, blocked: true, blockingFees } })] }));
      const text = ctx.root.textContent!.replace(/\u202f|\u00a0/g, ' ');
      expect(text).toContain('Paiement bloqué par l’ordre de paiement');
      expect(text).toContain('Ada Lovelace doit d’abord régler des frais prioritaires');
      expect(text).toContain('Inscription');
      expect(ctx.root.querySelector('input[name="collectionAmount"]')).toBeNull();
    });

    it('affiche le formulaire du modèle enregistré quand l’élève est éligible', () => {
      const ctx = fixed();
      chooseType(ctx, form({ options: [option({ installments: [
        { order: 1, label: 'Tranche 1', amount: 100, dueOn: '2026-10-01', graceEndsOn: null },
        { order: 2, label: 'Tranche 2', amount: 200, dueOn: '2027-01-01', graceEndsOn: null }] })] }));
      expect(ctx.root.textContent).not.toContain('Frais déjà soldés');
      expect(ctx.root.textContent).toContain('Modèle de paiement : Trois tranches.');
      expect(ctx.root.textContent).toContain('Tranches à encaisser');
      expect(ctx.root.querySelector('input[name="collectionAmount"]')).not.toBeNull();
    });

    it('n’offre pas un frais bloqué quand d’autres frais du type restent payables', () => {
      const ctx = fixed();
      chooseType(ctx, form({ options: [
        option({ feeId: 'blocked', name: 'Scolarité T2', paymentEligibility: { enabled: true, mode: 'FULL_PAYMENT', priority: 2, blocked: true, blockingFees: [] } }),
        option({ feeId: 'open', name: 'Scolarité T1' })] }));
      const choices = [...ctx.root.querySelectorAll<HTMLOptionElement>('select[name="collectionFee"] option')];
      const blocked = choices.find(item => item.value === 'blocked')!;
      expect(blocked.disabled).toBeTrue();
      expect(blocked.textContent).toContain('🔒 bloqué');
      expect(ctx.component['choice']()).toBe('open');
    });
  });

  it('signale le type choisi, et un type vide à la réinitialisation', () => {
    const { fixture, component, http } = create();
    const types: string[] = [];
    component.feeTypeChange.subscribe(value => types.push(value));
    component['selectType']('type');
    http.expectOne(r => r.url.endsWith('/fee-collections/form')).flush(form({ nextStep: 'IDENTIFY_STUDENT', studentId: null, options: [] }));
    fixture.componentRef.setInput('academicYearId', 'year-2'); fixture.detectChanges();
    expect(types).toEqual(['type', '']);
  });

  it('demande le motif, qui vaut approbation, lorsque le report du solde est soumis à approbation', () => {
    const { component, open, fixture, root, post } = create([...CASHIER, 'can_payment_schedule_override']);
    open(form()); component['amount'].set(100); fixture.detectChanges();
    component['submit']();
    post().flush({ detail: 'This deferral requires approval by an authorized user and a reason' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(root.querySelector('textarea[name="derogationReason"]')).not.toBeNull();
    expect(root.textContent).toContain('vaut aussi approbation du report');
  });
});
