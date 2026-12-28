import { HttpErrorResponse } from '@angular/common/http';
import { admissionError } from './admission-error';

describe('admissionError', () => {
  it('explique la limite de stockage du compte', () => {
    expect(admissionError(new HttpErrorResponse({ status: 409, error: { code: 'STORAGE_LIMIT' } })))
      .toBe('Vos pièces dépassent la limite de votre compte. Retirez des fichiers ou un ancien dossier.');
  });

  it('distingue un e-mail non parti après enregistrement d’une opération annulée', () => {
    expect(admissionError(new HttpErrorResponse({ status: 503, error: { code: 'INVITATION_NOT_SENT' } }))).toContain('Enregistré');
    expect(admissionError(new HttpErrorResponse({ status: 503 }))).toContain('rien n’a été modifié');
  });
});
