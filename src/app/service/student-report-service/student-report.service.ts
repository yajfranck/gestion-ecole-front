import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { StudentReportFilter, StudentReportPage } from '../../models/reporting/student-report.model';

@Injectable({providedIn:'root'})
export class StudentReportService {
  private readonly http=inject(HttpClient);
  private url(school:string,year:string):string{return `${environment.apiUrl}/establishments/${school}/school-years/${year}/reports/students`;}
  private params(filters:StudentReportFilter):HttpParams {let params=new HttpParams();for(const [key,value] of Object.entries(filters)){if(value!==undefined && value!=='')params=params.set(key,value);}return params;}
  find(school:string,year:string,filters:StudentReportFilter):Observable<StudentReportPage>{return this.http.get<StudentReportPage>(this.url(school,year),{params:this.params(filters)});}
  export(school:string,year:string,filters:StudentReportFilter):Observable<Blob>{return this.http.get(this.url(school,year)+'/export',{params:this.params(filters),responseType:'blob'});}
  /** Mêmes filtres, droits et plafond de 10 000 lignes que l'export CSV ; le PDF n'est pas paginé. */
  exportPdf(school:string,year:string,filters:StudentReportFilter):Observable<Blob>{return this.http.get(this.url(school,year)+'/export/pdf',{params:this.params(filters),responseType:'blob'});}
}
