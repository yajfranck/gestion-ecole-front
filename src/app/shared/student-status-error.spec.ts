import { HttpErrorResponse } from '@angular/common/http';
import { studentStatusError } from './student-status-error';

describe('studentStatusError', () => {
  const conflict = (code?: string) => studentStatusError(new HttpErrorResponse({ status: 409, error: { code } }), 'Ada Lovelace');

  it('explique la marche à suivre pour chaque code', () => {
    expect(conflict('STUDENT_ACTIVE_ENROLLMENT')).toContain('Ada Lovelace a une inscription active');
    expect(conflict('STUDENT_ACTIVATION_BY_ENROLLMENT_ONLY')).toContain('devient actif par une inscription');
    expect(conflict('STUDENT_STATUS_UNCHANGED')).toContain('déjà ce statut');
    expect(conflict('STUDENT_REINTEGRATION_REQUIRED')).toContain('Réintégrer');
  });

  it('reste général pour un conflit sans code connu', () => {
    expect(conflict()).toContain('Conflit avec l’état actuel');
  });
});
