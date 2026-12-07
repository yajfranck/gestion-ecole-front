import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { financeSummary } from '../../../testing/payment-schedule-fixture';
import { StudentFinancialSummaryComponent } from './student-financial-summary.component';
describe('StudentFinancialSummaryComponent',()=>{
  it('garde la saisie et la clé après une erreur réseau pour éviter un double encaissement',async()=>{
    const api=jasmine.createSpyObj<PaymentScheduleService>('PaymentScheduleService',['summary','batch']);api.summary.and.returnValue(of(financeSummary()));api.batch.and.returnValue(throwError(()=>new HttpErrorResponse({status:0})));
    TestBed.configureTestingModule({imports:[StudentFinancialSummaryComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>true}}]});
    const fixture=TestBed.createComponent(StudentFinancialSummaryComponent);for(const [key,value] of Object.entries({establishmentId:'school',academicYearId:'year',studentId:'student'}))fixture.componentRef.setInput(key,value);fixture.detectChanges();await fixture.whenStable();
    const component=fixture.componentInstance;component['amount']=50;component['method']='CASH';component['pay']();component['pay']();
    expect(api.batch.calls.argsFor(0)[4]).toBe(api.batch.calls.argsFor(1)[4]);expect(component['amount']).toBe(50);expect(component['error']()).toBeTruthy();expect(fixture.nativeElement.textContent).toContain('Non encore exigible');
  });
});
