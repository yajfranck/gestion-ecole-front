import type { EnrollmentFinancialSelection } from '../payment-schedule/payment-schedule.model';
import type { StudentGender } from '../student/student.model';
import { LinkGuardianRequest } from '../guardian/guardian.model';

export interface EnrollmentIdentity {
  /** En mémoire seulement : jamais écrit sur l'appareil. */
  healthNotes?: string | null;
  firstName: string;
  lastName: string;
  /** Choix pas encore enregistré sur la fiche. */
  gender?: StudentGender | null;
}

export interface EnrollmentSelectionDraft {
  schoolClassId: string;
  classroomId: string;
  phase: number;
  acceptAdvance: boolean;
  financialSelections?: readonly EnrollmentFinancialSelection[];
  payments: { feeId: string; amount: number | null; method: string; reference: string; description?: string }[];
}

export interface EnrollmentDraft {
  version: 1;
  ownerId: string;
  id: string;
  establishmentId: string;
  academicYearId: string;
  updatedAt: string;
  step: number;
  studentId: string | null;
  identity: EnrollmentIdentity;
  /** Des informations de santé avaient été saisies : elles sont à ressaisir à la reprise. */
  healthNotesOmitted?: boolean;
  guardian: LinkGuardianRequest;
  guardians?: LinkGuardianRequest[];
  selection: EnrollmentSelectionDraft;
}

export function emptyEnrollmentSelection(): EnrollmentSelectionDraft {
  return { schoolClassId: '', classroomId: '', phase: 1, acceptAdvance: false, payments: [] };
}
