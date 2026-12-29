import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { LicenseFeature } from '../models/license/license.model';
import { LicenseAccessService } from './license-access.service';

export class LicenseBlockedError extends Error {
  constructor() { super('Opération bloquée par la licence de l’établissement.'); }
}

const TUITION_ROUTES = /\/(?:tuition-fees|tuition-fee-types|fee-collections|payments|payment-batches|payment-schedules|payment-plans|payment-changes|cash-closings|payment-methods|payment-reminder-settings|credit-refunds|enrollment-finance|cancellation)(?:\/|$)/;

/** Fonctionnalité vérifiée par le service backend pour chaque mutation d'établissement. */
export function mutationFeature(path: string): LicenseFeature | null {
  if (/\/(?:learning-content|remote-sessions)(?:\/|$)/.test(path)) return 'LEARNING_CONTENT';
  if (/^[^/]+\/campuses(?:\/|$)/.test(path)) return 'MULTI_CAMPUS';
  if (/\/attendance(?:\/|$)/.test(path)) return 'ATTENDANCE';
  // Avant les dossiers élèves : ces ressources financières sont imbriquées sous /students/ ou /enrollments/.
  if (TUITION_ROUTES.test(path)) return 'TUITION';
  if (/\/(?:students|enrollments|student-imports)(?:\/|$)/.test(path)) return 'STUDENT_RECORDS';
  if (/\/(?:school-years|classes|subjects|announcements|conversations)(?:\/|$)/.test(path)) return 'SCHOOL_MANAGEMENT';
  return null; // Personnel, postes, rôles… : aucune fonctionnalité de licence exigée.
}

export const licenseInterceptor: HttpInterceptorFn = (request, next) => {
  const prefix = `${environment.apiUrl}/establishments/`;
  if (!request.url.startsWith(prefix) || ['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next(request);
  const path = request.url.slice(prefix.length);
  const feature = mutationFeature(path);
  if (!feature) return next(request);
  const license = inject(LicenseAccessService);
  const id = path.split('/')[0];
  if (license.decision(feature, id) !== 'blocked') return next(request);
  license.notice.set('Opération bloquée par la licence de l’établissement. Consultez la rubrique Licence plateforme.');
  return throwError(() => new LicenseBlockedError());
};