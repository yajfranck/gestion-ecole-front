import { DEFAULT_PAGE_SIZE } from '../../../models/page/page.model';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { pageInfoOf } from '../../../models/page/page.model';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import type { SchoolClass } from '../../../models/school-class/school-class.model';
import type { Classroom } from '../../../models/classroom/classroom.model';
import type { Student } from '../../../models/student/student.model';
import type { TuitionFee, TuitionFeeType, TuitionPaymentMethod } from '../../../models/tuition/tuition.model';
import type { StudentReportFilter, StudentReportPage } from '../../../models/reporting/student-report.model';
import { StudentReportService } from '../../../service/student-report-service/student-report.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { apiError, blobApiError } from '../../../shared/api-error';

@Component({selector:'app-student-report',imports:[FormsModule,MoneyPipe,PaginationComponent],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./student-report.component.html',styleUrl:'./student-report.component.css'})
export class StudentReportComponent {
  readonly establishmentId=input.required<string>();readonly academicYearId=input.required<string>();readonly classes=input<SchoolClass[]>([]);
  readonly students=input<Student[]>([]);readonly feeTypes=input<TuitionFeeType[]>([]);readonly fees=input<TuitionFee[]>([]);readonly methods=input<TuitionPaymentMethod[]>([]);
  private readonly api=inject(StudentReportService);private readonly classroomApi=inject(ClassroomService);private readonly download=inject(FileDownloadService);
  protected readonly access=inject(WorkspaceAccessService);private readonly destroy=inject(DestroyRef);
  protected readonly data=signal<StudentReportPage|null>(null);protected readonly loading=signal(false);protected readonly exporting=signal<'csv'|'pdf'|null>(null);protected readonly error=signal<string|null>(null);protected readonly rooms=signal<Classroom[]>([]);
  protected readonly pageInfo=computed(()=>{const data=this.data();return data && pageInfoOf(data.page,data.size,data.totalElements);});
  protected filters:StudentReportFilter={};private applied:StudentReportFilter={};private readonly requests=new Subject<{school:string;year:string;filter:StudentReportFilter}>();private roomRevision=0;
  protected readonly statuses=[['UNPAID','Non réglé'],['PARTIALLY_PAID','Partiellement réglé'],['PAID','Soldé / exonéré'],['OVERDUE','En retard'],['NO_FEES','Sans frais']];
  protected readonly labels:Record<string,string>={UNPAID:'Non réglé',PARTIALLY_PAID:'Partiellement réglé',PAID:'Soldé / exonéré',NO_FEES:'Sans frais'};
  constructor(){
    this.requests.pipe(switchMap(request=>this.api.find(request.school,request.year,request.filter).pipe(map(data=>({data,error:null as string|null})),catchError(error=>of({data:null,error:apiError(error)})))),takeUntilDestroyed(this.destroy))
      .subscribe(({data,error})=>{this.data.set(data);this.error.set(error);this.loading.set(false);});
    effect(()=>{this.establishmentId();this.academicYearId();untracked(()=>{this.filters={};this.rooms.set([]);this.apply();});});
  }
  protected apply():void {
    if(this.filters.from && this.filters.to && this.filters.from>this.filters.to){this.error.set('La date de début doit précéder la date de fin.');return;}
    const clean={...this.filters};
    for(const key of ['search','paymentReason','paymentMethodCode'] as const){if(key in clean)clean[key]=clean[key]?.trim()||undefined;}
    this.applied={...clean,page:0,size:DEFAULT_PAGE_SIZE};this.load(this.applied);
  }
  protected reset():void{this.filters={};this.rooms.set([]);this.apply();}
  private load(filter:StudentReportFilter):void{this.loading.set(true);this.error.set(null);this.requests.next({school:this.establishmentId(),year:this.academicYearId(),filter});}
  protected page(page:number):void{if(!this.data() || this.loading())return;this.applied={...this.applied,page};this.load(this.applied);}
  protected classChanged():void {
    this.filters.classroomId=undefined;this.rooms.set([]);const revision=++this.roomRevision;
    if(!this.filters.schoolClassId || !this.access.hasPermission('can_school_class_read',this.establishmentId()))return;
    this.classroomApi.list(this.establishmentId(),this.academicYearId(),this.filters.schoolClassId).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:rooms=>{if(revision===this.roomRevision)this.rooms.set(rooms);},error:error=>{if(revision===this.roomRevision)this.error.set(apiError(error));}});
  }
  protected export(format:'csv'|'pdf'='csv'):void {
    if(this.loading()||this.exporting()||!this.data())return;
    this.exporting.set(format);this.error.set(null);
    const school=this.establishmentId(),year=this.academicYearId();
    const request=format==='pdf'?this.api.exportPdf(school,year,this.applied):this.api.export(school,year,this.applied);
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      // Content-Disposition n'est pas lisible entre origines : le nom du fichier est choisi ici.
      next:blob=>{this.exporting.set(null);this.download.save(blob,`rapport-eleves.${format}`);},
      error:error=>{this.exporting.set(null);void blobApiError(error,'Export impossible. Réduisez les filtres à 10 000 lignes maximum puis réessayez.').then(message=>this.error.set(message));}});
  }
}
