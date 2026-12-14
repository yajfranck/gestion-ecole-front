import { HttpTestingController } from '@angular/common/http/testing';
import { Page } from '../models/page/page.model';

export function pageOf<T>(content: T[], page = 0, last = true): Page<T> {
  return { content, page, first: page === 0, last, totalElements: content.length, totalPages: last ? page + 1 : page + 2 };
}

export function flushStudentsPage<T>(http: HttpTestingController, url: string, content: T[]): void {
  http.expectOne(request => request.url === url && request.params.has('page')).flush(pageOf(content));
}

/** GET .../subjects renvoie une page (13 décembre 2026) ; une seule page suffit dans les tests. */
export function flushSubjectsPage<T>(http: HttpTestingController, url: string, content: T[]): void {
  http.expectOne(request => request.method === 'GET' && request.url === url).flush(pageOf(content));
}
