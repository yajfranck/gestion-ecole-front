import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudentReportService } from './student-report.service';
describe('StudentReportService',()=>{
  it('sends filters and pagination within the explicit school/year and exports the same filters',()=>{
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),provideHttpClient(),provideHttpClientTesting()]});const api=TestBed.inject(StudentReportService),http=TestBed.inject(HttpTestingController);
    const filter={paymentMethodCode:'OTHER',paymentReason:'Chèque',schoolClassId:'class',page:2,size:25};api.find('school','year',filter).subscribe();
    const req=http.expectOne(r=>r.url.endsWith('/establishments/school/school-years/year/reports/students'));expect(req.request.params.get('paymentReason')).toBe('Chèque');expect(req.request.params.get('page')).toBe('2');req.flush({content:[]});
    api.export('school','year',filter).subscribe();const exportReq=http.expectOne(r=>r.url.endsWith('/reports/students/export'));expect(exportReq.request.responseType).toBe('blob');expect(exportReq.request.params.get('paymentMethodCode')).toBe('OTHER');exportReq.flush(new Blob());
    api.exportPdf('school','year',filter).subscribe();const pdfReq=http.expectOne(r=>r.url.endsWith('/reports/students/export/pdf'));expect(pdfReq.request.responseType).toBe('blob');expect(pdfReq.request.params.get('schoolClassId')).toBe('class');pdfReq.flush(new Blob());http.verify();
  });
});
