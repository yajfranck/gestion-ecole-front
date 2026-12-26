export type StudentStatus = 'PRE_REGISTERED' | 'ACTIVE' | 'TRANSFERRED' | 'LEFT' | 'ARCHIVED';

export const STUDENT_STATUS_LABELS: Readonly<Record<StudentStatus, string>> = {
  PRE_REGISTERED: 'Préinscrit',
  ACTIVE: 'Actif',
  TRANSFERRED: 'Transféré',
  LEFT: 'Sorti',
  ARCHIVED: 'Archivé'
};

/** Changements manuels possibles. « Actif » n'y figure jamais : seule une inscription l'attribue. */
export const STUDENT_STATUS_TARGETS: Readonly<Record<StudentStatus, readonly StudentStatus[]>> = {
  PRE_REGISTERED: ['TRANSFERRED', 'LEFT', 'ARCHIVED'],
  ACTIVE: ['TRANSFERRED', 'LEFT', 'ARCHIVED'],
  TRANSFERRED: ['PRE_REGISTERED', 'LEFT', 'ARCHIVED'],
  LEFT: ['PRE_REGISTERED', 'TRANSFERRED', 'ARCHIVED'],
  ARCHIVED: ['PRE_REGISTERED']
};

export interface UpdateStudentStatusRequest {
  status: StudentStatus;
  /** Obligatoire pour TRANSFERRED et LEFT. */
  reason?: string;
  effectiveDate?: string;
  /** TRANSFERRED seulement. */
  destinationSchool?: string;
}

export interface StudentStatusEntry {
  id: string;
  fromStatus: StudentStatus | null;
  toStatus: StudentStatus;
  reason: string | null;
  effectiveDate: string;
  destinationSchool: string | null;
  changedBy: string;
  changedAt: string;
}
