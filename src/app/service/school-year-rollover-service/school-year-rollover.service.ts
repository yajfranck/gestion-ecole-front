import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RolloverPreview, RolloverRequest, RolloverResult } from '../../models/rollover/rollover.model';

/** Reprise de la configuration de l'année précédente ; `academicYearId` désigne l'année cible. */
@Injectable({ providedIn: 'root' })
export class SchoolYearRolloverService {
  private readonly http = inject(HttpClient);

  preview(establishmentId: string, academicYearId: string): Observable<RolloverPreview> {
    return this.http.get<RolloverPreview>(this.url(establishmentId, academicYearId));
  }

  copy(establishmentId: string, academicYearId: string, request: RolloverRequest): Observable<RolloverResult> {
    return this.http.post<RolloverResult>(this.url(establishmentId, academicYearId), request);
  }

  private url(establishmentId: string, academicYearId: string): string {
    return `${environment.apiUrl}/establishments/${establishmentId}/school-years/${academicYearId}/classrooms/rollover`;
  }
}
