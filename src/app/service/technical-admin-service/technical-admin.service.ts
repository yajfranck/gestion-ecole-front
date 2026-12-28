import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { CreateTechnicalAdminRequest, TechnicalAdmin } from '../../models/technical-admin/technical-admin.model';

/** Administrateurs techniques de la plateforme. */
@Injectable({ providedIn: 'root' })
export class TechnicalAdminService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/technical-admins`;

  list() {
    return this.http.get<TechnicalAdmin[]>(this.url);
  }

  invite(request: CreateTechnicalAdminRequest) {
    return this.http.post<TechnicalAdmin>(this.url, request);
  }

  resendInvitation(id: string) {
    return this.http.post<TechnicalAdmin>(`${this.url}/${id}/invitation`, null);
  }

  deactivate(id: string) {
    return this.http.post<void>(`${this.url}/${id}/deactivation`, null);
  }

  reactivate(id: string) {
    return this.http.post<void>(`${this.url}/${id}/reactivation`, null);
  }

  acceptInvitation(request: { token: string; password: string }) {
    return this.http.post<void>(`${this.url}/invitations/accept`, request);
  }
}
