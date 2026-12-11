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
  it('désactive un versement quand tous les frais de sa devise sont bloqués puis se réactualise après règlement', async () => {
    const initial=financeSummary();
    const blocked={...initial,schedules:initial.schedules.map(item=>({...item,paymentEligibility:{enabled:true,mode:'FULL_PAYMENT' as const,priority:2,blocked:true,blockingFees:[{chargeId:'prerequisite',name:'Inscription',priority:1,remainingDue:50,remainingTotal:50,currency:'EUR'}]}}))};
    const api=jasmine.createSpyObj<PaymentScheduleService>('PaymentScheduleService',['summary','batch']); api.summary.and.returnValue(of(blocked));
    TestBed.configureTestingModule({imports:[StudentFinancialSummaryComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>true}}]});
    const fixture=TestBed.createComponent(StudentFinancialSummaryComponent);for(const [key,value] of Object.entries({establishmentId:'school',academicYearId:'year',studentId:'student'}))fixture.componentRef.setInput(key,value);fixture.detectChanges();await fixture.whenStable();
    fixture.componentInstance['amount']=50;fixture.componentInstance['pay'](); expect(api.batch).not.toHaveBeenCalled();
    const button=Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(item=>item.textContent?.includes('Enregistrer le versement'));
    expect(button?.disabled).toBeTrue();expect(fixture.nativeElement.textContent).toContain('Inscription');
    api.summary.and.returnValue(of(initial));fixture.componentInstance['load']();fixture.detectChanges();await fixture.whenStable();
    expect(button?.disabled).toBeFalse();expect(fixture.componentInstance['currencyBlocked']()).toBeFalse();
  });

});
