import { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { tap } from 'rxjs';
import { subscriptionError } from '../shared/subscription-error';
import { SubscriptionAccessService } from './subscription-access.service';

/** Un refus lié à l'abonnement signale un état périmé : le bandeau de l'école est relu. */
export const subscriptionInterceptor: HttpInterceptorFn = (request, next) => {
  const injector = inject(Injector);
  return next(request).pipe(tap({
    error: (error: unknown) => { if (subscriptionError(error)) injector.get(SubscriptionAccessService).refresh(); }
  }));
};
