import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const apiUrl = environment.apiUrl.replace(/\/$/, '');
  const isApiRequest = request.url === apiUrl || request.url.startsWith(`${apiUrl}/`);
  // Routes publiques : ni jeton, ni rafraîchissement sur 401 (sinon la déconnexion bouclerait).
  const isAuthRequest = ['login', 'login/methods', 'login/phone', 'login/phone/code', 'refresh', 'logout', 'password-resets', 'password-resets/confirm'].some((route) => request.url === `${apiUrl}/${route}`)
    || request.url.startsWith(`${apiUrl}/document-verifications/`);

  if (!isApiRequest || isAuthRequest) {
    return next(request);
  }

  const sessionUsed = authService.session();
  const tokenUsed = sessionUsed?.accessToken;
  // Une requête appartient à la connexion qui l'a émise : jamais rejouée avec le compte suivant.
  const connectionUsed = authService.connectionId;
  const authenticatedRequest = sessionUsed
    ? request.clone({
        setHeaders: { Authorization: `${sessionUsed.tokenType} ${sessionUsed.accessToken}` }
      })
    : request;

  return next(authenticatedRequest).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !tokenUsed) {
        return throwError(() => error);
      }

      const sameConnection = () => authService.connectionId === connectionUsed ? authService.session() : null;
      if (!sameConnection()) return throwError(() => error);
      const renewed = () => (sameConnection()?.accessToken ?? tokenUsed) !== tokenUsed;

      const renewal = renewed() ? of(null) : authService.refreshSession().pipe(
        catchError((refreshError: unknown) => {
          // Un autre onglet a pu renouveler la même session pendant l'appel.
          if (renewed()) return of(null);
          if (refreshError instanceof HttpErrorResponse && refreshError.status === 401 && sameConnection()) {
            authService.logout('/login', false);
          }
          return throwError(() => refreshError);
        })
      );

      return renewal.pipe(switchMap(() => {
        const session = sameConnection();
        return session
          ? next(request.clone({ setHeaders: { Authorization: `${session.tokenType} ${session.accessToken}` } }))
          : throwError(() => error);
      }));
    })
  );
};
