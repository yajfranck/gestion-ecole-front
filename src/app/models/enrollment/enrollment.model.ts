import type { EnrollmentFinancialSelection } from '../payment-schedule/payment-schedule.model';
import type { StudentProfile } from '../student/student.model';

/** Null sans droit de lire les frais, sans licence ou pour une inscription annulée. */
export type EnrollmentPaymentStatus = 'NO_FEES' | 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';

export interface Enrollment {
  id: string;
  establishmentId: string;
  studentId: string;
  academicYearId: string;
  schoolClassId: string;
  classroomId: string;
  advanceAccepted: boolean;
  paymentDecisionBy: string | null;
  createdAt: string;
  status?: 'ACTIVE' | 'CANCELLED';
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  paymentStatus?: EnrollmentPaymentStatus | null;
  /** `null` tant que l’école ne l’a pas indiqué. */
  repeating?: boolean | null;
}

/** Une inscription annulée reste dans l'historique mais n'empêche pas d'inscrire l'élève à nouveau. */
export function isActiveEnrollment(enrollment: Enrollment): boolean {
  return enrollment.status !== 'CANCELLED';
}

/** `newStudent` : le serveur crée l'élève et son inscription ensemble, ou rien. */
export type CreateEnrollmentRequest = ({ studentId: string } | { newStudent: StudentProfile }) & {
  schoolClassId: string;
  classroomId?: string;
  financialSelections?: readonly EnrollmentFinancialSelection[];
};

/** Élève d'une classe avec sa salle ; `null` tant qu'il n'y est pas rattaché. */
export interface ClassRosterStudent extends ClassStudent {
  classroomId: string | null;
  classroomName: string | null;
}

export interface ClassStudent {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
}
