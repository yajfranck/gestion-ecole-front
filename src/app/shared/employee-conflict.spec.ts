import { HttpErrorResponse } from '@angular/common/http';
import { employeeConflict } from './employee-conflict';

describe('employeeConflict', () => {
  const conflict = (detail?: string) => employeeConflict(new HttpErrorResponse({ status: 409, error: { detail } }));

  it('distingue les causes d’un conflit', () => {
    expect(conflict('Employee already has an active access')).toContain('accès actif');
    expect(conflict('Employee is already active')).toContain('déjà actif');
    expect(conflict('Email is shared with an active employment in another establishment')).toContain('autre établissement');
    expect(conflict('Email is used by a guardian or platform account')).toContain('compte parent');
    expect(conflict()).toContain('e-mail ou ce matricule');
  });
});
