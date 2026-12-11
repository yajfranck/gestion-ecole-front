import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PaymentOrderService } from './payment-order.service';

describe('PaymentOrderService', () => {
  it('uses the establishment configuration route and preserves the version', () => {
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),provideHttpClient(),provideHttpClientTesting()]});
    const api=TestBed.inject(PaymentOrderService); const http=TestBed.inject(HttpTestingController);
    const config={enabled:true,mode:'FULL_PAYMENT' as const,version:4,feeTypes:[{feeTypeId:'type',name:'Inscription',priority:1,blocking:true}]};
    api.get('school').subscribe(); const read=http.expectOne(req=>req.url.endsWith('/establishments/school/tuition-fee-types/payment-order'));
    expect(read.request.method).toBe('GET'); read.flush(config);
    api.save('school',config).subscribe(); const write=http.expectOne(req=>req.url.endsWith('/establishments/school/tuition-fee-types/payment-order'));
    expect(write.request.method).toBe('PUT'); expect(write.request.body.version).toBe(4); write.flush({...config,version:5}); http.verify();
  });
});
