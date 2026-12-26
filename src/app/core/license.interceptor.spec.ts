import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { LicenseAccessService } from './license-access.service';
import { LicenseFeature } from '../models/license/license.model';
import { licenseInterceptor, LicenseBlockedError, mutationFeature } from './license.interceptor';

describe('licenseInterceptor', () => {
  const license = { decision: jasmine.createSpy('decision'), notice: signal<string | null>(null) };
  beforeEach(() => {
    license.decision.and.returnValue('blocked');
    license.decision.calls.reset();
    license.notice.set(null);
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(withInterceptors([licenseInterceptor])), provideHttpClientTesting(), { provide: LicenseAccessService, useValue: license }] });
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('bloque une mutation connue sans requête et avec un message de licence', () => {
    const url = `${environment.apiUrl}/establishments/school/school-years/year/classes/class/attendance/date`;
    TestBed.inject(HttpClient).put(url, {}).subscribe({ error: (error) => expect(error instanceof LicenseBlockedError).toBeTrue() });
    TestBed.inject(HttpTestingController).expectNone(url);
    expect(license.notice()).toContain('licence');
  });

  it('préserve les lectures historiques et la gestion des licences', () => {
    const urls = [`${environment.apiUrl}/establishments/school/school-years/year/students/child/attendance`, `${environment.apiUrl}/admin/establishments/school/licenses`];
    TestBed.inject(HttpClient).get(urls[0]).subscribe();
    TestBed.inject(HttpTestingController).expectOne(urls[0]).flush({});
    TestBed.inject(HttpClient).post(urls[1], {}).subscribe();
    TestBed.inject(HttpTestingController).expectOne(urls[1]).flush({});
    expect(license.decision).not.toHaveBeenCalled();
    expect(license.notice()).toBeNull();
  });

  it('laisse au serveur les capacités inconnues et ne bloque pas une API externe', () => {
    license.decision.and.returnValue('unknown');
    const url = `${environment.apiUrl}/establishments/school/students`;
    TestBed.inject(HttpClient).post(url, {}).subscribe();
    TestBed.inject(HttpTestingController).expectOne(url).flush({});
    TestBed.inject(HttpClient).post('https://example.org/students', {}).subscribe();
    TestBed.inject(HttpTestingController).expectOne('https://example.org/students').flush({});
    expect(license.decision).toHaveBeenCalledOnceWith('STUDENT_RECORDS', 'school');
    expect(license.notice()).toBeNull();
  });

  it('classe chaque mutation selon la fonctionnalité exigée par le backend', () => {
    const year = 'school/school-years/year';
    const expected: [string, string | null][] = [
      [`${year}/students/child/payment-batches`, 'TUITION'], [`${year}/students/child/payment-schedules/charge/adjustments`, 'TUITION'],
      [`${year}/students/child/tuition-fees/charge/payments`, 'TUITION'], ['school/students/child/credit-refunds', 'TUITION'],
      [`${year}/payments/payment/reversals`, 'TUITION'], [`${year}/fee-collections`, 'TUITION'], [`${year}/tuition-fees/fee/apply`, 'TUITION'],
      [`${year}/enrollment-finance/preview`, 'TUITION'], [`${year}/enrollments/enrollment/cancellation`, 'TUITION'],
      ['school/payment-plans', 'TUITION'], ['school/payment-methods/CASH', 'TUITION'], ['school/tuition-fee-types/payment-order', 'TUITION'],
      ['school/payment-reminder-settings', 'TUITION'],
      ['school/students/child', 'STUDENT_RECORDS'], ['school/students/child/guardians', 'STUDENT_RECORDS'], [`${year}/enrollments`, 'STUDENT_RECORDS'],
      [`${year}/classes/class/classrooms/room/students`, 'STUDENT_RECORDS'], [`${year}/student-imports`, 'STUDENT_RECORDS'],
      [`${year}/students/child/enrollment-certificate/email`, 'STUDENT_RECORDS'],
      ['school/classes/bulk', 'SCHOOL_MANAGEMENT'], ['school/subjects', 'SCHOOL_MANAGEMENT'], ['school/school-years', 'SCHOOL_MANAGEMENT'],
      [`${year}/classrooms/rollover`, 'SCHOOL_MANAGEMENT'], [`${year}/classes/class/classrooms/room/timetable/copy`, 'SCHOOL_MANAGEMENT'],
      [`${year}/classes/class/attendance/2026-10-01`, 'ATTENDANCE'], [`${year}/classes/class/learning-content`, 'LEARNING_CONTENT'],
      ['school/campuses', 'MULTI_CAMPUS'], ['school/campuses/north', 'MULTI_CAMPUS'],
      ['school/employees', null], ['school/roles/STAFF', null], ['school', null], ['school/reactivation', null]
    ];
    for (const [path, feature] of expected) expect(mutationFeature(path)).withContext(path).toBe(feature as LicenseFeature | null);
  });
});