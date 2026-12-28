import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { Student } from '../../../models/student/student.model';
import type { PaymentHistoryEntry } from '../../../models/tuition/tuition.model';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { PaymentHistoryComponent } from './payment-history.component';

const ENTRY: PaymentHistoryEntry = {
  id: 'payment-1', receiptNumber: 'REC-1', studentId: 'student-1', studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace',
  schoolClassId: 'class-1', schoolClassName: 'Sixième', chargeId: 'charge-1', feeId: 'fee-1', feeName: 'Scolarité T1', feeTypeName: 'Scolarité',
  amount: 100, reversedAmount: 40, currency: 'XAF', paymentMethodCode: 'CASH', paymentMethodName: 'Espèces', reference: null,
  receivedAt: '2026-12-05T10:00:00Z', recordedBy: 'operator', description: null
};

describe('PaymentHistoryComponent', () => {
  let fixture: ComponentFixture<PaymentHistoryComponent>;
  let http: HttpTestingController;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent!.replace(/\s+/g, ' ');
  const next = () => http.expectOne(request => request.url.endsWith('/establishments/school-1/school-years/year-1/payments'));
  const page = (content: PaymentHistoryEntry[]) => ({ ...pageOf(content), totals: content.length ? [{ currency: 'XAF', received: 5000, reversed: 40 }] : [] });

  function create(permissions = ['can_tuition_read', 'can_payment_receipt_read']) {
    TestBed.configureTestingModule({
      providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(PaymentHistoryComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.componentRef.setInput('classes', [{ id: 'class-1', name: 'Sixième', series: null }]);
    fixture.componentRef.setInput('feeTypes', [{ id: 'type-1', name: 'Scolarité' }]);
    fixture.detectChanges();
  }

  function choose(name: string, value: string) {
    const field = root().querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
    field.value = value;
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('affiche les paiements, leurs totaux et les remboursements', () => {
    create();
    const request = next();
    expect(request.request.params.get('size')).toBe('10');
    request.flush(page([ENTRY]));
    fixture.detectChanges();
    expect(text()).toContain('Ada Lovelace');
    expect(text()).toContain('Espèces');
    expect(text()).toContain('Remboursé : 40 FCFA');
    expect(text()).toContain('Reçu : 5 000 FCFA');
  });

  it('confie au serveur la classe, le type de frais, la période et le nom', async () => {
    create();
    next().flush(page([ENTRY]));
    await fixture.whenStable();
    jasmine.clock().install();
    try {
      choose('paymentClass', 'class-1'); next().flush(page([ENTRY]));
      choose('paymentFeeType', 'type-1'); next().flush(page([ENTRY]));
      choose('paymentFrom', '2026-12-01'); next().flush(page([ENTRY]));
      choose('paymentTo', '2026-12-31'); next().flush(page([ENTRY]));
      choose('paymentSearch', 'Ada');
      jasmine.clock().tick(400);
      const request = next();
      const params = request.request.params;
      expect(params.keys().map(key => `${key}=${params.get(key)}`).sort()).toEqual(
        ['feeTypeId=type-1', 'from=2026-12-01', 'page=0', 'schoolClassId=class-1', 'search=Ada', 'size=10', 'to=2026-12-31']);
      request.flush(page([]));
      fixture.detectChanges();
      expect(text()).toContain('Aucun paiement ne correspond à ces filtres');
    } finally { jasmine.clock().uninstall(); }
  });

  it('refuse une période inversée sans interroger le serveur', async () => {
    create();
    next().flush(page([ENTRY]));
    await fixture.whenStable();
    choose('paymentFrom', '2026-12-31'); next().flush(page([]));
    choose('paymentTo', '2026-12-01');
    expect(text()).toContain('La date de début doit précéder la date de fin');
  });

  it('ouvre le dossier de l’élève et masque les reçus sans permission', () => {
    create(['can_tuition_read']);
    next().flush(page([ENTRY]));
    fixture.detectChanges();
    const opened: Student[] = [];
    fixture.componentInstance.studentSelected.subscribe(student => opened.push(student));
    expect(root().querySelector('tbody th button')).toBeNull();
    const items = [...root().querySelectorAll<HTMLButtonElement>('tbody [role="menu"] button')];
    expect(items.map(item => item.textContent?.trim())).toEqual(['Voir le dossier de l’élève']);
    items[0].click();
    expect(opened).toEqual([{ id: 'student-1', establishmentId: 'school-1', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true }]);
  });
});
