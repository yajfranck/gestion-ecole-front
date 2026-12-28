import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { permissionNotHeld } from '../shared/permission-error';
import { subscriptionError } from '../shared/subscription-error';
import { API_PERMISSIONS } from './api-permissions';
import { WorkspaceAccessService } from './workspace-access.service';

/** Lecture exploratoire : son refus est traité par l'appelant, sans bandeau « Accès refusé ». */
export const SILENT_FORBIDDEN = new HttpContextToken<boolean>(() => false);

const rules = API_PERMISSIONS.map(([method, path, permission]) => ({
  method, path, permission,
  pattern: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}/?$`),
  specificity: path.replace(/\{[^}]+\}/g, '').length
})).sort((a, b) => b.specificity - a.specificity);

/** Les règles conditionnelles correspondent aux corps des annotations @PreAuthorize. */
export function requestPermissions(method: string, path: string, body: unknown): string[] | null {
  const rule = rules.find((item) => item.method === method && item.pattern.test(path));
  if (!rule) return null; // Routes publiques ou nouvelles : le backend décide toujours.
  const permissions: string[] = [rule.permission];
  const request = body instanceof FormData ? Object.fromEntries(body.entries())
    : body && typeof body === 'object' ? body as Record<string, unknown> : {};
  // Approuver un report de paiement exige le droit de dérogation (frais, application aux inscrits, import CSV).
  if (request['deferralApprovalReason'] != null && ['can_tuition_create', 'can_tuition_apply', 'can_student_import'].includes(rule.permission)) {
    permissions.push('can_payment_schedule_override');
  }
  if (rule.permission === 'can_student_update' && request['healthNotes'] != null) permissions.push('can_student_health_read');
  if (rule.permission === 'can_tuition_create' && request['paymentTerms'] != null) {
    permissions.push('can_payment_plan_create');
  }
  if (rule.permission === 'can_enrollment_create' && Array.isArray(request['payments']) && request['payments'].length) {
    permissions.push('can_payment_record');
  }
  if (rule.permission === 'can_enrollment_create' && Array.isArray(request['financialSelections']) && request['financialSelections'].some((selection: unknown) => {
    if (!selection || typeof selection !== 'object') return false;
    const value = selection as Record<string, unknown>;
    return value['approveDeferral'] === true || value['overrideMinimum'] === true || (typeof value['discountAmount'] === 'number' && value['discountAmount'] !== 0);
  })) permissions.push('can_payment_schedule_override');
  if (path.endsWith('/payment-batches') && Array.isArray(request['allocations']) && request['allocations'].length) permissions.push('can_payment_allocate');
  if (path.endsWith('/fee-collections/form')) permissions.push('can_tuition_read');
  // « Autres » crée un frais individuel : encaisser ne suffit pas à facturer.
  if (path.endsWith('/fee-collections') && request['otherFee'] != null) permissions.push('can_tuition_create');
  if (rule.permission === 'can_payment_record' && request['derogationReason'] != null) permissions.push('can_payment_schedule_override');
  if (rule.permission === 'can_payment_schedule_update' && ['DISCOUNT', 'WAIVE', 'CANCEL'].includes(String(request['kind']))) permissions.push('can_payment_schedule_override');
  if (rule.permission === 'can_enrollment_cancel') permissions.push('can_payment_schedule_override');
  // Import CSV : création de l'élève, inscription et lien tuteur sont exigés ensemble par le backend.
  if (rule.permission === 'can_student_import' && method === 'POST') permissions.push('can_student_create', 'can_enrollment_create', 'can_guardian_link');
  if (rule.permission === 'can_student_report_read') permissions.push('can_student_read', 'can_tuition_read');
  if (['can_employee_create', 'can_employee_assign_roles'].includes(rule.permission)) {
    const roles = request[method === 'POST' ? 'directRoleCodes' : 'roleCodes'];
    if (Array.isArray(roles) && roles.includes('ESTABLISHMENT_ADMIN')) permissions.push('can_employee_assign_administrator');
  }
  // Accepter une demande d'admission crée la fiche de l'élève.
  if (rule.permission === 'can_admission_review' && path.endsWith('/accept')) permissions.push('can_student_create');
  if (rule.permission === 'can_timetable_copy' && request['replaceExisting'] === true) permissions.push('can_timetable_delete');
  return permissions;
}

export function requestRequiresPlatformScope(method: string, path: string): boolean {
  return path === '/dashboard'
    || /^\/admin\/(?:subscriptions|invoices|payments|establishment-modules)(?:\/|$)/.test(path)
    || /^\/admin\/establishments\/[^/]+\/subscriptions\/?$/.test(path)
    || path === '/user'
    || path === '/role'
    || path.startsWith('/role/')
    || (method === 'POST' && /^\/establishments\/[^/]+\/reactivation\/?$/.test(path));
}

export const permissionInterceptor: HttpInterceptorFn = (request, next) => {
  const api = environment.apiUrl.replace(/\/$/, '');
  if (!request.url.startsWith(`${api}/`)) return next(request);
  const path = request.url.slice(api.length).split(/[?#]/)[0];
  const access = inject(WorkspaceAccessService);
  const establishmentOnboarding = request.method === 'POST' && path === '/establishments';
  const permissions = establishmentOnboarding ? null : requestPermissions(request.method, path, request.body);
  const establishmentId = /\/establishments\/([^/]+)/.exec(path)?.[1];
  const allowed = permissions && (requestRequiresPlatformScope(request.method, path)
    ? permissions.every((permission) => access.hasPlatformPermission(permission))
    : access.hasAllPermissions(permissions, establishmentId));
  const message = 'Accès refusé. Vous ne disposez pas des permissions nécessaires pour cette opération.';
  if (permissions && !allowed) {
    access.notice.set(message);
    return throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden', url: request.url, error: { message } }));
  }
  return next(request).pipe(catchError((error: unknown) => {
    if (request.context.get(SILENT_FORBIDDEN)) return throwError(() => error);
    // Refus d'abonnement : le bandeau de l'école et la vue appelante l'expliquent déjà.
    if (!subscriptionError(error) && error instanceof HttpErrorResponse && error.status === 403) {
      access.notice.set(permissionNotHeld(error) ?? 'Accès refusé. Vos droits, votre périmètre ou la licence ne permettent pas cette opération.');
    }
    return throwError(() => error);
  }));
};
