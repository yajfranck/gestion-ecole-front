import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { withPermissionChecks } from '../../../testing/permission-fixture';
import { ExamWorkspaceComponent } from './exam-workspace.component';

describe('ExamWorkspaceComponent', () => {
  const url = `${environment.apiUrl}/establishments/s/school-years/y/exam-sessions`;
  const session = { id: 'x', type: 'BEPC', name: 'BEPC 2027', registrationDeadline: null, startsOn: null, feeTypeId: null, feeTypeName: null, documents: [{ id: 'd', label: 'Acte de naissance' }], candidates: 1, submitted: 0, admitted: 0, failed: 0, absent: 0 };
  const candidate = { id: 'k', receivedDocumentIds: [], candidateNumber: null, center: null, series: null, submittedOn: null, result: 'PENDING', mention: null, fees: [{ currency: 'XAF', billed: 5000, paid: 2000 }],
    student: { id: 'e', studentNumber: 'E1', nationalStudentNumber: null, firstName: 'Awa', lastName: 'NGO', gender: 'FEMALE', dateOfBirth: '2010-01-01', placeOfBirth: null, className: '3e', classroomName: null, activeEnrollment: true } };

  async function open(canWrite: boolean) {
    TestBed.configureTestingModule({ imports: [ExamWorkspaceComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(),
      { provide: WorkspaceContextService, useValue: { academicYear: signal({ id: 'y', establishmentId: 's' }) } },
      { provide: WorkspaceAccessService, useValue: withPermissionChecks({ hasPermission: () => canWrite }) }] });
    const fixture = TestBed.createComponent(ExamWorkspaceComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(url).flush([session]);
    (fixture.componentInstance as unknown as { open(value: unknown): void }).open(session);
    http.expectOne(`${url}/x/candidates`).flush([candidate]);
    await fixture.whenStable();
    return { fixture, http, root: fixture.nativeElement as HTMLElement };
  }

  it('signale les pièces manquantes et le reste à payer, sans action en lecture seule', async () => {
    const { root } = await open(false);
    expect(root.textContent).toContain('Manque : Acte de naissance, lieu de naissance');
    expect(root.textContent!.replace(/\s/g, ' ')).toContain('Reste 3 000 XAF');
    expect(root.textContent).not.toContain('Ajouter des candidats');
  });

  it('suit le type de frais choisi et relit les frais des candidats', async () => {
    const { fixture, http, root } = await open(true);
    (fixture.componentInstance as unknown as { editSession(value: unknown): void }).editSession(session);
    http.expectOne(`${environment.apiUrl}/establishments/s/tuition-fee-types`).flush([
      { id: 'exam', code: 'EXAMEN', name: 'Frais d’examen', enabled: true }, { id: 'bepc', code: 'DOSSIER_BEPC', name: 'Frais dossier BEPC', enabled: true }]);
    await fixture.whenStable();
    const select = root.ownerDocument.querySelector<HTMLSelectElement>('select[name="examFeeType"]')!;
    expect([...select.options].map(item => item.textContent)).toEqual(['Frais d’examen', 'Frais dossier BEPC']);
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    (fixture.componentInstance as unknown as { saveSession(): void }).saveSession();
    const request = http.expectOne(`${url}/x`);
    expect(request.request.body.feeTypeId).toBe('bepc');
    const saved = { ...session, feeTypeId: 'bepc', feeTypeName: 'Frais dossier BEPC' };
    request.flush(saved);
    http.expectOne(url).flush([saved]);
    http.expectOne(`${url}/x/candidates`).flush([{ ...candidate, fees: [] }]);
    await fixture.whenStable();
    expect(root.textContent).toContain('Non facturé');
    expect(root.textContent).toContain('Frais dossier BEPC');
    http.verify();
  });

  it('conserve un type désactivé déjà choisi', async () => {
    const { fixture, http } = await open(true);
    const component = fixture.componentInstance as unknown as { editSession(value: unknown): void; feeOptions(): { id: string }[]; saveSession(): void };
    component.editSession({ ...session, feeTypeId: 'old', feeTypeName: 'Ancien type' });
    http.expectOne(`${environment.apiUrl}/establishments/s/tuition-fee-types`).flush([]);
    await fixture.whenStable();
    expect(component.feeOptions().map(item => item.id)).toEqual(['old']);
    component.saveSession();
    expect(http.expectOne(`${url}/x`).request.body.feeTypeId).toBe('old');
  });

  it('explique un numéro déjà attribué et garde le dossier ouvert', async () => {
    const { fixture, http, root } = await open(true);
    const component = fixture.componentInstance as unknown as { editCandidate(value: unknown): void; saveCandidate(): void; candidateForm(): { candidateNumber: string } | null; formError(): string | null };
    component.editCandidate(candidate);
    component.candidateForm()!.candidateNumber = '12';
    component.saveCandidate();
    const request = http.expectOne(`${url}/x/candidates/k`);
    expect(request.request.body).toEqual({ receivedDocumentIds: [], candidateNumber: '12', center: null, series: null, submittedOn: null, result: 'PENDING', mention: null });
    request.flush({ code: 'CANDIDATE_NUMBER_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(component.formError()).toContain('déjà attribué');
    expect(component.candidateForm()).not.toBeNull();
    expect(root).toBeTruthy();
  });
});
