import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { TuitionWorkspaceComponent } from './tuition-workspace.component';
import { OutstandingChargesComponent } from '../outstanding-charges/outstanding-charges.component';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { TuitionFee, type PaymentReceipt } from '../../../models/tuition/tuition.model';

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
    http.expectOne((request) => request.url.endsWith('/tuition-fees/outstanding')).flush([]);
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/tuition-fee-types')).flush([FEE_TYPE]);
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/school-years/year-1/tuition-fees')).flush([]);
    fixture.detectChanges();
    if (initialTab) openTab(fixture, initialTab);
    return { fixture, http };
  }

  function openTab(fixture: ComponentFixture<TuitionWorkspaceComponent>, label: string) {
    (Array.from(fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button')) as HTMLButtonElement[]).find(tab => tab.textContent?.trim() === label)!.click();
    fixture.detectChanges();
  }

  it('ouvre Finances sur l’encaissement, avec les soldes à régler', () => {
    const { fixture, http } = create([], '');
    const tabs = Array.from(fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button') as NodeListOf<HTMLButtonElement>);
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Encaissement', 'Frais', 'Modèles de paiement', 'Historique', 'Configuration']);
    // Plus de bloc « Encaisser un frais » : l'encaissement part de la ligne de l'élève.
    expect(fixture.nativeElement.querySelector('app-fee-collection')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Encaisser un frais');
    expect(fixture.nativeElement.textContent).toContain('Créances et soldes à régler');
    http.verify();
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
    http.expectOne(request => request.url.endsWith('/school-years/year-1/tuition-fees')).flush([]);
    http.verify();
  });

  it('n’affiche qu’une rubrique à la fois', () => {
    const { fixture, http } = create();
    expect(fixture.nativeElement.querySelector('app-outstanding-charges')).toBeNull();

    expect(fixture.nativeElement.textContent).toContain('Définir un frais scolaire');
    expect(fixture.nativeElement.textContent).toContain('Nouveau frais');
    expect(fixture.nativeElement.querySelector('app-tuition-fee-wizard')).toBeNull();

    openTab(fixture, 'Historique');
    expect(fixture.nativeElement.textContent).toContain('Historique d’un élève');
    expect(fixture.nativeElement.textContent).not.toContain('Définir un frais scolaire');

    openTab(fixture, 'Configuration');
    http.expectOne(request => request.url.endsWith('/tuition-fee-types/payment-order')).flush({enabled:false,mode:'FULL_PAYMENT',version:0,feeTypes:[{feeTypeId:FEE_TYPE.id,name:FEE_TYPE.name,priority:1,blocking:true}]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Priorité des paiements');
    expect(fixture.nativeElement.textContent).toContain('Moyens de paiement');
    expect(fixture.nativeElement.textContent).toContain('Types de frais');
    expect(fixture.nativeElement.textContent).toContain('TUITION');
    expect(fixture.nativeElement.textContent).not.toContain('Définir un frais scolaire');
    http.verify();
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
  it('propose le PDF depuis le reçu affiché dans l’historique', () => {
    const files = jasmine.createSpyObj<FileDownloadService>('FileDownloadService', ['save']);
    TestBed.overrideProvider(FileDownloadService, { useValue: files });
    const { fixture, http } = create();
    openTab(fixture, 'Historique');
    fixture.componentInstance['receipt'].set({
      paymentId: 'payment-1', receiptNumber: 'REC-1', establishmentId: 'school-1', studentId: 'student',
      studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace', feeName: 'Scolarité',
      amountPaid: 30, currency: 'XAF', paymentMethodCode: 'CASH', reference: null, receivedAt: '2026-12-05T10:00:00Z',
      recordedBy: 'operator', chargeAmount: 100, balanceAfterPayment: 70, dueDate: '2027-01-15',
    } satisfies PaymentReceipt);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('app-payment-receipt-download button') as HTMLButtonElement;
    expect(button.textContent).toContain('Télécharger le reçu PDF');
    button.click();
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    http.expectOne(request => request.url.endsWith('/payments/payment-1/receipt/pdf')).flush(pdf);
    expect(files.save).toHaveBeenCalledOnceWith(pdf, 'recu-REC-1.pdf');
    http.verify();
  });

  describe('historique', () => {
    const ada = { id: 'student-1', establishmentId: 'school-1', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true };
    const charge = { id: 'charge-1', feeId: 'fee-1', establishmentId: 'school-1', academicYearId: 'year-1', studentId: 'student-1', studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace',
      name: 'Scolarité T1', amount: 100, currency: 'XAF', dueDate: '2027-01-15', totalPaid: 30, balance: 70, overdue: false, payments: [] };

    it('recherche l’élève par autocomplétion serveur au lieu d’une liste déroulante', () => {
      const { fixture, http } = create(); openTab(fixture, 'Historique');
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('select#tuition-history-student')).toBeNull();
      const field = root.querySelector<HTMLInputElement>('app-student-autocomplete input[role="combobox"]')!;
      expect(field).not.toBeNull();
      expect(root.querySelector('app-student-autocomplete label')!.textContent).toContain('Rechercher un élève');
      http.verify();
    });

    it('charge l’historique de l’élève choisi et le vide quand la saisie change', () => {
      const { fixture, http } = create(); openTab(fixture, 'Historique');
      const component = fixture.componentInstance;
      component['onHistoryStudentSelected'](ada);
      http.expectOne(r => r.url.endsWith('/school-years/year-1/students/student-1/tuition-fees')).flush([charge]);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Scolarité T1');
      expect(component['historyStudent']()?.id).toBe('student-1');

      component['clearHistoryStudent']();
      fixture.detectChanges();
      expect(component['historyStudentId']()).toBe('');
      expect(fixture.nativeElement.textContent).not.toContain('Scolarité T1');
      http.verify();
    });

    it('ignore un élève d’un autre établissement', () => {
      const { fixture, http } = create(); openTab(fixture, 'Historique');
      fixture.componentInstance['onHistoryStudentSelected']({ ...ada, establishmentId: 'other' });
      http.expectNone(r => r.url.includes('/students/student-1/tuition-fees'));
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
});
