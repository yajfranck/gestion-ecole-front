import { DEFAULT_PAGE_SIZE } from '../../models/page/page.model';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Announcement, AnnouncementRequest, AnnouncementStatus, ReceivedAnnouncement } from '../../models/communication/announcement.model';
import { Page } from '../../models/page/page.model';

@Injectable({ providedIn: 'root' })
export class AnnouncementService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  list(establishmentId: string, status: AnnouncementStatus | '', page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<Announcement>>(this.base(establishmentId), { params: { ...(status ? { status } : {}), page, size } });
  }

  save(establishmentId: string, request: AnnouncementRequest, id?: string) {
    return id ? this.http.patch<Announcement>(`${this.base(establishmentId)}/${id}`, request)
      : this.http.post<Announcement>(this.base(establishmentId), request);
  }

  transition(establishmentId: string, id: string, action: 'publish' | 'archive') {
    return this.http.post<Announcement>(`${this.base(establishmentId)}/${id}/${action}`, null);
  }

  /** Annonces reçues par le compte connecté, tous établissements confondus. */
  received(unreadOnly: boolean, page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<ReceivedAnnouncement>>(`${this.api}/me/announcements`, { params: { unreadOnly, page, size } });
  }

  markRead(id: string) {
    return this.http.post<void>(`${this.api}/me/announcements/${id}/read`, null);
  }

  private base(establishmentId: string) {
    return `${this.api}/establishments/${establishmentId}/announcements`;
  }
}
