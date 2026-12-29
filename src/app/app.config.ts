import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withPreloading, withRouterConfig } from '@angular/router';

import { authInterceptor } from './core/auth.interceptor';
import { cleanEnrollmentDrafts, ENROLLMENT_DRAFT_STORAGE } from './service/enrollment-draft-service/enrollment-draft-storage';
import { OfflinePreloading } from './core/offline-preloading';
import { offlineInterceptor } from './core/offline.interceptor';
import { provideLanguage } from './i18n/provide-language';
import { routes } from './app.routes';
import { licenseInterceptor } from './core/license.interceptor';
import { permissionInterceptor } from './core/permission.interceptor';
import { subscriptionInterceptor } from './core/subscription.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLanguage(),
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideAppInitializer(() => cleanEnrollmentDrafts(inject(ENROLLMENT_DRAFT_STORAGE))),
    provideHttpClient(withInterceptors([offlineInterceptor, authInterceptor, permissionInterceptor, licenseInterceptor, subscriptionInterceptor])),
    provideRouter(routes, withPreloading(OfflinePreloading), withRouterConfig({ paramsInheritanceStrategy: 'always' }))
  ]
};
