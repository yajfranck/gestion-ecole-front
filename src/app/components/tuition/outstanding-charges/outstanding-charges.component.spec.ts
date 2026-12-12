import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import type { StudentFeeCharge } from '../../../models/tuition/tuition.model';
import { OutstandingChargesComponent } from './outstanding-charges.component';

describe('OutstandingChargesComponent', () => {
  const charge: StudentFeeCharge = {
    id: 'charge-1', feeId: 'fee-1', establishmentId: 'school', academicYearId: 'year', studentId: 'student-1',
    studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace', name: 'Scolarité T1',
    amount: 100, currency: 'XAF', dueDate: '2027-01-15', totalPaid: 30, balance: 70, overdue: false, payments: []
  };

  const secondCharge: StudentFeeCharge = { ...charge, id: 'charge-2', feeId: 'fee-2', name: 'Cantine T1', amount: 40, dueDate: '2027-02-10', totalPaid: 0, balance: 40 };

  function mount(permissions = ['can_tuition_read', 'can_tuition_outstanding_read', 'can_payment_record']) {
    TestBed.configureTestingModule({
      imports: [OutstandingChargesComponent],
      providers: [providePermissionFixture(permissions, ['school']), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(OutstandingChargesComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('academicYearId', 'year');
    fixture.detectChanges();
    return { fixture, http };
  }

  function settle(http: HttpTestingController, charges: StudentFeeCharge[] = [charge]) {
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([{ code: 'CASH', name: 'Espèces', enabled: true }]);
    http.expectOne((request) => request.url.endsWith('/school-years/year/tuition-fees/outstanding')).flush(charges);
  }

  it('charge les créances de l’année et les moyens de paiement du périmètre', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('Scolarité T1');
    http.verify();
  });

  it('demande le frais à régler avant d’afficher le formulaire de paiement', () => {
    const { fixture, http } = mount();
    settle(http, [charge, secondCharge]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component['startPayment'](charge);
    fixture.detectChanges();

    // Étape 1 : les deux créances de l'élève sont proposées, aucun champ de paiement n'est affiché.
    expect(component['paymentStep']()).toBe('fee');
    expect(component['studentCharges']().map((item) => item.id)).toEqual(['charge-1', 'charge-2']);
    expect(fixture.nativeElement.textContent).toContain('Quel frais souhaitez-vous encaisser');
    expect(fixture.nativeElement.textContent).not.toContain('Montant reçu');

    // Changer de frais met à jour le montant proposé, puis le formulaire apparaît.
    component['selectFee'](secondCharge);
    expect(component['paymentChargeId']()).toBe('charge-2');
    expect(component['paymentAmount']).toBe(40);
    component['confirmFee']();
    fixture.detectChanges();
    expect(component['paymentStep']()).toBe('payment');
    expect(fixture.nativeElement.textContent).toContain('Montant reçu');
    expect(fixture.nativeElement.textContent).toContain('Cantine T1');

    // Le retour en arrière conserve la fenêtre ouverte sur le même élève.
    component['backToFee']();
    expect(component['paymentStep']()).toBe('fee');
    expect(component['paymentStudentId']()).toBe('student-1');
    component['cancelPayment']();
    http.verify();
  });

  it('ne propose pas un frais bloqué par l’ordre de paiement', () => {
    const { fixture, http } = mount();
    const blocked: StudentFeeCharge = { ...secondCharge, paymentEligibility: { enabled: true, mode: 'FULL_PAYMENT', priority: 2, blocked: true, blockingFees: [{ chargeId: 'charge-1', name: 'Scolarité T1', priority: 1, remainingDue: 70, remainingTotal: 70, currency: 'XAF' }] } };
    settle(http, [charge, blocked]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component['startPayment'](charge);
    component['selectFee'](blocked);

    expect(component['paymentChargeId']()).toBe('charge-1');
    expect(component['chargeSummary'](blocked)).toContain('réglez d’abord Scolarité T1');
    http.verify();
  });

  it('enregistre un paiement puis recharge les créances', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component['startPayment'](charge);
    component['confirmFee']();
    expect(component['paymentAmount']).toBe(70);
    expect(component['paymentMethodCode']).toBe('CASH');

    component['paymentAmount'] = 20;
    component['recordPayment'](charge);
    const payment = http.expectOne((request) => request.url.endsWith('/students/student-1/tuition-fees/charge-1/payments'));
    expect(payment.request.method).toBe('POST');
    expect(payment.request.body).toEqual({ amount: 20, paymentMethodCode: 'CASH' });
    payment.flush({ id: 'payment-1', receiptNumber: 'REC-1' });

    // Le solde affiché doit venir du serveur, pas d'un calcul local.
    settle(http, [{ ...charge, totalPaid: 50, balance: 50 }]);
    fixture.detectChanges();
    expect(component['paymentChargeId']()).toBeNull();
    expect(component['paymentStudentId']()).toBeNull();
    http.verify();
  });

  it('refuse un montant supérieur au solde sans appeler le serveur', () => {
    const { fixture, http } = mount();
    settle(http);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component['startPayment'](charge);
    component['confirmFee']();
    component['paymentAmount'] = 71;
    component['recordPayment'](charge);

    expect(component['paymentError']()).toContain('ne pas dépasser le solde');
    http.verify();
  });

  it('n’interroge pas les créances sans la permission de lecture', () => {
    const { fixture, http } = mount(['can_tuition_read']);
    http.expectOne((request) => request.url.endsWith('/establishments/school/payment-methods')).flush([]);
    http.expectNone((request) => request.url.endsWith('/tuition-fees/outstanding'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Aucun solde impayé');
    http.verify();
  });

  it('demande un motif lorsque le modèle exige une dérogation', () => {
    const { fixture, http } = mount(['can_tuition_read', 'can_tuition_outstanding_read', 'can_payment_record', 'can_payment_schedule_override']);
    settle(http);
    const component = fixture.componentInstance;
    component['startPayment'](charge); component['confirmFee'](); component['paymentAmount'] = 20; component['recordPayment'](charge);
    const url = (request: { url: string }) => request.url.endsWith('/charge-1/payments');
    http.expectOne(url).flush({ code: 'PAYMENT_DEROGATION_REQUIRED', expectedAmount: 50, currency: 'XAF' }, { status: 409, statusText: 'Conflict' });
    expect(component['derogationRequired']()).toBeTrue();
    component['recordPayment'](charge);
    expect(component['paymentError']()).toContain('motif');
    component['derogationReason'] = 'Accord'; component['recordPayment'](charge);
    expect(http.expectOne(url).request.body).toEqual({ amount: 20, paymentMethodCode: 'CASH', derogationReason: 'Accord' });
  });
});
