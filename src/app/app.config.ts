import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withRouterConfig } from '@angular/router';

import { authInterceptor } from './core/auth.interceptor';
import { cleanEnrollmentDrafts, ENROLLMENT_DRAFT_STORAGE } from './service/enrollment-draft-service/enrollment-draft-storage';
import { routes } from './app.routes';
import { licenseInterceptor } from './core/license.interceptor';
import { permissionInterceptor } from './core/permission.interceptor';
import { subscriptionInterceptor } from './core/subscription.interceptor';

// Dates et nombres des pipes Angular au format français.
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: LOCALE_ID, useValue: 'fr' },
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideAppInitializer(() => cleanEnrollmentDrafts(inject(ENROLLMENT_DRAFT_STORAGE))),
    provideHttpClient(withInterceptors([authInterceptor, permissionInterceptor, licenseInterceptor, subscriptionInterceptor])),
    provideRouter(routes, withRouterConfig({ paramsInheritanceStrategy: 'always' }))
  ]
};
