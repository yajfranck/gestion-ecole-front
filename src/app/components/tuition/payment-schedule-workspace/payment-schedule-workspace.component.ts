import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import type { PageInfo } from '../../../models/page/page.model';
import { DatePipe } from '@angular/common';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Student } from '../../../models/student/student.model';
import type { TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import { INSTALLMENT_STATUS_LABELS, type InstallmentFilter, type InstallmentView, type PaymentNotification } from '../../../models/payment-schedule/payment-schedule.model';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { StudentFinancialSummaryComponent } from '../student-financial-summary/student-financial-summary.component';

@Component({selector:'app-payment-schedule-workspace',imports:[PaginationComponent,FormsModule,DatePipe,MoneyPipe,StudentFinancialSummaryComponent,DialogComponent],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./payment-schedule-workspace.component.html',styleUrl:'./payment-schedule-workspace.component.css'})
export class PaymentScheduleWorkspaceComponent {
  readonly establishmentId=input.required<string>();readonly academicYearId=input.required<string>();
  readonly students=input<readonly Student[]>([]);readonly classes=input<readonly SchoolClass[]>([]);
  readonly feeTypes=input<readonly TuitionFeeType[]>([]);readonly paymentMethods=input<readonly TuitionPaymentMethod[]>([]);
  readonly initialStudentId=input<string | null>(null);
  protected readonly access=inject(WorkspaceAccessService);private readonly api=inject(PaymentScheduleService);private readonly destroyRef=inject(DestroyRef);
  protected readonly items=signal<InstallmentView[]>([]);protected readonly loading=signal(false);protected readonly error=signal<string | null>(null);
  protected readonly pageSize=DEFAULT_PAGE_SIZE;
  /** L'API ne renvoie pas de total : une page incomplète est la dernière. */
  protected readonly pageInfo=computed<PageInfo>(()=>({page:this.page(),first:this.page()===0,last:this.items().length<this.pageSize,totalElements:null,totalPages:null,content:this.items()}));
  protected readonly page=signal(0);protected readonly alerts=signal<PaymentNotification[]>([]);private readonly toast=inject(ToastService);protected readonly settingsError=signal<string | null>(null);
  protected readonly selectedStudent=linkedSignal({source:()=>({school:this.establishmentId(),year:this.academicYearId(),student:this.initialStudentId()}),computation:scope=>scope.student ?? ''});
  /** Élève dont le dossier est ouvert dans la fenêtre ; refermée au changement d'établissement ou d'année. */
  protected readonly openedStudent=linkedSignal({source:()=>[this.establishmentId(),this.academicYearId()],computation:()=>''});
  protected readonly record=viewChild(StudentFinancialSummaryComponent);
  protected readonly statusLabels=INSTALLMENT_STATUS_LABELS;
  protected studentFilter='';protected classFilter='';protected typeFilter='';protected from='';protected to='';
  protected status: NonNullable<InstallmentFilter['status']> | ''='';protected overdueOnly=false;
  protected remindersEnabled=false;protected daysBefore=7;protected repeatDays=7;protected zoneId='UTC';protected savingSettings=false;
  private revision=0;
  constructor(){effect(()=>{const school=this.establishmentId(),year=this.academicYearId();untracked(()=>{this.page.set(0);this.load(school,year);this.loadSettings(school);});});}
  protected search():void{this.page.set(0);this.load();}
  protected load(school=this.establishmentId(),year=this.academicYearId()):void{
    const revision=++this.revision;this.loading.set(true);this.error.set(null);
    this.api.installments(school,year,{studentId:this.studentFilter || undefined,schoolClassId:this.classFilter || undefined,feeTypeId:this.typeFilter || undefined,
      from:this.from || undefined,to:this.to || undefined,status:this.status || undefined,overdueOnly:this.overdueOnly,page:this.page(),size:this.pageSize})
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:items=>{if(revision===this.revision){this.items.set(items);this.loading.set(false);}},error:error=>{if(revision===this.revision){this.error.set(apiError(error));this.loading.set(false);}}});
  }
  protected openRecord(studentId:string):void{this.openedStudent.set(studentId);}
  protected goTo(page:number):void{this.page.set(page);this.load();}
  protected name(studentId:string):string{const student=this.students().find(student=>student.id===studentId);return student?`${student.firstName} ${student.lastName}`:this.items().find(item=>item.installment.studentId===studentId)?.installment.studentName ?? 'Élève';}
  private loadSettings(school:string):void{
    this.api.settings(school).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:settings=>{this.remindersEnabled=settings.enabled;this.daysBefore=settings.daysBefore;this.repeatDays=settings.repeatDays;this.zoneId=settings.zoneId;},error:error=>this.error.set(apiError(error))});
    this.api.notifications(school).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:alerts=>this.alerts.set(alerts),error:error=>this.error.set(apiError(error))});
  }
  protected saveSettings():void{
    if(this.savingSettings)return;this.savingSettings=true;this.settingsError.set(null);
    this.api.saveSettings(this.establishmentId(),{enabled:this.remindersEnabled,daysBefore:this.daysBefore,repeatDays:this.repeatDays,zoneId:this.zoneId})
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:()=>{this.savingSettings=false;this.toast.success('Les rappels ont été enregistrés.');},error:error=>{this.savingSettings=false;this.settingsError.set(apiError(error));}});
  }
}
