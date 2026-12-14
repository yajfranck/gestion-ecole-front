import type { BlockingFee, PaymentEligibility } from '../tuition/payment-order.model';

export type ClassroomIneligibilityCode = 'BLOCKING_FEE_UNPAID' | 'NOT_ENROLLED_IN_CLASS' | 'ENROLLED_IN_OTHER_CLASS';

export interface ClassroomAssignmentCandidate {
  readonly studentId: string;
  readonly studentNumber: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly enrollmentId?: string | null;
  readonly enrolledSchoolClassId?: string | null;
  readonly enrolledClassName?: string | null;
  readonly currentClassroomId?: string | null;
  readonly currentClassroomName?: string | null;
  readonly eligible: boolean;
  readonly ineligibilityCode?: ClassroomIneligibilityCode | null;
  /** null sans can_tuition_read, sans licence TUITION ou hors de la classe. */
  readonly paymentEligibility?: PaymentEligibility | null;
}

export interface ClassroomAssignmentCandidateQuery {
  search?: string;
  withoutClassroomOnly?: boolean;
  /** 1 à 100 élèves : le serveur ignore alors search et withoutClassroomOnly. */
  studentIds?: readonly string[];
  page?: number;
  size?: number;
}

export interface AssignClassroomStudentsRequest { readonly studentIds: readonly string[] }

export interface ClassroomAssignmentLine {
  readonly studentId: string;
  readonly enrollmentId: string;
  readonly previousClassroomId?: string | null;
  readonly status: 'ASSIGNED' | 'UNCHANGED';
}

export interface ClassroomAssignmentResult {
  readonly schoolClassId: string;
  readonly classroomId: string;
  readonly assignedCount: number;
  readonly unchangedCount: number;
  readonly occupiedSeats: number;
  readonly remainingSeats: number;
  readonly assignments: readonly ClassroomAssignmentLine[];
}

export type ClassroomAssignmentProblemCode = 'NOT_ENROLLED_IN_CLASS' | 'ENROLLED_IN_OTHER_CLASS' | 'ASSIGNMENT_BLOCKING_FEE_UNPAID' | 'CLASSROOM_CAPACITY_EXCEEDED';

export interface ClassroomAssignmentProblem {
  readonly status: 409;
  readonly code: ClassroomAssignmentProblemCode;
  readonly detail: string;
  readonly studentIds?: readonly string[];
  readonly students?: readonly { readonly studentId: string; readonly blockingFees?: readonly BlockingFee[] | null }[];
  readonly remainingSeats?: number;
  readonly requestedCount?: number;
}
