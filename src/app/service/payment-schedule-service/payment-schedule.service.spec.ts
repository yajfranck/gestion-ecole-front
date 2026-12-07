import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PaymentScheduleService } from './payment-schedule.service';

describe('PaymentScheduleService',()=>{
  let api:PaymentScheduleService;let http:HttpTestingController;
  beforeEach(()=>{TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),provideHttpClient(),provideHttpClientTesting()]});api=TestBed.inject(PaymentScheduleService);http=TestBed.inject(HttpTestingController);});
  afterEach(()=>http.verify());
  it('sépare le contexte annuel et conserve la clé de reprise du versement',()=>{
    const request={amount:75,currency:'XAF',paymentMethodCode:'CASH'};
    api.batch('school','year','student',request,'retry-key').subscribe();
    const call=http.expectOne(`${environment.apiUrl}/establishments/school/school-years/year/students/student/payment-batches`);
    expect(call.request.method).toBe('POST');expect(call.request.headers.get('Idempotency-Key')).toBe('retry-key');expect(call.request.body).toEqual(request);call.flush({});
  });
  it('transmet les choix de modalités sans enregistrer une inscription',()=>{
    const selections=[{feeId:'fee',paymentPlanId:'plan'}];api.preview('school','year','student','class',selections).subscribe();
    const call=http.expectOne(`${environment.apiUrl}/establishments/school/school-years/year/enrollment-finance/preview`);
    expect(call.request.body).toEqual({studentId:'student',schoolClassId:'class',financialSelections:selections});call.flush({});
  });
  it('applique les filtres de retard et de pagination avant de recevoir les échéances',()=>{
    api.installments('school','year',{overdueOnly:true,page:2,size:50,studentId:'student'}).subscribe();
    const call=http.expectOne(request=>request.url.endsWith('/payment-installments'));
    expect(call.request.params.get('overdueOnly')).toBe('true');expect(call.request.params.get('page')).toBe('2');expect(call.request.params.get('studentId')).toBe('student');call.flush([]);
  });
});
