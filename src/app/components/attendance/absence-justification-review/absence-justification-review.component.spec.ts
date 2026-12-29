import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { AbsenceJustification } from '../../../models/absence-justification/absence-justification.model';
import { AbsenceJustificationService } from '../../../service/absence-justification-service/absence-justification.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AbsenceJustificationReviewComponent } from './absence-justification-review.component';

describe('AbsenceJustificationReviewComponent', () => {
  const item: AbsenceJustification = { id: 'j1', studentId: 's1', studentName: 'EXEMPLE Ada', startsOn: '2026-09-07', endsOn: '2026-09-08', reason: 'Maladie', status: 'PENDING', fileName: null, submittedBy: 'parent@example.org', submittedAt: '2026-09-08T08:00:00Z', reviewedBy: null, reviewedAt: null, reviewComment: null };
  const page = { content: [item], page: 0, size: 10, totalElements: 1, totalPages: 1, first: true, last: true };
  let api: jasmine.SpyObj<AbsenceJustificationService>;
  let allowed: boolean;
  beforeEach(() => {
    allowed = true;
    api = jasmine.createSpyObj('AbsenceJustificationService', ['search', 'review', 'document']);
    api.search.and.returnValue(of(page)); api.review.and.returnValue(of(item));
    TestBed.configureTestingModule({ imports: [AbsenceJustificationReviewComponent], providers: [provideZonelessChangeDetection(), provideRouter([]),
      { provide: AbsenceJustificationService, useValue: api }, { provide: WorkspaceAccessService, useValue: { hasPermission: () => allowed } },
      { provide: ConfirmationDialogService, useValue: { confirm: (_: string, action: () => void) => action() } },
      { provide: WorkspaceContextService, useValue: { academicYear: signal({ id: 'year', establishmentId: 'school' }) } }] });
  });
  async function create() {
    const fixture = TestBed.createComponent(AbsenceJustificationReviewComponent);
    await fixture.whenStable();
    return fixture;
  }

  it('liste les demandes en attente et accepte', async () => {
    const fixture = await create();
    expect(api.search).toHaveBeenCalledWith('school', 'year', 'PENDING', 0);
    expect(fixture.nativeElement.textContent).toContain('EXEMPLE Ada');
    fixture.componentInstance['accept'](item);
    expect(api.review).toHaveBeenCalledOnceWith('school', 'year', 'j1', true, null);
  });

  it('exige un motif de refus et signale une réponse concurrente', async () => {
    const component = (await create()).componentInstance;
    component['openRejection'](item); component['reject']();
    expect(api.review).not.toHaveBeenCalled(); expect(component['rejectError']()).toBeTruthy();
    api.review.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'ALREADY_REVIEWED' } })));
    component['comment'].set('Illisible'); component['reject']();
    expect(api.review).toHaveBeenCalledOnceWith('school', 'year', 'j1', false, 'Illisible');
    expect(component['rejected']()).toBeNull();
  });

  it('ne charge rien sans la permission d’appel', async () => {
    allowed = false;
    expect((await create()).nativeElement.textContent).toContain('n’est pas autorisé');
    expect(api.search).not.toHaveBeenCalled();
  });
});
