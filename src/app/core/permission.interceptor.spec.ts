import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { WorkspaceAccessService } from './workspace-access.service';
import { permissionInterceptor, requestPermissions, SILENT_FORBIDDEN } from './permission.interceptor';

describe('permissionInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  const notice = signal<string | null>(null);
  let permissions: string[];
  let platformPermissions: string[];

  beforeEach(() => {
    permissions = [];
    platformPermissions = [];
    notice.set(null);
    TestBed.configureTestingModule({ providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(withInterceptors([permissionInterceptor])),
      provideHttpClientTesting(),
      { provide: WorkspaceAccessService, useValue: {
        notice,
        hasPlatformPermission: (permission: string) => platformPermissions.includes(permission),
        hasAllPermissions: (requested: string[]) => requested.length > 0 && requested.every((permission) => permissions.includes(permission))
      } }
    ] });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => http.verify());

  it('bloque un endpoint plateforme sans scope, même si la permission est présente', () => {
    permissions = ['can_dashboard_read'];
    let received: unknown;
    client.get(`${environment.apiUrl}/dashboard`).subscribe({ error: (error) => received = error });

    expect(received instanceof HttpErrorResponse && received.status).toBe(403);
    expect(notice()).toContain('Accès refusé');
    http.expectNone(`${environment.apiUrl}/dashboard`);
  });

  it('ne demande pas le scope plateforme pour le catalogue générique des permissions', () => {
    permissions = ['can_permission_read'];
    client.get(`${environment.apiUrl}/permission`).subscribe();

    http.expectOne(`${environment.apiUrl}/permission`).flush([]);
    expect(notice()).toBeNull();
  });

  it('laisse l’appelant traiter le refus d’une lecture exploratoire, sans bandeau', () => {
    const url = `${environment.apiUrl}/lecture-exploratoire`;
    let status = 0;
    client.get(url, { context: new HttpContext().set(SILENT_FORBIDDEN, true) }).subscribe({ error: (error: HttpErrorResponse) => status = error.status });
    http.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(403);
    expect(notice()).toBeNull();
  });

  it('laisse le backend contrôler la création d’établissement', () => {
    const url = `${environment.apiUrl}/establishments`;
    client.post(url, {}).subscribe();

    http.expectOne(url).flush({});
    expect(notice()).toBeNull();
  });

  it('laisse passer les opérations de licence avec leurs permissions sans scope plateforme', () => {
    permissions = ['can_license_offer_read', 'can_license_assign'];
    const offersUrl = `${environment.apiUrl}/admin/license-offers`;
    const assignUrl = `${environment.apiUrl}/admin/establishments/school-1/licenses`;

    client.get(offersUrl).subscribe();
    http.expectOne(offersUrl).flush([]);
    client.post(assignUrl, { offerId: 'offer-1' }).subscribe();
    http.expectOne(assignUrl).flush({ id: 1 });

    expect(notice()).toBeNull();
  });

  it('protège la création par lot avec la permission de création des classes', () => {
    const url = `${environment.apiUrl}/establishments/school-1/classes/bulk`;
    let received: unknown;
    client.post(url, { classes: [] }).subscribe({ error: (error) => received = error });
    expect(received instanceof HttpErrorResponse && received.status).toBe(403);
    http.expectNone(url);

    permissions = ['can_school_class_create'];
    client.post(url, { classes: [] }).subscribe();
    http.expectOne(url).flush([]);
  });

  it('exige le périmètre plateforme pour réactiver un établissement, pas un employé', () => {
    permissions = ['can_establishment_delete', 'can_employee_delete'];
    const school = `${environment.apiUrl}/establishments/school/reactivation`;
    const employee = `${environment.apiUrl}/establishments/school/employees/employee/reactivation`;
    let status = 0;
    client.post(school, null).subscribe({ error: (error: HttpErrorResponse) => status = error.status });
    expect(status).toBe(403);
    http.expectNone(school);
    client.post(employee, null).subscribe();
    http.expectOne(employee).flush({});

    platformPermissions = ['can_establishment_delete'];
    client.post(school, null).subscribe();
    http.expectOne(school).flush({});
  });

  it('signale un 403 serveur sans le convertir en déconnexion ou autre statut', () => {
    permissions = ['can_permission_read'];
    let received: unknown;
    client.get(`${environment.apiUrl}/permission`).subscribe({ error: (error) => received = error });
    http.expectOne(`${environment.apiUrl}/permission`).flush({}, { status: 403, statusText: 'Forbidden' });

    expect(received instanceof HttpErrorResponse && received.status).toBe(403);
    expect(notice()).toContain('Accès refusé');
  });
});


