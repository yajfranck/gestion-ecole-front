import { HttpContextToken, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { OfflineStore, unreachable } from './offline-store';

/** Exige une vraie réponse du serveur : une copie locale fausserait la recherche de conflits. */
export const ONLINE_ONLY = new HttpContextToken(() => false);

/** Seules les lectures utiles à l'appel et à la saisie des notes sont gardées. */
const READS = /^\/establishments\/[^/]+\/(classes|school-years\/[^/]+\/(classes\/[^/]+\/(classrooms|attendance)|grades\/(settings|classes\/[^/]+\/coefficients|classrooms\/[^/]+\/assessments|assessments\/[^/]+\/scores)))(\?|$)/;

/** Adresse de lecture dont une réponse donne le contenu : un enregistrement renvoie la feuille à jour. */
function readUrl(request: HttpRequest<unknown>): string | null {
  const url = request.urlWithParams;
  if (request.method === 'GET') return READS.test(url.slice(environment.apiUrl.length)) ? url : null;
  if (request.method !== 'PUT') return null;
  if (/\/grades\/assessments\/[^/]+\/scores$/.test(url)) return url;
  const attendance = /^(.*\/classes\/[^/]+\/attendance)\/(\d{4}-\d{2}-\d{2})$/.exec(url);
  const classroomId = (request.body as { classroomId?: string } | null)?.classroomId;
  return attendance && classroomId ? `${attendance[1]}?date=${attendance[2]}&classroomId=${classroomId}` : null;
}

export const offlineInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(`${environment.apiUrl}/`)) return next(request);
  const store = inject(OfflineStore);
  const url = readUrl(request);
  return next(request).pipe(
    tap(event => {
      if (!(event instanceof HttpResponse)) return;
      store.offline.set(false);
      if (url) store.remember(url, event.body);
    }),
    catchError((error: unknown) => {
      if (!unreachable(error)) return throwError(() => error);
      store.offline.set(true);
      const body = url && request.method === 'GET' && !request.context.get(ONLINE_ONLY) ? store.recall(url) : null;
      return body ? of(new HttpResponse({ status: 200, body, url: request.urlWithParams })) : throwError(() => error);
    })
  );
};
