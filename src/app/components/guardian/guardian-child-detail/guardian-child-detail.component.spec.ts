import { OnlinePaymentService } from '../../../service/online-payment-service/online-payment.service';
import { AbsenceJustificationService } from '../../../service/absence-justification-service/absence-justification.service';
import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { GuardianChildDetailComponent } from './guardian-child-detail.component';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PaymentScheduleService } from '../../../service/payment-schedule-service/payment-schedule.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { GuardianPortalService } from '../../../service/guardian-service/guardian-portal.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GuardianChildSummary, GuardianPayment } from '../../../models/guardian/guardian-portal.model';
import { AcademicYear } from '../../../models/academic-year/academic-year.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';

describe('GuardianChildDetailComponent', () => {
  const yearId = '11111111-1111-1111-1111-111111111111';
  const previousYearId = '22222222-2222-2222-2222-222222222222';
  const years: AcademicYear[] = [
    { id: yearId, establishmentId: 'school', name: '2026-2027', startsOn: '2026-09-01', endsOn: '2027-06-30', enabled: true },
    { id: previousYearId, establishmentId: 'school', name: '2025-2026', startsOn: '2025-09-01', endsOn: '2026-06-30', enabled: true }
  ];
  let navigate: jasmine.Spy;
  const params = new BehaviorSubject(convertToParamMap({ studentId: 'child' }));
  const query = new BehaviorSubject(convertToParamMap({ academicYearId: yearId }));
  const children = { getMyChildren: jasmine.createSpy('getMyChildren') };
  const calendar = jasmine.createSpyObj('AcademicYearService', ['getAcademicYears']);
  const guardianNotifications = jasmine.createSpy('guardianNotifications').and.returnValue(of([{ id: 'n', studentId: 'child', kind: 'OVERDUE', message: 'Scolarité · Tranche 1', createdAt: '2026-12-01' }]));
  const portal = jasmine.createSpyObj('GuardianPortalService', ['summary', 'fees', 'payments', 'allPayments', 'attendance', 'timetable', 'exams', 'receipt', 'certificate', 'certificateAvailability']);
  const summary = { studentId: 'child', establishmentId: 'school', academicYearId: yearId, firstName: 'Ada', lastName: 'Exemple', establishmentName: 'École', academicYearName: '2026-2027', schoolClassName: '6e', startsOn: '2026-09-01', endsOn: '2027-06-30', balances: [{ currency: 'XAF', amountBilled: 100, amountPaid: 30, balance: 70 }] } as GuardianChildSummary;
  beforeEach(() => {
    params.next(convertToParamMap({ studentId: 'child' }));
    query.next(convertToParamMap({ academicYearId: yearId }));
    children.getMyChildren.and.returnValue(of([{ id: 'child', establishmentId: 'school', firstName: 'Ada', lastName: 'Exemple' }]));
    calendar.getAcademicYears.calls.reset();
    calendar.getAcademicYears.and.returnValue(of(years));
    portal.summary.calls.reset();
    portal.fees.calls.reset();
    portal.attendance.calls.reset();
    portal.payments.calls.reset();
    portal.summary.and.returnValue(of(summary));
    portal.fees.and.returnValue(of([]));
    portal.attendance.and.returnValue(of(pageOf([])));
    portal.allPayments.calls.reset();
    portal.allPayments.and.returnValue(of([]));
    portal.payments.and.returnValue(of(pageOf([])));
    TestBed.configureTestingModule({ imports: [GuardianChildDetailComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), providePermissionFixture(['can_guardian_read_children']),
      { provide: ActivatedRoute, useValue: { paramMap: params, queryParamMap: query } },
      { provide: GuardianService, useValue: children }, { provide: AbsenceJustificationService, useValue: { mine: () => of([]) } }, { provide: GuardianPortalService, useValue: portal }, { provide: PaymentScheduleService, useValue: { guardianNotifications } }, { provide: OnlinePaymentService, useValue: { mine: () => of([]) } },
      { provide: AcademicYearService, useValue: calendar }] });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  async function create() {
    const fixture = TestBed.createComponent(GuardianChildDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('affiche les soldes serveur et ne charge pas les historiques prématurément', async () => {
    const fixture = await create();
    expect(fixture.nativeElement.textContent).toContain('Ada Exemple');
    expect(fixture.nativeElement.textContent).toContain('6e');
    expect(fixture.nativeElement.textContent).toContain('Scolarité · Tranche 1');
    expect(guardianNotifications.calls.mostRecent().args[2]).toBe('child');
    expect(fixture.componentInstance['summary']()?.balances[0].balance).toBe(70);
    expect(portal.fees).not.toHaveBeenCalled();
    expect(portal.attendance).not.toHaveBeenCalled();
  });

  it('rouvre les frais au retour d’un paiement en ligne', async () => {
    query.next(convertToParamMap({ academicYearId: yearId, tab: 'fees' }));
    await create();
    expect(portal.fees).toHaveBeenCalledTimes(1);
  });

  it('charge les examens officiels à l’ouverture de l’onglet', async () => {
    portal.exams.and.returnValue(of([]));
    const fixture = await create();
    expect(portal.exams).not.toHaveBeenCalled();
    const tabs = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role=tab]')];
    tabs.find(tab => tab.textContent === 'Examens')!.click();
    await fixture.whenStable();
    expect(portal.exams).toHaveBeenCalledOnceWith('school', 'child', yearId);
  });

  it('masque les rubriques des modules coupés pour l’école de l’enfant', async () => {
    spyOn(TestBed.inject(WorkspaceAccessService), 'moduleEnabled').and.callFake((id, module) => id !== 'school' || module === 'ATTENDANCE');
    const root = (await create()).nativeElement as HTMLElement;
    expect(root.textContent).toContain('Présences');
    for (const hidden of ['Frais et paiements', 'Total facturé', 'Cours et devoirs', 'Séances à distance', 'Emploi du temps', 'Échéances et rappels', 'Examens']) expect(root.textContent).not.toContain(hidden);
  });

  it('télécharge le reçu, et le certificat seulement s’il peut être délivré', async () => {
    const save = spyOn(TestBed.inject(FileDownloadService), 'save'); const blob = new Blob(['pdf']);
    portal.receipt.and.returnValue(of(blob)); portal.certificate.and.returnValue(of(blob));
    portal.certificateAvailability.and.returnValue(of({ available: false, reason: 'REQUIRED_FEES_UNPAID', unpaidFeeTypes: ['Inscription'] }));
    const component = (await create()).componentInstance;
    component['downloadReceipt']({ id: 'payment', receiptNumber: 'R-1' } as GuardianPayment);
    expect(portal.receipt).toHaveBeenCalledOnceWith('school', 'child', yearId, 'payment');
    expect(save).toHaveBeenCalledOnceWith(blob, 'recu-R-1.pdf');
    component['downloadCertificate']();
    expect(portal.certificate).not.toHaveBeenCalled(); expect(component['detailError']()).toContain('Inscription');
    portal.certificateAvailability.and.returnValue(of({ available: true, reason: null, unpaidFeeTypes: [] }));
    component['downloadCertificate']();
    expect(portal.certificate).toHaveBeenCalledOnceWith('school', 'child', yearId);
    expect(save).toHaveBeenCalledTimes(2); expect(component['downloading']()).toBeFalse();
  });

  it('ne consulte jamais un enfant non retourné par Mes enfants', async () => {
    params.next(convertToParamMap({ studentId: 'other' }));
    const fixture = await create();
    expect(portal.summary).not.toHaveBeenCalled();
    expect(calendar.getAcademicYears).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('n’est pas accessible');
  });

  it('ouvre l’année en cours si aucune année n’est fournie', async () => {
    query.next(convertToParamMap({}));
    const fixture = await create();
    expect(portal.summary).not.toHaveBeenCalled();
    const select = fixture.nativeElement.querySelector('select[name="year"]') as HTMLSelectElement;
    expect(calendar.getAcademicYears).toHaveBeenCalledOnceWith('school');
    expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual([
      'Choisir une année scolaire', '2026-2027', '2025-2026'
    ]);
    expect(navigate).toHaveBeenCalledOnceWith([], jasmine.objectContaining({ queryParams: { academicYearId: yearId }, replaceUrl: true }));
  });

  it('présélectionne l’année de l’URL lorsqu’elle appartient à la liste de l’établissement', async () => {
    const fixture = await create();
    expect(fixture.nativeElement.querySelector('select[name="year"]').value).toBe(yearId);
    expect(portal.summary).toHaveBeenCalledOnceWith('school', 'child', yearId);
  });

  it('consulte aussitôt l’année choisie dans la liste déroulante', async () => {
    const fixture = await create();
    const select = fixture.nativeElement.querySelector('select[name="year"]') as HTMLSelectElement;
    select.value = previousYearId;
    select.dispatchEvent(new Event('change'));
    expect(navigate).toHaveBeenCalledOnceWith([], jasmine.objectContaining({ queryParams: { academicYearId: previousYearId }, replaceUrl: false }));
  });

  it('désactive la sélection pendant le chargement des années', async () => {
    const response = new Subject<AcademicYear[]>();
    calendar.getAcademicYears.and.returnValue(response);
    const fixture = await create();
    expect(fixture.nativeElement.querySelector('select').disabled).toBeTrue();
    expect(portal.summary).not.toHaveBeenCalled();
    response.next(years);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('select').disabled).toBeFalse();
    expect(portal.summary).toHaveBeenCalledOnceWith('school', 'child', yearId);
  });

  it('affiche un état vide lorsque l’établissement ne propose aucune année scolaire', async () => {
    query.next(convertToParamMap({}));
    calendar.getAcademicYears.and.returnValue(of([]));
    const fixture = await create();
    expect(fixture.nativeElement.textContent).toContain('Aucune année scolaire disponible');
    expect(fixture.nativeElement.querySelector('select').disabled).toBeTrue();
    expect(portal.summary).not.toHaveBeenCalled();
  });

  it('permet de réessayer après une erreur de chargement des années', async () => {
    calendar.getAcademicYears.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = await create();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Impossible de charger les années scolaires');
    expect(fixture.nativeElement.textContent).not.toContain('Aucune année scolaire disponible');
    expect(portal.summary).not.toHaveBeenCalled();

    calendar.getAcademicYears.and.returnValue(of(years));
    fixture.nativeElement.querySelector('.state-retry').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(calendar.getAcademicYears).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(portal.summary).toHaveBeenCalledOnceWith('school', 'child', yearId);
  });

  it('exclut les années archivées ou d’un autre établissement', async () => {
    query.next(convertToParamMap({}));
    calendar.getAcademicYears.and.returnValue(of([
      ...years,
      { ...years[0], id: 'archived', enabled: false },
      { ...years[0], id: 'other-school', establishmentId: 'other' }
    ]));
    const fixture = await create();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['', yearId, previousYearId]);
  });

  it('refuse une année de l’URL absente de la liste et ne charge pas ses données', async () => {
    query.next(convertToParamMap({ academicYearId: '33333333-3333-3333-3333-333333333333' }));
    const fixture = await create();
    expect(portal.summary).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Cette année scolaire n’est pas disponible');
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('select').value).toBe('');
  });

  it('recharge les années de l’établissement lors du changement d’enfant et ignore une ancienne réponse', async () => {
    const response = new Subject<AcademicYear[]>();
    calendar.getAcademicYears.and.returnValue(response);
    children.getMyChildren.and.returnValue(of([
      { id: 'child', establishmentId: 'school', firstName: 'Ada', lastName: 'Exemple' },
      { id: 'other-child', establishmentId: 'other-school', firstName: 'Grace', lastName: 'Exemple' }
    ]));
    query.next(convertToParamMap({}));
    const fixture = await create();
    const otherYear = { ...years[0], id: 'other-year', establishmentId: 'other-school', name: 'Autre année' };
    calendar.getAcademicYears.and.returnValue(of([otherYear]));
    params.next(convertToParamMap({ studentId: 'other-child' }));
    fixture.detectChanges();
    await fixture.whenStable();
    response.next(years);
    fixture.detectChanges();

    expect(calendar.getAcademicYears).toHaveBeenCalledWith('other-school');
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual(['', 'other-year']);
    expect(fixture.nativeElement.textContent).toContain('Grace Exemple');
  });

  it('charge les frais à la consultation et applique les filtres de paiement', async () => {
    const fixture = await create();
    const component = fixture.componentInstance;
    component['open']('fees');
    expect(portal.fees).toHaveBeenCalledOnceWith('school', 'child', yearId);
    component['paymentFrom'] = '2026-09-01';
    component['paymentTo'] = '2026-09-30';
    component['loadPayments']({ chargeId: 'charge' } as never);
    expect(portal.payments).toHaveBeenCalledOnceWith('school', 'child', yearId, 'charge', { from: '2026-09-01', to: '2026-09-30' }, 0);
    // Une autre page garde la période du tableau, même si les champs ont changé.
    component['paymentFrom'] = '2026-10-01';
    component['loadPayments']({ chargeId: 'charge' } as never, 1);
    expect(portal.payments).toHaveBeenCalledWith('school', 'child', yearId, 'charge', { from: '2026-09-01', to: '2026-09-30' }, 1);
  });

  it('distingue absence, présence et absence de pointages sans commentaire interne', async () => {
    portal.attendance.and.returnValue(of(pageOf([{ date: '2026-09-01', status: 'ABSENT', absenceJustified: true, parentComment: 'Certificat', comment: 'INTERNE' }])));
    const fixture = await create();
    fixture.componentInstance['open']('attendance');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Absent');
    expect(fixture.nativeElement.textContent).toContain('Justifiée');
    expect(fixture.nativeElement.textContent).toContain('Certificat');
    expect(fixture.nativeElement.textContent).not.toContain('INTERNE');
    portal.attendance.and.returnValue(of(pageOf([])));
    fixture.componentInstance['loadAttendance']();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun pointage renseigné');
  });

  it('affiche les refus API et conserve les filtres', async () => {
    portal.attendance.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = await create();
    fixture.componentInstance['open']('attendance');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Accès refusé');
    expect(fixture.componentInstance['from']).toBe('2026-09-01');
  });

  it('permet de consulter les présences même si la synthèse financière est refusée', async () => {
    portal.summary.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const fixture = await create();
    fixture.componentInstance['open']('attendance');
    expect(portal.attendance).toHaveBeenCalledWith('school', 'child', yearId, { from: jasmine.any(String), to: jasmine.any(String) }, 0);
    expect(fixture.nativeElement.textContent).toContain('Cours et devoirs');
  });

  it('réinitialise les détails et ignore une ancienne réponse après changement d’année', async () => {
    const late = new Subject<never[]>();
    portal.fees.and.returnValue(late);
    const fixture = await create();
    fixture.componentInstance['open']('fees');
    query.next(convertToParamMap({ academicYearId: '22222222-2222-2222-2222-222222222222' }));
    fixture.detectChanges();
    await fixture.whenStable();
    late.next([]);
    expect(fixture.componentInstance['fees']()).toBeNull();
  });

  it('affiche un retard dans l’historique du parent', async () => {
    portal.attendance.and.returnValue(of(pageOf([{ date: '2026-09-01', status: 'LATE', absenceJustified: false, parentComment: null }])));
    const fixture = await create();
    fixture.componentInstance['open']('attendance');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('En retard');
  });

  it('affiche par défaut tous les paiements, préinscription et description comprises, dix par page', async () => {
    const payments = Array.from({ length: 11 }, (_, index) => ({ id: `p${index}`, receiptNumber: `REC-${index}`, amount: 10, currency: 'XAF', paymentMethodName: 'Autre', reference: null, receivedAt: '2026-06-01T08:00:00Z', reversedAmount: 0, description: index === 10 ? 'Remis au secrétariat' : null }));
    portal.fees.and.returnValue(of([{ chargeId: 'charge', name: 'Préinscription', amount: 110, currency: 'XAF', totalPaid: 110, balance: 0 }]));
    portal.allPayments.and.returnValue(of(payments));
    const fixture = await create();
    const component = fixture.componentInstance;
    component['open']('fees');
    component['loadPayments'](component['fees']()![0]);
    await fixture.whenStable();
    expect(portal.allPayments).toHaveBeenCalledOnceWith('school', 'child', yearId, 'charge', { from: '2025-09-01', to: '2028-06-30' });
    expect(portal.payments).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('REC-0');
    expect(fixture.nativeElement.textContent).not.toContain('REC-10');
    component['loadPayments'](component['selectedFee'](), 1);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Remis au secrétariat');
    expect(portal.allPayments).toHaveBeenCalledTimes(1);

    // Un filtre explicite reprend la recherche paginée du serveur ; le vider rétablit tout l'historique.
    component['paymentFrom'] = '2026-09-01'; component['paymentTo'] = '2026-09-30';
    component['loadPayments']();
    await fixture.whenStable();
    expect(portal.payments).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Aucun paiement sur cette période.');
    component['paymentFrom'] = ''; component['paymentTo'] = '';
    component['loadPayments']();
    expect(portal.allPayments).toHaveBeenCalledTimes(2);
  });

  it('refuse une période de paiements incomplète', async () => {
    const component = (await create()).componentInstance;
    component['paymentFrom'] = '2026-09-01';
    component['loadPayments']({ chargeId: 'charge' } as never);
    expect(component['detailError']()).toContain('période ordonnée');
    expect(portal.payments).not.toHaveBeenCalled();
    expect(portal.allPayments).not.toHaveBeenCalled();
  });
});
