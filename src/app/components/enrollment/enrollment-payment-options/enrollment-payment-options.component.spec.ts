import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { EnrollmentFinancePreview } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { financePreview } from '../../../testing/payment-schedule-fixture';
import { EnrollmentPaymentOptionsComponent, type EnrollmentFinanceState } from './enrollment-payment-options.component';

describe('EnrollmentPaymentOptionsComponent',()=>{
  let api:jasmine.SpyObj<PaymentScheduleService>;
  beforeEach(()=>{api=jasmine.createSpyObj<PaymentScheduleService>('PaymentScheduleService',['preview']);api.preview.and.returnValue(of(financePreview()));
    TestBed.configureTestingModule({imports:[EnrollmentPaymentOptionsComponent],providers:[provideZonelessChangeDetection(),{provide:PaymentScheduleService,useValue:api},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false}}]});});
  async function create(){const fixture=TestBed.createComponent(EnrollmentPaymentOptionsComponent);for(const [name,value] of Object.entries({establishmentId:'school',academicYearId:'year',studentId:'student',schoolClassId:'class'}))fixture.componentRef.setInput(name,value);fixture.detectChanges();await fixture.whenStable();return fixture;}
  it('présente le minimum de l’acompte et le solde sans ouvrir les dérogations non autorisées',async()=>{
    const fixture=await create();const text=fixture.nativeElement.textContent as string;
    expect(text).toContain('Minimum à l’inscription');expect(text).toContain('25');expect(text).toContain('Solde');expect(text).not.toContain('Réduction / bourse');expect(api.preview).toHaveBeenCalledTimes(1);
  });
  it('ignore une ancienne prévisualisation quand la modalité change',async()=>{
    const older=new Subject<EnrollmentFinancePreview>();const latest=new Subject<EnrollmentFinancePreview>();api.preview.and.returnValues(older,latest);
    const fixture=await create();const states:EnrollmentFinanceState[]=[];fixture.componentInstance.stateChanged.subscribe(state=>states.push(state));
    fixture.componentInstance['update']('fee',{paymentPlanId:'new-plan'});fixture.detectChanges();
    latest.next(financePreview());older.next({...financePreview(),studentId:'obsolete'});fixture.detectChanges();
    expect(states[states.length-1].preview?.studentId).toBe('student');
  });
  it('conserve les champs après un calcul refusé et interdit de valider le dernier résultat', async () => {
    api.preview.and.returnValues(of(financePreview()), throwError(() => new HttpErrorResponse({
      status: 400, error: { detail: 'Installments must sum exactly to the balance after deposit' }
    })), of(financePreview()));
    const fixture = await create();
    const states: EnrollmentFinanceState[] = [];
    fixture.componentInstance.stateChanged.subscribe(state => states.push(state));
    fixture.componentInstance['update']('fee', { paymentPlanId: 'other-plan' });
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Solde');
    expect(fixture.nativeElement.textContent).toContain('solde après acompte');
    expect(fixture.nativeElement.textContent).toContain('dernier calcul réussi');
    expect(states.at(-1)?.ready).toBeFalse();
    expect(states.at(-1)?.preview).toBeNull();
    fixture.componentInstance['retry']();
    fixture.detectChanges(); await fixture.whenStable();
    expect(states.at(-1)?.ready).toBeTrue();
    expect(fixture.componentInstance['error']()).toBeNull();
  });

  it('rouvre les champs d’un brouillon dont une dérogation ne possède pas encore de motif', async () => {
    TestBed.overrideProvider(WorkspaceAccessService, { useValue: { hasPermission: () => true } });
    const fixture = TestBed.createComponent(EnrollmentPaymentOptionsComponent);
    for (const [name, value] of Object.entries({ establishmentId: 'school', academicYearId: 'year', studentId: 'student', schoolClassId: 'class' })) fixture.componentRef.setInput(name, value);
    fixture.componentRef.setInput('selections', [{ feeId: 'fee', discountAmount: 10 }]);
    const states: EnrollmentFinanceState[] = [];
    fixture.componentInstance.stateChanged.subscribe(state => states.push(state));
    fixture.detectChanges(); await fixture.whenStable();
    expect(api.preview.calls.mostRecent().args[4]).toEqual([{ feeId: 'fee' }]);
    expect(fixture.componentInstance.selections()).toEqual([{ feeId: 'fee', discountAmount: 10 }]);
    expect(fixture.nativeElement.textContent).toContain('motif de 1 à 1 000');
    expect(fixture.nativeElement.textContent).toContain('Motif de la dérogation');
    expect(states.at(-1)?.ready).toBeFalse();
    const reason = fixture.nativeElement.querySelector('input[maxlength="1000"]') as HTMLInputElement;
    expect(reason.required).toBeTrue();
    fixture.componentInstance['update']('fee', { reason: 'Bourse accordée' });
    fixture.detectChanges(); await fixture.whenStable();
    expect(api.preview.calls.mostRecent().args[4]).toEqual([{ feeId: 'fee', discountAmount: 10, reason: 'Bourse accordée' }]);
    expect(states.at(-1)?.ready).toBeTrue();
  });

  it('efface les anciens montants et annule une requête dès que le contexte devient incomplet', async () => {
    const pending = new Subject<EnrollmentFinancePreview>();
    api.preview.and.returnValues(of(financePreview()), pending);
    const fixture = await create();
    fixture.componentRef.setInput('studentId', 'other-student');
    fixture.detectChanges(); await fixture.whenStable();
    expect(fixture.componentInstance['preview']()).toBeNull();
    fixture.componentRef.setInput('schoolClassId', '');
    fixture.detectChanges(); await fixture.whenStable();
    pending.next(financePreview());
    fixture.detectChanges();
    expect(fixture.componentInstance['preview']()).toBeNull();
    expect(fixture.componentInstance['loading']()).toBeFalse();
  });

});
