import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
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
  it('groupe les filtres en trois blocs et neutralise la salle sans classe choisie',async()=>{
    const api=jasmine.createSpyObj<StudentReportService>('StudentReportService',['find','export']);api.find.and.returnValue(of({content:[],page:0,size:25,totalElements:0,totalStudents:0,totals:[]}));
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:StudentReportService,useValue:api},{provide:ClassroomService,useValue:{}},{provide:FileDownloadService,useValue:{save:()=>undefined}},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false}}]});
    const fixture=TestBed.createComponent(StudentReportComponent);fixture.componentRef.setInput('establishmentId','school');fixture.componentRef.setInput('academicYearId','year');fixture.detectChanges();await fixture.whenStable();
    const root=fixture.nativeElement as HTMLElement;
    expect(Array.from(root.querySelectorAll('legend')).map(legend=>legend.textContent?.trim())).toEqual(['Élève et classe','Frais','Paiements']);
    expect(root.querySelectorAll('fieldset .form-field').length).toBe(11);
    const classroom=root.querySelector<HTMLSelectElement>('select[name="classroom"]')!;
    expect(classroom.disabled).toBeTrue();expect(classroom.options[0].textContent).toContain('Choisissez d’abord une classe');
  });
  it('exporte en PDF et affiche le détail d’un refus reçu en Blob',async()=>{
    const api=jasmine.createSpyObj<StudentReportService>('StudentReportService',['find','export','exportPdf']);
    api.find.and.returnValue(of({content:[],page:0,size:25,totalElements:0,totalStudents:0,totals:[]}));
    api.exportPdf.and.returnValue(of(new Blob(['%PDF'])));
    const download=jasmine.createSpyObj<FileDownloadService>('FileDownloadService',['save']);
    TestBed.configureTestingModule({providers:[provideZonelessChangeDetection(),{provide:StudentReportService,useValue:api},{provide:ClassroomService,useValue:{}},{provide:FileDownloadService,useValue:download},{provide:WorkspaceAccessService,useValue:{hasPermission:()=>false}}]});
    const fixture=TestBed.createComponent(StudentReportComponent);fixture.componentRef.setInput('establishmentId','school');fixture.componentRef.setInput('academicYearId','year');fixture.detectChanges();await fixture.whenStable();
    fixture.componentInstance['export']('pdf');
    expect(api.exportPdf).toHaveBeenCalledWith('school','year',{page:0,size:25});
    // Content-Disposition n'est pas lisible entre origines : le nom vient du client.
    expect(download.save).toHaveBeenCalledWith(jasmine.any(Blob),'rapport-eleves.pdf');

    api.exportPdf.and.returnValue(throwError(()=>new HttpErrorResponse({status:400,error:new Blob([JSON.stringify({detail:'Plus de 10 000 lignes.'})],{type:'application/json'})})));
    fixture.componentInstance['export']('pdf');
    // La lecture du Blob d'erreur est asynchrone : attendre que le message remonte.
    for(let attempt=0;attempt<50 && !fixture.componentInstance['error']();attempt++)await new Promise(resolve=>setTimeout(resolve,5));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Plus de 10 000 lignes.');
  });
});