describe('Permissions financières conditionnelles', () => {
  it('protège les règles intégrées au frais et conserve la création historique', () => {
    const path = '/establishments/school/school-years/year/tuition-fees';
    expect(requestPermissions('POST', path, { paymentTerms: { mode: 'FULL', chargeMode: 'ANNUAL' } }))
      .toEqual(['can_tuition_create', 'can_payment_plan_create']);
    expect(requestPermissions('POST', path, {})).toEqual(['can_tuition_create']);
    expect(requestPermissions('POST', path, { paymentTerms: null })).toEqual(['can_tuition_create']);
  });
  it('exige une autorité de dérogation pour une réduction à l’inscription', () => {
    expect(requestPermissions('POST', '/establishments/school/school-years/year/enrollments', {financialSelections:[{feeId:'fee',discountAmount:25,reason:'Bourse'}]}))
      .toEqual(['can_enrollment_create','can_payment_schedule_override']);
  });
  it('protège les affectations manuelles et les annulations d’inscription', () => {
    expect(requestPermissions('POST','/establishments/school/school-years/year/students/student/payment-batches',{allocations:[{installmentId:'item',amount:25}]}))
      .toEqual(['can_payment_record','can_payment_allocate']);
    expect(requestPermissions('POST','/establishments/school/school-years/year/enrollments/enrollment/cancellation',{}))
      .toEqual(['can_enrollment_cancel','can_payment_schedule_override']);
  });
  it('traduit les expressions composées de l’import d’élèves et des rapports', () => {
    const imports = '/establishments/school/school-years/year/student-imports';
    expect(requestPermissions('POST', imports, null))
      .toEqual(['can_student_import','can_student_create','can_enrollment_create','can_guardian_link']);
    // Le suivi ne demande que le droit d'import.
    expect(requestPermissions('GET', `${imports}/import`, null)).toEqual(['can_student_import']);
    expect(requestPermissions('GET', '/establishments/school/school-years/year/reports/students/export/pdf', null))
      .toEqual(['can_student_report_read','can_student_read','can_tuition_read']);
  });
  it('exige le droit de dérogation pour approuver un report de paiement', () => {
    const year = '/establishments/school/school-years/year';
    const body = { deferralApprovalReason: 'Accord' };
    expect(requestPermissions('POST', `${year}/tuition-fees`, body)).toEqual(['can_tuition_create', 'can_payment_schedule_override']);
    expect(requestPermissions('POST', `${year}/tuition-fees/fee/apply`, body)).toEqual(['can_tuition_apply', 'can_payment_schedule_override']);
    expect(requestPermissions('POST', `${year}/tuition-fees/fee/apply`, null)).toEqual(['can_tuition_apply']);
    const form = new FormData();
    form.append('file', new Blob(['a']), 'a.csv');
    expect(requestPermissions('POST', `${year}/student-imports`, form)).not.toContain('can_payment_schedule_override');
    form.append('deferralApprovalReason', 'Accord');
    expect(requestPermissions('POST', `${year}/student-imports`, form)).toContain('can_payment_schedule_override');
  });
  it('exige le droit de santé seulement lorsque la note de santé est modifiée', () => {
    const path = '/establishments/school/students/student';
    expect(requestPermissions('PATCH', path, { firstName: 'Ada' })).toEqual(['can_student_update']);
    expect(requestPermissions('PATCH', path, { healthNotes: '' })).toEqual(['can_student_update', 'can_student_health_read']);
  });
  it('ajoute aux encaissements les droits du frais « Autres » et de la dérogation', () => {
    const year = '/establishments/school/school-years/year';
    expect(requestPermissions('GET', `${year}/fee-collections/form`, null)).toEqual(['can_payment_record','can_tuition_read']);
    expect(requestPermissions('POST', `${year}/fee-collections`, { feeId: 'fee' })).toEqual(['can_payment_record']);
    expect(requestPermissions('POST', `${year}/fee-collections`, { otherFee: { description: 'Tenue' }, derogationReason: 'Accord' }))
      .toEqual(['can_payment_record','can_tuition_create','can_payment_schedule_override']);
    expect(requestPermissions('POST', `${year}/students/student/tuition-fees/charge/payments`, { derogationReason: 'Accord' }))
      .toEqual(['can_payment_record','can_payment_schedule_override']);
  });
});
