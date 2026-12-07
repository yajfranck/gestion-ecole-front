import { HttpErrorResponse } from '@angular/common/http';
import { paymentScheduleError } from './payment-schedule-error';

describe('Erreurs du calcul du règlement', () => {
  it('explique une récurrence sans période restante', () => {
    const error = new HttpErrorResponse({ status: 400, error: { detail: 'No recurring period remains after enrollment' } });
    expect(paymentScheduleError(error)).toContain('Aucune période de paiement');
  });
  it('explique le motif manquant et la couverture incorrecte du solde', () => {
    expect(paymentScheduleError(new HttpErrorResponse({ status: 400, error: { detail: 'A reason of at most 1000 characters is required' } }))).toContain('motif');
    expect(paymentScheduleError(new HttpErrorResponse({ status: 400, error: { detail: 'Installments must sum exactly to the balance after deposit' } }))).toContain('solde après acompte');
  });
  it('conserve un message adapté au règlement sans exposer un détail technique inconnu', () => {
    const error = new HttpErrorResponse({ status: 400, error: { detail: 'SQL internal details' } });
    expect(paymentScheduleError(error)).toContain('calcul du règlement');
    expect(paymentScheduleError(error)).not.toContain('SQL');
    expect(paymentScheduleError(error)).not.toContain('fichiers');
  });
  it('conserve les messages communs pour les permissions et les erreurs réseau', () => {
    expect(paymentScheduleError(new HttpErrorResponse({ status: 403 }))).toContain('Accès refusé');
    expect(paymentScheduleError(new HttpErrorResponse({ status: 0 }))).toContain('joindre');
  });
});
