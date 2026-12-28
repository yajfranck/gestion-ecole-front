import type { RecordedAttendanceStatus } from '../attendance/attendance.model';

export interface GuardianChildSummary {
  studentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  establishmentId: string;
  establishmentName: string;
  academicYearId: string;
  academicYearName: string;
  startsOn: string;
  endsOn: string;
  schoolClassId: string;
  schoolClassCode: string;
  schoolClassName: string;
  balances: { currency: string; amountBilled: number; amountPaid: number; balance: number }[];
}

export interface GuardianTuitionFee {
  chargeId: string;
  feeId: string;
  academicYearId: string;
  name: string;
  amount: number;
  currency: string;
  dueDate: string | null;
  totalPaid: number;
  balance: number;
  overdue: boolean;
  /** Reste dû des seules échéances dépassées. */
  overdueBalance: number;
  /** Prochaine échéance non soldée ; `dueDate` est la date générale du frais. */
  nextDueDate: string | null;
}

export interface GuardianPayment {
  id: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  paymentMethodName: string;
  reference: string | null;
  /** Précision saisie à l'encaissement, par exemple pour le moyen « Autre ». */
  description?: string | null;
  receivedAt: string;
  /** Part annulée ou remboursée. */
  reversedAmount: number;
}

export interface GuardianAttendanceEntry {
  date: string;
  status: RecordedAttendanceStatus;
  absenceJustified: boolean;
  parentComment: string | null;
  createdAt: string;
  updatedAt: string;
}
