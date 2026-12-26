import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import type { CertificateAvailability } from '../../../models/enrollment-certificate/enrollment-certificate.model';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { EnrollmentCertificateComponent } from './enrollment-certificate.component';

describe('EnrollmentCertificateComponent', () => {
  const student = `${environment.apiUrl}/establishments/school/school-years/year/students/student/enrollment-certificate`;
  const guardiansUrl = `${environment.apiUrl}/establishments/school/students/student/guardians`;
  const guardians = [{ id: 'g1', firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.test' }, { id: 'g2', firstName: 'Alan', lastName: 'Turing', email: '' }];
  const save = jasmine.createSpy('save');
  let http: HttpTestingController;

  const AVAILABLE: CertificateAvailability = { available: true, reason: null, unpaidFeeTypes: [] };

  function create(permissions = ['can_enrollment_certificate_read', 'can_enrollment_certificate_send', 'can_guardian_read'], availability: CertificateAvailability = AVAILABLE) {
    save.calls.reset();
    TestBed.configureTestingModule({ imports: [EnrollmentCertificateComponent], providers: [providePermissionFixture(permissions), provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), { provide: FileDownloadService, useValue: { save } }] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EnrollmentCertificateComponent);
    for (const [name, value] of Object.entries({ establishmentId: 'school', academicYearId: 'year', academicYearName: '2026-2027', studentId: 'student', studentNumber: 'STU-1' })) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    if (permissions.length) { http.expectOne(student).flush(availability); fixture.detectChanges(); }
    const root = fixture.nativeElement as HTMLElement;
    const click = (label: string) => { [...root.querySelectorAll('button')].find(button => button.textContent?.includes(label))!.click(); fixture.detectChanges(); };
    return { fixture, root, click };
  }
  afterEach(() => http.verify());

  it('télécharge une seule fois le PDF avec un nom explicite', () => {
    const { click, fixture } = create();
    click('Télécharger le certificat');
    fixture.componentInstance['download']();
    const blob = new Blob(['%PDF']);
    http.expectOne(`${student}/pdf`).flush(blob);
    expect(save).toHaveBeenCalledOnceWith(blob, 'certificat-scolarite-STU-1-2026-2027.pdf');
  });

  it('explique qu’une inscription annulée ne donne pas de certificat', () => {
    const { root } = create(undefined, { available: false, reason: 'ENROLLMENT_NOT_ACTIVE', unpaidFeeTypes: [] });
    expect(root.textContent).toContain('inscription de cet élève pour l’année est annulée');
    expect(root.querySelector('button')).toBeNull();
  });

  it('nomme les frais à régler et ne propose ni téléchargement ni envoi', () => {
    const { root, fixture } = create(undefined, { available: false, reason: 'REQUIRED_FEES_UNPAID', unpaidFeeTypes: ['Inscription', 'Scolarité'] });
    expect(root.textContent).toContain('l’élève doit d’abord régler entièrement « Inscription » et « Scolarité »');
    expect(root.querySelector('button')).toBeNull();
    fixture.componentInstance['download']();
    fixture.componentInstance['prepare']();
    http.expectNone(`${student}/pdf`);
  });

  it('relit le motif si le serveur refuse après un remboursement', () => {
    const { click, fixture, root } = create();
    click('Télécharger le certificat');
    http.expectOne(`${student}/pdf`).flush(new Blob(['{}']), { status: 409, statusText: 'Conflict' });
    http.expectOne(student).flush({ available: false, reason: 'REQUIRED_FEES_UNPAID', unpaidFeeTypes: ['Inscription'] });
    fixture.detectChanges();
    expect(root.textContent).toContain('régler entièrement « Inscription »');
    expect(root.querySelector('button')).toBeNull();
  });

  it('permet de réessayer si la vérification échoue', () => {
    const { fixture, root, click } = create();
    fixture.componentRef.setInput('studentId', 'other');
    fixture.detectChanges();
    const other = student.replace('students/student', 'students/other');
    http.expectOne(other).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Télécharger le certificat');
    click('Réessayer');
    http.expectOne(other).flush(AVAILABLE);
    fixture.detectChanges();
    expect(root.textContent).toContain('Télécharger le certificat');
  });

  it('envoie aux tuteurs choisis et affiche le résultat de chaque envoi', () => {
    const { click, fixture, root } = create();
    click('Envoyer aux tuteurs');
    http.expectOne(guardiansUrl).flush(guardians);
    fixture.detectChanges();
    expect([...root.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].map(box => [box.checked, box.disabled])).toEqual([[true, false], [false, true]]);
    click('Envoyer le certificat');
    const request = http.expectOne(`${student}/email`);
    expect(request.request.body).toEqual({ guardianIds: ['g1'] });
    request.flush({ deliveries: [{ guardianId: 'g1', status: 'FAILED' }] });
    fixture.detectChanges();
    expect(root.textContent).toContain('Grace Hopper : Envoi refusé');
  });

  it('écrit à tous les tuteurs sans les lister lorsque le compte ne peut pas les lire', () => {
    const { click } = create(['can_enrollment_certificate_send']);
    click('Envoyer aux tuteurs');
    http.expectNone(guardiansUrl);
    click('Envoyer le certificat');
    expect(http.expectOne(`${student}/email`).request.body).toEqual({});
  });

  it('n’affiche rien sans permission', () => {
    expect(create([]).root.textContent!.trim()).toBe('');
  });
});
