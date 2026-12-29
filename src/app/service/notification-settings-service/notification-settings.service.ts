import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationSettings, NotificationSettingsRequest } from '../../models/notification-settings/notification-settings.model';

@Injectable({ providedIn: 'root' })
export class NotificationSettingsService {
  private readonly http = inject(HttpClient);
  get(establishmentId: string): Observable<NotificationSettings> { return this.http.get<NotificationSettings>(this.url(establishmentId)); }
  save(establishmentId: string, request: NotificationSettingsRequest): Observable<NotificationSettings> { return this.http.put<NotificationSettings>(this.url(establishmentId), request); }
  private url(establishmentId: string): string { return `${environment.apiUrl}/establishments/${establishmentId}/notification-settings`; }
}
