import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import type { PaymentPlan, PaymentPlanTerms } from '../../../models/payment-schedule/payment-schedule.model';
import { newFeePayment, previewFeePayment } from '../../../shared/fee-payment';
import type { TuitionFee, TuitionFeeScope } from '../../../models/tuition/tuition.model';
import { TuitionFeeWizardComponent } from './tuition-fee-wizard.component';

const TYPE = { id: 'fee-type-1', establishmentId: 'school-1', code: 'TUITION', name: 'Scolarité', enabled: true, createdAt: '', updatedAt: '' };
const CLASSES = ['class-1', 'class-2'].map((id, index) => ({
  id, establishmentId: 'school-1', academicYearId: 'year-1', code: `P${index + 1}`, name: `Classe ${index + 1}`, enabled: true,
  classroomCount: 1, totalCapacity: 40, enrolledStudentCount: 30 + index * 2
}));
const STUDENT = { id: 'student-1', establishmentId: 'school-1', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true };

describe('TuitionFeeWizardComponent', () => {
  function create(permissions = ['can_tuition_create', 'can_tuition_fee_type_read', 'can_tuition_fee_type_create'], types = [TYPE, { ...TYPE, id: 'fee-type-2', code: 'CANTEEN', name: 'Cantine' }]) {
    TestBed.configureTestingModule({
      imports: [TuitionFeeWizardComponent],
      providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(TuitionFeeWizardComponent);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('academicYearStartsOn', '2026-09-01');
    fixture.componentRef.setInput('academicYearEndsOn', '2027-06-30');
    fixture.componentRef.setInput('classes', CLASSES);
    fixture.componentRef.setInput('students', [STUDENT]);
    fixture.componentRef.setInput('feeTypes', types);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const component = fixture.componentInstance;
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const buttons = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    const button = (label: string) => buttons().find(item => new RegExp(label).test(item.textContent ?? ''))!;
    const select = (name: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
    const fill = (overrides: { scope?: TuitionFeeScope } = {}) => {
      component['name'].set('Scolarité T1');
      component['feeTypeId'].set('fee-type-1');
      component['amount'].set(125000);
      component['paymentDraft'].update(draft => ({ ...draft, dueDate: '2026-10-31' }));
      if (overrides.scope) component['scope'].set(overrides.scope);
      fixture.detectChanges();
    };
    return { fixture, http, component, text, fill, buttons, button, select };
  }

  it('commence à l’étape 1 et bloque la progression tant que le nom et le type manquent', () => {
    const { fixture, component, text } = create();
    expect(text()).toContain('Étape 1');
    component['next']();
    expect(component['step']()).toBe(1);
    component['name'].set('Scolarité T1');
    component['next']();
    expect(component['step']()).toBe(1);
    component['feeTypeId'].set('fee-type-1');
    component['amount'].set(125000);
    component['next']();
    fixture.detectChanges();
    expect(component['step']()).toBe(2);
    expect(text()).toContain('Étape 2');
  });

  it('présélectionne l’unique type de frais actif', () => {
    const { component } = create(undefined, [TYPE]);
    expect(component['feeTypeId']()).toBe('fee-type-1');
  });

  it('valide le tarif à la première étape et les dates à la deuxième', () => {
    const { component, fill } = create();
    fill();
    for (const amount of [null, 0, -5, 1.234]) {
      component['amount'].set(amount);
      expect(component['isValid'](1)).withContext(String(amount)).toBeFalse();
    }
    component['amount'].set(125000);
    component['paymentDraft'].update(draft => ({ ...draft, dueDate: '2026-08-31' }));
    expect(component['isValid'](2)).toBeFalse();
    component['paymentDraft'].update(draft => ({ ...draft, dueDate: '2027-07-01' }));
    expect(component['isValid'](2)).toBeFalse();
    component['paymentDraft'].update(draft => ({ ...draft, dueDate: '2026-10-31' }));
    expect(component['isValid'](2)).toBeTrue();
    component['currency'].set('EUR');
    expect(component['isValid'](1)).toBeFalse();
  });

  it('propose uniquement XAF et XOF, XOF par défaut', () => {
    const { fixture, component } = create();
    fixture.detectChanges();
    expect(component['currency']()).toBe('XOF');
    expect(component['currencyOptions']().map((option: { code: string }) => option.code)).toEqual(['XAF', 'XOF']);
  });

  it('ne permet pas d’atteindre une étape non validée depuis le stepper', () => {
    const { component } = create();
    component['goTo'](3);
    expect(component['step']()).toBe(1);
    expect(component['steps']().map(step => step.disabled)).toEqual([false, true, true]);
  });

  describe('impact estimé', () => {
    it('somme les élèves de toutes les classes pour la portée annuelle', () => {
      const { component, fill } = create();
      fill();
      expect(component['impactStudents']()).toBe(62);
      expect(component['impactTotal']()).toBe(62 * 125000);
    });

    it('somme uniquement les classes cochées', () => {
      const { fixture, component, fill } = create();
      fill({ scope: 'SCHOOL_CLASS' });
      component['step'].set(1);
      fixture.detectChanges();
      const boxes = fixture.nativeElement.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
      expect(boxes.length).toBe(2);
      boxes[1].click();
      expect(component['impactStudents']()).toBe(32);
      boxes[0].click();
      expect(component['impactStudents']()).toBe(62);
      boxes[0].click();
      expect(component['selectedClassIds']()).toEqual(['class-2']);
    });

    it('compte un seul élève pour un frais individuel', () => {
      const { component, fill } = create();
      fill({ scope: 'STUDENT' });
      expect(component['impactStudents']()).toBe(0);
      component['studentId'].set('student-1');
      expect(component['impactStudents']()).toBe(1);
    });
  });

  describe('portée', () => {
    it('exige au moins une classe valide pour la portée par classes', () => {
      const { component, fill } = create();
      fill({ scope: 'SCHOOL_CLASS' });
      expect(component['isValid'](1)).toBeFalse();
      component['selectedClassIds'].set(['unknown']);
      expect(component['isValid'](1)).toBeFalse();
      component['selectedClassIds'].set(['class-1']);
      expect(component['isValid'](1)).toBeTrue();
    });

    it('exige un élève pour la portée individuelle', () => {
      const { component, fill } = create();
      fill({ scope: 'STUDENT' });
      expect(component['isValid'](1)).toBeFalse();
      component['studentId'].set('student-1');
      expect(component['isValid'](1)).toBeTrue();
    });

    it('permet de tout sélectionner puis de tout désélectionner', () => {
      const { component } = create();
      component['toggleAllClasses']();
      expect(component['selectedClassIds']()).toEqual(['class-1', 'class-2']);
      component['toggleAllClasses']();
      expect(component['selectedClassIds']()).toEqual([]);
    });
  });

  describe('création', () => {
    function reachSummary(scope: TuitionFeeScope) {
      const context = create();
      context.fill({ scope });
      if (scope === 'SCHOOL_CLASS') context.component['selectedClassIds'].set(['class-1', 'class-2']);
      if (scope === 'STUDENT') context.component['studentId'].set('student-1');
      context.component['goTo'](3);
      context.fixture.detectChanges();
      return context;
    }

    it('affiche le récapitulatif et l’avertissement d’irréversibilité', () => {
      const { text } = reachSummary('SCHOOL_CLASS');
      expect(text()).toContain('Scolarité T1');
      expect(text()).toContain('Classe 1, Classe 2 (2 classes)');
      expect(text()).toContain('Dès qu’un élève doit le frais, seuls son nom');
    });

    it('envoie un seul frais pour plusieurs classes avec schoolClassIds', () => {
      const { http, component, fixture } = reachSummary('SCHOOL_CLASS');
      let created: unknown;
      fixture.componentInstance.created.subscribe(result => created = result);
      component['submit']();
      const request = http.expectOne(item => item.method === 'POST' && item.url.endsWith('/school-years/year-1/tuition-fees'));
      expect(request.request.body).toEqual({ name: 'Scolarité T1', feeTypeId: 'fee-type-1', amount: 125000, currency: 'XOF', dueDate: '2026-10-31', schoolClassIds: ['class-1', 'class-2'] });
      request.flush({ fee: { name: 'Scolarité T1' }, chargesCreated: 62 });
      expect(created).toEqual({ fee: { name: 'Scolarité T1' }, chargesCreated: 62 } as never);
      expect(component['isSaving']()).toBeFalse();
    });

    it('omet les champs de classes pour la portée annuelle', () => {
      const { http, component } = reachSummary('ACADEMIC_YEAR');
      component['selectedClassIds'].set(['class-1']);
      component['submit']();
      const request = http.expectOne(item => item.method === 'POST');
      expect(request.request.body.schoolClassIds).toBeUndefined();
      expect(request.request.body.schoolClassId).toBeUndefined();
      expect(request.request.body.studentId).toBeUndefined();
      request.flush({ fee: { name: 'x' }, chargesCreated: 0 });
    });

    it('envoie studentId pour un frais individuel et XAF si choisie', () => {
      const { http, component } = reachSummary('STUDENT');
      component['currency'].set('XAF');
      component['submit']();
      const request = http.expectOne(item => item.method === 'POST');
      expect(request.request.body.studentId).toBe('student-1');
      expect(request.request.body.schoolClassIds).toBeUndefined();
      expect(request.request.body.currency).toBe('XAF');
      request.flush({ fee: { name: 'x' }, chargesCreated: 1 });
    });

    it('revient à l’étape 1 et conserve la saisie après un conflit de nom', () => {
      const { http, component } = reachSummary('SCHOOL_CLASS');
      component['submit']();
      http.expectOne(item => item.method === 'POST').flush(null, { status: 409, statusText: 'Conflict' });
      expect(component['step']()).toBe(1);
      expect(component['error']()).toContain('même nom');
      expect(component['name']()).toBe('Scolarité T1');
      expect(component['selectedClassIds']()).toEqual(['class-1', 'class-2']);
      expect(component['isSaving']()).toBeFalse();
    });

    it('n’appelle pas l’API si une étape est invalide ou sans permission de création', () => {
      const invalid = create();
      invalid.component['submit']();
      expect(invalid.component['isSaving']()).toBeFalse();
      invalid.http.expectNone(item => item.method === 'POST');

      TestBed.resetTestingModule();
      const forbidden = create(['can_tuition_fee_type_read']);
      forbidden.fill();
      forbidden.component['submit']();
      expect(forbidden.component['isSaving']()).toBeFalse();
      forbidden.http.expectNone(item => item.method === 'POST');
    });
  });

  describe('règlement intégré', () => {
    it('transmet le tarif et les règles dans une seule requête sans créer de modalité séparée', () => {
      const { component, fill, http, fixture, text } = create(['can_tuition_create', 'can_tuition_fee_type_read', 'can_payment_plan_create']);
      fill({ scope: 'SCHOOL_CLASS' });
      component['selectedClassIds'].set(['class-1', 'class-2']);
      component['paymentDraft'].update(draft => ({ ...draft, mode: 'INSTALLMENTS', deposit: 25000, depositRequired: true,
        items: [
          { id: 1, label: 'Premier solde', value: 50000, percentage: false, dueDate: '2027-01-15', requiredAtEnrollment: false },
          { id: 2, label: 'Dernier solde', value: 50000, percentage: false, dueDate: '2027-06-30', requiredAtEnrollment: false },
        ] }));
      component['goTo'](3);
      fixture.detectChanges();
      expect(text()).toContain('Calendrier des versements par élève');
      expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(3);
      expect(component['paymentPreview']().total).toBe(125000);
      let emitted = 0;
      fixture.componentInstance.created.subscribe(() => emitted++);
      component['submit']();
      component['submit']();
      const request = http.expectOne(item => item.method === 'POST');
      expect(request.request.url).toContain('/tuition-fees');
      expect(request.request.body.dueDate).toBe('2027-06-30');
      expect(request.request.body.schoolClassIds).toEqual(['class-1', 'class-2']);
      expect(request.request.body.paymentTerms.mode).toBe('INSTALLMENTS');
      expect(request.request.body.paymentTerms.deposit).toEqual({ amount: 25000 });
      expect(request.request.body.paymentTerms.installments.length).toBe(2);
      expect(emitted).toBe(0);
      request.flush({ fee: { id: 'fee', name: 'Scolarité T1' }, chargesCreated: 62 });
      expect(emitted).toBe(1);
      http.expectNone(item => item.url.endsWith('/payment-plans'));
      http.verify();
    });

    it('bloque un échéancier incomplet et conserve la saisie après une erreur serveur', () => {
      const { component, fill, http } = create(['can_tuition_create', 'can_tuition_fee_type_read', 'can_payment_plan_create']);
      fill();
      component['paymentDraft'].update(draft => ({ ...draft, mode: 'INSTALLMENTS', items: [] }));
      component['submit']();
      http.expectNone(item => item.method === 'POST');
      component['paymentDraft'].update(draft => ({ ...draft, mode: 'DEFERRED' }));
      component['submit']();
      http.expectOne(item => item.method === 'POST').flush({}, { status: 400, statusText: 'Bad Request' });
      expect(component['isSaving']()).toBeFalse();
      expect(component['paymentDraft']().mode).toBe('DEFERRED');
      expect(component['name']()).toBe('Scolarité T1');
      expect(component['error']()).toContain('invalides');
    });

    it('ne transmet aucune règle sans la permission correspondante', () => {
      const { component, fill, http, fixture, text } = create(['can_tuition_create', 'can_tuition_fee_type_read']);
      fill();
      component['goTo'](3);
      fixture.detectChanges();
      expect(text()).toContain('Les règles de règlement existantes');
      expect(text()).not.toContain('Calendrier des versements par élève');
      component['paymentDraft'].update(draft => ({ ...draft, mode: 'DEFERRED' }));
      component['submit']();
      http.expectNone(item => item.method === 'POST');
      component['paymentDraft'].update(draft => ({ ...draft, mode: 'FULL' }));
      component['submit']();
      const request = http.expectOne(item => item.method === 'POST');
      expect(request.request.body.paymentTerms).toBeUndefined();
      request.flush({ fee: { name: 'Scolarité T1' }, chargesCreated: 0 });
      http.verify();
    });
  });

  describe('création rapide d’un type de frais', () => {
    it('ouvre le formulaire depuis le bouton dédié sans changer le type courant', () => {
      const { fixture, component, button } = create();
      component['feeTypeId'].set('fee-type-1');
      fixture.detectChanges();
      button('Nouveau type de frais').click();
      fixture.detectChanges();
      expect(component['creatingType']()).toBeTrue();
      expect(component['feeTypeId']()).toBe('fee-type-1');
      expect(fixture.nativeElement.querySelector('[aria-label="Nouveau type de frais"]')).not.toBeNull();
    });

    // NgModel ecrit la valeur du select sur une micro-tache : l'attente est necessaire.
    it('réaffiche dans le sélecteur le type créé, et non le type précédent', async () => {
      const { fixture, component, http, select } = create();
      // Reproduit onFeeTypeCreated du workspace : la liste est complétée dans le même tour.
      const types = [TYPE, { ...TYPE, id: 'fee-type-2', code: 'CANTEEN', name: 'Cantine' }];
      component['feeTypeCreated'].subscribe((type: unknown) => {
        types.push(type as typeof TYPE);
        fixture.componentRef.setInput('feeTypes', [...types]);
      });
      component['openTypeForm']();
      component['newTypeCode'].set('TRANSPORT');
      component['newTypeName'].set('Transport');
      component['saveType']();
      const created = { ...TYPE, id: 'fee-type-3', code: 'TRANSPORT', name: 'Transport' };
      http.expectOne(item => item.method === 'POST').flush(created);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(component['feeTypeId']()).toBe('fee-type-3');
      expect(select('feeTypeId').value).toBe('fee-type-3');
    });

    it('crée le type, le présélectionne et le signale au parent', () => {
      const { http, component } = create();
      const emitted: unknown[] = [];
      component['feeTypeCreated'].subscribe((type: unknown) => emitted.push(type));
      component['openTypeForm']();
      component['newTypeCode'].set('transport');
      component['newTypeName'].set('Transport scolaire');
      component['saveType']();
      const request = http.expectOne(item => item.method === 'POST' && item.url.endsWith('/establishments/school-1/tuition-fee-types'));
      expect(request.request.body).toEqual({ code: 'TRANSPORT', name: 'Transport scolaire' });
      const created = { ...TYPE, id: 'fee-type-3', code: 'TRANSPORT', name: 'Transport scolaire' };
      request.flush(created);
      expect(emitted).toEqual([created]);
      expect(component['feeTypeId']()).toBe('fee-type-3');
      expect(component['creatingType']()).toBeFalse();
    });

    it('ferme le formulaire quand un type existant est choisi dans le sélecteur', () => {
      const { fixture, component, select } = create();
      component['openTypeForm']();
      component['newTypeCode'].set('TRANSPORT');
      fixture.detectChanges();
      expect(component['creatingType']()).toBeTrue();
      const control = select('feeTypeId');
      control.value = 'fee-type-2';
      control.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(component['feeTypeId']()).toBe('fee-type-2');
      expect(component['creatingType']()).toBeFalse();
      expect(fixture.nativeElement.querySelector('[aria-label="Nouveau type de frais"]')).toBeNull();
    });

    it('conserve le formulaire pendant l’enregistrement du type', () => {
      const { fixture, component, http, select } = create();
      component['openTypeForm']();
      component['newTypeCode'].set('TRANSPORT');
      component['newTypeName'].set('Transport');
      component['saveType']();
      fixture.detectChanges();
      const control = select('feeTypeId');
      control.value = 'fee-type-2';
      control.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(component['creatingType']()).toBeTrue();
      http.expectOne(item => item.method === 'POST').flush({ ...TYPE, id: 'fee-type-3', code: 'TRANSPORT', name: 'Transport' });
    });

    it('refuse un code invalide ou déjà existant sans appel API', () => {
      const { http, component } = create();
      component['openTypeForm']();
      component['newTypeCode'].set('1 mauvais');
      component['newTypeName'].set('Libellé');
      component['saveType']();
      expect(component['typeError']()).toContain('code valide');
      component['newTypeCode'].set('tuition');
      component['saveType']();
      expect(component['typeError']()).toContain('existe déjà');
      http.expectNone(item => item.method === 'POST');
    });

    it('masque le bouton de création sans permission', () => {
      const { fixture, component, buttons } = create(['can_tuition_create', 'can_tuition_fee_type_read']);
      expect(buttons().some(item => /Nouveau type de frais/.test(item.textContent ?? ''))).toBeFalse();
      expect(fixture.nativeElement.querySelector('option[value="__new__"]')).toBeNull();
      component['openTypeForm']();
      component['newTypeCode'].set('TRANSPORT');
      component['newTypeName'].set('Transport');
      component['saveType']();
      TestBed.inject(HttpTestingController).expectNone(item => item.method === 'POST');
    });
  });

  it('ferme sans confirmation quand rien n’a été saisi', () => {
    const { component } = create();
    let closed = 0;
    component['closed'].subscribe(() => closed++);
    component['requestClose']();
    expect(closed).toBe(1);
  });

  it('ferme sans confirmation quand seul le type unique a été présélectionné', () => {
    const { component } = create(undefined, [TYPE]);
    let closed = 0;
    component['closed'].subscribe(() => closed++);
    component['requestClose']();
    expect(closed).toBe(1);
  });

  it('demande confirmation pour le type, la devise, la portée, les classes et l’élève', () => {
    const cas: ((component: TuitionFeeWizardComponent) => void)[] = [
      component => component['feeTypeId'].set('fee-type-2'),
      component => component['currency'].set('XAF'),
      component => component['scope'].set('SCHOOL_CLASS'),
      component => component['toggleClass']('class-1', true),
      component => component['studentId'].set('student-1'),
    ];
    for (const saisir of cas) {
      const { fixture, component } = create();
      saisir(component);
      fixture.detectChanges();
      let closed = 0;
      component['closed'].subscribe(() => closed++);
      component['requestClose']();
      expect(closed).toBe(0);
      TestBed.resetTestingModule();
    }
  });

  it('désactive la création sans la permission, au lieu d’un bouton sans effet', () => {
    const { fixture, component, http, button } = create(['can_tuition_fee_type_read']);
    component['name'].set('Scolarité T1');
    component['feeTypeId'].set('fee-type-1');
    component['amount'].set(125000);
    component['paymentDraft'].update(draft => ({ ...draft, dueDate: '2026-10-31' }));
    component['step'].set(3);
    fixture.detectChanges();
    expect(button('Créer le frais').disabled).toBeTrue();
    component['submit']();
    http.expectNone(item => item.method === 'POST');
  });

  it('suit le modèle du type de frais sans lui substituer un règlement propre', () => {
    const { fixture, http, component, fill } = create(['can_tuition_create', 'can_tuition_fee_type_read', 'can_payment_plan_create']);
    fixture.componentRef.setInput('paymentPlans', [{ id: 'plan', feeTypeId: 'fee-type-1', feeId: null, academicYearId: null, enabled: true, name: 'Trois tranches', terms: { mode: 'INSTALLMENTS', chargeMode: 'ANNUAL', installments: [] } }]);
    fill();
    expect(component['usesModel']()).toBeTrue();
    component['submit']();
    const request = http.expectOne(item => item.method === 'POST' && item.url.endsWith('/tuition-fees'));
    expect(request.request.body.paymentTerms).toBeUndefined();
    expect(request.request.body.dueDate).toBe('2026-10-31');
    request.flush(null, { status: 500, statusText: 'Error' });
    component['setOwnRules'](true);
    component['submit']();
    expect(http.expectOne(item => item.method === 'POST' && item.url.endsWith('/tuition-fees')).request.body.paymentTerms.mode).toBe('FULL');
  });

  it('exige la description d’un frais de type Autres', () => {
    const { http, component, fill } = create(undefined, [{ ...TYPE, code: 'AUTRES', name: 'Autres' }]);
    fill();
    expect(component['isValid'](1)).toBeFalse();
    component['description'].set('Tenue');
    expect(component['isValid'](1)).toBeTrue();
    component['submit']();
    expect(http.expectOne(item => item.method === 'POST' && item.url.endsWith('/tuition-fees')).request.body.description).toBe('Tenue');
  });

  for (const allowed of [true, false]) {
    it(`${allowed ? 'demande' : 'explique sans le demander'} le motif d’approbation d’un report refusé`, () => {
      const { fixture, http, component, text, fill } = create(['can_tuition_create', 'can_tuition_fee_type_read', ...(allowed ? ['can_payment_schedule_override'] : [])]);
      fill();
      component['step'].set(3);
      component['submit']();
      const url = (request: { method: string; url: string }) => request.method === 'POST' && request.url.endsWith('/tuition-fees');
      const first = http.expectOne(url);
      expect(first.request.body.deferralApprovalReason).toBeUndefined();
      first.flush({ detail: 'This deferral requires approval by an authorized user and a reason' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();
      expect(!!fixture.nativeElement.querySelector('textarea[name="deferralApprovalReason"]')).toBe(allowed);
      expect(text()).toContain(allowed ? 'Motif d’approbation du report' : 'Votre compte ne permet pas de l’accorder');
      component['submit']();
      http.expectNone(url);
      if (!allowed) return;
      component['deferralReason'].set(' Accord ');
      component['submit']();
      expect(http.expectOne(url).request.body.deferralApprovalReason).toBe('Accord');
    });
  }

  describe('modification', () => {
    const FEE = { id: 'fee-1', establishmentId: 'school-1', academicYearId: 'year-1', name: 'Scolarité', feeTypeId: 'fee-type-1', feeTypeCode: 'TUITION', feeTypeName: 'Scolarité', amount: 100000,
      currency: 'XAF', dueDate: '2026-12-12', scope: 'SCHOOL_CLASS', schoolClassId: 'class-1', schoolClassIds: ['class-1'], studentId: null, createdAt: '', billed: false } as TuitionFee;
    const TERMS = previewFeePayment({ ...newFeePayment(), mode: 'INSTALLMENTS', items: [
      { id: 1, label: 'T1', value: 50, percentage: true, dueDate: '2026-10-31', requiredAtEnrollment: true }, { id: 2, label: 'T2', value: 50, percentage: true, dueDate: '2026-12-12', requiredAtEnrollment: false }
    ] }, 100000, '2026-09-01', '2027-06-30').terms!;
    const plan = (overrides: Partial<PaymentPlan> = {}) => ({ id: 'plan-1', establishmentId: 'school-1', feeTypeId: 'fee-type-1', feeId: 'fee-1', academicYearId: 'year-1', name: 'Scolarité', defaultPlan: true, enabled: true,
      // Écriture du serveur : valeurs par défaut explicites.
      terms: { ...TERMS, depositDate: null, maximumDeferred: null, deferralApprovalRequired: false, partialPaymentPolicy: 'ALLOWED', discountOffer: null } as PaymentPlanTerms, ...overrides }) as PaymentPlan;
    const ALL = ['can_tuition_create', 'can_tuition_fee_type_read', 'can_tuition_fee_type_create', 'can_payment_plan_create', 'can_payment_plan_read', 'can_payment_plan_delete'];

    function edit(fee: Partial<TuitionFee> = {}, plans: PaymentPlan[] = [], permissions = ALL) {
      const opened = create(permissions);
      opened.fixture.destroy();
      const fixture = TestBed.createComponent(TuitionFeeWizardComponent);
      for (const [name, value] of Object.entries({ establishmentId: 'school-1', academicYearId: 'year-1', academicYearStartsOn: '2026-09-01', academicYearEndsOn: '2027-06-30', classes: CLASSES,
        students: [STUDENT], feeTypes: [TYPE, { ...TYPE, id: 'fee-type-2', code: 'CANTEEN', name: 'Cantine' }], paymentPlans: plans, fee: { ...FEE, ...fee } })) fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      const root = fixture.nativeElement as HTMLElement;
      const save = () => { component['submit'](); return opened.http.expectOne(request => request.method === 'PUT' && request.url.endsWith('/tuition-fees/fee-1')).request.body; };
      const show = (step: number) => { component['goTo'](step); fixture.detectChanges(); return root.textContent ?? ''; };
      return { fixture, component, root, save, show, http: opened.http };
    }

    it('reprend tous les champs du formulaire de création, préremplis', () => {
      const { component, root, save, show } = edit({}, [plan()]);
      expect(root.textContent).toContain('Modifier le frais');
      for (const name of ['feeName', 'feeTypeId', 'feeDescription', 'feeAmount', 'feeCurrency']) expect(root.querySelector(`[name="${name}"]`)).withContext(name).not.toBeNull();
      expect(component['paymentDraft']().items.map(item => item.label)).toEqual(['T1', 'T2']);
      expect(show(3)).toContain('T2');
      component['name'].set('Scolarité 2026');
      expect(save()).toEqual({ name: 'Scolarité 2026', feeTypeId: 'fee-type-1', description: null, amount: 100000, currency: 'XAF', dueDate: '2026-12-12', schoolClassIds: ['class-1'], studentId: null });
    });

    it('envoie le type, la portée et le nouveau règlement', () => {
      const { component, save, show } = edit({}, [plan()]);
      component['selectType']('fee-type-2');
      component['selectScope']('ACADEMIC_YEAR');
      component['paymentDraft'].set({ ...newFeePayment(), dueDate: '2027-01-15' });
      expect(show(3)).toContain('32 élèves déjà inscrits');
      const body = save();
      expect(body).toEqual(jasmine.objectContaining({ feeTypeId: 'fee-type-2', schoolClassIds: [], studentId: null, dueDate: '2027-01-15' }));
      expect(body.paymentTerms.mode).toBe('FULL');
    });

    it('retire le règlement propre lorsque le frais suit le modèle du type', () => {
      const { component, save } = edit({}, [plan(), plan({ id: 'plan-2', feeId: null })]);
      expect(component['usesModel']()).toBeFalse();
      component['setOwnRules'](false);
      const body = save();
      expect(body.removePaymentTerms).toBeTrue();
      expect(body.paymentTerms).toBeUndefined();
    });

    it('garde un règlement que le formulaire ne sait pas représenter', () => {
      const { component, save, show } = edit({}, [plan({ terms: { ...TERMS, deferralApprovalRequired: true } })]);
      expect(show(2)).toContain('Garder le règlement actuel');
      component['setOwnRules'](true);
      expect(component['ownTerms']()).toBeTrue();
      component['keepRules']();
      const body = save();
      expect(body.paymentTerms).toBeUndefined();
      expect(body.dueDate).toBe('2026-12-12');
    });

    it('garde le règlement illisible pour ce compte', () => {
      expect(edit({}, [], ['can_tuition_create', 'can_tuition_fee_type_read', 'can_payment_plan_create']).component['keepsRules']()).toBeTrue();
    });

    it('fige ce qu’un élève doit déjà, sauf le nom, la description et l’ajout de classes', async () => {
      const { fixture, component, root, save, show } = edit({ billed: true }, [plan()]);
      await fixture.whenStable();
      const field = (name: string) => root.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
      for (const name of ['feeTypeId', 'feeAmount', 'feeCurrency']) expect(field(name).disabled).withContext(name).toBeTrue();
      expect(field('feeName').disabled).toBeFalse();
      expect([...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map(box => box.disabled)).toEqual([true, false]);
      component['toggleAllClasses']();
      component['toggleAllClasses']();
      expect(component['selectedClassIds']()).toEqual(['class-1']);
      component['toggleClass']('class-2', true);
      component['selectScope']('ACADEMIC_YEAR');
      expect(show(2)).toContain('ne change plus ici');
      expect(root.querySelector('app-fee-payment-editor')!.closest('fieldset')!.disabled).toBeTrue();
      const body = save();
      expect(body).toEqual(jasmine.objectContaining({ amount: 100000, dueDate: '2026-12-12', schoolClassIds: ['class-1', 'class-2'] }));
      expect(body.paymentTerms).toBeUndefined();
    });

    it('accepte un type désactivé et une autre devise déjà enregistrés', () => {
      expect(edit({ feeTypeId: 'old', feeTypeCode: 'OLD', currency: 'USD' }).component['isValid'](1)).toBeTrue();
    });

    it('explique un refus et ne demande confirmation qu’après une saisie', () => {
      const { fixture, component, root, show, http } = edit();
      const closed = jasmine.createSpy();
      component.closed.subscribe(closed);
      component['requestClose']();
      expect(closed).toHaveBeenCalledTimes(1);
      show(3);
      component['submit']();
      http.expectOne(request => request.method === 'PUT').flush({ code: 'FEE_ALREADY_BILLED' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();
      expect(root.textContent).toContain('Un élève doit maintenant ce frais');
      component['name'].set('Autre');
      component['requestClose']();
      expect(closed).toHaveBeenCalledTimes(1);
    });
  });
});
