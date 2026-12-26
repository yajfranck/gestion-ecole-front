import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';
import { environment } from '../../../environments/environment';
import { GuardianAttendanceEntry, GuardianChildSummary, GuardianPayment, GuardianTuitionFee } from '../../models/guardian/guardian-portal.model';

@Injectable({ providedIn: 'root' })
export class GuardianPortalService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/establishments`;

  summary(establishmentId: string, studentId: string, academicYearId: string) {
    return this.http.get<GuardianChildSummary>(`${this.base(establishmentId, studentId, academicYearId)}/summary`);
  }

  fees(establishmentId: string, studentId: string, yearId: string) {
    return this.http.get<GuardianTuitionFee[]>(`${this.base(establishmentId, studentId, yearId)}/tuition-fees`);
  }

  payments(establishmentId: string, studentId: string, yearId: string, chargeId: string, range: { from: string; to: string }, page = 0) {
    return this.http.get<Page<GuardianPayment>>(`${this.base(establishmentId, studentId, yearId)}/tuition-fees/${chargeId}/payments/search`,
      { params: { ...range, page, size: DEFAULT_PAGE_SIZE } });
  }

  attendance(establishmentId: string, studentId: string, yearId: string, range: { from: string; to: string }, page = 0) {
    return this.http.get<Page<GuardianAttendanceEntry>>(`${this.base(establishmentId, studentId, yearId)}/attendance/search`,
      { params: { ...range, page, size: DEFAULT_PAGE_SIZE } });
  }

  private base(establishmentId: string, studentId: string, yearId: string) {
    return `${this.api}/${establishmentId}/guardians/me/children/${studentId}/school-years/${yearId}`;
  }
}