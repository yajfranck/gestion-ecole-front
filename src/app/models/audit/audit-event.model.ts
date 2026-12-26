import type { Page } from '../page/page.model';

export type AuditOutcome = 'SUCCESS' | 'DENIED' | 'FAILED';

export interface AuditEvent {
  id: string;
  occurredAt: string;
  establishmentId: string | null;
  establishmentName: string | null;
  /** Compte à l'origine de l'opération ; absent pour une connexion échouée. */
  actor: string | null;
  /** Code de permission sans `can_`, ou nom technique de l'opération. */
  action: string;
  method: string;
  /** Modèle de route, sans identifiant. */
  route: string;
  resourceId: string | null;
  status: number;
  outcome: AuditOutcome;
  requestId: string;
}

/** `timeZone` : fuseau IANA des filtres de dates, réglé sur le serveur, à utiliser pour l'affichage. */
export interface AuditEventPage extends Page<AuditEvent> {
  timeZone: string;
}

export interface AuditQuery {
  page?: number;
  size?: number;
  from?: string;
  to?: string;
  actor?: string;
  action?: string;
  outcome?: AuditOutcome | '';
  /** Journal de la plateforme seulement. */
  establishmentId?: string;
}

export const AUDIT_OUTCOME_LABELS: Readonly<Record<AuditOutcome, string>> = {
  SUCCESS: 'Réussi',
  DENIED: 'Refusé',
  FAILED: 'Échec'
};
