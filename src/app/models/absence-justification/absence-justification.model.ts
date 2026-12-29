export type AbsenceJustificationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** Demande vue par le parent. */
export interface GuardianAbsenceJustification {
  id: string;
  startsOn: string;
  endsOn: string;
  reason: string;
  status: AbsenceJustificationStatus;
  /** Null sans pièce jointe. */
  fileName: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewComment: string | null;
}

/** Demande vue par l'école. */
export interface AbsenceJustification extends GuardianAbsenceJustification {
  studentId: string;
  studentName: string;
  submittedBy: string;
  reviewedBy: string | null;
}

export interface AbsenceJustificationInput {
  startsOn: string;
  endsOn: string;
  reason: string;
  file: File | null;
}

export const ABSENCE_JUSTIFICATION_LABELS: Readonly<Record<AbsenceJustificationStatus, string>> = {
  PENDING: 'En attente',
  ACCEPTED: 'Acceptée',
  REJECTED: 'Refusée'
};

export const ABSENCE_JUSTIFICATION_TONES: Readonly<Record<AbsenceJustificationStatus, string>> = {
  PENDING: 'status-warning',
  ACCEPTED: 'status-success',
  REJECTED: 'status-danger'
};

export const ABSENCE_JUSTIFICATION_ERRORS: Readonly<Record<string, string>> = {
  OVERLAPPING_REQUEST: 'Une demande en attente ou acceptée couvre déjà une partie de ces dates.',
  ALREADY_REVIEWED: 'Cette demande a déjà reçu une réponse. La liste a été actualisée.',
  INVALID_DOCUMENT: 'La pièce jointe doit être un PDF ou une image PNG, JPEG ou WebP de 10 Mo maximum.'
};
