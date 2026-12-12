import { providePermissionFixture } from '../../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TuitionWorkspaceComponent } from './tuition-workspace.component';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { TuitionFee, type PaymentReceipt } from '../../../models/tuition/tuition.model';

const FEE_TYPE = { id: 'fee-type-1', establishmentId: 'school-1', code: 'TUITION', name: 'Frais de scolarité', enabled: true, createdAt: '', updatedAt: '' };

describe('TuitionWorkspaceComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [TuitionWorkspaceComponent],
    providers: [providePermissionFixture(['can_payment_plan_read', 'can_tuition_fee_type_read', 'can_student_read', 'can_tuition_read', 'can_tuition_create', 'can_tuition_apply', 'can_tuition_outstanding_read', 'can_tuition_fee_type_create', 'can_tuition_fee_type_update', 'can_tuition_fee_type_delete', 'can_payment_method_update', 'can_payment_method_delete', 'can_payment_record', 'can_payment_receipt_read']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
  }));

  function create(classes: unknown[] = []) {
    const fixture = TestBed.createComponent(TuitionWorkspaceComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('classes', classes);
    fixture.detectChanges();
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/payment-methods')).flush([]);
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/tuition-fee-types')).flush([FEE_TYPE]);
    http.expectOne((request) => request.url.endsWith('/establishments/school-1/school-years/year-1/tuition-fees')).flush([]);
    fixture.detectChanges();
    return { fixture, http };
  }

  function openTab(fixture: ComponentFixture<TuitionWorkspaceComponent>, index: number) {
    (fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button')[index] as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('retire l’onglet Modalités même lorsque l’utilisateur possède son ancien droit de lecture', () => {
    const { fixture, http } = create();
    const tabs = Array.from(fixture.nativeElement.querySelectorAll('nav[aria-label="Rubriques financières"] button') as NodeListOf<HTMLButtonElement>);
    expect(tabs.map(tab => tab.textContent?.trim())).toContain('Frais');
    expect(tabs.map(tab => tab.textContent?.trim())).not.toContain('Modalités');
    expect(fixture.nativeElement.querySelector('app-payment-plan-manager')).toBeNull();
    http.expectNone(request => request.url.endsWith('/payment-plans'));
    http.verify();
  });

  it('n’affiche qu’une rubrique à la fois et laisse les créances hors de l’espace financier', () => {
    const { fixture, http } = create();

    // Les encaissements vivent désormais dans app-outstanding-charges, hors de ce composant.
    expect(fixture.nativeElement.textContent).not.toContain('Créances et soldes à régler');
    expect(fixture.nativeElement.querySelector('app-outstanding-charges')).toBeNull();

    expect(fixture.nativeElement.textContent).toContain('Définir un frais scolaire');
    expect(fixture.nativeElement.textContent).toContain('Nouveau frais');
    expect(fixture.nativeElement.querySelector('app-tuition-fee-wizard')).toBeNull();

    openTab(fixture, 1);
    expect(fixture.nativeElement.textContent).toContain('Historique d’un élève');
    expect(fixture.nativeElement.textContent).not.toContain('Définir un frais scolaire');

    openTab(fixture, 2);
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
    openTab(fixture, 1);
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

});
