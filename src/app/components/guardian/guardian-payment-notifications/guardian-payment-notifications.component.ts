import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { GuardianChild } from '../../../models/guardian/guardian.model';
import type { PaymentNotification } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { apiError } from '../../../shared/api-error';

@Component({selector:'app-guardian-payment-notifications',imports:[DatePipe],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./guardian-payment-notifications.component.html',styleUrl:'./guardian-payment-notifications.component.css'})
export class GuardianPaymentNotificationsComponent {
  readonly children=input<readonly GuardianChild[]>([]);
  private readonly api=inject(PaymentScheduleService);private readonly destroyRef=inject(DestroyRef);
  private readonly notifications=signal<PaymentNotification[]>([]);protected readonly error=signal<string | null>(null);
  protected readonly alerts=computed(()=>this.notifications().flatMap(notification=>{
    const child=this.children().find(child=>child.id===notification.studentId);
    return child?[{...notification,name:`${child.firstName} ${child.lastName}`}]:[];
  }));
  constructor(){effect(()=>{if(this.children().length)this.load();});}
  protected load():void{this.error.set(null);this.api.guardianNotifications().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:items=>this.notifications.set(items),error:error=>this.error.set(apiError(error))});}
}
