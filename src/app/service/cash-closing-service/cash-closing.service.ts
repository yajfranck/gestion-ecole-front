import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { CashClosing, CloseCashDeskRequest, OpenCashDesk } from '../../models/cash-closing/cash-closing.model';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';

@Injectable({ providedIn: 'root' })
export class CashClosingService {
  private readonly http = inject(HttpClient);

  current(establishmentId: string) { return this.http.get<OpenCashDesk>(`${this.base(establishmentId)}/current`); }

  close(establishmentId: string, request: CloseCashDeskRequest) { return this.http.post<CashClosing>(this.base(establishmentId), request); }

  search(establishmentId: string, range: { from: string; to: string }, page = 0) {
    return this.http.get<Page<CashClosing>>(this.base(establishmentId), {
      params: { page, size: DEFAULT_PAGE_SIZE, ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) }
    });
  }

  verify(establishmentId: string, id: string, comment: string | null) {
    return this.http.post<CashClosing>(`${this.base(establishmentId)}/${id}/verification`, { comment });
  }

  private base(establishmentId: string) { return `${environment.apiUrl}/establishments/${establishmentId}/cash-closings`; }
}
