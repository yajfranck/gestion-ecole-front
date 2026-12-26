import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Page } from '../../models/page/page.model';
import {
  CreateRemoteSessionRequest, GuardianRemoteSession, ParticipationStatus, RemoteSession,
  RemoteSessionParticipation, RemoteSessionScope, UpdateRemoteSessionRequest
} from '../../models/remote-session/remote-session.model';

/** `from` et `to` : dates incluses (AAAA-MM-JJ). */
export interface RemoteSessionFilter { schoolClassId?: string; from?: string; to?: string; }

@Injectable({ providedIn: 'root' })
export class RemoteSessionService {
  private readonly http = inject(HttpClient);

  list(scope: RemoteSessionScope, filter: RemoteSessionFilter, page = 0, size = DEFAULT_PAGE_SIZE) {
    const { schoolClassId, from, to } = filter;
    return this.http.get<Page<RemoteSession>>(this.base(scope), {
      params: { ...(schoolClassId ? { schoolClassId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), page, size }
    });
  }

  create(scope: RemoteSessionScope, request: CreateRemoteSessionRequest) {
    return this.http.post<RemoteSession>(this.base(scope), request);
  }

  update(scope: RemoteSessionScope, id: string, request: UpdateRemoteSessionRequest) {
    return this.http.patch<RemoteSession>(`${this.base(scope)}/${id}`, request);
  }

  cancel(scope: RemoteSessionScope, id: string) {
    return this.http.post<RemoteSession>(`${this.base(scope)}/${id}/cancel`, null);
  }

  participation(scope: RemoteSessionScope, id: string) {
    return this.http.get<RemoteSessionParticipation[]>(`${this.base(scope)}/${id}/participation`);
  }

  saveParticipation(scope: RemoteSessionScope, id: string, entries: { studentId: string; status: ParticipationStatus }[]) {
    return this.http.put<RemoteSessionParticipation[]>(`${this.base(scope)}/${id}/participation`, { entries });
  }

  /** Séances de la classe de l'enfant, pour un tuteur lié. */
  listForChild(scope: RemoteSessionScope, studentId: string, period: Pick<RemoteSessionFilter, 'from' | 'to'>, page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<GuardianRemoteSession>>(
      `${environment.apiUrl}/establishments/${scope.establishmentId}/guardians/me/children/${studentId}/school-years/${scope.academicYearId}/remote-sessions`,
      { params: { ...period, page, size } }
    );
  }

  private base(scope: RemoteSessionScope) {
    return `${environment.apiUrl}/establishments/${scope.establishmentId}/school-years/${scope.academicYearId}/remote-sessions`;
  }
}
