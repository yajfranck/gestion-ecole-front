import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { dateWindows } from '../../shared/date-range';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';
import { environment } from '../../../environments/environment';
import { CertificateAvailability } from '../../models/enrollment-certificate/enrollment-certificate.model';
import { GuardianExam } from '../../models/exam/exam.model';
import { GuardianReportCard } from '../../models/grade/grade.model';
import { GuardianAttendanceEntry, GuardianChildSummary, GuardianPayment, GuardianTimetable, GuardianTuitionFee } from '../../models/guardian/guardian-portal.model';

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

  /** Tous les paiements de la période, du plus récent au plus ancien, sans la limite de 366 jours par appel. */
  allPayments(establishmentId: string, studentId: string, yearId: string, chargeId: string, range: { from: string; to: string }): Observable<GuardianPayment[]> {
    const url = `${this.base(establishmentId, studentId, yearId)}/tuition-fees/${chargeId}/payments`;
    return forkJoin(dateWindows(range.from, range.to).map(window => this.http.get<GuardianPayment[]>(url, { params: window })))
      .pipe(map(windows => windows.flat().sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))));
  }

  payments(establishmentId: string, studentId: string, yearId: string, chargeId: string, range: { from: string; to: string }, page = 0) {
    return this.http.get<Page<GuardianPayment>>(`${this.base(establishmentId, studentId, yearId)}/tuition-fees/${chargeId}/payments/search`,
      { params: { ...range, page, size: DEFAULT_PAGE_SIZE } });
  }

  attendance(establishmentId: string, studentId: string, yearId: string, range: { from: string; to: string }, page = 0) {
    return this.http.get<Page<GuardianAttendanceEntry>>(`${this.base(establishmentId, studentId, yearId)}/attendance/search`,
      { params: { ...range, page, size: DEFAULT_PAGE_SIZE } });
  }

  /** Sans date, la semaine en cours. */
  timetable(establishmentId: string, studentId: string, yearId: string, date?: string) {
    return this.http.get<GuardianTimetable>(`${this.base(establishmentId, studentId, yearId)}/timetable`, { params: date ? { date } : {} });
  }

  /** Dossiers d'examen officiel de l'année ; vide si l'enfant n'est candidat à aucun. */
  exams(establishmentId: string, studentId: string, yearId: string) {
    return this.http.get<GuardianExam[]>(`${this.base(establishmentId, studentId, yearId)}/exams`);
  }

  /** Bulletins publiés, le plus récent d'abord. */
  reportCards(establishmentId: string, studentId: string, yearId: string) {
    return this.http.get<GuardianReportCard[]>(`${this.base(establishmentId, studentId, yearId)}/report-cards`);
  }

  reportCardPdf(establishmentId: string, studentId: string, yearId: string, id: string): Observable<Blob> {
    return this.http.get(`${this.base(establishmentId, studentId, yearId)}/report-cards/${id}/pdf`, { responseType: 'blob' });
  }

  receipt(establishmentId: string, studentId: string, yearId: string, paymentId: string): Observable<Blob> {
    return this.http.get(`${this.base(establishmentId, studentId, yearId)}/payments/${paymentId}/receipt/pdf`, { responseType: 'blob' });
  }

  certificateAvailability(establishmentId: string, studentId: string, yearId: string) {
    return this.http.get<CertificateAvailability>(`${this.base(establishmentId, studentId, yearId)}/enrollment-certificate`);
  }

  certificate(establishmentId: string, studentId: string, yearId: string): Observable<Blob> {
    return this.http.get(`${this.base(establishmentId, studentId, yearId)}/enrollment-certificate/pdf`, { responseType: 'blob' });
  }

  private base(establishmentId: string, studentId: string, yearId: string) {
    return `${this.api}/${establishmentId}/guardians/me/children/${studentId}/school-years/${yearId}`;
  }
}