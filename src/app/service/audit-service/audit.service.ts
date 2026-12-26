import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuditEventPage, AuditQuery } from '../../models/audit/audit-event.model';

@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);

  forEstablishment(establishmentId: string, query: Omit<AuditQuery, 'establishmentId'>): Observable<AuditEventPage> {
    return this.http.get<AuditEventPage>(`${environment.apiUrl}/establishments/${encodeURIComponent(establishmentId)}/audit-events`, { params: this.params(query) });
  }

  forPlatform(query: AuditQuery): Observable<AuditEventPage> {
    return this.http.get<AuditEventPage>(`${environment.apiUrl}/admin/audit-events`, { params: this.params(query) });
  }

  private params(query: AuditQuery): HttpParams {
    let params = new HttpParams().set('page', query.page ?? 0).set('size', query.size ?? DEFAULT_PAGE_SIZE);
    for (const key of ['from', 'to', 'actor', 'action', 'outcome', 'establishmentId'] as const) {
      const value = query[key]?.trim();
      if (value) params = params.set(key, value);
    }
    return params;
  }
}
