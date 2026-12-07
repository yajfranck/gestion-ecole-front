import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { GuardianPaymentNotificationsComponent } from './guardian-payment-notifications.component';
describe('GuardianPaymentNotificationsComponent',()=>{
  it('affiche les alertes des seuls enfants présents dans le dossier du parent',async()=>{
    const api={guardianNotifications:()=>of([{id:'alert',studentId:'child',kind:'OVERDUE',message:'Solde 50 XAF',createdAt:'2026-12-01'},{id:'foreign',studentId:'foreign',kind:'OVERDUE',message:'Autre dossier',createdAt:'2026-12-01'}])};
    TestBed.configureTestingModule({imports:[GuardianPaymentNotificationsComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api}]});
    const fixture=TestBed.createComponent(GuardianPaymentNotificationsComponent);fixture.componentRef.setInput('children',[{id:'child',establishmentId:'school',studentNumber:'STU-1',firstName:'Ada',lastName:'Exemple'}]);fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ada Exemple');expect(fixture.nativeElement.textContent).toContain('50 XAF');expect(fixture.nativeElement.textContent).not.toContain('Autre dossier');
  });
});
