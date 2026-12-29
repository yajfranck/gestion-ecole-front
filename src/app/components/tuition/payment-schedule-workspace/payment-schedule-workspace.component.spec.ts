import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { InstallmentView, StudentFinancialSummary } from '../../../models/payment-schedule/payment-schedule.model';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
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
  it('ouvre le dossier de l’élève dans une fenêtre et la referme',async()=>{
    const api=jasmine.createSpyObj<PaymentScheduleService>('PaymentScheduleService',['installments','settings','notifications','summary']);
    api.installments.and.returnValue(of([{installment:{id:'i1',studentId:'s1',studentName:'Ada Lovelace',feeName:'Scolarité',label:'Tranche 1',currency:'XAF',dueOn:'2026-11-15'},remaining:1000,status:'PENDING',overdue:false}] as unknown as InstallmentView[]));
    api.settings.and.returnValue(of({enabled:false,daysBefore:7,repeatDays:7,zoneId:'UTC'}));api.notifications.and.returnValue(of([]));api.summary.and.returnValue(of({totals:[],schedules:[],payments:[]} as unknown as StudentFinancialSummary));
    TestBed.configureTestingModule({imports:[PaymentScheduleWorkspaceComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api},{provide:PaymentChangeService,useValue:{}},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false,allows:()=>false}}]});
    const fixture=TestBed.createComponent(PaymentScheduleWorkspaceComponent);fixture.componentRef.setInput('establishmentId','school');fixture.componentRef.setInput('academicYearId','year');fixture.detectChanges();await fixture.whenStable();
    const root=fixture.nativeElement as HTMLElement;
    expect(root.querySelector('dialog')).toBeNull();
    root.querySelector<HTMLButtonElement>('tbody button')!.click();await fixture.whenStable();
    const dialog=root.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBeTrue();
    expect(dialog.querySelector('h2')!.textContent).toBe('Dossier financier · Ada Lovelace');
    expect(api.summary).toHaveBeenCalledOnceWith('school','year','s1');
    dialog.querySelector<HTMLButtonElement>('button[aria-label="Fermer la fenêtre"]')!.click();await fixture.whenStable();
    expect(root.querySelector('dialog')).toBeNull();
  });
});
