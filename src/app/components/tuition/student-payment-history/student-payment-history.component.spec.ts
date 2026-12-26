import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { Student } from '../../../models/student/student.model';
import type { PaymentReceipt, StudentFeeCharge, TuitionPayment } from '../../../models/tuition/tuition.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { StudentPaymentHistoryComponent } from './student-payment-history.component';

const ADA = { id: 'student-1', establishmentId: 'school-1', studentNumber: 'STU-1', firstName: 'Ada', lastName: 'Lovelace', enabled: true } as Student;

function payment(index: number, extra: Partial<TuitionPayment> = {}): TuitionPayment {
  return { id: `payment-${index}`, receiptNumber: `REC-${index}`, amount: 10, currency: 'XAF', paymentMethodCode: 'CASH', paymentMethodName: 'Espèces', reference: null,
    receivedAt: `2026-12-${String(index).padStart(2, '0')}T10:00:00Z`, recordedBy: 'operator', ...extra };
}

function charge(extra: Partial<StudentFeeCharge> = {}): StudentFeeCharge {
  return { id: 'charge-1', feeId: 'fee-1', establishmentId: 'school-1', academicYearId: 'year-1', studentId: 'student-1', studentNumber: 'STU-1',
    studentFirstName: 'Ada', studentLastName: 'Lovelace', name: 'Scolarité T1', amount: 100, currency: 'XAF', dueDate: '2027-01-15',
    totalPaid: 30, balance: 70, overdue: false, payments: [], ...extra };
}

