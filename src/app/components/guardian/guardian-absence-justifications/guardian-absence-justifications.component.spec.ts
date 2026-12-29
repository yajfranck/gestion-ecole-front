import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { GuardianAbsenceJustification } from '../../../models/absence-justification/absence-justification.model';
import { AbsenceJustificationService } from '../../../service/absence-justification-service/absence-justification.service';
import { GuardianAbsenceJustificationsComponent } from './guardian-absence-justifications.component';

describe('GuardianAbsenceJustificationsComponent', () => {
  const item: GuardianAbsenceJustification = { id: 'j1', startsOn: '2026-09-07', endsOn: '2026-09-08', reason: 'Maladie', status: 'REJECTED', fileName: 'mot.pdf', submittedAt: '2026-09-08T08:00:00Z', reviewedAt: '2026-09-09T08:00:00Z', reviewComment: 'Pièce illisible' };
  const scope = { establishmentId: 'school', studentId: 'child', academicYearId: 'year' };
  let api: jasmine.SpyObj<AbsenceJustificationService>;
  let allowed = true;
  beforeEach(() => {
    allowed = true;
    api = jasmine.createSpyObj('AbsenceJustificationService', ['mine', 'submit', 'withdraw', 'myDocument']);
    api.mine.and.returnValue(of([item])); api.submit.and.returnValue(of(item));
    TestBed.configureTestingModule({ imports: [GuardianAbsenceJustificationsComponent], providers: [provideZonelessChangeDetection(),
      { provide: AbsenceJustificationService, useValue: api }, { provide: WorkspaceAccessService, useValue: { hasPermission: () => allowed } }] });
  });
  async function create() {
    const fixture = TestBed.createComponent(GuardianAbsenceJustificationsComponent);
    for (const [name, value] of Object.entries({ ...scope, startsOn: '2026-09-01', endsOn: '2027-06-30' })) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
    return fixture;
  }

  it('affiche la réponse de l’école et réserve l’envoi aux comptes autorisés', async () => {
    const text = (await create()).nativeElement.textContent;
    for (const expected of ['07/09/2026', 'Refusée', 'Pièce illisible', 'Justifier une absence']) expect(text).toContain(expected);
    expect(text).not.toContain('Retirer la demande');
    allowed = false;
    expect((await create()).nativeElement.textContent).not.toContain('Justifier une absence');
  });

  it('envoie un seul jour quand la fin est vide puis recharge la liste', async () => {
    const component = (await create()).componentInstance;
    component['open'](); component['from'] = '2026-09-10'; component['reason'] = ' Rendez-vous ';
    component['submit']();
    expect(api.submit).toHaveBeenCalledOnceWith(scope, { startsOn: '2026-09-10', endsOn: '2026-09-10', reason: 'Rendez-vous', file: null });
    expect(component['formOpen']()).toBeFalse();
  });

  it('refuse localement une période ou un fichier invalide et explique un chevauchement', async () => {
    const component = (await create()).componentInstance;
    component['open'](); component['from'] = '2026-08-10'; component['reason'] = 'Maladie'; component['submit']();
    expect(api.submit).not.toHaveBeenCalled();
    component['choose']({ files: [new File(['x'], 'a.exe', { type: 'application/x-msdownload' })], value: 'a' } as unknown as HTMLInputElement);
    expect(component['file']).toBeNull(); expect(component['formError']()).toContain('PDF');
    api.submit.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'OVERLAPPING_REQUEST' } })));
    component['from'] = '2026-09-10'; component['submit']();
    expect(component['formError']()).toContain('couvre déjà'); expect(component['formOpen']()).toBeTrue();
  });
});
