import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CertificateAvailability, EnrollmentCertificateDeliveries } from '../../models/enrollment-certificate/enrollment-certificate.model';

@Injectable({ providedIn: 'root' })
export class EnrollmentCertificateService {
  private readonly http = inject(HttpClient);

  /** Dit si le certificat peut être délivré, et ce qui manque sinon. */
  getAvailability(establishmentId: string, academicYearId: string, studentId: string): Observable<CertificateAvailability> {
    return this.http.get<CertificateAvailability>(this.url(establishmentId, academicYearId, studentId));
  }

  download(establishmentId: string, academicYearId: string, studentId: string): Observable<Blob> {
    return this.http.get(`${this.url(establishmentId, academicYearId, studentId)}/pdf`, { responseType: 'blob' });
  }

  /** Sans `guardianIds`, le serveur écrit à tous les tuteurs liés à l'élève. */
  send(establishmentId: string, academicYearId: string, studentId: string, guardianIds: readonly string[] = []): Observable<EnrollmentCertificateDeliveries> {
    return this.http.post<EnrollmentCertificateDeliveries>(`${this.url(establishmentId, academicYearId, studentId)}/email`,
      guardianIds.length ? { guardianIds } : {});
  }

  private url(establishmentId: string, academicYearId: string, studentId: string): string {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/students/${studentId}/enrollment-certificate`;
  }
}
