import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AcceptGuardianInvitationRequest,
  Guardian,
  GuardianChild,
  GuardianLink,
  LinkGuardianRequest,
  UpdateGuardianRequest
} from '../../models/guardian/guardian.model';

@Injectable({ providedIn: 'root' })
export class GuardianService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getGuardians(establishmentId: string, studentId: string): Observable<Guardian[]> {
    return this.http.get<Guardian[]>(this.url(establishmentId, studentId));
  }

  linkGuardian(establishmentId: string, studentId: string, request: LinkGuardianRequest): Observable<GuardianLink> {
    return this.http.post<GuardianLink>(this.url(establishmentId, studentId), request);
  }

  /** PATCH partiel : identité commune au tuteur, coordonnées et relation propres à cet élève. */
  updateGuardian(school: string, student: string, guardian: string, request: UpdateGuardianRequest): Observable<Guardian> {
    return this.http.patch<Guardian>(`${this.url(school, student)}/${guardian}`, request);
  }
  /** Renvoie l'e-mail d'activation ; les liens précédents cessent de fonctionner. */
  resendInvitation(establishmentId: string, studentId: string, guardianId: string): Observable<GuardianLink> {
    return this.http.post<GuardianLink>(`${this.url(establishmentId, studentId)}/${guardianId}/invitation`, null);
  }
  unlinkGuardian(establishmentId: string, studentId: string, guardianId: string): Observable<void> {
    return this.http.delete<void>(`${this.url(establishmentId, studentId)}/${guardianId}`);
  }

  acceptInvitation(request: AcceptGuardianInvitationRequest): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/guardians/invitations/accept`, request);
  }

  getMyChildren(): Observable<GuardianChild[]> {
    return this.http.get<GuardianChild[]>(`${this.apiUrl}/guardians/me/children`);
  }

  private url(establishmentId: string, studentId: string): string {
    return `${this.apiUrl}/establishments/${establishmentId}/students/${studentId}/guardians`;
  }
}
