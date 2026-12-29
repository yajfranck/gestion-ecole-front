import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AbsenceJustification, AbsenceJustificationInput, AbsenceJustificationStatus, GuardianAbsenceJustification } from '../../models/absence-justification/absence-justification.model';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';

export interface ChildScope { establishmentId: string; studentId: string; academicYearId: string }

@Injectable({ providedIn: 'root' })
export class AbsenceJustificationService {
  private readonly http = inject(HttpClient);

  search(establishmentId: string, academicYearId: string, status: AbsenceJustificationStatus | '', page = 0, context = new HttpContext()) {
    return this.http.get<Page<AbsenceJustification>>(this.staff(establishmentId, academicYearId),
      { context, params: { ...(status ? { status } : {}), page, size: DEFAULT_PAGE_SIZE } });
  }

  review(establishmentId: string, academicYearId: string, id: string, accepted: boolean, comment: string | null) {
    return this.http.post<AbsenceJustification>(`${this.staff(establishmentId, academicYearId)}/${id}/review`, { accepted, comment });
  }

  document(establishmentId: string, academicYearId: string, id: string): Observable<Blob> {
    return this.http.get(`${this.staff(establishmentId, academicYearId)}/${id}/document`, { responseType: 'blob' });
  }

  mine(scope: ChildScope) { return this.http.get<GuardianAbsenceJustification[]>(this.parent(scope)); }

  submit(scope: ChildScope, input: AbsenceJustificationInput) {
    const body = new FormData();
    body.set('startsOn', input.startsOn);
    body.set('endsOn', input.endsOn);
    body.set('reason', input.reason);
    if (input.file) body.set('file', input.file);
    return this.http.post<GuardianAbsenceJustification>(this.parent(scope), body);
  }

  withdraw(scope: ChildScope, id: string) { return this.http.delete<void>(`${this.parent(scope)}/${id}`); }

  myDocument(scope: ChildScope, id: string): Observable<Blob> {
    return this.http.get(`${this.parent(scope)}/${id}/document`, { responseType: 'blob' });
  }

  private staff(establishmentId: string, academicYearId: string) {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/absence-justifications`;
  }

  private parent(scope: ChildScope) {
    return `${environment.apiUrl}/establishments/${scope.establishmentId}/guardians/me/children/${scope.studentId}/school-years/${scope.academicYearId}/absence-justifications`;
  }
}
