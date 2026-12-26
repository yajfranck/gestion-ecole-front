import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { StudentImport } from '../../models/student/student-import.model';

@Injectable({ providedIn: 'root' })
export class StudentImportService {
  private readonly http = inject(HttpClient);

  /**
   * Dépose le fichier et répond immédiatement en 202, statut `PENDING`.
   * L'en-tête `Location` n'est pas lisible entre origines : le suivi utilise l'`id` du corps.
   */
  submit(establishmentId: string, academicYearId: string, file: File, deferralApprovalReason = ''): Observable<StudentImport> {
    const body = new FormData();
    body.append('file', file, file.name);
    if (deferralApprovalReason) body.append('deferralApprovalReason', deferralApprovalReason);
    return this.http.post<StudentImport>(this.url(establishmentId, academicYearId), body);
  }

  get(establishmentId: string, academicYearId: string, importId: string): Observable<StudentImport> {
    return this.http.get<StudentImport>(`${this.url(establishmentId, academicYearId)}/${importId}`);
  }

  private url(establishmentId: string, academicYearId: string): string {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/student-imports`;
  }
}
