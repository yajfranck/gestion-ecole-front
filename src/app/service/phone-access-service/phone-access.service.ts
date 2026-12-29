import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PhoneAccess } from '../../models/phone-access/phone-access.model';
import { apiErrorCode } from '../../shared/api-error';
import { retryDelay } from '../../shared/retry-delay';

/** Connexion des parents par numéro et code SMS. */
@Injectable({ providedIn: 'root' })
export class PhoneAccessService {
  private readonly http = inject(HttpClient);
  private readonly accessUrl = `${environment.apiUrl}/guardians/me/phone-access`;

  loginMethods(): Observable<{ phone: boolean }> { return this.http.get<{ phone: boolean }>(`${environment.apiUrl}/login/methods`); }
  /** La réponse est la même que le numéro ouvre un compte ou non. */
  requestLoginCode(phone: string): Observable<void> { return this.http.post<void>(`${environment.apiUrl}/login/phone/code`, { phone }); }

  get(): Observable<PhoneAccess> { return this.http.get<PhoneAccess>(this.accessUrl); }
  requestLinkCode(phone: string): Observable<void> { return this.http.post<void>(`${this.accessUrl}/code`, { phone }); }
  confirm(phone: string, code: string): Observable<PhoneAccess> { return this.http.put<PhoneAccess>(this.accessUrl, { phone, code }); }
  remove(): Observable<void> { return this.http.delete<void>(this.accessUrl); }
}

const MESSAGES: Readonly<Record<string, string>> = {
  INVALID_PHONE: 'Saisissez un numéro de mobile valide, par exemple 6 99 11 22 33.',
  INVALID_CODE: 'Code incorrect ou expiré. Vérifiez le SMS ou demandez un nouveau code.',
  TOO_MANY_CODES: 'Un code vient d’être envoyé à ce numéro. Attendez une minute avant d’en demander un autre.',
  PHONE_IN_USE: 'Ce numéro ouvre déjà un autre compte.',
  NOT_A_PARENT_ACCOUNT: 'La connexion par SMS est réservée aux comptes uniquement parents.',
  PHONE_IS_ONLY_ACCESS: 'Ce numéro est votre seul moyen de connexion : il ne peut pas être retiré.',
  PHONE_LOGIN_UNAVAILABLE: 'La connexion par SMS n’est pas disponible pour le moment.',
  SMS_NOT_SENT: 'Le SMS n’est pas parti. Réessayez dans un instant.'
};

export function phoneAccessError(error: unknown): string {
  const message = MESSAGES[apiErrorCode(error) ?? ''];
  if (message) return message;
  if (error instanceof HttpErrorResponse) {
    if (error.status === 400) return MESSAGES['INVALID_PHONE'];
    if (error.status === 401) return MESSAGES['INVALID_CODE'];
    if (error.status === 429) return `Trop de tentatives. Réessayez dans ${retryDelay(error)}.`;
    if (error.status === 0) return 'Le serveur est momentanément inaccessible. Réessayez dans un instant.';
  }
  return 'L’opération n’a pas pu aboutir. Réessayez.';
}
