import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { PaymentScheduleWorkspaceComponent } from './payment-schedule-workspace.component';
describe('PaymentScheduleWorkspaceComponent',()=>{
  it('recherche les retards sans confondre leur statut de règlement',async()=>{
    const api=jasmine.createSpyObj<PaymentScheduleService>('PaymentScheduleService',['installments','settings','notifications']);api.installments.and.returnValue(of([]));api.settings.and.returnValue(of({enabled:false,daysBefore:7,repeatDays:7,zoneId:'UTC'}));api.notifications.and.returnValue(of([]));
    TestBed.configureTestingModule({imports:[PaymentScheduleWorkspaceComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false}}]});
    const fixture=TestBed.createComponent(PaymentScheduleWorkspaceComponent);fixture.componentRef.setInput('establishmentId','school');fixture.componentRef.setInput('academicYearId','year');fixture.detectChanges();await fixture.whenStable();
    fixture.componentInstance['status']='PARTIALLY_PAID';fixture.componentInstance['overdueOnly']=true;fixture.componentInstance['search']();
    expect(api.installments.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({status:'PARTIALLY_PAID',overdueOnly:true,page:0}));
  });
});