describe('StudentPaymentHistoryComponent', () => {
  let fixture: ComponentFixture<StudentPaymentHistoryComponent>;
  let http: HttpTestingController;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent!.replace(/\s+/g, ' ');
  const chargesUrl = (request: { url: string }) => request.url.endsWith('/school-years/year-1/students/student-1/tuition-fees');

  function create(permissions = ['can_tuition_read', 'can_payment_receipt_read', 'can_student_read']) {
    TestBed.configureTestingModule({
      providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(StudentPaymentHistoryComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('establishmentId', 'school-1');
    fixture.componentRef.setInput('academicYearId', 'year-1');
    fixture.detectChanges();
  }

  function open(charges: StudentFeeCharge[]) {
    fixture.componentInstance['selectStudent'](ADA);
    fixture.detectChanges();
    http.expectOne(chargesUrl).flush(charges);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('invite à choisir un élève par autocomplétion serveur', () => {
    create();
    expect(root().querySelector('app-student-autocomplete label')!.textContent).toContain('Rechercher un élève');
    expect(root().querySelector('app-student-autocomplete input[role="combobox"]')).not.toBeNull();
    expect(text()).toContain('Choisissez un élève');
  });

  it('charge l’historique de l’élève choisi et le vide quand la saisie change', () => {
    create();
    open([charge()]);
    expect(text()).toContain('Scolarité T1');
    fixture.componentInstance.student.set(null);
    fixture.detectChanges();
    expect(text()).not.toContain('Scolarité T1');
  });

  it('ignore un élève d’un autre établissement', () => {
    create();
    fixture.componentInstance['selectStudent']({ ...ADA, establishmentId: 'other' });
    fixture.detectChanges();
    http.expectNone(chargesUrl);
    expect(fixture.componentInstance.student()).toBeNull();
  });

  it('abandonne la réponse de l’élève précédent', () => {
    create();
    fixture.componentInstance['selectStudent'](ADA);
    fixture.detectChanges();
    const previous = http.expectOne(chargesUrl);
    fixture.componentInstance['selectStudent']({ ...ADA, id: 'student-2', firstName: 'Grace' });
    fixture.detectChanges();
    expect(previous.cancelled).toBeTrue();
    http.expectOne(request => request.url.endsWith('/students/student-2/tuition-fees')).flush([]);
    fixture.detectChanges();
    expect(text()).toContain('Aucun frais enregistré pour Grace Lovelace');
  });

  it('résume les montants sans additionner des devises différentes', () => {
    create();
    open([
      charge(),
      charge({ id: 'charge-2', name: 'Cantine', amount: 50, totalPaid: 0, balance: 50, overdue: true, overdueBalance: 20 }),
      charge({ id: 'charge-3', name: 'Voyage', currency: 'EUR', amount: 200, totalPaid: 200, balance: 0 })
    ]);
    const lists = [...root().querySelectorAll('section[aria-labelledby="history-student"] dl')].map(item => item.textContent!.replace(/\s+/g, ' '));
    expect(lists.length).toBe(2);
    expect(lists[0]).toContain('150 FCFA');
    expect(lists[0]).toContain('30 FCFA');
    expect(lists[0]).toContain('120 FCFA');
    expect(lists[0]).toContain('dont 20 FCFA en retard');
    expect(text()).toContain('20 % réglé');
    expect(text()).toContain('100 % réglé');
    expect([...root().querySelectorAll('.status-badge')].map(item => item.textContent)).toEqual(['Partiellement réglé', 'En retard', 'Réglé']);
  });

  it('explique l’écart lorsqu’un paiement a été annulé ou remboursé', () => {
    create();
    open([charge({ totalPaid: 10, balance: 90, payments: [payment(1), payment(2)] })]);
    expect(text()).toContain('10 FCFA ont été annulés ou remboursés');
  });

  it('signale chaque paiement remboursé et affiche la prochaine échéance', () => {
    create();
    open([charge({ nextDueDate: '2027-03-10', payments: [payment(1, { reversedAmount: 4, paymentMethodName: 'Crédit de l’élève' }), payment(2)] })]);
    const rows = [...root().querySelectorAll('section[aria-labelledby="history-payments"] li')].map(row => row.textContent!.replace(/\s+/g, ' '));
    expect(rows[1]).toContain('Remboursé : 4 FCFA');
    expect(rows[1]).toContain('Crédit de l’élève');
    expect(rows[0]).not.toContain('Remboursé');
    expect(text()).toContain('prochaine échéance le 10');
  });

  it('ne présente pas comme réglé un frais fermé par l’annulation de l’inscription', () => {
    create();
    open([charge({ balance: 0, closedByCancellation: true })]);
    expect(root().querySelector('.status-badge')!.textContent).toBe('Inscription annulée');
    expect(text()).toContain('solde annulé avec l’inscription');
  });

  it('liste les paiements de tous les frais, du plus récent au plus ancien, dix par page', () => {
    create();
    const numbers = Array.from({ length: 12 }, (_, index) => index + 1);
    open([
      charge({ payments: numbers.filter(n => n % 2).map(n => payment(n)) }),
      charge({ id: 'charge-2', name: 'Cantine', payments: numbers.filter(n => !(n % 2)).map(n => payment(n)) })
    ]);
    const receipts = () => [...root().querySelectorAll('section[aria-labelledby="history-payments"] button[aria-label^="Voir le reçu"]')]
      .map(button => button.getAttribute('aria-label')!.replace('Voir le reçu ', ''));
    expect(receipts()).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map(n => `REC-${n}`));
    expect(text()).toContain('1–10 sur 12 paiements');
    [...root().querySelectorAll('button')].find(button => button.textContent?.trim() === 'Suivant')!.click();
    fixture.detectChanges();
    expect(receipts()).toEqual(['REC-2', 'REC-1']);
    expect(text()).toContain('11–12 sur 12 paiements');
  });

  it('ouvre le reçu dans une fenêtre et propose son PDF', () => {
    const files = jasmine.createSpyObj<FileDownloadService>('FileDownloadService', ['save']);
    TestBed.overrideProvider(FileDownloadService, { useValue: files });
    create();
    open([charge({ payments: [payment(1)] })]);
    root().querySelector<HTMLButtonElement>('button[aria-label="Voir le reçu REC-1"]')!.click();
    http.expectOne(request => request.url.endsWith('/payments/payment-1/receipt')).flush({
      paymentId: 'payment-1', receiptNumber: 'REC-1', establishmentId: 'school-1', studentId: 'student-1',
      studentNumber: 'STU-1', studentFirstName: 'Ada', studentLastName: 'Lovelace', feeName: 'Scolarité',
      amountPaid: 30, currency: 'XAF', paymentMethodCode: 'CASH', paymentMethodName: 'Espèces', reversedAmount: 30, reference: null, receivedAt: '2026-12-05T10:00:00Z',
      recordedBy: 'operator', chargeAmount: 100, balanceAfterPayment: 70, dueDate: '2027-01-15'
    } satisfies PaymentReceipt);
    fixture.detectChanges();
    const dialog = root().querySelector('dialog')!;
    expect(dialog.textContent).toContain('Reçu REC-1');
    expect(dialog.textContent).toContain('Espèces');
    expect(dialog.textContent).toContain('Annulé ou remboursé');
    const download = dialog.querySelector<HTMLButtonElement>('app-payment-receipt-download button')!;
    expect(download.textContent).toContain('Télécharger le reçu PDF');
    download.click();
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    http.expectOne(request => request.url.endsWith('/payments/payment-1/receipt/pdf')).flush(pdf);
    expect(files.save).toHaveBeenCalledOnceWith(pdf, 'recu-REC-1.pdf');
  });

  it('signale dans une notification un reçu inaccessible', () => {
    create();
    const error = spyOn(TestBed.inject(ToastService), 'error');
    open([charge({ payments: [payment(1)] })]);
    root().querySelector<HTMLButtonElement>('button[aria-label="Voir le reçu REC-1"]')!.click();
    http.expectOne(request => request.url.endsWith('/payments/payment-1/receipt')).flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(error).toHaveBeenCalledTimes(1);
    expect(root().querySelector('dialog')).toBeNull();
  });

  it('masque l’accès au reçu sans la permission', () => {
    create(['can_tuition_read']);
    open([charge({ payments: [payment(1)] })]);
    expect(text()).toContain('Reçu REC-1');
    expect(root().querySelector('button[aria-label^="Voir le reçu"]')).toBeNull();
  });

  it('permet de réessayer après un échec de chargement', () => {
    create();
    fixture.componentInstance['selectStudent'](ADA);
    fixture.detectChanges();
    http.expectOne(chargesUrl).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    root().querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    http.expectOne(chargesUrl).flush([charge()]);
    fixture.detectChanges();
    expect(text()).toContain('Scolarité T1');
  });
});
