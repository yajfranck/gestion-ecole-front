import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { DEFAULT_PAGE_SIZE, Page } from '../../models/page/page.model';
import { SchoolModules, UpdateSchoolModulesRequest } from '../../models/school-module/school-module.model';

/** Modules activés par école, réglés par la plateforme. */
@Injectable({ providedIn: 'root' })
export class SchoolModuleService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/establishment-modules`;

  list(search = '', page = 0, size = DEFAULT_PAGE_SIZE) {
    return this.http.get<Page<SchoolModules>>(this.url, { params: { ...(search.trim() ? { search: search.trim() } : {}), page, size } });
  }

  update(request: UpdateSchoolModulesRequest) {
    return this.http.put<void>(this.url, request);
  }
}
