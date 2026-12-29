import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { DocumentVerificationComponent } from './document-verification.component';

describe('DocumentVerificationComponent', () => {
  const receipt = { type: 'PAYMENT_RECEIPT', status: 'VALID', establishmentName: 'Lycée A', establishmentCode: 'LA', academicYearName: '2026-2027', reference: 'REC-1', studentName: 'NGO Awa', subject: 'Scolarité', amount: 50000, currency: 'XAF', reversedAmount: 0, recordedAt: '2026-10-01T10:00:00Z' };

  async function open(answer: object, status = 200) {
    TestBed.configureTestingModule({ imports: [DocumentVerificationComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'abc' }) } } }] });
    const fixture = TestBed.createComponent(DocumentVerificationComponent);
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/document-verifications/abc`).flush(answer, { status, statusText: 'x' });
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent!;
  }

  it('montre les données de l’école à comparer au reçu', async () => {
    const text = await open(receipt);
    expect(text).toContain('Reçu authentique.');
    expect(text).toContain('NGO Awa');
    expect(text).toContain('REC-1');
  });

  it('signale un reçu annulé', async () => expect(await open({ ...receipt, status: 'CANCELLED' })).toContain('n’est plus valable'));

  it('signale un code inconnu', async () => expect(await open({}, 404)).toContain('Document inconnu'));
});
