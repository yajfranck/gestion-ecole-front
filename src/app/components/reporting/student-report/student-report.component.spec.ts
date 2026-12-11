import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { StudentReportComponent } from './student-report.component';
import { StudentReportService } from '../../../service/student-report-service/student-report.service';
import { ClassroomService } from '../../../service/classroom-service/classroom.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
describe('StudentReportComponent',()=>{
  it('applies filters, pages through results and exports the applied query',async()=>{
    const api=jasmine.createSpyObj<StudentReportService>('StudentReportService',['find','export']);api.find.and.returnValue(of({content:[],page:0,size:25,totalElements:40,totalStudents:30,totals:[]}));api.export.and.returnValue(of(new Blob(['rapport'])));
    const download=jasmine.createSpyObj<FileDownloadService>('FileDownloadService',['save']);
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:StudentReportService,useValue:api},{provide:ClassroomService,useValue:{}},{provide:FileDownloadService,useValue:download},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false}}]});
    const fixture=TestBed.createComponent(StudentReportComponent);fixture.componentRef.setInput('establishmentId','school');fixture.componentRef.setInput('academicYearId','year');fixture.detectChanges();await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('30 élève(s)');fixture.componentInstance['filters']={paymentReason:'Chèque',paymentMethodCode:'OTHER'};fixture.componentInstance['apply']();fixture.componentInstance['page'](1);
    expect(api.find.calls.mostRecent().args).toEqual(['school','year',{paymentReason:'Chèque',paymentMethodCode:'OTHER',page:1,size:25}]);
    fixture.componentInstance['export']();expect(api.export.calls.mostRecent().args[2].paymentReason).toBe('Chèque');expect(download.save).toHaveBeenCalled();
  });
});
