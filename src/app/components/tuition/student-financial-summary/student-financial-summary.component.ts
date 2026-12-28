import { OtherPaymentDescriptionComponent } from '../other-payment-description/other-payment-description.component';
import { paymentDescriptionError } from '../../../shared/payment-description';
import { PaymentOrderStatusComponent } from '../payment-order-status/payment-order-status.component';
import { PaymentReceiptDownloadComponent } from '../payment-receipt-download/payment-receipt-download.component';
import { DatePipe } from '@angular/common';
import { CurrencyLabelPipe, MoneyPipe } from '../../../shared/money/money.pipe';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import type { Observable } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { paymentChangeMessage, type PaymentChange } from '../../../models/payment-change/payment-change.model';
import type { TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { ReversalBadgeComponent } from '../../../shared/reversal-badge/reversal-badge.component';
import { FINANCIAL_EVENT_LABELS, INSTALLMENT_STATUS_LABELS, type FinancialEvent, type PaymentBatch, type ScheduleAdjustment, type StudentFinancialSummary } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentChangeService } from '../../../service/payment-change-service/payment-change.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { PaymentOperation } from '../../../shared/payment-operation';
import { apiError } from '../../../shared/api-error';

@Component({ selector: 'app-student-financial-summary', imports: [ReversalBadgeComponent, OtherPaymentDescriptionComponent, PaymentOrderStatusComponent, PaymentReceiptDownloadComponent, FormsModule, CurrencyLabelPipe, MoneyPipe, DatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-financial-summary.component.html', styleUrl: './student-financial-summary.component.css' })
export class StudentFinancialSummaryComponent {
  readonly establishmentId = input.required<string>(); readonly academicYearId = input.required<string>(); readonly studentId = input.required<string>();
  readonly paymentMethods = input<readonly TuitionPaymentMethod[]>([]); readonly changed = output<void>();
  protected readonly access = inject(WorkspaceAccessService); private readonly api = inject(PaymentScheduleService); private readonly changeApi = inject(PaymentChangeService); private readonly destroyRef = inject(DestroyRef);
  protected readonly data = signal<StudentFinancialSummary | null>(null); protected readonly loading = signal(false); protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null); private readonly toast = inject(ToastService); protected readonly history = signal<FinancialEvent[]>([]);
  protected readonly chargeId = signal(''); protected readonly currency = signal(''); protected readonly paymentId = signal('');
  protected readonly schedule = computed(() => this.data()?.schedules.find(item => item.schedule.chargeId === this.chargeId()) ?? this.data()?.schedules[0] ?? null);
  protected readonly payment = computed(() => this.data()?.payments.find(item => item.id === this.paymentId()) ?? null);
  protected readonly unpaid = computed(() => this.data()?.schedules.filter(schedule => schedule.currency === this.currency()).flatMap(schedule => schedule.installments.filter(item => item.remaining > 0 && item.installment.lifecycle === 'ACTIVE').map(item => ({...item,feeName:schedule.name,eligibility:schedule.paymentEligibility}))) ?? []);
  protected readonly currencyBlocked = computed(() => this.unpaid().length > 0 && this.unpaid().every(item => item.eligibility?.blocked));
  /** Sans droit direct, l'opération devient une demande soumise à double validation. */
  private readonly canRequest = computed(() => this.access.hasPermission('can_payment_change_create', this.establishmentId()));
  private readonly canOverride = computed(() => this.access.hasPermission('can_payment_schedule_override', this.establishmentId()));
  private readonly canUpdate = computed(() => this.access.hasPermission('can_payment_schedule_update', this.establishmentId()));
  protected readonly canRefund = computed(() => this.access.hasPermission('can_payment_refund', this.establishmentId()));
  protected readonly canAdjust = computed(() => this.canUpdate() || this.canRequest());
  protected readonly canReduce = computed(() => this.canUpdate() && this.canOverride() || this.canRequest());
  protected readonly canCorrect = computed(() => this.canRefund() || this.canRequest());
  protected readonly statusLabels = INSTALLMENT_STATUS_LABELS;
  protected readonly eventLabels = FINANCIAL_EVENT_LABELS;
  /** Motifs écrits par le serveur en l'absence de saisie : le libellé de la décision suffit. */
  protected readonly automaticReasons = ['Payment schedule generated', 'Reopened by a new enrollment'];
  protected amount: number | null = null; protected method = ''; protected reference = ''; protected description = ''; protected useCredit = false; protected acceptOverpayment = false; protected manual = false;
  protected allocationAmounts: Record<string, number | null> = {};
  protected adjustmentKind: ScheduleAdjustment['kind'] = 'DEFER'; protected installmentId = ''; protected dueOn = ''; protected grace = 0;
  protected discount: number | null = null; protected reason = ''; protected replacements = [{label:'Nouvelle échéance',amount:null as number | null,dueOn:'',graceDays:0}];
  protected refundAmount: number | null = null; protected refundKind: 'REFUND' | 'VOID' = 'REFUND'; protected refundReason = '';
  protected creditAmount: number | null = null; protected creditReason = ''; protected cancellationReason = '';
  private loadedScope = ''; private revision = 0; private readonly batchOperation = new PaymentOperation(); private readonly adjustmentOperation = new PaymentOperation();
  private readonly refundOperation = new PaymentOperation(); private readonly creditOperation = new PaymentOperation(); private readonly cancellationOperation = new PaymentOperation();
  constructor() { effect(() => { const scope=[this.establishmentId(),this.academicYearId(),this.studentId()] as const; untracked(() => this.load(...scope)); }); }
  protected load(school=this.establishmentId(),year=this.academicYearId(),student=this.studentId()): void {
    const scope=JSON.stringify([school,year,student]);
    if(scope!==this.loadedScope){this.loadedScope=scope;this.data.set(null);this.chargeId.set('');this.currency.set('');this.history.set([]);this.amount=null;this.paymentId.set('');this.allocationAmounts={};}
    const revision=++this.revision;this.loading.set(true);this.error.set(null);
    this.api.summary(school,year,student).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next:data=>{if(revision!==this.revision)return;this.data.set(data);this.loading.set(false);if(!this.currency())this.currency.set(data.totals[0]?.currency ?? '');if(!this.method)this.method=this.paymentMethods()[0]?.code ?? '';},
      error:error=>{if(revision===this.revision){this.error.set(apiError(error));this.loading.set(false);}}
    });
  }
  /** Le dossier n'est relu que si la demande a été appliquée aussitôt. */
  private send(request: Observable<PaymentChange>, operation: PaymentOperation): void {
    this.saving.set(true);this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:change=>{operation.complete();this.saving.set(false);this.toast.success(paymentChangeMessage(change));if(change.status==='APPLIED'){this.history.set([]);this.load();this.changed.emit();}},
      error:error=>{this.saving.set(false);this.error.set(apiError(error));}});
  }
  /** Report et rééchelonnement suivent le droit d'échéancier ; remise, exonération et annulation exigent aussi la dérogation. */
  protected adjustsDirectly(): boolean { return this.canUpdate() && (this.adjustmentKind==='DEFER' || this.adjustmentKind==='RESCHEDULE' || this.canOverride()); }
  private run<T>(request: Observable<T>, operation: PaymentOperation, message: string, afterSuccess: () => void = () => {}): void {
    const scope=this.loadedScope;
    this.saving.set(true);this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:()=>{operation.complete();this.saving.set(false);if(scope!==this.loadedScope){this.changed.emit();return;}afterSuccess();this.toast.success(message);this.history.set([]);this.load();this.changed.emit();},
      error:error=>{this.saving.set(false);this.error.set(apiError(error));}});
  }
  protected pay(): void {
    if(this.loading() || this.currencyBlocked()) return;
    if(this.manual && this.unpaid().some(item => item.eligibility?.blocked && Number(this.allocationAmounts[item.installment.id]) > 0)) { this.error.set('Réglez les prérequis avant de sélectionner un frais bloqué.'); return; }
    if(this.saving() || !this.amount || !this.currency())return;
    const descriptionError = this.useCredit ? null : paymentDescriptionError(this.method,this.description); if(descriptionError){this.error.set(descriptionError);return;}
    const allocations=this.manual?this.unpaid().filter(item=>Number(this.allocationAmounts[item.installment.id])>0).map(item=>({installmentId:item.installment.id,amount:Number(this.allocationAmounts[item.installment.id])})):undefined;
    if(this.manual && (!allocations?.length || Math.round(allocations.reduce((total,item)=>total+item.amount,0)*100)!==Math.round(this.amount*100))){this.error.set('Les affectations manuelles doivent couvrir exactement le versement.');return;}
    const request: PaymentBatch={amount:this.amount,currency:this.currency(),paymentMethodCode:this.useCredit?undefined:this.method,reference:this.reference.trim() || undefined,
      ...(this.method==='OTHER' && !this.useCredit ? {description:this.description.trim()} : {}),useCredit:this.useCredit,acceptOverpayment:this.acceptOverpayment,allocations};
    const key=this.batchOperation.forRequest({scope:this.loadedScope,student:this.studentId(),request});
    this.run(this.api.batch(this.establishmentId(),this.academicYearId(),this.studentId(),request,key),this.batchOperation,'Versement enregistré.',()=>{this.amount=null;this.allocationAmounts={};this.reference='';this.description='';});
  }
  protected addReplacement(): void { this.replacements=[...this.replacements,{label:`Échéance ${this.replacements.length+1}`,amount:null,dueOn:'',graceDays:0}]; }
  protected removeReplacement(index: number): void { this.replacements=this.replacements.filter((_,position)=>position!==index); }
  protected adjust(): void {
    const schedule=this.schedule();if(!schedule || this.saving() || !this.reason.trim())return;
    const request: ScheduleAdjustment={kind:this.adjustmentKind,reason:this.reason.trim(),
      ...(this.adjustmentKind==='DEFER'?{installmentId:this.installmentId,dueOn:this.dueOn,graceDays:this.grace}:{}),
      ...(this.adjustmentKind==='DISCOUNT'?{discountAmount:this.discount ?? undefined}:{}),
      ...(this.adjustmentKind==='RESCHEDULE'?{installments:this.replacements.map(item=>({...item,amount:Number(item.amount)}))}:{})};
    const key=this.adjustmentOperation.forRequest({scope:this.loadedScope,charge:schedule.schedule.chargeId,request});
    if(!this.adjustsDirectly()){this.send(this.changeApi.requestAdjustment(this.establishmentId(),this.academicYearId(),this.studentId(),schedule.schedule.chargeId,request,key),this.adjustmentOperation);return;}
    this.run(this.api.adjust(this.establishmentId(),this.academicYearId(),this.studentId(),schedule.schedule.chargeId,request,key),this.adjustmentOperation,'Échéancier actualisé et décision enregistrée.');
  }
  protected refund(): void {
    if(!this.paymentId() || !this.refundAmount || !this.refundReason.trim() || this.saving())return;
    const key=this.refundOperation.forRequest({scope:this.loadedScope,payment:this.paymentId(),amount:this.refundAmount,kind:this.refundKind,reason:this.refundReason.trim()});
    if(!this.canRefund()){this.send(this.changeApi.requestReversal(this.establishmentId(),this.academicYearId(),this.paymentId(),this.refundAmount,this.refundKind,this.refundReason.trim(),key),this.refundOperation);return;}
    this.run(this.api.reverse(this.establishmentId(),this.academicYearId(),this.paymentId(),this.refundAmount,this.refundKind,this.refundReason.trim(),key),this.refundOperation,'Correction de paiement enregistrée ; le reçu initial est conservé.');
  }
  protected refundCredit(): void {
    if(!this.creditAmount || !this.creditReason.trim() || this.saving())return;
    const key=this.creditOperation.forRequest({scope:this.loadedScope,student:this.studentId(),currency:this.currency(),amount:this.creditAmount,reason:this.creditReason.trim()});
    if(!this.canRefund()){this.send(this.changeApi.requestCreditRefund(this.establishmentId(),this.studentId(),this.currency(),this.creditAmount,this.creditReason.trim(),key),this.creditOperation);return;}
    this.run(this.api.refundCredit(this.establishmentId(),this.studentId(),this.currency(),this.creditAmount,this.creditReason.trim(),key),this.creditOperation,'Crédit remboursé.');
  }
  protected cancelEnrollment(): void {
    const enrollment=this.schedule()?.schedule.enrollmentId;if(!enrollment || !this.cancellationReason.trim() || this.saving())return;
    const key=this.cancellationOperation.forRequest({scope:this.loadedScope,enrollment,reason:this.cancellationReason.trim()});
    this.run(this.api.cancelEnrollment(this.establishmentId(),this.academicYearId(),enrollment,this.cancellationReason.trim(),key),this.cancellationOperation,'Inscription annulée ; les paiements restent conservés.');
  }
  protected reversedAmount(paymentId: string): number {
    return (this.data()?.reversals ?? []).filter(item => item.paymentId === paymentId).reduce((sum, item) => sum + item.amount, 0);
  }
  protected reversalCurrency(paymentId: string): string {
    return this.data()?.payments.find(item => item.id === paymentId)?.currency ?? this.currency();
  }
  protected showHistory(): void {
    const charge=this.schedule()?.schedule.chargeId;if(!charge)return;
    this.api.events(this.establishmentId(),this.academicYearId(),this.studentId(),charge).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:events=>{if(this.schedule()?.schedule.chargeId===charge)this.history.set(events);},error:error=>this.error.set(apiError(error))});
  }
}
