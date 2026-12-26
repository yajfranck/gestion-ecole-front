import { AUDIT_ACTION_OPTIONS, auditActionLabel } from './audit-action-label';

describe('auditActionLabel', () => {
  it('nomme les opérations courantes en français', () => {
    expect(auditActionLabel('PAYMENT_RECORD')).toBe('Encaissement d’un paiement');
    expect(auditActionLabel('LOGIN_BLOCKED')).toContain('Connexion bloquée');
  });

  it('reste lisible pour un code inconnu, permission ou nom de méthode', () => {
    expect(auditActionLabel('WIDGET_CREATE')).toBe('Création (widget)');
    expect(auditActionLabel('refreshToken')).toBe('Opération : refresh token');
    expect(auditActionLabel('')).toBe('Opération non précisée');
  });

  it('propose des libellés tous différents dans le filtre', () => {
    expect(new Set(AUDIT_ACTION_OPTIONS.map(option => option.label)).size).toBe(AUDIT_ACTION_OPTIONS.length);
  });
});
