import type { EnrollmentFinancialSelection } from '../payment-schedule/payment-schedule.model';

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

export interface EnrollmentPaymentRequest {
  description?: string;
  feeId: string;
  amount: number;
  paymentMethodCode: string;
  reference?: string;
}

export interface CreateEnrollmentRequest {
  studentId: string;
  schoolClassId: string;
  classroomId?: string;
  acceptAdvance?: boolean;
  payments?: EnrollmentPaymentRequest[];
  financialSelections?: readonly EnrollmentFinancialSelection[];
}

export interface EnrollmentPayment extends Omit<EnrollmentPaymentRequest, 'reference'> {
  reference: string | null;
  id: string;
  chargeId: string;
  /** Ajouté par le formulaire d'inscription ; absent de la réponse du serveur. */
  feeName?: string;
  receiptNumber: string;
  currency: string;
  paymentMethodName: string;
  receivedAt: string;
  recordedBy: string;
  totalPaid: number;
  balance: number;
}

export interface EnrollmentCreation extends Enrollment {
  payments: EnrollmentPayment[];
}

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
